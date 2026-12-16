import { criarControladorAvisos } from "../../utils/avisos";
import axios from "axios";

import {
  type FormEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import {
  FiChevronLeft,
  FiChevronRight,
  FiFileText,
  FiRefreshCw,
  FiSearch,
} from "react-icons/fi";

import {
  useNavigate,
} from "react-router-dom";

import {
  listarOrcamentosGeral,
} from "../../services/orcamentos";
import NovoOrcamentoModal from "../../components/FluxoModulos/NovoOrcamentoModal";
import AprovacaoOrcamentoModal, {
  type OrcamentoParaAprovar,
} from "../../components/FluxoModulos/AprovacaoOrcamentoModal";
import { formatarDataCalendario } from "../../services/fluxo-modulos";

import type {
  Orcamento,
  PaginacaoOrcamentosGeral,
  StatusOrcamento,
} from "../../types/orcamento";

import "./orcamentos.css";

const nomesStatus: Record<
  StatusOrcamento,
  string
> = {
  RASCUNHO: "Rascunho",
  ENVIADO: "Enviado",
  APROVADO: "Aprovado",
  RECUSADO: "Recusado",
  CANCELADO: "Cancelado",
  CONCLUIDO: "Concluído",
};

const statusDisponiveis: Array<{
  valor: StatusOrcamento;
  nome: string;
}> = [
  {
    valor: "RASCUNHO",
    nome: "Rascunho",
  },
  {
    valor: "ENVIADO",
    nome: "Enviado",
  },
  {
    valor: "APROVADO",
    nome: "Aprovado",
  },
  {
    valor: "RECUSADO",
    nome: "Recusado",
  },
  {
    valor: "CANCELADO",
    nome: "Cancelado",
  },
  {
    valor: "CONCLUIDO",
    nome: "Concluído",
  },
];

const paginacaoInicial: PaginacaoOrcamentosGeral = {
  pagina: 1,
  limite: 20,
  total: 0,
  totalPaginas: 1,
};

function formatarMoeda(
  valor: number,
) {
  return new Intl.NumberFormat(
    "pt-BR",
    {
      style: "currency",
      currency: "BRL",
    },
  ).format(
    Number(valor || 0),
  );
}

function formatarData(
  valor:
    | string
    | null
    | undefined,
) {
  if (!valor) {
    return "—";
  }

  const data =
    new Date(valor);

  if (
    Number.isNaN(
      data.getTime(),
    )
  ) {
    return "—";
  }

  return formatarDataCalendario(valor);
}

function obterMensagemErro(
  error: unknown,
) {
  if (
    axios.isAxiosError(
      error,
    )
  ) {
    return (
      error.response?.data
        ?.erro ||
      "Não foi possível carregar os orçamentos."
    );
  }

  return "Não foi possível carregar os orçamentos.";
}

function Orcamentos() {
  const navigate =
    useNavigate();

  const [
    orcamentos,
    setOrcamentos,
  ] = useState<Orcamento[]>([]);

  const [
    paginacao,
    setPaginacao,
  ] = useState<PaginacaoOrcamentosGeral>(
    paginacaoInicial,
  );

  const [
    carregando,
    setCarregando,
  ] = useState(true);

  const [
    erro,
    setErro,
  ] = useState("");

  const [
    busca,
    setBusca,
  ] = useState("");

  const [
    status,
    setStatus,
  ] = useState<
    StatusOrcamento | ""
  >("");

  const [novoOrcamentoAberto, setNovoOrcamentoAberto] = useState(false);
  const [orcamentoParaAprovar, setOrcamentoParaAprovar] =
    useState<OrcamentoParaAprovar | null>(null);
  const [mensagem, setMensagem] = useState("");
  // Sucesso × erro mutuamente exclusivos (varredura 12).
  const { mostrarSucesso: mostrarMensagem, mostrarErro } =
    criarControladorAvisos(setMensagem, setErro);

  const [
    filtrosAplicados,
    setFiltrosAplicados,
  ] = useState<{
    busca?: string;
    status?: StatusOrcamento;
  }>({});

  const sequenciaCargaRef = useRef(0);
  const carregarOrcamentos =
    useCallback(
      async (
        pagina: number,
      ) => {
        const sequencia = ++sequenciaCargaRef.current;
        try {
          setCarregando(true);
          mostrarErro("");

          const resposta =
            await listarOrcamentosGeral({
              ...filtrosAplicados,
              pagina,
              limite: 20,
            });

          if (sequencia !== sequenciaCargaRef.current) return;
          // Recentes primeiro na tela, mesmo se a API ordenar por
          // data do orçamento: aprovado/criado agora sobe ao topo.
          setOrcamentos(
            [...resposta.itens].sort(
              (a, b) =>
                new Date(b.updatedAt || b.createdAt || b.data).getTime() -
                new Date(a.updatedAt || a.createdAt || a.data).getTime(),
            ),
          );

          setPaginacao(
            resposta.paginacao,
          );
        } catch (error) {
          if (sequencia === sequenciaCargaRef.current) {
            mostrarErro(obterMensagemErro(error));
          }
        } finally {
          if (sequencia === sequenciaCargaRef.current) {
            setCarregando(false);
          }
        }
      },
      [
        filtrosAplicados,
      ],
    );

  useEffect(
    () => {
      void carregarOrcamentos(
        paginacao.pagina,
      );
    },
    [
      carregarOrcamentos,
      paginacao.pagina,
    ],
  );

  function aplicarFiltros(
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    setFiltrosAplicados({
      busca:
        busca.trim() ||
        undefined,

      status:
        status ||
        undefined,
    });

    setPaginacao(
      (
        estadoAtual,
      ) => ({
        ...estadoAtual,
        pagina: 1,
      }),
    );
  }

  function limparFiltros() {
    setBusca("");
    setStatus("");
    setFiltrosAplicados({});

    setPaginacao(
      (
        estadoAtual,
      ) => ({
        ...estadoAtual,
        pagina: 1,
      }),
    );
  }

  function abrirOrcamento(
    orcamento: Orcamento,
  ) {
    navigate(
      `/pacientes/${orcamento.pacienteId}?aba=orcamentos`,
    );
  }

  function irParaPagina(
    pagina: number,
  ) {
    if (
      pagina < 1 ||
      pagina >
        paginacao.totalPaginas
    ) {
      return;
    }

    setPaginacao(
      (
        estadoAtual,
      ) => ({
        ...estadoAtual,
        pagina,
      }),
    );
  }

  const possuiFiltros =
    Boolean(
      filtrosAplicados.busca ||
        filtrosAplicados.status,
    );

  return (
    <main className="orcamentos-page">
      <header className="orcamentos-page-header">
        <div>
          <span className="orcamentos-page-label">
            Gestão da clínica
          </span>

          <h1>
            Orçamentos
          </h1>

          <p>
            Todos os orçamentos da clínica,
            com status, paciente e valor total.
            Selecione um orçamento para abrir
            o prontuário do paciente.
          </p>
          <button
            type="button"
            className="fluxo-botao fluxo-botao--principal"
            onClick={() => setNovoOrcamentoAberto(true)}
          >
            + Novo orçamento
          </button>
        </div>

        <div className="orcamentos-header-badge">
          <FiFileText />

          <div>
            <span>
              Encontrados
            </span>

            <strong>
              {paginacao.total}
            </strong>
          </div>
        </div>
      </header>

      <form
        className="orcamentos-filters"
        onSubmit={aplicarFiltros}
      >
        <label className="orcamentos-filter-search">
          <FiSearch />

          <input
            type="search"
            value={busca}
            onChange={(event) =>
              setBusca(
                event.target.value,
              )
            }
            placeholder="Buscar por nome do paciente"
            aria-label="Buscar por nome do paciente"
          />
        </label>

        <label className="orcamentos-filter-field">
          <span>
            Situação
          </span>

          <select
            value={status}
            onChange={(event) =>
              setStatus(
                event.target.value as
                  | StatusOrcamento
                  | "",
              )
            }
          >
            <option value="">
              Todas as situações
            </option>

            {statusDisponiveis.map(
              (
                opcao,
              ) => (
                <option
                  key={
                    opcao.valor
                  }
                  value={
                    opcao.valor
                  }
                >
                  {opcao.nome}
                </option>
              ),
            )}
          </select>
        </label>

        <button
          type="submit"
          className="orcamentos-filter-apply"
        >
          <FiSearch />

          Filtrar
        </button>

        {possuiFiltros && (
          <button
            type="button"
            className="orcamentos-filter-clear"
            onClick={limparFiltros}
          >
            Limpar filtros
          </button>
        )}
      </form>

      {mensagem && (
        <div className="orcamentos-empty" role="status">
          <strong>{mensagem}</strong>
        </div>
      )}

      {erro && (
        <div
          className="orcamentos-error"
          role="alert"
        >
          <span>
            {erro}
          </span>

          <button
            type="button"
            onClick={() =>
              void carregarOrcamentos(
                paginacao.pagina,
              )
            }
          >
            <FiRefreshCw />

            Tentar novamente
          </button>
        </div>
      )}

      {carregando ? (
        <div className="orcamentos-loading">
          Carregando orçamentos...
        </div>
      ) : orcamentos.length === 0 ? (
        <div className="orcamentos-empty">
          <FiFileText />

          <strong>
            {possuiFiltros
              ? "Nenhum orçamento encontrado com esses filtros."
              : "Ainda não há orçamentos cadastrados."}
          </strong>

          <span>
            {possuiFiltros
              ? "Ajuste a busca ou limpe os filtros para ver outros orçamentos."
              : "Os orçamentos criados no prontuário de cada paciente aparecerão aqui."}
          </span>

          {possuiFiltros && (
            <button
              type="button"
              onClick={limparFiltros}
            >
              Limpar filtros
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="orcamentos-table-wrapper">
            <table className="orcamentos-table">
              <thead>
                <tr>
                  <th>
                    Paciente
                  </th>

                  <th>
                    Orçamento
                  </th>

                  <th>
                    Data
                  </th>

                  <th>
                    Situação
                  </th>

                  <th>
                    Total
                  </th>

                  <th>
                    Validade
                  </th>

                  <th aria-label="Ações" />
                </tr>
              </thead>

              <tbody>
                {orcamentos.map(
                  (
                    orcamento,
                  ) => (
                    <tr
                      key={
                        orcamento.id
                      }
                      onClick={() =>
                        abrirOrcamento(
                          orcamento,
                        )
                      }
                      className="orcamentos-row"
                    >
                      <td>
                        <strong>
                          {orcamento.paciente
                            ?.nome ||
                            "Paciente não identificado"}
                        </strong>

                        {orcamento.paciente
                          ?.telefone && (
                          <small>
                            {
                              orcamento
                                .paciente
                                .telefone
                            }
                          </small>
                        )}
                      </td>

                      <td>
                        {orcamento.titulo ||
                          `Orçamento ${formatarData(
                            orcamento.data,
                          )}`}

                        <small>
                          {`${orcamento.itens.length} ${orcamento.itens.length === 1 ? "item" : "itens"}`}
                        </small>
                      </td>

                      <td>
                        {formatarData(
                          orcamento.data,
                        )}
                      </td>

                      <td>
                        <span
                          className={`orcamentos-status status-${orcamento.status.toLowerCase()}`}
                        >
                          {
                            nomesStatus[
                              orcamento
                                .status
                            ]
                          }
                        </span>
                      </td>

                      <td>
                        <strong>
                          {formatarMoeda(
                            orcamento.total,
                          )}
                        </strong>
                      </td>

                      <td>
                        {formatarData(
                          orcamento.validade,
                        )}
                      </td>

                      <td>
                        {!["APROVADO", "CONCLUIDO", "CANCELADO", "RECUSADO"].includes(
                          orcamento.status,
                        ) &&
                          !["PAGA", "PAGO", "QUITADA", "QUITADO"].includes(
                            String(orcamento.contaReceber?.status || "").toUpperCase(),
                          ) && (
                        <button
                          type="button"
                          className="orcamentos-open-button"
                          onClick={(event) => {
                            event.stopPropagation();
                            setOrcamentoParaAprovar({
                              id: orcamento.id,
                              titulo: orcamento.titulo,
                              total: orcamento.total,
                              parcelas: orcamento.parcelas,
                              formaPagamento: orcamento.formaPagamento,
                              primeiroVencimento:
                                orcamento.primeiroVencimento,
                              origem: orcamento.origem,
                              pacienteId: orcamento.pacienteId,
                              pacienteNome: orcamento.paciente?.nome,
                              contaReceber: orcamento.contaReceber,
                            });
                          }}
                        >
                          {orcamento.contaReceber
                            ? "Sincronizar conta"
                            : "Aprovar e gerar conta"}
                        </button>
                        )}{" "}
                        <button
                          type="button"
                          className="orcamentos-open-button"
                          onClick={(event) => {
                            event.stopPropagation();
                            abrirOrcamento(
                              orcamento,
                            );
                          }}
                        >
                          Abrir
                        </button>
                        {orcamento.origem ===
                          "PLANO_ODONTOLOGICO_LEGADO" && (
                          <small>Plano anterior</small>
                        )}
                        {orcamento.profissionalNome && (
                          <small>{orcamento.profissionalNome}</small>
                        )}
                        {orcamento.areaSistema && (
                          <small>
                            {orcamento.areaSistema === "ODONTOLOGIA"
                              ? "Odontologia"
                              : orcamento.areaSistema === "HARMONIZACAO"
                                ? "Harmonização"
                                : "Ambas as áreas"}
                          </small>
                        )}
                        {orcamento.contaReceber && (
                          <small>Cobrança única vinculada a este orçamento</small>
                        )}
                      </td>
                    </tr>
                  ),
                )}
              </tbody>
            </table>
          </div>

          <div className="orcamentos-pagination">
            <button
              type="button"
              onClick={() =>
                irParaPagina(
                  paginacao.pagina - 1,
                )
              }
              disabled={
                paginacao.pagina <= 1
              }
            >
              <FiChevronLeft />

              Anterior
            </button>

            <span>
              {`Página ${paginacao.pagina} de ${paginacao.totalPaginas}`}
            </span>

            <button
              type="button"
              onClick={() =>
                irParaPagina(
                  paginacao.pagina + 1,
                )
              }
              disabled={
                paginacao.pagina >=
                paginacao.totalPaginas
              }
            >
              Próxima

              <FiChevronRight />
            </button>
          </div>
        </>
      )}
      <NovoOrcamentoModal
        aberto={novoOrcamentoAberto}
        onFechar={() => setNovoOrcamentoAberto(false)}
        onCriado={(orcamento) => {
          setOrcamentos((atuais) => [
            orcamento as Orcamento,
            ...atuais.filter((item) => item.id !== orcamento.id),
          ]);
          mostrarMensagem("Orçamento criado com sucesso.");
          void carregarOrcamentos(1);
          setOrcamentoParaAprovar({
            id: orcamento.id,
            titulo: orcamento.titulo,
            total: orcamento.total,
            parcelas: orcamento.parcelas,
            formaPagamento: orcamento.formaPagamento,
            primeiroVencimento: orcamento.primeiroVencimento,
            origem: orcamento.origem,
            pacienteId: orcamento.pacienteId,
            pacienteNome: orcamento.paciente?.nome,
            contaReceber: orcamento.contaReceber,
          });
        }}
      />
      <AprovacaoOrcamentoModal
        orcamento={orcamentoParaAprovar}
        onFechar={() => setOrcamentoParaAprovar(null)}
        onAprovado={(resultado) => {
          // Atualiza a linha na hora (não fica "Rascunho" esperando a
          // recarga) e depois reconcilia com a API. Total aprovado
          // (cortesia 0 inclusive) substitui o exibido na hora.
          if (orcamentoParaAprovar) {
            setOrcamentos((atuais) =>
              atuais.map((item) =>
                item.id === orcamentoParaAprovar.id
                  ? {
                      ...item,
                      status: "APROVADO" as StatusOrcamento,
                      total:
                        typeof resultado.total === "number"
                          ? resultado.total
                          : item.total,
                      updatedAt: new Date().toISOString(),
                    }
                  : item,
              ),
            );
          }
          mostrarMensagem(
            resultado.contaReceberGerada
              ? "Orçamento aprovado e conta sincronizada."
              : "Orçamento aprovado como cortesia (valor zero): nenhuma conta a receber foi gerada.",
          );
          void carregarOrcamentos(paginacao.pagina);
        }}
      />
    </main>
  );
}

export default Orcamentos;
