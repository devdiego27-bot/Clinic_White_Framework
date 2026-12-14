import Fornecedores from "./Fornecedores";
import { formatarDataPura } from "../../utils/busca-e-datas";
import { rotuloOpcaoArea } from "../../utils/area-sistema";
import {
  ehCodigoInterno,
  limparCodigosInternos,
  rotuloPedidoCompra,
} from "../../utils/texto-legivel";
import {
  Fragment,
  useCallback,
  useRef,
  useEffect,
  useMemo,
  useState,
} from "react";

import type {
  FormEvent,
  KeyboardEvent,
} from "react";

import {
  FiAlertCircle,
  FiCalendar,
  FiCheckCircle,
  FiChevronDown,
  FiChevronLeft,
  FiChevronRight,
  FiChevronUp,
  FiClock,
  FiCreditCard,
  FiDollarSign,
  FiFileText,
  FiFilter,
  FiLayers,
  FiLoader,
  FiPackage,
  FiPlus,
  FiRefreshCw,
  FiRotateCcw,
  FiPieChart,
  FiSearch,
  FiTrendingUp,
  FiTruck,
  FiX,
} from "react-icons/fi";

import Swal from "sweetalert2";

import {
  estornarPagamentoPagar,
  listarCategoriasDespesa,
  listarContasPagar,
  listarFornecedoresAtivos,
} from "../../services/gestao-financeira";

import {
  nomeClinicaExibicao,
} from "../../services/tenant-contexto";

import {
  useAuth,
} from "../../contexts/AuthContext";

import type {
  CategoriaFinanceira,
  ContaPagar,
  FiltrosContasPagar,
  FornecedorFinanceiro,
  PagamentoPagar,
  ParcelaPagar,
  ResumoContasPagar,
  StatusContaPagar,
} from "../../types/gestao-financeira";

import CategoriasFinanceiras from "./CategoriasFinanceiras";
import EditarContaPagarModal from "./EditarContaPagarModal";
import NovaContaPagarModal from "./NovaContaPagarModal";
import RegistrarPagamentoModal from "./RegistrarPagamentoModal";
import FluxoCaixa from "./FluxoCaixa";
import DreGerencial from "./DreGerencial";
import ContasReceberGestao from "../../components/FluxoModulos/ContasReceberGestao";
import type { RespostaContasReceberGestao } from "../../services/fluxo-modulos";
import { useSearchParams } from "react-router-dom";

import "./gestao-financeira.css";
import "./contas-pagar.css";
import "./pagamentos.css";

type AbaFinanceira =
  | "CONTAS_RECEBER"
  | "CONTAS_PAGAR"
  | "CATEGORIAS"
  | "FORNECEDORES"
  | "FLUXO_CAIXA"
  | "DRE";

interface FiltrosFormulario {
  busca: string;
  status: string;
  categoriaId: string;
  fornecedorId: string;
  vencimentoInicio: string;
  vencimentoFim: string;
}

interface PagamentoSelecionado {
  conta: ContaPagar;
  parcela: ParcelaPagar;
}

const filtrosIniciais: FiltrosFormulario = {
  busca: "",
  status: "",
  categoriaId: "",
  fornecedorId: "",
  vencimentoInicio: "",
  vencimentoFim: "",
};

const resumoInicial: ResumoContasPagar = {
  quantidade: 0,
  valorTotal: 0,
  valorPago: 0,
  saldoAberto: 0,
  valorAtrasado: 0,

  porStatus: {
    pendentes: 0,
    parciais: 0,
    pagas: 0,
    atrasadas: 0,
    canceladas: 0,
  },
};

const nomesStatus: Record<
  StatusContaPagar,
  string
> = {
  PENDENTE: "Pendente",
  PARCIAL: "Pagamento parcial",
  PAGA: "Paga",
  ATRASADA: "Em atraso",
  CANCELADA: "Cancelada",
};

const nomesPeriodicidade: Record<
  ContaPagar["periodicidade"],
  string
> = {
  NAO_RECORRENTE: "Não recorrente",
  SEMANAL: "Semanal",
  QUINZENAL: "Quinzenal",
  MENSAL: "Mensal",
  BIMESTRAL: "Bimestral",
  TRIMESTRAL: "Trimestral",
  SEMESTRAL: "Semestral",
  ANUAL: "Anual",
};

const nomesFormaPagamento: Record<
  PagamentoPagar["formaPagamento"],
  string
> = {
  DINHEIRO: "Dinheiro",
  PIX: "PIX",
  CARTAO_CREDITO: "Cartão de crédito",
  CARTAO_DEBITO: "Cartão de débito",
  BOLETO: "Boleto",
  TRANSFERENCIA: "Transferência",
  CHEQUE: "Cheque",
  MISTO: "Misto",
  OUTRO: "Outro",
};

const abas = [
  {
    id: "CONTAS_RECEBER" as const,
    titulo: "Contas a receber",
    descricao: "Recebimentos de pacientes e baixas",
    icone: <FiDollarSign />,
  },
  {
    id: "CONTAS_PAGAR" as const,
    titulo: "Contas a pagar",
    descricao: "Despesas, vencimentos e pagamentos",
    icone: <FiCreditCard />,
  },
  {
    id: "CATEGORIAS" as const,
    titulo: "Categorias",
    descricao: "Classificação das movimentações",
    icone: <FiLayers />,
  },
  {
    id: "FORNECEDORES" as const,
    titulo: "Fornecedores",
    descricao: "Empresas e prestadores de serviço",
    icone: <FiTruck />,
  },
  {
    id: "FLUXO_CAIXA" as const,
    titulo: "Fluxo de caixa",
    descricao: "Entradas, saídas e saldo do período",
    icone: <FiTrendingUp />,
  },
  {
    id: "DRE" as const,
    titulo: "DRE gerencial",
    descricao: "Receitas, despesas e resultado",
    icone: <FiPieChart />,
  },
];

