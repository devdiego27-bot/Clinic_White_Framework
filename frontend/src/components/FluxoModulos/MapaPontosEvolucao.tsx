import { useEffect, useMemo, useRef, useState } from "react";
import MapaFacial from "../../pages/PacienteDetalhes/OrcamentosPaciente/MapaFacial";
import {
  buscarProdutosEstoque,
  type ProdutoBusca,
} from "../../services/fluxo-modulos";
import type {
  PontoAplicacaoFormData,
} from "../../types/evolucao";
import type { VistaMapaAplicacao } from "../../types/orcamento";
import "./fluxo-modulos.css";

const CORES = ["#B38B49", "#A86479", "#6E8B74", "#7867A8", "#B76655", "#527C91"];
const UNIDADES = ["U", "ml", "mg", "g", "fios", "unidades"];
const VISTAS: Array<{ valor: VistaMapaAplicacao; nome: string }> = [
  { valor: "FRONTAL", nome: "Frontal" },
  { valor: "PERFIL_ESQUERDO", nome: "Perfil esquerdo" },
  { valor: "PERFIL_DIREITO", nome: "Perfil direito" },
];

function novoIdLocal() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export function criarPontoEvolucao(
  numero: number,
  vista: VistaMapaAplicacao,
  posicaoX: number,
  posicaoY: number,
): PontoAplicacaoFormData {
  return {
    localId: novoIdLocal(),
    numero,
    regiao: "",
    produtoId: "",
    produtoNome: "",
    quantidade: "1",
    unidade: "U",
    vista,
    posicaoX,
    posicaoY,
    marca: "",
    lote: "",
    observacao: "",
    cor: CORES[(numero - 1) % CORES.length],
  };
}

function regiaoEspelhada(regiao: string) {
  return regiao
    .replace(/direit[oa]/gi, "__LADO__")
    .replace(/esquerd[oa]/gi, "direito")
    .replace(/__LADO__/g, "esquerdo")
    .replace(/\bD\b/g, "__D__")
    .replace(/\bE\b/g, "D")
    .replace(/__D__/g, "E");
}

interface SeletorProdutoPontoProps {
  ponto: PontoAplicacaoFormData;
  onAlterar: (campos: Partial<PontoAplicacaoFormData>) => void;
}

function SeletorProdutoPonto({ ponto, onAlterar }: SeletorProdutoPontoProps) {
  const [busca, setBusca] = useState(ponto.produtoNome);
  const [opcoes, setOpcoes] = useState<ProdutoBusca[]>([]);
  const [aberto, setAberto] = useState(false);
  const temporizador = useRef<number | null>(null);
  const sequenciaBusca = useRef(0);

  useEffect(() => {
    setBusca(ponto.produtoNome);
  }, [ponto.produtoId]);

  function buscar(texto: string) {
    if (temporizador.current) window.clearTimeout(temporizador.current);
    const sequencia = ++sequenciaBusca.current;
    temporizador.current = window.setTimeout(() => {
      buscarProdutosEstoque(texto)
        .then((itens) => {
          if (sequencia !== sequenciaBusca.current) return;
          setOpcoes(itens);
          setAberto(true);
        })
        .catch(() => {
          if (sequencia !== sequenciaBusca.current) return;
          setOpcoes([]);
          setAberto(true);
        });
    }, 250);
  }

  return (
    <div className="fluxo-seletor">
      <input
        type="search"
        value={busca}
        placeholder="Buscar produto no estoque"
        aria-label={`Produto do ponto ${ponto.numero}`}
        onFocus={() => buscar(ponto.produtoId ? "" : busca)}
        onChange={(evento) => {
          const texto = evento.target.value;
          setBusca(texto);
          if (ponto.produtoId && texto !== ponto.produtoNome) {
            onAlterar({ produtoId: "", produtoNome: texto });
          } else if (!ponto.produtoId) {
            onAlterar({ produtoNome: texto });
          }
          buscar(texto);
        }}
        onBlur={() => window.setTimeout(() => setAberto(false), 180)}
      />
      {aberto && (
        <div className="fluxo-seletor-lista" role="listbox">
          {opcoes.length === 0 ? (
            <div className="fluxo-seletor-vazio">
              Nenhum produto encontrado no estoque.
            </div>
          ) : (
            opcoes.map((produto) => (
              <button
                key={produto.id}
                type="button"
                role="option"
                aria-selected={ponto.produtoId === produto.id}
                className="fluxo-seletor-item"
                onMouseDown={(evento) => evento.preventDefault()}
                onClick={() => {
                  // Fecha de vez: cancela busca pendente que reabriria
                  // a lista por cima dos campos seguintes (validade/lote).
                  if (temporizador.current)
                    window.clearTimeout(temporizador.current);
                  sequenciaBusca.current += 1;
                  onAlterar({
                    produtoId: produto.id,
                    produtoNome: produto.nome,
                    unidade: produto.unidadeMedida || ponto.unidade,
                  });
                  setBusca(produto.nome);
                  setAberto(false);
                }}
              >
                <span>
                  <strong>{produto.nome}</strong>
                </span>
                <small>{produto.unidadeMedida || ""}</small>
              </button>
            ))
          )}
        </div>
      )}
      {!ponto.produtoId && ponto.produtoNome ? (
        <small>
          Selecione o produto do estoque para a baixa automática.
        </small>
      ) : null}
    </div>
  );
}

