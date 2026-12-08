import { useEffect, useMemo, useState } from "react";
import Swal from "sweetalert2";
import { useAuth } from "../../contexts/AuthContext";
import { listarFornecedores } from "../../services/fornecedores";
import { listarProdutos } from "../../services/produtos";
import { acaoPedidoCompra, criarPedidoCompra, estornarRecebimentoCompra, listarPedidosCompra, receberPedidoCompra, sugerirReposicao } from "../../services/compras";
import type { Fornecedor } from "../../types/fornecedores";
import type { Produto } from "../../types/produtos";
import type { ItemFormularioCompra, PedidoCompra, SugestaoReposicao } from "../../types/compras";
import "./pedidos-compra.css";

const vazio: ItemFormularioCompra = { produtoId: "", quantidade: "1", valorUnitario: "0", desconto: "0" };
const moeda = (v: string | number) => Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export default function PedidosCompra() {
  const { usuario, areaAtiva } = useAuth();
  const [pedidos, setPedidos] = useState<PedidoCompra[]>([]);
  const [fornecedores, setFornecedores] = useState<Fornecedor[]>([]);
  const [produtos, setProdutos] = useState<Produto[]>([]);
  const [sugestoes, setSugestoes] = useState<SugestaoReposicao[]>([]);
  const [formAberto, setFormAberto] = useState(false);
  const [fornecedorId, setFornecedorId] = useState("");
  const [itens, setItens] = useState<ItemFormularioCompra[]>([{ ...vazio }]);
  const [desconto, setDesconto] = useState("0"); const [frete, setFrete] = useState("0"); const [observacao, setObservacao] = useState("");
  const [numeroParcelas, setNumeroParcelas] = useState(1); const [primeiroVencimento, setPrimeiroVencimento] = useState(""); const [intervaloParcelasDias, setIntervaloParcelasDias] = useState(30);
  const carregar = async () => { const [p, f, pr, s] = await Promise.all([listarPedidosCompra(), listarFornecedores({ ativo: "true" }), listarProdutos({ ativo: "true", limite: 100 }), sugerirReposicao()]); setPedidos(p); setFornecedores(f.fornecedores); setProdutos(pr.itens); setSugestoes(s); };
  useEffect(() => { void carregar(); }, [areaAtiva]);
  const total = useMemo(() => Math.max(0, itens.reduce((a, i) => a + Number(i.quantidade) * Number(i.valorUnitario) - Number(i.desconto || 0), 0) - Number(desconto || 0) + Number(frete || 0)), [itens, desconto, frete]);
  const salvar = async () => { try { await criarPedidoCompra({ fornecedorId, itens, desconto, frete, observacao, numeroParcelas, primeiroVencimento: primeiroVencimento || undefined, intervaloParcelasDias }); setFormAberto(false); setItens([{ ...vazio }]); await carregar(); } catch (e: any) { await Swal.fire("Pedido não criado", e.response?.data?.erro || e.message, "error"); } };
  const acao = async (pedido: PedidoCompra, nome: "enviar" | "aprovar" | "cancelar") => { try { await acaoPedidoCompra(pedido.id, nome); await carregar(); } catch (e: any) { await Swal.fire("Operação bloqueada", e.response?.data?.erro || e.message, "error"); } };
  const receber = async (pedido: PedidoCompra) => {
    const pendentes = pedido.itens.filter(i => Number(i.quantidade) > Number(i.quantidadeRecebida));
    const linhas: any[] = [];
    for (const item of pendentes) {
      const max = Number(item.quantidade) - Number(item.quantidadeRecebida);
      const resposta = await Swal.fire({ title: `Receber ${item.produto.nome}`, html: `<input id="qtd" class="swal2-input" type="number" step="0.001" max="${max}" value="${max}"><input id="lote" class="swal2-input" placeholder="Número do lote"><input id="validade" class="swal2-input" type="date">`, showCancelButton: true, preConfirm: () => ({ quantidade: (document.getElementById("qtd") as HTMLInputElement).value, numeroLote: (document.getElementById("lote") as HTMLInputElement).value, dataValidade: (document.getElementById("validade") as HTMLInputElement).value || null }) });
      if (resposta.isConfirmed) linhas.push({ pedidoCompraItemId: item.id, ...resposta.value });
    }
    if (!linhas.length) return;
    try { await receberPedidoCompra(pedido.id, linhas, crypto.randomUUID()); await carregar(); } catch (e: any) { await Swal.fire("Recebimento bloqueado", e.response?.data?.erro || e.message, "error"); }
  };
  const usarSugestao = () => { setItens(sugestoes.map(s => ({ produtoId: s.produtoId, quantidade: s.quantidadeSugerida, valorUnitario: s.valorUnitario, desconto: "0" }))); const fornecedor = sugestoes.map(s => s.fornecedorId).find(Boolean); if (fornecedor) setFornecedorId(fornecedor); setFormAberto(true); };
  const estornarRecebimento = async (pedido: PedidoCompra, recebimentoId: string) => {
    const recebimento = pedido.recebimentos.find(r => r.id === recebimentoId); if (!recebimento) return;
    const resumo = recebimento.itens.map(i => `${i.pedidoCompraItem.produto.nome}: ${i.quantidade}`).join("<br>");
    const confirmacao = await Swal.fire({ title: "Estornar recebimento?", html: `<p>${recebimento.id}</p><p>${resumo}</p>`, input: "textarea", inputLabel: "Motivo", showCancelButton: true, confirmButtonText: "Estornar recebimento", preConfirm: valor => String(valor || "").trim() || Swal.showValidationMessage("Informe o motivo") });
    if (!confirmacao.isConfirmed) return;
    try { await estornarRecebimentoCompra(pedido.id, recebimento.id, String(confirmacao.value)); await carregar(); await Swal.fire("Recebimento estornado", "Estoque e pedido foram atualizados.", "success"); } catch (e: any) { await Swal.fire("Estorno bloqueado", e.response?.data?.erro || e.message, "error"); }
  };
  return <main className="compras-page">
    {formAberto && <section className="compra-form"><h2>Condição de pagamento</h2><div className="totais"><label>Parcelas<input type="number" min="1" max="120" value={numeroParcelas} onChange={e=>setNumeroParcelas(Number(e.target.value))}/></label><label>Primeiro vencimento<input type="date" value={primeiroVencimento} onChange={e=>setPrimeiroVencimento(e.target.value)}/></label>{numeroParcelas > 1 && <label>Intervalo em dias<input type="number" min="1" max="365" value={intervaloParcelasDias} onChange={e=>setIntervaloParcelasDias(Number(e.target.value))}/></label>}</div></section>}
    <header><div><h1>Pedidos de Compra</h1><p>Reposição e recebimentos da área {areaAtiva}</p></div><div className="compras-actions"><button onClick={usarSugestao} disabled={!sugestoes.length}>Gerar pedido de reposição ({sugestoes.length})</button><button onClick={() => setFormAberto(true)}>Novo pedido</button></div></header>
    {formAberto && <section className="compra-form"><h2>Novo pedido</h2><label>Fornecedor<select value={fornecedorId} onChange={e => setFornecedorId(e.target.value)}><option value="">Selecione</option>{fornecedores.map(f => <option key={f.id} value={f.id}>{f.nomeFantasia}</option>)}</select></label>{itens.map((item, idx) => <div className="item-row" key={idx}><select value={item.produtoId} onChange={e => { const p = produtos.find(x => x.id === e.target.value); setItens(v => v.map((x, i) => i === idx ? { ...x, produtoId: e.target.value, valorUnitario: String(p?.custoUnitario || 0) } : x)); }}><option value="">Produto</option>{produtos.map(p => <option key={p.id} value={p.id}>{p.nome}</option>)}</select><input aria-label="Quantidade" type="number" step="0.001" value={item.quantidade} onChange={e => setItens(v => v.map((x,i) => i===idx ? {...x, quantidade:e.target.value}:x))}/><input aria-label="Valor unitário" type="number" step="0.0001" value={item.valorUnitario} onChange={e => setItens(v => v.map((x,i) => i===idx ? {...x, valorUnitario:e.target.value}:x))}/><button onClick={() => setItens(v => v.filter((_,i)=>i!==idx))}>Remover</button></div>)}<button onClick={() => setItens(v => [...v, {...vazio}])}>Adicionar produto</button><div className="totais"><label>Desconto<input type="number" value={desconto} onChange={e=>setDesconto(e.target.value)}/></label><label>Frete<input type="number" value={frete} onChange={e=>setFrete(e.target.value)}/></label><strong>Total: {moeda(total)}</strong></div><textarea placeholder="Observações" value={observacao} onChange={e=>setObservacao(e.target.value)}/><div><button onClick={() => setFormAberto(false)}>Cancelar</button><button onClick={salvar}>Salvar rascunho</button></div></section>}
    <section className="pedidos-lista">{pedidos.map(p => <article key={p.id}><div><strong>{p.numero}</strong><span>{p.fornecedor?.nomeFantasia || "Sem fornecedor"}</span><small>{new Date(p.dataPedido).toLocaleDateString()} · {p.itens.length} item(ns)</small>{p.recebimentos.map(r => <div className={`recebimento ${r.estornadoEm ? "estornado" : ""}`} key={r.id}><span>Recebimento {r.id.slice(-8)} · {r.itens.map(i => `${i.pedidoCompraItem.produto.nome}: ${i.quantidade}`).join(", ")}</span>{r.estornadoEm ? <b>ESTORNADO</b> : usuario?.perfil === "ADMIN" ? <button onClick={() => estornarRecebimento(p, r.id)}>Estornar recebimento</button> : null}</div>)}</div><div><b>{p.status.replaceAll("_", " ")}</b><strong>{moeda(p.valorTotal)}</strong></div><nav>{p.status === "RASCUNHO" && <button onClick={()=>acao(p,"enviar")}>Enviar</button>}{p.status === "PENDENTE_APROVACAO" && usuario?.perfil === "ADMIN" && <button onClick={()=>acao(p,"aprovar")}>Aprovar</button>}{["APROVADO","PARCIALMENTE_RECEBIDO"].includes(p.status) && <button onClick={()=>receber(p)}>Receber pedido</button>}{["RASCUNHO","PENDENTE_APROVACAO","APROVADO"].includes(p.status) && usuario?.perfil === "ADMIN" && <button onClick={()=>acao(p,"cancelar")}>Cancelar</button>}</nav></article>)}</section>
  </main>;
}