function formatarMoeda(
  valor:
    | number
    | string
    | null
    | undefined,
) {
  const numero =
    Number(valor || 0);

  return new Intl.NumberFormat(
    "pt-BR",
    {
      style: "currency",
      currency: "BRL",
    },
  ).format(
    Number.isFinite(numero)
      ? numero
      : 0,
  );
}

function formatarData(
  valor: string | null | undefined,
) {
  if (!valor) return "—";
  const texto = formatarDataPura(valor);
  return texto === "Não informado" ? "—" : texto;
}

function obterMensagemErro(
  error: unknown,
) {
  const erroApi =
    error as {
      response?: {
        data?: {
          erro?: string;
        };
      };

      message?: string;
    };

  return (
    erroApi.response?.data?.erro ||
    erroApi.message ||
    "Não foi possível concluir a operação financeira."
  );
}

function calcularValorPago(
  conta: ContaPagar,
) {
  return conta.pagamentos
    .filter(
      (pagamento) =>
        !pagamento.estornado,
    )
    .reduce(
      (total, pagamento) =>
        total +
        Number(
          pagamento.valor || 0,
        ),
      0,
    );
}

function calcularSaldoParcela(
  parcela: ParcelaPagar,
) {
  return Math.max(
    Number(parcela.valor) -
      Number(parcela.valorPago),
    0,
  );
}

function obterProximaParcela(
  conta: ContaPagar,
) {
  return [...conta.parcelas]
    .sort(
      (parcelaA, parcelaB) =>
        parcelaA.numero -
        parcelaB.numero,
    )
    .find(
      (parcela) =>
        parcela.status !== "PAGA" &&
        parcela.status !== "CANCELADA",
    );
}

function ConteudoFornecedores({
  aoAlterar,
}: {
  aoAlterar?: () => void;
}) {
  return (
    <Fornecedores aoAlterar={aoAlterar} />
  );
}