interface MapaPontosEvolucaoProps {
  pontos: PontoAplicacaoFormData[];
  onChange: (pontos: PontoAplicacaoFormData[]) => void;
}

// Pontos de aplicação dentro da evolução de harmonização: mapa em
// tamanho utilizável, clique adiciona ponto, duplicar espelhado
// (D→E) e total automático por produto/unidade alimentando a
// conferência de baixa.
function MapaPontosEvolucao({ pontos, onChange }: MapaPontosEvolucaoProps) {
  const [vista, setVista] = useState<VistaMapaAplicacao>("FRONTAL");
  const [selecionadoId, setSelecionadoId] = useState<string | null>(null);

  const pontosVista = pontos.filter((ponto) => ponto.vista === vista);

  const totais = useMemo(() => {
    const mapa = new Map<string, { rotulo: string; total: number; unidade: string }>();
    for (const ponto of pontos) {
      const quantidade = Number(String(ponto.quantidade).replace(",", ".")) || 0;
      if (!quantidade) continue;
      const chave = `${ponto.produtoId || ponto.produtoNome || "sem-produto"}|${ponto.unidade}`;
      const atual = mapa.get(chave) ?? {
        rotulo: ponto.produtoNome || "Produto não selecionado",
        total: 0,
        unidade: ponto.unidade,
      };
      atual.total += quantidade;
      mapa.set(chave, atual);
    }
    return [...mapa.values()];
  }, [pontos]);

  function renumerar(lista: PontoAplicacaoFormData[]) {
    return lista.map((ponto, indice) => ({ ...ponto, numero: indice + 1 }));
  }

  function adicionar(posicaoX: number, posicaoY: number) {
    const ponto = criarPontoEvolucao(pontos.length + 1, vista, posicaoX, posicaoY);
    onChange(renumerar([...pontos, ponto]));
    setSelecionadoId(ponto.localId);
  }

  function alterar(localId: string, campos: Partial<PontoAplicacaoFormData>) {
    onChange(
      pontos.map((ponto) =>
        ponto.localId === localId ? { ...ponto, ...campos } : ponto,
      ),
    );
  }

  function duplicarEspelhado(ponto: PontoAplicacaoFormData) {
    const copia: PontoAplicacaoFormData = {
      ...ponto,
      localId: novoIdLocal(),
      numero: pontos.length + 1,
      posicaoX: Math.round((100 - ponto.posicaoX) * 10) / 10,
      regiao: regiaoEspelhada(ponto.regiao),
    };
    onChange(renumerar([...pontos, copia]));
    setSelecionadoId(copia.localId);
  }

  return (
    <section className="fluxo-pontos" aria-label="Pontos de aplicação">
      <div className="fluxo-pontos-cabecalho">
        <div>
          <strong>Pontos de aplicação</strong>
          <div>
            <small>
              Clique no mapa para adicionar um ponto. O total alimenta a
              conferência de baixa do estoque.
            </small>
          </div>
        </div>
        <div className="fluxo-pontos-vistas" role="tablist" aria-label="Vista do mapa">
          {VISTAS.map((opcao) => (
            <button
              key={opcao.valor}
              type="button"
              role="tab"
              aria-selected={vista === opcao.valor}
              className={vista === opcao.valor ? "ativo" : ""}
              onClick={() => setVista(opcao.valor)}
            >
              {opcao.nome}
            </button>
          ))}
        </div>
      </div>

      <div className="fluxo-pontos-corpo">
        <div className="fluxo-pontos-mapa">
          <MapaFacial
            vista={vista}
            pontos={pontosVista.map((ponto) => ({
              localId: ponto.localId,
              numero: ponto.numero,
              vista: ponto.vista,
              posicaoX: ponto.posicaoX,
              posicaoY: ponto.posicaoY,
              regiao: ponto.regiao,
              produto: ponto.produtoNome,
              marca: ponto.marca,
              quantidade: ponto.quantidade,
              unidade: ponto.unidade,
              lote: ponto.lote,
              observacao: ponto.observacao,
              cor: ponto.cor,
            }))}
            pontoSelecionadoId={selecionadoId}
            onAdicionarPonto={adicionar}
            onSelecionarPonto={setSelecionadoId}
            onMoverPonto={(localId, posicaoX, posicaoY) =>
              alterar(localId, { posicaoX, posicaoY })
            }
          />
        </div>

        <div className="fluxo-pontos-lista">
          {pontos.length === 0 ? (
            <p>
              Nenhum ponto ainda. Clique no mapa para marcar o primeiro
              ponto de aplicação.
            </p>
          ) : (
            pontos.map((ponto) => (
              <article
                key={ponto.localId}
                className={`fluxo-ponto-linha${selecionadoId === ponto.localId ? " selecionado" : ""}`}
                onClick={() => {
                  setSelecionadoId(ponto.localId);
                  setVista(ponto.vista);
                }}
              >
                <span
                  className="fluxo-ponto-numero"
                  style={{ background: ponto.cor }}
                >
                  {ponto.numero}
                </span>
                <div className="fluxo-ponto-campos">
                  <label>
                    Região
                    <input
                      value={ponto.regiao}
                      placeholder="Ex.: Glabela, malar direito"
                      onChange={(evento) =>
                        alterar(ponto.localId, { regiao: evento.target.value })
                      }
                    />
                  </label>
                  <label>
                    Produto (estoque)
                    <SeletorProdutoPonto
                      ponto={ponto}
                      onAlterar={(campos) => alterar(ponto.localId, campos)}
                    />
                  </label>
                  <label>
                    Quantidade
                    <input
                      type="number"
                      min="0"
                      step="0.001"
                      value={ponto.quantidade}
                      onChange={(evento) =>
                        alterar(ponto.localId, {
                          quantidade: evento.target.value,
                        })
                      }
                    />
                  </label>
                  <label>
                    Unidade
                    <select
                      value={ponto.unidade}
                      onChange={(evento) =>
                        alterar(ponto.localId, { unidade: evento.target.value })
                      }
                    >
                      {UNIDADES.map((unidade) => (
                        <option key={unidade} value={unidade}>
                          {unidade}
                        </option>
                      ))}
                      {!UNIDADES.includes(ponto.unidade) && ponto.unidade ? (
                        <option value={ponto.unidade}>{ponto.unidade}</option>
                      ) : null}
                    </select>
                  </label>
                </div>
                <div className="fluxo-ponto-acoes">
                  <button
                    type="button"
                    onClick={(evento) => {
                      evento.stopPropagation();
                      duplicarEspelhado(ponto);
                    }}
                  >
                    Duplicar espelhado (D→E)
                  </button>
                  <button
                    type="button"
                    onClick={(evento) => {
                      evento.stopPropagation();
                      onChange(
                        renumerar(
                          pontos.filter((item) => item.localId !== ponto.localId),
                        ),
                      );
                    }}
                  >
                    Remover ponto
                  </button>
                </div>
              </article>
            ))
          )}
        </div>
      </div>

      {totais.length > 0 && (
        <div className="fluxo-pontos-totais" aria-label="Total dos pontos">
          <span>Total dos pontos:</span>
          {totais.map((total) => (
            <span key={`${total.rotulo}-${total.unidade}`}>
              {total.rotulo}:{" "}
              {total.total.toLocaleString("pt-BR", {
                maximumFractionDigits: 3,
              })}{" "}
              {total.unidade}
            </span>
          ))}
        </div>
      )}
    </section>
  );
}

export default MapaPontosEvolucao;
