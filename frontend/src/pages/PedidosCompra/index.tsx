import { useEffect, useMemo, useState } from "react";
import Swal from "sweetalert2";
import { useAuth } from "../../contexts/AuthContext";
import { listarFornecedores } from "../../services/fornecedores";
import { listarProdutos } from "../../services/produtos";
import {
  acaoPedidoCompra,
  criarPedidoCompra,
  estornarRecebimentoCompra,
  listarPedidosCompra,
  receberPedidoCompra,
  sugerirReposicao,
} from "../../services/compras";
import type { Fornecedor } from "../../types/fornecedores";
import type { Produto } from "../../types/produtos";
import type {
  ItemFormularioCompra,
  PedidoCompra,
  SugestaoReposicao,
} from "../../types/compras";
import {
  erroDataAbsurda,
  formatarDataPura,
  textoCorrespondeBusca,
  validadeVencida,
} from "../../utils/busca-e-datas";
import { confirmarInterno } from "../../utils/dialogo-interno";
import {
  centavosOuZero,
  centavosParaTextoInput,
  formatarCentavos,
  normalizarTextoCampoMoeda,
  textoInputMoedaPtBr,
  totalItemCentavos,
} from "../../utils/moeda-centavos";
import {
  confirmarDescartarAlteracoes,
  useAlteracoesNaoSalvas,
} from "../../utils/use-alteracoes-nao-salvas";
import { rotuloPedidoCompra } from "../../utils/texto-legivel";
import { exemplosPorArea, rotuloOpcaoArea } from "../../utils/area-sistema";
import { contagemLegivel } from "../../utils/rotulos-clinica";
import "./pedidos-compra.css";

const ROTULOS_STATUS: Record<string, string> = {
  RASCUNHO: "Rascunho",
  PENDENTE_APROVACAO: "Pendente de aprovação",
  APROVADO: "Aprovado",
  PARCIALMENTE_RECEBIDO: "Parcialmente recebido",
  RECEBIDO: "Recebido",
  CANCELADO: "Cancelado",
};

const erroPt = (titulo: string, texto: string) =>
  Swal.fire({ title: titulo, text: texto, icon: "error", confirmButtonText: "Entendi" });

const vazio: ItemFormularioCompra = {
  produtoId: "",
  quantidade: "1",
  valorUnitario: "0",
  desconto: "0",
};
const moeda = (v: string | number) =>
  Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

interface LinhaRecebimento {
  pedidoCompraItemId: string;
  produtoNome: string;
  pendente: number;
  controlaLote: boolean;
  controlaValidade: boolean;
  quantidade: string;
  numeroLote: string;
  dataValidade: string;
}