function GestaoFinanceira() {
  const {
    contextoTenant,
  } =
    useAuth();

  const [parametrosBuscaFinanceiro] = useSearchParams();

  const [
    abaAtiva,
    setAbaAtiva,
  ] =
    useState<AbaFinanceira>(
      parametrosBuscaFinanceiro.get("aba") === "receber"
        ? "CONTAS_RECEBER"
        : "CONTAS_PAGAR",
    );

  const [
    contas,
    setContas,
  ] =
    useState<ContaPagar[]>([]);

  const [
    categorias,
    setCategorias,
  ] =
    useState<CategoriaFinanceira[]>([]);

  const [
    fornecedores,
    setFornecedores,
  ] =
    useState<FornecedorFinanceiro[]>([]);

  const [
    resumo,
    setResumo,
  ] =
    useState<ResumoContasPagar>(
      resumoInicial,
    );

  const [
    resumoReceber,
    setResumoReceber,
  ] =
    useState<RespostaContasReceberGestao["resumo"] | null>(null);

  const [
    pagina,
    setPagina,
  ] =
    useState(1);

  const [
    totalPaginas,
    setTotalPaginas,
  ] =
    useState(1);

  const [
    carregando,
    setCarregando,
  ] =
    useState(true);

  const [
    erro,
    setErro,
  ] =
    useState<string | null>(null);

  const [
    filtrosFormulario,
    setFiltrosFormulario,
  ] =
    useState<FiltrosFormulario>(
      filtrosIniciais,
    );

  const [
    filtrosAplicados,
    setFiltrosAplicados,
  ] =
    useState<
      Omit<
        FiltrosContasPagar,
        "pagina" | "limite"
      >
    >({});

  const [
    contaExpandidaId,
    setContaExpandidaId,
  ] =
    useState<string | null>(null);

  const [
    modalNovaContaAberto,
    setModalNovaContaAberto,
  ] =
    useState(false);

  const [
    contaEmEdicao,
    setContaEmEdicao,
  ] =
    useState<ContaPagar | null>(null);

  const [
    pagamentoSelecionado,
    setPagamentoSelecionado,
  ] =
    useState<PagamentoSelecionado | null>(
      null,
    );

  const [
    estornandoPagamentoId,
    setEstornandoPagamentoId,
  ] =
    useState<string | null>(null);

  const limite = 15;

  const carregarCadastrosAuxiliares =
    useCallback(
      async () => {
        try {
          const [
            categoriasResposta,
            fornecedoresResposta,
          ] =
            await Promise.all([
              listarCategoriasDespesa(),
              listarFornecedoresAtivos(),
            ]);

          setCategorias([...new Map(categoriasResposta.map((c) => [c.id, c])).values()]);
          setFornecedores([...new Map(fornecedoresResposta.map((f) => [f.id, f])).values()]);
        } catch (error) {
          setErro(
            obterMensagemErro(error),
          );
        }
      },
      [],
    );

  const sequenciaContasRef = useRef(0);
  const carregarContas =
    useCallback(
      async () => {
        const sequencia = ++sequenciaContasRef.current;
        try {
          setCarregando(true);
          setErro(null);

          const resposta =
            await listarContasPagar({
              ...filtrosAplicados,
              pagina,
              limite,
            });

          if (sequencia !== sequenciaContasRef.current) return;
          // Ordem da API (vencimento/status definidos no servidor);
          // reordenar a página por updatedAt embaralhava a lista.
          setContas(resposta.contas);

          setResumo(
            resposta.resumo,
          );

          setTotalPaginas(
            resposta.paginacao.totalPaginas,
          );
        } catch (error) {
          if (sequencia === sequenciaContasRef.current) setErro(obterMensagemErro(error));
        } finally {
          if (sequencia === sequenciaContasRef.current) setCarregando(false);
        }
      },
      [filtrosAplicados, pagina],
    );

  useEffect(
    () => {
      void carregarCadastrosAuxiliares();
    },
    [
      carregarCadastrosAuxiliares,
    ],
  );

  // Fornecedor/categoria criados em outra aba aparecem nos selects da
  // conta a pagar sem recarregar a página.
  useEffect(
    () => {
      if (abaAtiva === "CONTAS_PAGAR") {
        void carregarCadastrosAuxiliares();
      }
    },
    [
      abaAtiva,
      carregarCadastrosAuxiliares,
    ],
  );

  useEffect(
    () => {
      void carregarContas();
    },
    [
      carregarContas,
    ],
  );

  const possuiFiltros =
    useMemo(
      () =>
        Object.values(
          filtrosAplicados,
        ).some(
          (valor) =>
            Boolean(valor),
        ),
      [
        filtrosAplicados,
      ],
    );

  function atualizarCampoFiltro(
    campo: keyof FiltrosFormulario,
    valor: string,
  ) {
    setFiltrosFormulario(
      (estadoAtual) => ({
        ...estadoAtual,
        [campo]: valor,
      }),
    );
  }

  function aplicarFiltros(
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    setPagina(1);
    setContaExpandidaId(null);

    setFiltrosAplicados({
      busca:
        filtrosFormulario.busca.trim() ||
        undefined,

      status:
        filtrosFormulario.status
          ? filtrosFormulario.status as StatusContaPagar
          : undefined,

      categoriaId:
        filtrosFormulario.categoriaId ||
        undefined,

      fornecedorId:
        filtrosFormulario.fornecedorId ||
        undefined,

      vencimentoInicio:
        filtrosFormulario.vencimentoInicio ||
        undefined,

      vencimentoFim:
        filtrosFormulario.vencimentoFim ||
        undefined,
    });
  }

  function limparFiltros() {
    setFiltrosFormulario(
      filtrosIniciais,
    );

    setFiltrosAplicados({});
    setContaExpandidaId(null);
    setPagina(1);
  }

  function alternarContaExpandida(
    contaId: string,
  ) {
    setContaExpandidaId(
      (idAtual) =>
        idAtual === contaId
          ? null
          : contaId,
    );
  }

  function atualizarContaLocal(
    contaAtualizada: ContaPagar,
  ) {
    setContas(
      (contasAtuais) =>
        contasAtuais.map(
          (conta) =>
            conta.id === contaAtualizada.id
              ? contaAtualizada
              : conta,
        ),
    );
  }

  async function abrirEdicaoConta(
    conta: ContaPagar,
  ) {
    if (
      conta.status === "CANCELADA"
    ) {
      await Swal.fire({
        icon: "warning",
        title: "Conta cancelada",
        text: "Uma conta cancelada não pode ser editada.",
        confirmButtonColor: "#946d32",
      });

      return;
    }

    setContaEmEdicao(conta);
  }

  function tratarTeclaEdicao(
    event: KeyboardEvent<HTMLTableRowElement>,
    conta: ContaPagar,
  ) {
    if (
      event.key !== "Enter" &&
      event.key !== " "
    ) {
      return;
    }

    event.preventDefault();

    void abrirEdicaoConta(conta);
  }

  async function atualizarDepoisDeCriarConta() {
    setContaExpandidaId(null);

    if (pagina === 1) {
      await carregarContas();
      return;
    }

    setPagina(1);
  }

  async function atualizarDepoisDaEdicao(
    contaAtualizada: ContaPagar,
  ) {
    atualizarContaLocal(
      contaAtualizada,
    );

    setContaEmEdicao(null);

    await carregarContas();
  }

  async function atualizarDepoisDoPagamento(
    contaAtualizada: ContaPagar,
  ) {
    atualizarContaLocal(
      contaAtualizada,
    );

    setContaExpandidaId(
      contaAtualizada.id,
    );

    await carregarContas();
  }

  function abrirPagamento(
    conta: ContaPagar,
    parcela: ParcelaPagar,
  ) {
    setPagamentoSelecionado({
      conta,
      parcela,
    });
  }

  async function solicitarEstorno(
    pagamento: PagamentoPagar,
  ) {
    const resultado =
      await Swal.fire<string>({
        icon: "warning",
        title: "Estornar pagamento?",

        text:
          `O pagamento de ${formatarMoeda(
            pagamento.valor,
          )} voltará para o saldo da parcela.`,

        input: "textarea",
        inputLabel: "Motivo do estorno",

        inputPlaceholder:
          "Descreva por que o pagamento está sendo estornado...",

        inputAttributes: {
          maxlength: "500",
        },

        showCancelButton: true,
        confirmButtonText: "Confirmar estorno",
        cancelButtonText: "Cancelar",
        confirmButtonColor: "#a13e3e",
        cancelButtonColor: "#777067",
        reverseButtons: true,

        inputValidator: (
          valor,
        ) => {
          if (
            !valor ||
            valor.trim().length < 3
          ) {
            return "Informe o motivo do estorno.";
          }

          return null;
        },
      });

    const motivoEstorno =
      resultado.value?.trim();

    if (
      !resultado.isConfirmed ||
      !motivoEstorno
    ) {
      return;
    }

    try {
      setEstornandoPagamentoId(
        pagamento.id,
      );

      const resposta =
        await estornarPagamentoPagar(
          pagamento.id,
          {
            motivoEstorno,
          },
        );

      atualizarContaLocal(
        resposta.conta,
      );

      setContaExpandidaId(
        resposta.conta.id,
      );

      await carregarContas();

      await Swal.fire({
        icon: "success",
        title: "Pagamento estornado",
        text: resposta.mensagem,
        confirmButtonColor: "#946d32",
      });
    } catch (error) {
      await Swal.fire({
        icon: "error",
        title: "Não foi possível estornar",
        text: obterMensagemErro(error),
        confirmButtonColor: "#946d32",
      });
    } finally {
      setEstornandoPagamentoId(null);
    }
  }

  function renderizarHistoricoPagamentos(
    parcela: ParcelaPagar,
  ) {
    if (
      parcela.pagamentos.length === 0
    ) {
      return null;
    }

    const pagamentosOrdenados =
      [...parcela.pagamentos].sort(
        (pagamentoA, pagamentoB) =>
          new Date(
            pagamentoB.dataPagamento,
          ).getTime() -
          new Date(
            pagamentoA.dataPagamento,
          ).getTime(),
      );

    return (
      <div className="accounts-payment-history">
        <div className="accounts-payment-history-header">
          <FiDollarSign />

          Histórico de pagamentos
        </div>

        <div className="accounts-payment-history-list">
          {pagamentosOrdenados.map(
            (pagamento) => (
              <article
                key={pagamento.id}
                className={
                  pagamento.estornado
                    ? "accounts-payment-item is-reversed"
                    : "accounts-payment-item"
                }
              >
                <div>
                  <span>
                    Data
                  </span>

                  <strong>
                    {formatarData(
                      pagamento.dataPagamento,
                    )}
                  </strong>
                </div>

                <div>
                  <span>
                    Forma
                  </span>

                  <strong>
                    {
                      nomesFormaPagamento[
                        pagamento.formaPagamento
                      ]
                    }
                  </strong>
                </div>

                <div>
                  <span>
                    Valor
                  </span>

                  <strong
                    className={
                      pagamento.estornado
                        ? ""
                        : "accounts-payment-value-active"
                    }
                  >
                    {formatarMoeda(
                      pagamento.valor,
                    )}
                  </strong>
                </div>

                <div>
                  <span>
                    Situação
                  </span>

                  <strong
                    className={
                      pagamento.estornado
                        ? "accounts-payment-status reversed"
                        : "accounts-payment-status"
                    }
                  >
                    {pagamento.estornado
                      ? "Estornado"
                      : "Confirmado"}
                  </strong>

                  {pagamento.numeroDocumento && !ehCodigoInterno(pagamento.numeroDocumento) && (
                    <small>
                      Documento:{" "}
                      {pagamento.numeroDocumento}
                    </small>
                  )}

                  {pagamento.comprovanteUrl && (
                    <a
                      href={
                        pagamento.comprovanteUrl
                      }
                      target="_blank"
                      rel="noreferrer"
                      className="accounts-payment-link"
                    >
                      Abrir comprovante
                    </a>
                  )}
                </div>

                <div>
                  {!pagamento.estornado && (
                    <button
                      type="button"
                      className="accounts-reverse-payment-button"
                      onClick={() =>
                        void solicitarEstorno(
                          pagamento,
                        )
                      }
                      disabled={
                        estornandoPagamentoId ===
                        pagamento.id
                      }
                    >
                      {estornandoPagamentoId ===
                      pagamento.id ? (
                        <FiLoader className="is-spinning" />
                      ) : (
                        <FiRotateCcw />
                      )}

                      Estornar
                    </button>
                  )}
                </div>

                {pagamento.estornado &&
                  pagamento.motivoEstorno && (
                    <div className="accounts-payment-reason">
                      <strong>
                        Motivo do estorno:
                      </strong>{" "}
                      {pagamento.motivoEstorno}
                    </div>
                  )}
              </article>
            ),
          )}
        </div>
      </div>
    );
  }

  function renderizarContasPagar() {
    return (
      <section className="financial-content-card accounts-card">
        <header className="financial-content-header">
          <div>
            <span className="financial-eyebrow">
              Controle de despesas
            </span>

            <h2>
              Contas a pagar
            </h2>

            <p>
              Consulte despesas, vencimentos,
              parcelas e pagamentos da clínica.
            </p>
          </div>

          <div className="accounts-header-actions">
            <button
              type="button"
              className="accounts-refresh-button"
              onClick={() =>
                void carregarContas()
              }
              disabled={
                carregando
              }
            >
              <FiRefreshCw
                className={
                  carregando
                    ? "is-spinning"
                    : ""
                }
              />

              Atualizar
            </button>

            <button
              type="button"
              className="financial-primary-button"
              onClick={() =>
                setModalNovaContaAberto(true)
              }
            >
              <FiPlus />

              Nova conta
            </button>
          </div>
        </header>

        <form
          className="accounts-filters"
          onSubmit={
            aplicarFiltros
          }
        >
          <div className="accounts-filter-search">
            <FiSearch />

            <input
              type="text"
              value={
                filtrosFormulario.busca
              }
              onChange={(
                event,
              ) =>
                atualizarCampoFiltro(
                  "busca",
                  event.target.value,
                )
              }
              placeholder="Descrição, documento, categoria ou fornecedor"
            />
          </div>

          <label className="accounts-filter-field">
            <span>
              Status
            </span>

            <select
              value={
                filtrosFormulario.status
              }
              onChange={(
                event,
              ) =>
                atualizarCampoFiltro(
                  "status",
                  event.target.value,
                )
              }
            >
              <option value="">Todas as situações</option>
              <option value="PENDENTE">
                Pendente
              </option>

              <option value="PARCIAL">
                Parcial
              </option>

              <option value="PAGA">
                Paga
              </option>

              <option value="ATRASADA">
                Em atraso
              </option>

              <option value="CANCELADA">
                Cancelada
              </option>
            </select>
          </label>

          <label className="accounts-filter-field">
            <span>
              Categoria
            </span>

            <select
              value={
                filtrosFormulario.categoriaId
              }
              onChange={(
                event,
              ) =>
                atualizarCampoFiltro(
                  "categoriaId",
                  event.target.value,
                )
              }
            >
              <option value="">Todas as categorias</option>
              {categorias.map(
                (categoria) => (
                  <option
                    key={categoria.id}
                    value={categoria.id}
                  >
                    {rotuloOpcaoArea(categoria.nome, categoria.areaSistema)}
                  </option>
                ),
              )}
            </select>
          </label>

          <label className="accounts-filter-field">
            <span>
              Fornecedor
            </span>

            <select
              value={
                filtrosFormulario.fornecedorId
              }
              onChange={(
                event,
              ) =>
                atualizarCampoFiltro(
                  "fornecedorId",
                  event.target.value,
                )
              }
            >
              <option value="">Todos os fornecedores</option>
              {fornecedores.map(
                (fornecedor) => (
                  <option
                    key={fornecedor.id}
                    value={fornecedor.id}
                  >
                    {rotuloOpcaoArea(fornecedor.nomeFantasia, fornecedor.areaSistema)}
                  </option>
                ),
              )}
            </select>
          </label>

          <label className="accounts-filter-field">
            <span>
              Vencimento inicial
            </span>

            <input
              type="date"
              value={
                filtrosFormulario.vencimentoInicio
              }
              onChange={(
                event,
              ) =>
                atualizarCampoFiltro(
                  "vencimentoInicio",
                  event.target.value,
                )
              }
            />
          </label>

          <label className="accounts-filter-field">
            <span>
              Vencimento final
            </span>

            <input
              type="date"
              value={
                filtrosFormulario.vencimentoFim
              }
              onChange={(
                event,
              ) =>
                atualizarCampoFiltro(
                  "vencimentoFim",
                  event.target.value,
                )
              }
            />
          </label>

          <div className="accounts-filter-actions">
            <button
              type="submit"
              className="accounts-filter-button"
            >
              <FiFilter />

              Filtrar
            </button>

            <button
              type="button"
              className="accounts-clear-button"
              onClick={
                limparFiltros
              }
              disabled={
                !possuiFiltros &&
                Object.values(
                  filtrosFormulario,
                ).every(
                  (valor) => !valor,
                )
              }
            >
              <FiX />

              Limpar
            </button>
          </div>
        </form>

        {erro && (
          <div className="accounts-error">
            <FiAlertCircle />

            <span>
              {erro}
            </span>

            <button
              type="button"
              onClick={() =>
                void carregarContas()
              }
            >
              Tentar novamente
            </button>
          </div>
        )}

        {carregando &&
        contas.length === 0 ? (
          <div className="accounts-loading">
            <FiLoader />

            <span>
              Carregando contas a pagar...
            </span>
          </div>
        ) : contas.length === 0 ? (
          <div className="financial-empty-state">
            <div className="financial-empty-icon">
              <FiFileText />
            </div>

            <strong>
              Nenhuma conta encontrada
            </strong>

            <p>
              Não existem contas correspondentes
              aos filtros selecionados.
            </p>
          </div>
        ) : (
          <>
            <div className="accounts-table-wrapper">
              <table className="accounts-table">
                <thead>
                  <tr>
                    <th>
                      Conta
                    </th>

                    <th>
                      Categoria e fornecedor
                    </th>

                    <th>
                      Competência
                    </th>

                    <th>
                      Próximo vencimento
                    </th>

                    <th>
                      Parcelas
                    </th>

                    <th>
                      Valor total
                    </th>

                    <th>
                      Saldo
                    </th>

                    <th>
                      Situação
                    </th>
                  </tr>
                </thead>

                <tbody>
                  {contas.map(
                    (conta) => {
                      const valorPago =
                        calcularValorPago(
                          conta,
                        );

                      const saldo =
                        Math.max(
                          conta.valorTotal -
                            valorPago,
                          0,
                        );

                      const proximaParcela =
                        obterProximaParcela(
                          conta,
                        );

                      const expandida =
                        contaExpandidaId ===
                        conta.id;

                      return (
                        <Fragment
                          key={conta.id}
                        >
                          <tr
                            className={
                              expandida
                                ? "accounts-row is-expanded is-clickable"
                                : "accounts-row is-clickable"
                            }
                            role="button"
                            tabIndex={0}
                            title={conta.origem === "COMPRA" ? "Conta gerada automaticamente por compra" : "Clique para editar esta conta"}
                            onClick={() =>
                              conta.origem !== "COMPRA" && void abrirEdicaoConta(conta)
                            }
                            onKeyDown={(
                              event,
                            ) =>
                              conta.origem !== "COMPRA" && tratarTeclaEdicao(
                                event,
                                conta,
                              )
                            }
                          >
                            <td>
                              <div className="accounts-description-cell">
                                <strong>
                                  {limparCodigosInternos(conta.descricao)}
                                </strong>

                                <span>
                                  {
                                    nomesPeriodicidade[
                                      conta.periodicidade
                                    ]
                                  }
                                </span>

                                {conta.pedidoCompra && (
                                  <a href="/compras/pedidos" onClick={(event) => event.stopPropagation()}>
                                    {rotuloPedidoCompra(conta.pedidoCompra.numero)}
                                  </a>
                                )}

                                {conta.numeroDocumento && !ehCodigoInterno(conta.numeroDocumento) && (
                                  <small>
                                    Documento:{" "}
                                    {conta.numeroDocumento}
                                  </small>
                                )}
                              </div>
                            </td>

                            <td>
                              <div className="accounts-related-cell">
                                <strong>
                                  {conta.categoria?.nome ||
                                    "Sem categoria"}
                                </strong>

                                <span>
                                  {conta.fornecedor?.nomeFantasia ||
                                    "Sem fornecedor"}
                                </span>
                              </div>
                            </td>

                            <td>
                              <span className="accounts-date">
                                {formatarData(
                                  conta.dataCompetencia,
                                )}
                              </span>
                            </td>

                            <td>
                              {proximaParcela ? (
                                <div className="accounts-due-date">
                                  <FiCalendar />

                                  <div>
                                    <strong>
                                      {formatarData(
                                        proximaParcela.vencimento,
                                      )}
                                    </strong>

                                    <span>
                                      Parcela{" "}
                                      {proximaParcela.numero}
                                    </span>
                                  </div>
                                </div>
                              ) : (
                                <span className="accounts-no-value">
                                  —
                                </span>
                              )}
                            </td>

                            <td>
                              <span className="accounts-installments">
                                {conta.numeroParcelas}{" "}
                                {conta.numeroParcelas === 1
                                  ? "parcela"
                                  : "parcelas"}
                              </span>
                            </td>

                            <td>
                              <strong className="accounts-money">
                                {formatarMoeda(
                                  conta.valorTotal,
                                )}
                              </strong>

                              <span className="accounts-paid-value">
                                Pago:{" "}
                                {formatarMoeda(
                                  valorPago,
                                )}
                              </span>
                            </td>

                            <td>
                              <strong className="accounts-balance">
                                {formatarMoeda(
                                  saldo,
                                )}
                              </strong>
                            </td>

                            <td>
                              <div className="accounts-status-cell">
                                <span
                                  className={`accounts-status ${conta.status.toLowerCase()}`}
                                >
                                  {
                                    nomesStatus[
                                      conta.status
                                    ]
                                  }
                                </span>

                                <button
                                  type="button"
                                  className="accounts-expand-button"
                                  onClick={(
                                    event,
                                  ) => {
                                    event.stopPropagation();

                                    alternarContaExpandida(
                                      conta.id,
                                    );
                                  }}
                                >
                                  {expandida ? (
                                    <>
                                      <FiChevronUp />
                                      Ocultar
                                    </>
                                  ) : (
                                    <>
                                      <FiChevronDown />
                                      Parcelas
                                    </>
                                  )}
                                </button>
                              </div>
                            </td>
                          </tr>

                          {expandida && (
                            <tr className="accounts-detail-row">
                              <td colSpan={8}>
                                <div className="accounts-detail-content">
                                  <header>
                                    <div>
                                      <FiCreditCard />

                                      <div>
                                        <strong>
                                          Detalhamento das parcelas
                                        </strong>

                                        <span>
                                          {conta.descricao}
                                        </span>
                                      </div>
                                    </div>

                                    <div className="accounts-detail-summary">
                                      <span>
                                        Total pago
                                      </span>

                                      <strong>
                                        {formatarMoeda(
                                          valorPago,
                                        )}
                                      </strong>
                                    </div>
                                  </header>

                                  <div className="accounts-installment-list">
                                    {[...conta.parcelas]
                                      .sort(
                                        (parcelaA, parcelaB) =>
                                          parcelaA.numero -
                                          parcelaB.numero,
                                      )
                                      .map(
                                        (parcela) => {
                                          const saldoParcela =
                                            calcularSaldoParcela(
                                              parcela,
                                            );

                                          const podePagar =
                                            saldoParcela > 0 &&
                                            parcela.status !== "CANCELADA" &&
                                            conta.status !== "CANCELADA";

                                          return (
                                            <div
                                              key={parcela.id}
                                              className="accounts-installment-block"
                                            >
                                              <article className="accounts-installment-card">
                                                <div className="accounts-installment-number">
                                                  <span>
                                                    Parcela
                                                  </span>

                                                  <strong>
                                                    {parcela.numero}
                                                  </strong>
                                                </div>

                                                <div>
                                                  <span>
                                                    Vencimento
                                                  </span>

                                                  <strong>
                                                    {formatarData(
                                                      parcela.vencimento,
                                                    )}
                                                  </strong>
                                                </div>

                                                <div>
                                                  <span>
                                                    Valor
                                                  </span>

                                                  <strong>
                                                    {formatarMoeda(
                                                      parcela.valor,
                                                    )}
                                                  </strong>
                                                </div>

                                                <div>
                                                  <span>
                                                    Pago
                                                  </span>

                                                  <strong>
                                                    {formatarMoeda(
                                                      parcela.valorPago,
                                                    )}
                                                  </strong>
                                                </div>

                                                <div>
                                                  <span>
                                                    Saldo
                                                  </span>

                                                  <strong>
                                                    {formatarMoeda(
                                                      saldoParcela,
                                                    )}
                                                  </strong>
                                                </div>

                                                <span
                                                  className={`accounts-status ${parcela.status.toLowerCase()}`}
                                                >
                                                  {
                                                    nomesStatus[
                                                      parcela.status
                                                    ]
                                                  }
                                                </span>

                                                <div className="accounts-installment-actions">
                                                  {podePagar ? (
                                                    <button
                                                      type="button"
                                                      className="accounts-pay-button"
                                                      onClick={() =>
                                                        abrirPagamento(
                                                          conta,
                                                          parcela,
                                                        )
                                                      }
                                                    >
                                                      <FiDollarSign />

                                                      Registrar pagamento
                                                    </button>
                                                  ) : parcela.status === "PAGA" ? (
                                                    <span className="accounts-installment-paid-label">
                                                      <FiCheckCircle />

                                                      Quitada
                                                    </span>
                                                  ) : null}
                                                </div>
                                              </article>

                                              {renderizarHistoricoPagamentos(
                                                parcela,
                                              )}
                                            </div>
                                          );
                                        },
                                      )}
                                  </div>

                                  {conta.observacoes && (
                                    <div className="accounts-observation">
                                      <FiFileText />

                                      <div>
                                        <strong>
                                          Observações
                                        </strong>

                                        <p>
                                          {conta.observacoes}
                                        </p>
                                      </div>
                                    </div>
                                  )}
                                </div>
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      );
                    },
                  )}
                </tbody>
              </table>
            </div>

            <footer className="accounts-pagination">
              <div>
                <strong>
                  {resumo.quantidade}
                </strong>

                <span>
                  {resumo.quantidade === 1
                    ? " conta encontrada"
                    : " contas encontradas"}
                </span>
              </div>

              <div className="accounts-pagination-controls">
                <button
                  type="button"
                  onClick={() =>
                    setPagina(
                      (paginaAtual) =>
                        Math.max(
                          paginaAtual - 1,
                          1,
                        ),
                    )
                  }
                  disabled={
                    pagina <= 1 ||
                    carregando
                  }
                  aria-label="Página anterior"
                >
                  <FiChevronLeft />
                </button>

                <span>
                  {`Página ${pagina} de ${totalPaginas}`}
                </span>

                <button
                  type="button"
                  onClick={() =>
                    setPagina(
                      (paginaAtual) =>
                        Math.min(
                          paginaAtual + 1,
                          totalPaginas,
                        ),
                    )
                  }
                  disabled={
                    pagina >= totalPaginas ||
                    carregando
                  }
                  aria-label="Próxima página"
                >
                  <FiChevronRight />
                </button>
              </div>
            </footer>
          </>
        )}
      </section>
    );
  }

  function renderizarConteudo() {
    if (abaAtiva === "CONTAS_RECEBER") {
      return (
        <ContasReceberGestao aoAtualizarResumo={setResumoReceber} />
      );
    }

    if (
      abaAtiva === "CATEGORIAS"
    ) {
      return (
        <CategoriasFinanceiras
          aoAlterar={
            carregarCadastrosAuxiliares
          }
        />
      );
    }

    if (
      abaAtiva === "FORNECEDORES"
    ) {
      return (
        <ConteudoFornecedores
          aoAlterar={
            carregarCadastrosAuxiliares
          }
        />
      );
    }

    if (
      abaAtiva === "FLUXO_CAIXA"
    ) {
      return (
        <FluxoCaixa />
      );
    }

    if (
      abaAtiva === "DRE"
    ) {
      return (
        <DreGerencial />
      );
    }

    return renderizarContasPagar();
  }

  return (
    <main className="financial-management-page">
      <header className="financial-page-header">
        <div>
          <span className="financial-page-label">
            {nomeClinicaExibicao(contextoTenant)}
          </span>

          <h1>
            Gestão Financeira
          </h1>

          <p>
            Contas a receber e a pagar, recebimentos,
            despesas, fornecedores e categorias
            financeiras da clínica.
          </p>
        </div>

        <div className="financial-header-badge">
          <FiDollarSign />

          <div>
            <span>
              Módulo
            </span>

            <strong>
              Financeiro
            </strong>
          </div>
        </div>
      </header>

      {(abaAtiva === "CONTAS_PAGAR" ||
        abaAtiva === "CONTAS_RECEBER") && (
      <section
        className="financial-summary-grid"
        aria-label={
          abaAtiva === "CONTAS_RECEBER"
            ? "Resumo de contas a receber"
            : "Resumo de contas a pagar"
        }
      >
        <article className="financial-summary-card pending">
          <div className="financial-summary-icon">
            <FiClock />
          </div>

          <div>
            <span>
              Saldo em aberto
            </span>

            <strong>
              {abaAtiva === "CONTAS_RECEBER"
                ? resumoReceber
                  ? formatarMoeda(resumoReceber.totalPendente)
                  : "…"
                : formatarMoeda(resumo.saldoAberto)}
            </strong>

            <small>
              {abaAtiva === "CONTAS_RECEBER"
                ? "Saldo atual a receber (inclui atraso, exclui canceladas)"
                : "Saldo atual a pagar (inclui atraso, exclui canceladas)"}
            </small>
          </div>
        </article>

        <article className="financial-summary-card overdue">
          <div className="financial-summary-icon">
            <FiAlertCircle />
          </div>

          <div>
            <span>
              Em atraso
            </span>

            <strong>
              {abaAtiva === "CONTAS_RECEBER"
                ? resumoReceber
                  ? formatarMoeda(resumoReceber.totalVencido)
                  : "…"
                : formatarMoeda(resumo.valorAtrasado)}
            </strong>

            <small>
              {abaAtiva === "CONTAS_RECEBER"
                ? `${resumoReceber?.porStatus.atrasadas ?? 0} ${(resumoReceber?.porStatus.atrasadas ?? 0) === 1 ? "conta atrasada" : "contas atrasadas"}`
                : `${resumo.porStatus.atrasadas} ${resumo.porStatus.atrasadas === 1 ? "conta atrasada" : "contas atrasadas"}`}
            </small>
          </div>
        </article>

        <article className="financial-summary-card paid">
          <div className="financial-summary-icon">
            <FiCheckCircle />
          </div>

          <div>
            <span>
              {abaAtiva === "CONTAS_RECEBER"
                ? "Total recebido"
                : "Total pago"}
            </span>

            <strong>
              {abaAtiva === "CONTAS_RECEBER"
                ? resumoReceber
                  ? formatarMoeda(resumoReceber.totalRecebido)
                  : "…"
                : formatarMoeda(resumo.valorPago)}
            </strong>

            <small>
              {abaAtiva === "CONTAS_RECEBER"
                ? "Recebimentos não estornados"
                : "Pagamentos não estornados"}
            </small>
          </div>
        </article>

        <article className="financial-summary-card recurring">
          <div className="financial-summary-icon">
            <FiFileText />
          </div>

          <div>
            <span>
              Contas encontradas
            </span>

            <strong>
              {abaAtiva === "CONTAS_RECEBER"
                ? resumoReceber?.quantidade ?? "…"
                : resumo.quantidade}
            </strong>

            <small>
              {(() => {
                const ps = abaAtiva === "CONTAS_RECEBER"
                  ? resumoReceber?.porStatus
                  : resumo.porStatus;
                // Breakdown fecha com "Contas encontradas": pendente
                // é a vencer; atraso/parcial/paga/cancelada à parte
                // (antes "4 pendentes" escondia as 5 em atraso).
                return ps
                  ? `${ps.pendentes} pendentes a vencer · ${ps.atrasadas} em atraso · ${ps.parciais} parciais · ${ps.pagas} pagas · ${ps.canceladas} canceladas`
                  : "…";
              })()}
            </small>
          </div>
        </article>
      </section>
      )}

      <section className="financial-tabs-card">
        <div
          className="financial-tabs"
          role="tablist"
          aria-label="Áreas da gestão financeira"
        >
          {abas.map(
            (aba) => {
              const ativa =
                abaAtiva === aba.id;

              return (
                <button
                  key={aba.id}
                  type="button"
                  role="tab"
                  aria-selected={ativa}
                  className={
                    ativa
                      ? "financial-tab active"
                      : "financial-tab"
                  }
                  onClick={() =>
                    setAbaAtiva(
                      aba.id,
                    )
                  }
                >
                  <span className="financial-tab-icon">
                    {aba.icone}
                  </span>

                  <span className="financial-tab-text">
                    <strong>
                      {aba.titulo}
                    </strong>

                    <small>
                      {aba.descricao}
                    </small>
                  </span>
                </button>
              );
            },
          )}
        </div>
      </section>

      {renderizarConteudo()}

      <section className="financial-next-modules">
        <article>
          <FiPackage />

          <div>
            <strong>
              Estoque
            </strong>

            <span>
              Será integrado às compras e custos.
            </span>
          </div>
        </article>

      </section>

      <NovaContaPagarModal
        aberto={
          modalNovaContaAberto
        }
        categorias={
          categorias
        }
        fornecedores={
          fornecedores
        }
        aoFechar={() =>
          setModalNovaContaAberto(false)
        }
        aoCriada={
          atualizarDepoisDeCriarConta
        }
      />

      <EditarContaPagarModal
        aberto={
          Boolean(contaEmEdicao)
        }
        conta={
          contaEmEdicao
        }
        categorias={
          categorias
        }
        fornecedores={
          fornecedores
        }
        aoFechar={() =>
          setContaEmEdicao(null)
        }
        aoAtualizada={
          atualizarDepoisDaEdicao
        }
      />

      <RegistrarPagamentoModal
        aberto={
          Boolean(pagamentoSelecionado)
        }
        conta={
          pagamentoSelecionado?.conta ??
          null
        }
        parcela={
          pagamentoSelecionado?.parcela ??
          null
        }
        aoFechar={() =>
          setPagamentoSelecionado(null)
        }
        aoRegistrado={
          atualizarDepoisDoPagamento
        }
      />
    </main>
  );
}

export default GestaoFinanceira;