export default function PedidosCompra() {
  const { usuario, areaAtiva } = useAuth();
  const rotuloArea =
    areaAtiva === "ODONTOLOGIA"
      ? "Odontologia"
      : areaAtiva === "HARMONIZACAO"
        ? "Harmonização"
        : areaAtiva;
  const [pedidos, setPedidos] = useState<PedidoCompra[]>([]);
  const [fornecedores, setFornecedores] = useState<Fornecedor[]>([]);
  const [produtos, setProdutos] = useState<Produto[]>([]);
  const [buscaProduto, setBuscaProduto] = useState("");
  const [sugestoes, setSugestoes] = useState<SugestaoReposicao[]>([]);
  const [formAberto, setFormAberto] = useState(false);
  const [fornecedorId, setFornecedorId] = useState("");
  const [itens, setItens] = useState<ItemFormularioCompra[]>([{ ...vazio }]);
  const [desconto, setDesconto] = useState("0");
  const [frete, setFrete] = useState("0");
  const [observacao, setObservacao] = useState("");
  const [numeroParcelas, setNumeroParcelas] = useState(1);
  const [primeiroVencimento, setPrimeiroVencimento] = useState("");
  const [intervaloParcelasDias, setIntervaloParcelasDias] = useState(30);
  // Modal próprio em pt-BR (antes era prompt/Swal em inglês, sem
  // rótulos e mostrando ID interno do recebimento).
  const [recebimento, setRecebimento] = useState<{
    pedido: PedidoCompra;
    linhas: LinhaRecebimento[];
    erro: string;
    salvando: boolean;
  } | null>(null);
  // Confirmação em diálogo interno (sem confirm nativo) para
  // enviar/aprovar/cancelar, com feedback imediato na lista.
  const [confirmacaoAcao, setConfirmacaoAcao] = useState<{
    pedido: PedidoCompra;
    nome: "enviar" | "aprovar" | "cancelar";
    salvando: boolean;
    erro: string;
  } | null>(null);
  const [aviso, setAviso] = useState("");
  const [estorno, setEstorno] = useState<{
    pedido: PedidoCompra;
    recebimentoId: string;
    resumo: string;
    motivo: string;
    erro: string;
    salvando: boolean;
  } | null>(null);

  const carregar = async () => {
    const [p, f, pr, s] = await Promise.all([
      listarPedidosCompra(),
      listarFornecedores({ ativo: "true" }),
      listarProdutos({ ativo: "true", limite: 100 }),
      sugerirReposicao(),
    ]);
    setPedidos(p);
    setFornecedores(f.fornecedores);
    setProdutos(pr.itens);
    setSugestoes(s);
  };
  useEffect(() => {
    void carregar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [areaAtiva]);

  const produtosVisiveis = useMemo(
    () =>
      produtos.filter((produto) =>
        textoCorrespondeBusca(
          `${produto.nome} ${produto.codigoInterno || ""}`,
          buscaProduto,
        ),
      ),
    [produtos, buscaProduto],
  );

  // Total em centavos (varredura 10: item de R$ 10,00 totalizando
  // R$ 11,00 — frete/desconto de um formulário anterior ficavam no
  // estado e somavam no pedido novo; agora o formulário novo nasce
  // zerado e o total é a soma exata exibida linha a linha).
  const subtotalCentavos = useMemo(
    () =>
      itens.reduce(
        (soma, item) =>
          soma +
          totalItemCentavos(item.quantidade, item.valorUnitario) -
          centavosOuZero(item.desconto),
        0,
      ),
    [itens],
  );
  const totalCentavos = Math.max(
    0,
    subtotalCentavos - centavosOuZero(desconto) + centavosOuZero(frete),
  );
  useAlteracoesNaoSalvas(
    formAberto &&
      Boolean(
        fornecedorId ||
          observacao.trim() ||
          centavosOuZero(desconto) ||
          centavosOuZero(frete) ||
          itens.some((item) => item.produtoId),
      ),
  );

  const salvar = async () => {
    if (centavosOuZero(desconto) > subtotalCentavos + centavosOuZero(frete)) {
      await erroPt(
        "Desconto maior que o subtotal",
        `O desconto de ${formatarCentavos(centavosOuZero(desconto))} é maior que o subtotal dos itens (${formatarCentavos(subtotalCentavos)}). Reduza o desconto para salvar.`,
      );
      return;
    }
    const erroVencimento = erroDataAbsurda(
      primeiroVencimento,
      "O primeiro vencimento",
    );
    if (erroVencimento) {
      await erroPt("Data incorreta", erroVencimento);
      return;
    }
    try {
      const criado = await criarPedidoCompra({
        fornecedorId,
        itens: itens.map((item) => ({
          ...item,
          valorUnitario: centavosParaTextoInput(
            centavosOuZero(item.valorUnitario),
          ),
          desconto: centavosParaTextoInput(centavosOuZero(item.desconto)),
        })),
        desconto: centavosParaTextoInput(centavosOuZero(desconto)),
        frete: centavosParaTextoInput(centavosOuZero(frete)),
        observacao,
        numeroParcelas,
        primeiroVencimento: primeiroVencimento || undefined,
        intervaloParcelasDias,
      });
      setFormAberto(false);
      setItens([{ ...vazio }]);
      setFornecedorId("");
      setDesconto("0");
      setFrete("0");
      setObservacao("");
      setNumeroParcelas(1);
      setPrimeiroVencimento("");
      setIntervaloParcelasDias(30);
      setBuscaProduto("");
      setAviso("Pedido de compra criado em rascunho.");
      // Aparece na lista na hora (varredura 11), sem depender da
      // recarga: insere a resposta do POST e só reconcilia depois;
      // recarga que ainda não traz o novo não apaga o recém-criado.
      if (criado?.id) {
        setPedidos((atuais) => [
          criado,
          ...atuais.filter((pedido) => pedido.id !== criado.id),
        ]);
      }
      const pedidosRecarregados = await listarPedidosCompra().catch(
        () => null,
      );
      if (pedidosRecarregados) {
        setPedidos((atuais) => {
          const idsRecarregados = new Set(
            pedidosRecarregados.map((pedido) => pedido.id),
          );
          const recemCriados = atuais.filter(
            (pedido) => !idsRecarregados.has(pedido.id),
          );
          return [...recemCriados, ...pedidosRecarregados];
        });
      }
    } catch (e: any) {
      await erroPt("Pedido não criado", e.response?.data?.erro || e.message);
    }
  };

  const ROTULOS_ACAO = {
    enviar: {
      titulo: "Enviar pedido para aprovação?",
      texto: "O pedido sai de rascunho e fica aguardando aprovação.",
      botao: "Enviar para aprovação",
      novoStatus: "PENDENTE_APROVACAO",
      sucesso: "Pedido enviado para aprovação.",
    },
    aprovar: {
      titulo: "Aprovar pedido de compra?",
      texto: "Depois de aprovado, o pedido pode ser recebido no estoque.",
      botao: "Aprovar pedido",
      novoStatus: "APROVADO",
      sucesso: "Pedido aprovado. Já pode registrar o recebimento.",
    },
    cancelar: {
      titulo: "Cancelar pedido de compra?",
      texto: "O pedido será cancelado e não poderá ser recebido.",
      botao: "Cancelar pedido",
      novoStatus: "CANCELADO",
      sucesso: "Pedido cancelado.",
    },
  } as const;

  const acao = (pedido: PedidoCompra, nome: "enviar" | "aprovar" | "cancelar") => {
    setAviso("");
    setConfirmacaoAcao({ pedido, nome, salvando: false, erro: "" });
  };

  const confirmarAcao = async () => {
    if (!confirmacaoAcao || confirmacaoAcao.salvando) return;
    const { pedido, nome } = confirmacaoAcao;
    const rotulos = ROTULOS_ACAO[nome];
    setConfirmacaoAcao({ ...confirmacaoAcao, salvando: true, erro: "" });
    // Feedback imediato: o status muda na lista antes da recarga.
    setPedidos((atuais) =>
      atuais.map((item) =>
        item.id === pedido.id ? { ...item, status: rotulos.novoStatus } : item,
      ),
    );
    try {
      await acaoPedidoCompra(pedido.id, nome);
      setConfirmacaoAcao(null);
      setAviso(rotulos.sucesso);
      await carregar();
    } catch (e: any) {
      // Reverte o status otimista e mostra o erro no próprio diálogo.
      setPedidos((atuais) =>
        atuais.map((item) =>
          item.id === pedido.id ? { ...item, status: pedido.status } : item,
        ),
      );
      setConfirmacaoAcao({
        ...confirmacaoAcao,
        salvando: false,
        erro: e.response?.data?.erro || e.message || "Não foi possível concluir a operação.",
      });
    }
  };

  const abrirRecebimento = (pedido: PedidoCompra) => {
    const linhas = pedido.itens
      .filter((i) => Number(i.quantidade) > Number(i.quantidadeRecebida))
      .map((item) => {
        const pendente = Number(item.quantidade) - Number(item.quantidadeRecebida);
        const controlaValidade = Boolean(
          item.produto.controlaValidade || item.produto.categoriaCadastro?.controlaValidade,
        );
        return {
          pedidoCompraItemId: item.id,
          produtoNome: item.produto.nome,
          pendente,
          controlaLote: Boolean(item.produto.categoriaCadastro?.controlaLote || controlaValidade),
          controlaValidade,
          quantidade: String(pendente),
          numeroLote: "",
          dataValidade: "",
        };
      });
    setRecebimento({ pedido, linhas, erro: "", salvando: false });
  };

  const confirmarRecebimento = async () => {
    if (!recebimento) return;
    for (const linha of recebimento.linhas) {
      const quantidade = Number(linha.quantidade);
      if (!Number.isFinite(quantidade) || quantidade <= 0) {
        setRecebimento({ ...recebimento, erro: `Informe a quantidade recebida de ${linha.produtoNome}.` });
        return;
      }
      if (quantidade > linha.pendente) {
        setRecebimento({
          ...recebimento,
          erro: `A quantidade de ${linha.produtoNome} passa do pendente (${linha.pendente}).`,
        });
        return;
      }
      if (linha.controlaLote && !linha.numeroLote.trim()) {
        setRecebimento({ ...recebimento, erro: `Informe o número do lote de ${linha.produtoNome}.` });
        return;
      }
      if (linha.controlaValidade && !linha.dataValidade) {
        setRecebimento({ ...recebimento, erro: `Informe a data de validade de ${linha.produtoNome}.` });
        return;
      }
      if (linha.dataValidade && erroDataAbsurda(linha.dataValidade, "A data de validade")) {
        setRecebimento({ ...recebimento, erro: `A data de validade de ${linha.produtoNome} parece incorreta. Confira dia, mês e ano.` });
        return;
      }
    }
    const linhaVencida = recebimento.linhas.find((linha) =>
      validadeVencida(linha.dataValidade),
    );
    if (linhaVencida) {
      const confirmou = await confirmarInterno({
        titulo: "Validade já vencida",
        texto:
          `O lote de ${linhaVencida.produtoNome} está com validade vencida (${formatarDataPura(linhaVencida.dataValidade)}). ` +
          "Receber material vencido pode bloquear o uso no estoque. Deseja registrar o recebimento mesmo assim?",
        confirmar: "Receber mesmo assim",
        cancelar: "Voltar e conferir",
        perigo: true,
      });
      if (!confirmou) return;
    }
    try {
      setRecebimento({ ...recebimento, salvando: true, erro: "" });
      // Status muda na lista na hora (antes parecia atrasado até a
      // recarga completa); a recarga confirma o status do servidor.
      const completo = recebimento.linhas.every(
        (linha) => Number(linha.quantidade) >= linha.pendente,
      );
      setPedidos((atuais) =>
        atuais.map((item) =>
          item.id === recebimento.pedido.id
            ? { ...item, status: completo ? "RECEBIDO" : "PARCIALMENTE_RECEBIDO" }
            : item,
        ),
      );
      await receberPedidoCompra(
        recebimento.pedido.id,
        recebimento.linhas.map((linha) => ({
          pedidoCompraItemId: linha.pedidoCompraItemId,
          quantidade: linha.quantidade,
          numeroLote: linha.numeroLote.trim() || null,
          dataValidade: linha.dataValidade || null,
        })),
        crypto.randomUUID(),
      );
      setRecebimento(null);
      setAviso(
        "Recebimento registrado: estoque e pedido foram atualizados.",
      );
      await carregar();
    } catch (e: any) {
      setPedidos((atuais) =>
        atuais.map((item) =>
          item.id === recebimento.pedido.id
            ? { ...item, status: recebimento.pedido.status }
            : item,
        ),
      );
      setRecebimento({
        ...recebimento,
        salvando: false,
        erro: e.response?.data?.erro || e.message || "Não foi possível registrar o recebimento.",
      });
    }
  };

  const usarSugestao = () => {
    setItens(
      sugestoes.map((s) => ({
        produtoId: s.produtoId,
        quantidade: s.quantidadeSugerida,
        valorUnitario: s.valorUnitario,
        desconto: "0",
      })),
    );
    const fornecedor = sugestoes.map((s) => s.fornecedorId).find(Boolean);
    if (fornecedor) setFornecedorId(fornecedor);
    setFormAberto(true);
  };

  const confirmarEstorno = async () => {
    if (!estorno) return;
    if (!estorno.motivo.trim()) {
      setEstorno({ ...estorno, erro: "Informe o motivo do estorno." });
      return;
    }
    try {
      setEstorno({ ...estorno, salvando: true, erro: "" });
      await estornarRecebimentoCompra(estorno.pedido.id, estorno.recebimentoId, estorno.motivo.trim());
      setEstorno(null);
      await carregar();
      await Swal.fire({
        title: "Recebimento estornado",
        text: "Estoque e pedido foram atualizados.",
        icon: "success",
        confirmButtonText: "Entendi",
      });
    } catch (e: any) {
      setEstorno({
        ...estorno,
        salvando: false,
        erro: e.response?.data?.erro || e.message || "Não foi possível estornar o recebimento.",
      });
    }
  };

  return (
    <main className="compras-page">
      <header>
        <div>
          <span className="compras-eyebrow">Estoque e compras</span>
          <h1>Pedidos de Compra</h1>
        </div>
        <div className="compras-actions">
          <button className="compras-button compras-button--secondary" onClick={usarSugestao} disabled={!sugestoes.length}>
            Gerar pedido de reposição ({sugestoes.length})
          </button>
          <button className="compras-button compras-button--primary" onClick={() => { setItens([{ ...vazio }]); setFornecedorId(""); setDesconto("0"); setFrete("0"); setObservacao(""); setNumeroParcelas(1); setPrimeiroVencimento(""); setIntervaloParcelasDias(30); setBuscaProduto(""); setFormAberto(true); }}>Novo pedido</button>
        </div>
      </header>

      {aviso && (
        <p className="compras-aviso" role="status">
          {aviso}
        </p>
      )}

      {formAberto && (
        <section className="compra-form">
          <h2>Novo pedido</h2>
          <label>
            Fornecedor
            <select value={fornecedorId} onChange={(e) => setFornecedorId(e.target.value)}>
              <option value="">Selecione</option>
              {fornecedores.map((f) => (
                <option key={f.id} value={f.id}>{rotuloOpcaoArea(f.nomeFantasia, f.areaSistema)}</option>
              ))}
            </select>
          </label>
          <label>
            Buscar produto (sem acento também encontra)
            <input
              type="search"
              value={buscaProduto}
              onChange={(e) => setBuscaProduto(e.target.value)}
              placeholder={exemplosPorArea.buscaProduto(areaAtiva)}
            />
          </label>
          {itens.map((item, idx) => (
            <div className="item-row" key={idx}>
              <select
                aria-label="Produto"
                value={item.produtoId}
                onChange={(e) => {
                  const p = produtos.find((x) => x.id === e.target.value);
                  setItens((v) =>
                    v.map((x, i) =>
                      i === idx
                        ? {
                            ...x,
                            produtoId: e.target.value,
                            // Custo em centavos: total do pedido fecha
                            // com o valor exibido (sem 5,7143 cru).
                            valorUnitario: textoInputMoedaPtBr(p?.custoUnitario, { zero: true }),
                          }
                        : x,
                    ),
                  );
                }}
              >
                <option value="">Produto</option>
                {produtosVisiveis.map((p) => (
                  <option key={p.id} value={p.id}>
                    {rotuloOpcaoArea(p.nome, p.areaSistema)} — saldo {rotuloArea}: {p.estoqueAtual} {p.unidadeMedida}
                  </option>
                ))}
                {item.produtoId &&
                  !produtosVisiveis.some((p) => p.id === item.produtoId) && (
                    <option value={item.produtoId}>
                      {produtos.find((p) => p.id === item.produtoId)?.nome || "Produto selecionado"}
                    </option>
                  )}
              </select>
              <input
                aria-label="Quantidade"
                type="number"
                step="0.001"
                value={item.quantidade}
                onChange={(e) =>
                  setItens((v) => v.map((x, i) => (i === idx ? { ...x, quantidade: e.target.value } : x)))
                }
              />
              <input
                aria-label="Valor unitário"
                type="text"
                inputMode="decimal"
                placeholder="0,00"
                value={item.valorUnitario}
                onChange={(e) =>
                  setItens((v) => v.map((x, i) => (i === idx ? { ...x, valorUnitario: e.target.value } : x)))
                }
                onBlur={(e) =>
                  setItens((v) =>
                    v.map((x, i) =>
                      i === idx
                        ? { ...x, valorUnitario: normalizarTextoCampoMoeda(e.target.value) }
                        : x,
                    ),
                  )
                }
              />
              <button className="compras-action compras-action--delete" onClick={() => setItens((v) => v.filter((_, i) => i !== idx))}>Remover</button>
            </div>
          ))}
          <button className="compras-button compras-button--secondary" onClick={() => setItens((v) => [...v, { ...vazio }])}>Adicionar produto</button>
          <div className="totais">
            <label>
              Desconto
              <input
                type="text"
                inputMode="decimal"
                placeholder="0,00"
                value={desconto}
                onChange={(e) => setDesconto(e.target.value)}
                onBlur={(e) => setDesconto(normalizarTextoCampoMoeda(e.target.value))}
              />
            </label>
            <label>
              Frete
              <input
                type="text"
                inputMode="decimal"
                placeholder="0,00"
                value={frete}
                onChange={(e) => setFrete(e.target.value)}
                onBlur={(e) => setFrete(normalizarTextoCampoMoeda(e.target.value))}
              />
            </label>
            <span>Subtotal: {formatarCentavos(subtotalCentavos)}</span>
            <strong>Total: {formatarCentavos(totalCentavos)}</strong>
          </div>
          <h2>Condição de pagamento</h2>
          <div className="totais">
            <label>
              Parcelas
              <input
                type="number"
                min="1"
                max="120"
                value={numeroParcelas}
                onChange={(e) => setNumeroParcelas(Number(e.target.value))}
              />
            </label>
            <label>
              Primeiro vencimento
              <input
                type="date"
                value={primeiroVencimento}
                onChange={(e) => setPrimeiroVencimento(e.target.value)}
              />
            </label>
            {numeroParcelas > 1 && (
              <label>
                Intervalo em dias
                <input
                  type="number"
                  min="1"
                  max="365"
                  value={intervaloParcelasDias}
                  onChange={(e) => setIntervaloParcelasDias(Number(e.target.value))}
                />
              </label>
            )}
          </div>
          <textarea
            placeholder="Observações"
            value={observacao}
            onChange={(e) => setObservacao(e.target.value)}
          />
          <div>
            <button className="compras-button compras-button--secondary" onClick={() => { void confirmarDescartarAlteracoes("fechar o pedido").then((descartar) => { if (descartar) setFormAberto(false); }); }}>Cancelar</button>
            <button className="compras-button compras-button--primary" onClick={salvar}>Salvar rascunho</button>
          </div>
        </section>
      )}

      <section className="pedidos-lista">
        {pedidos.map((p) => (
          <article key={p.id}>
            <div>
              <strong>{rotuloPedidoCompra(p.numero, p.dataPedido)}</strong>
              <span>{p.fornecedor?.nomeFantasia || "Sem fornecedor"}</span>
              <small>
                {new Date(p.dataPedido).toLocaleDateString("pt-BR")} · {contagemLegivel(p.itens.length, "item", "itens")}
                {p.previsaoEntrega ? ` · previsão ${formatarDataPura(p.previsaoEntrega)}` : ""}
                {p.status !== "RECEBIDO" && p.status !== "CANCELADO" && p.previsaoEntrega &&
                new Date(`${String(p.previsaoEntrega).slice(0, 10)}T23:59:59`) < new Date()
                  ? " · entrega em atraso"
                  : ""}
                {p.primeiroVencimento
                  ? ` · 1º vencimento ${formatarDataPura(p.primeiroVencimento)}`
                  : ""}
              </small>
              {p.recebimentos.map((r) => (
                <div className={`recebimento ${r.estornadoEm ? "estornado" : ""}`} key={r.id}>
                  <span>
                    Recebimento de {new Date(r.recebidoEm).toLocaleDateString("pt-BR")} ·{" "}
                    {r.itens
                      .map((i) => `${i.pedidoCompraItem.produto.nome}: ${i.quantidade}`)
                      .join(", ")}
                  </span>
                  {r.estornadoEm ? (
                    <b>ESTORNADO</b>
                  ) : usuario?.perfil === "ADMIN" ? (
                    <button
                      className="compras-action"
                      onClick={() =>
                        setEstorno({
                          pedido: p,
                          recebimentoId: r.id,
                          resumo: r.itens
                            .map((i) => `${i.pedidoCompraItem.produto.nome}: ${i.quantidade}`)
                            .join(", "),
                          motivo: "",
                          erro: "",
                          salvando: false,
                        })
                      }
                    >
                      Estornar recebimento
                    </button>
                  ) : null}
                </div>
              ))}
            </div>
            <div>
              <b>{ROTULOS_STATUS[p.status] || p.status}</b>
              <strong>{moeda(p.valorTotal)}</strong>
            </div>
            <nav>
              {p.status === "RASCUNHO" && <button className="compras-action compras-action--primary" onClick={() => acao(p, "enviar")}>Enviar</button>}
              {p.status === "PENDENTE_APROVACAO" && usuario?.perfil === "ADMIN" && (
                <button className="compras-action compras-action--primary" onClick={() => acao(p, "aprovar")}>Aprovar</button>
              )}
              {["APROVADO", "PARCIALMENTE_RECEBIDO"].includes(p.status) && (
                <button className="compras-action compras-action--primary" onClick={() => abrirRecebimento(p)}>Receber pedido</button>
              )}
              {["RASCUNHO", "PENDENTE_APROVACAO", "APROVADO"].includes(p.status) &&
                usuario?.perfil === "ADMIN" && (
                  <button className="compras-action compras-action--delete" onClick={() => acao(p, "cancelar")}>Cancelar</button>
                )}
            </nav>
          </article>
        ))}
      </section>

      {confirmacaoAcao && (
        <div className="compra-modal-fundo" role="dialog" aria-modal="true" aria-label={ROTULOS_ACAO[confirmacaoAcao.nome].titulo}>
          <section className="compra-modal">
            <h2>{ROTULOS_ACAO[confirmacaoAcao.nome].titulo}</h2>
            <p>
              {rotuloPedidoCompra(confirmacaoAcao.pedido.numero, confirmacaoAcao.pedido.dataPedido)}
              {confirmacaoAcao.pedido.fornecedor?.nomeFantasia
                ? ` · ${confirmacaoAcao.pedido.fornecedor.nomeFantasia}`
                : ""}{" "}
              · {moeda(confirmacaoAcao.pedido.valorTotal)}.{" "}
              {ROTULOS_ACAO[confirmacaoAcao.nome].texto}
            </p>
            {confirmacaoAcao.erro && (
              <p role="alert" className="compra-modal-erro">{confirmacaoAcao.erro}</p>
            )}
            <div className="compra-modal-acoes">
              <button className="compras-button compras-button--secondary" onClick={() => setConfirmacaoAcao(null)} disabled={confirmacaoAcao.salvando}>
                Voltar
              </button>
              <button className="compras-button compras-button--primary" onClick={confirmarAcao} disabled={confirmacaoAcao.salvando}>
                {confirmacaoAcao.salvando
                  ? "Aguarde..."
                  : ROTULOS_ACAO[confirmacaoAcao.nome].botao}
              </button>
            </div>
          </section>
        </div>
      )}

      {recebimento && (
        <div className="compra-modal-fundo" role="dialog" aria-modal="true" aria-label="Receber pedido">
          <section className="compra-modal">
            <h2>Receber {rotuloPedidoCompra(recebimento.pedido.numero, recebimento.pedido.dataPedido).toLowerCase()}</h2>
            {recebimento.linhas.map((linha, idx) => (
              <fieldset key={linha.pedidoCompraItemId}>
                <legend>{linha.produtoNome}</legend>
                <label>
                  Quantidade recebida (pendente: {linha.pendente})
                  <input
                    type="number"
                    step="0.001"
                    min="0"
                    max={linha.pendente}
                    value={linha.quantidade}
                    onChange={(e) =>
                      setRecebimento({
                        ...recebimento,
                        linhas: recebimento.linhas.map((l, i) =>
                          i === idx ? { ...l, quantidade: e.target.value } : l,
                        ),
                      })
                    }
                  />
                </label>
                <label>
                  Número do lote{linha.controlaLote ? " *" : ""}
                  <input
                    type="text"
                    value={linha.numeroLote}
                    placeholder="Ex.: L2026-01"
                    onChange={(e) =>
                      setRecebimento({
                        ...recebimento,
                        linhas: recebimento.linhas.map((l, i) =>
                          i === idx ? { ...l, numeroLote: e.target.value } : l,
                        ),
                      })
                    }
                  />
                </label>
                <label>
                  Data de validade{linha.controlaValidade ? " *" : ""}
                  <input
                    type="date"
                    value={linha.dataValidade}
                    onChange={(e) =>
                      setRecebimento({
                        ...recebimento,
                        linhas: recebimento.linhas.map((l, i) =>
                          i === idx ? { ...l, dataValidade: e.target.value } : l,
                        ),
                      })
                    }
                  />
                </label>
              </fieldset>
            ))}
            {recebimento.erro && <p role="alert" className="compra-modal-erro">{recebimento.erro}</p>}
            <div className="compra-modal-acoes">
              <button className="compras-button compras-button--secondary" onClick={() => setRecebimento(null)} disabled={recebimento.salvando}>
                Cancelar
              </button>
              <button className="compras-button compras-button--primary" onClick={confirmarRecebimento} disabled={recebimento.salvando}>
                {recebimento.salvando ? "Registrando..." : "Confirmar recebimento"}
              </button>
            </div>
          </section>
        </div>
      )}

      {estorno && (
        <div className="compra-modal-fundo" role="dialog" aria-modal="true" aria-label="Estornar recebimento">
          <section className="compra-modal">
            <h2>Estornar recebimento?</h2>
            <p>
              {rotuloPedidoCompra(estorno.pedido.numero, estorno.pedido.dataPedido)}: {estorno.resumo}. O estoque e o
              pedido voltam ao estado anterior ao recebimento.
            </p>
            <label>
              Motivo do estorno *
              <textarea
                value={estorno.motivo}
                onChange={(e) => setEstorno({ ...estorno, motivo: e.target.value })}
                placeholder="Explique o motivo"
              />
            </label>
            {estorno.erro && <p role="alert" className="compra-modal-erro">{estorno.erro}</p>}
            <div className="compra-modal-acoes">
              <button className="compras-button compras-button--secondary" onClick={() => setEstorno(null)} disabled={estorno.salvando}>
                Voltar
              </button>
              <button className="compras-button compras-button--primary" onClick={confirmarEstorno} disabled={estorno.salvando}>
                {estorno.salvando ? "Estornando..." : "Estornar recebimento"}
              </button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
