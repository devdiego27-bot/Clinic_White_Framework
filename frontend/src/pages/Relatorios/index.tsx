import {
  type FormEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { formatarDataHoraBrasilia } from "../../utils/busca-e-datas";
import { formatarRotuloClinica } from "../../utils/rotulos-clinica";
import { rotuloOpcaoArea } from "../../utils/area-sistema";

import axios from "axios";

import type {
  ApexOptions,
} from "apexcharts";

import ReactApexChart from "react-apexcharts";

import {
  FiAlertCircle,
  FiBarChart2,
  FiCalendar,
  FiCheckCircle,
  FiClipboard,
  FiDollarSign,
  FiDownload,
  FiFileText,
  FiFilter,
  FiPackage,
  FiRefreshCw,
  FiTrendingUp,
  FiUsers,
} from "react-icons/fi";

import type {
  IconType,
} from "react-icons";

import api from "../../services/api";

import {
  useAuth,
} from "../../contexts/AuthContext";

import {
  nomeClinicaExibicao,
} from "../../services/tenant-contexto";

import type {
  OpcoesRelatoriosGerenciais,
  RelatoriosGerenciais as RelatoriosGerenciaisType,
} from "../../types/relatorios-gerenciais";

import RelatorioProducaoRepasses from "./RelatorioProducaoRepasses";
import {
  normalizarOpcoesRelatorios,
  normalizarRelatorioGerencial,
} from "./normalizar-relatorio";
import "./relatorios.css";

type AbaRelatorio =
  | "financeiro"
  | "pacientes"
  | "agenda"
  | "orcamentos"
  | "procedimentos"
  | "producaoRepasses"
  | "estoque";

interface FiltrosRelatorio {
  dataInicio: string;
  dataFim: string;
  pacienteId: string;
  profissionalId: string;
  categoriaId: string;
  statusPaciente: string;
  statusAgendamento: string;
  procedimento: string;
}

interface CardResumoProps {
  titulo: string;
  valor: string;
  descricao: string;
  Icone: IconType;
  destaque?: boolean;
}

const nomesMeses = [
  "Jan",
  "Fev",
  "Mar",
  "Abr",
  "Mai",
  "Jun",
  "Jul",
  "Ago",
  "Set",
  "Out",
  "Nov",
  "Dez",
];

const opcoesVazias: OpcoesRelatoriosGerenciais = {
  pacientes: [],
  profissionais: [],
  categoriasFinanceiras: [],
  procedimentos: [],
  statusPacientes: [],
  statusAgendamentos: [],
  statusOrcamentos: [],
};

function dataLocal(
  data: Date,
) {
  const ajustada =
    new Date(
      data.getTime() -
        data.getTimezoneOffset() *
          60000,
    );

  return ajustada
    .toISOString()
    .slice(0, 10);
}

function criarFiltrosIniciais():
  FiltrosRelatorio {
  const hoje =
    new Date();

  const inicio =
    new Date(
      hoje.getFullYear(),
      hoje.getMonth(),
      1,
    );

  return {
    dataInicio:
      dataLocal(inicio),

    dataFim:
      dataLocal(hoje),

    pacienteId: "",
    profissionalId: "",
    categoriaId: "",
    statusPaciente: "",
    statusAgendamento: "",
    procedimento: "",
  };
}

function formatarMoeda(
  valor: number | null | undefined,
) {
  return new Intl.NumberFormat(
    "pt-BR",
    {
      style: "currency",
      currency: "BRL",
    },
  ).format(Number(valor) || 0);
}

function formatarNumero(
  valor: number | null | undefined,
) {
  return new Intl.NumberFormat(
    "pt-BR",
    {
      maximumFractionDigits: 3,
    },
  ).format(Number(valor) || 0);
}

function formatarPercentual(
  valor: number,
) {
  return `${new Intl.NumberFormat(
    "pt-BR",
    {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    },
  ).format(Number(valor) || 0)}%`;
}

function formatarData(
  valor:
    | string
    | null
    | undefined,
) {
  if (!valor) {
    return "Não informada";
  }

  const data = new Date(valor);

  if (Number.isNaN(data.getTime())) {
    return "Não informada";
  }

  return new Intl.DateTimeFormat(
    "pt-BR",
    {
      timeZone: "UTC",
    },
  ).format(data);
}

function formatarDataHora(
  valor: string | null | undefined,
) {
  return formatarDataHoraBrasilia(valor);
}

function formatarEnum(
  valor: string | null | undefined,
) {
  if (!valor) return "Não informado";
  return formatarRotuloClinica(valor);
}

function classeStatus(
  status:
    string | null | undefined,
) {
  return (status || "sem-status")
    .toLowerCase()
    .replaceAll(
      "_",
      "-",
    );
}

function CardResumo({
  titulo,
  valor,
  descricao,
  Icone,
  destaque = false,
}: CardResumoProps) {
  return (
    <article
      className={`management-report-kpi ${
        destaque
          ? "management-report-kpi-highlight"
          : ""
      }`}
    >
      <div className="management-report-kpi-icon">
        <Icone />
      </div>

      <div>
        <span>
          {titulo}
        </span>

        <strong>
          {valor}
        </strong>

        <small>
          {descricao}
        </small>
      </div>
    </article>
  );
}

function Relatorios() {
  const {
    contextoTenant,
  } =
    useAuth();

  const [
    filtros,
    setFiltros,
  ] =
    useState<FiltrosRelatorio>(
      criarFiltrosIniciais,
    );

  const [
    opcoes,
    setOpcoes,
  ] =
    useState<OpcoesRelatoriosGerenciais>(
      opcoesVazias,
    );

  const [
    relatorio,
    setRelatorio,
  ] =
    useState<RelatoriosGerenciaisType | null>(
      null,
    );

  const [
    abaAtiva,
    setAbaAtiva,
  ] =
    useState<AbaRelatorio>(
      "financeiro",
    );

  const [
    carregando,
    setCarregando,
  ] =
    useState(true);

  const [
    atualizando,
    setAtualizando,
  ] =
    useState(false);

  const [
    erro,
    setErro,
  ] =
    useState("");
  const [avisoExportacao, setAvisoExportacao] = useState("");
  const [
    exportando,
    setExportando,
  ] =
    useState<
      "pdf" |
      "excel" |
      null
    >(null);

  const sequenciaRelatorioRef = useRef(0);
  async function carregarOpcoes() {
    const response =
      await api.get<OpcoesRelatoriosGerenciais>(
        "/relatorios/opcoes",
      );

    setOpcoes(
      normalizarOpcoesRelatorios(response.data),
    );
  }

  async function carregarRelatorio(
    filtrosAtuais =
      filtros,
    primeiraCarga =
      false,
  ) {
    const sequencia = ++sequenciaRelatorioRef.current;
    try {
      if (primeiraCarga) {
        setCarregando(true);
      } else {
        setAtualizando(true);
      }

      setErro("");

      const params: Record<
        string,
        string
      > = {
        dataInicio:
          filtrosAtuais.dataInicio,

        dataFim:
          filtrosAtuais.dataFim,
      };

      if (
        filtrosAtuais.pacienteId
      ) {
        params.pacienteId =
          filtrosAtuais.pacienteId;
      }

      if (
        filtrosAtuais.profissionalId
      ) {
        params.profissionalId =
          filtrosAtuais.profissionalId;
      }

      if (
        filtrosAtuais.categoriaId
      ) {
        params.categoriaId =
          filtrosAtuais.categoriaId;
      }

      if (
        filtrosAtuais.statusPaciente
      ) {
        params.statusPaciente =
          filtrosAtuais.statusPaciente;
      }

      if (
        filtrosAtuais.statusAgendamento
      ) {
        params.statusAgendamento =
          filtrosAtuais.statusAgendamento;
      }

      if (
        filtrosAtuais.procedimento
      ) {
        params.procedimento =
          filtrosAtuais.procedimento;
      }

      const response =
        await api.get<RelatoriosGerenciaisType>(
          "/relatorios/gerenciais",
          {
            params,
          },
        );

      // Normaliza antes do render: o backend devolve
      // "evoluçãoMensal" (com acento) e listas podem vir
      // ausentes; sem isso o useMemo do gráfico lançava
      // TypeError e a tela ficava branca (varredura 4).
      if (sequencia !== sequenciaRelatorioRef.current) return;
      setRelatorio(normalizarRelatorioGerencial(response.data));
    } catch (error) {
      console.error(error);

      if (
        axios.isAxiosError(
          error,
        )
      ) {
        setErro(
          error.response?.data?.erro ||
            "Não foi possível carregar os relatórios gerenciais.",
        );
      } else {
        setErro(
          "Não foi possível carregar os relatórios gerenciais.",
        );
      }
    } finally {
      if (sequencia === sequenciaRelatorioRef.current) {
        setCarregando(false);
        setAtualizando(false);
      }
    }
  }

  useEffect(() => {
    async function iniciar() {
      try {
        await Promise.all([
          carregarOpcoes(),
          carregarRelatorio(
            filtros,
            true,
          ),
        ]);
      } catch (error) {
        console.error(error);

        setErro(
          "Não foi possível carregar as opções dos relatórios.",
        );

        setCarregando(false);
      }
    }

    void iniciar();
  }, []);

  function alterarFiltro(
    campo:
      keyof FiltrosRelatorio,
    valor:
      string,
  ) {
    setFiltros(
      (
        atual,
      ) => ({
        ...atual,
        [campo]:
          valor,
      }),
    );
  }

  function aplicarFiltros(
    event:
      FormEvent,
  ) {
    event.preventDefault();

    void carregarRelatorio();
  }

  function limparFiltros() {
    const novosFiltros =
      criarFiltrosIniciais();

    setFiltros(
      novosFiltros,
    );

    void carregarRelatorio(
      novosFiltros,
    );
  }

  async function exportarPdf() {
    if (
      !relatorio ||
      exportando
    ) {
      return;
    }

    try {
      setExportando(
        "pdf",
      );

      setErro("");
      setAvisoExportacao("Gerando o PDF do relatório...");

      const modulo =
        await import(
          "../../utils/exportar-relatorios-gerenciais"
        );

      await modulo
        .exportarRelatorioPdf(
          relatorio,
          nomeClinicaExibicao(contextoTenant),
        );

      setAvisoExportacao(
        "PDF gerado: o download começou. Confira a pasta de downloads do navegador.",
      );
    } catch (error) {
      console.error(
        error,
      );

      setAvisoExportacao("");
      setErro(
        "Não foi possível gerar o arquivo PDF.",
      );
    } finally {
      setExportando(
        null,
      );
    }
  }

  async function exportarExcel() {
    if (
      !relatorio ||
      exportando
    ) {
      return;
    }

    try {
      setExportando(
        "excel",
      );

      setErro("");
      setAvisoExportacao("Gerando a planilha Excel do relatório...");

      const modulo =
        await import(
          "../../utils/exportar-relatorios-gerenciais"
        );

      await modulo
        .exportarRelatorioExcel(
          relatorio,
          nomeClinicaExibicao(contextoTenant),
        );

      setAvisoExportacao(
        "Excel gerado: o download começou. Confira a pasta de downloads do navegador.",
      );
    } catch (error) {
      console.error(
        error,
      );

      setAvisoExportacao("");
      setErro(
        "Não foi possível gerar o arquivo Excel.",
      );
    } finally {
      setExportando(
        null,
      );
    }
  }
  const opcoesEvolucao =
    useMemo<ApexOptions>(
      () => ({
        chart: {
          type: "line",
          toolbar: {
            show: false,
          },
          fontFamily: "inherit",
          zoom: {
            enabled: false,
          },
        },

        colors: [
          "#c6a96b",
          "#6f7a72",
          "#a9aaa4",
        ],

        stroke: {
          curve: "smooth",
          width: [
            3,
            3,
            2,
          ],
        },

        dataLabels: {
          enabled: false,
        },

        grid: {
          borderColor:
            "rgba(185, 188, 179, 0.35)",
          strokeDashArray: 4,
        },

        xaxis: {
          categories:
            relatorio
              ?.evolucaoMensal
              ?.map(
                (
                  item,
                ) =>
                  `${nomesMeses[
                    item.mes - 1
                  ] ?? ""}/${String(
                    item.ano,
                  ).slice(-2)}`,
              ) ??
            [],

          labels: {
            style: {
              colors: "#6f7a72",
            },
          },

          axisBorder: {
            show: false,
          },

          axisTicks: {
            show: false,
          },
        },

        yaxis: {
          labels: {
            formatter: (
              valor: number,
            ) =>
              new Intl.NumberFormat(
                "pt-BR",
                {
                  notation:
                    "compact",
                  maximumFractionDigits:
                    1,
                },
              ).format(valor),

            style: {
              colors: "#6f7a72",
            },
          },
        },

        legend: {
          position: "top",
          horizontalAlign:
            "right",

          labels: {
            colors: "#657068",
          },
        },

        tooltip: {
          y: {
            formatter: (
              valor: number,
            ) =>
              formatarMoeda(valor),
          },
        },
      }),
      [
        relatorio,
      ],
    );

  const opcoesDespesas =
    useMemo<ApexOptions>(
      () => ({
        chart: {
          type: "bar",
          toolbar: {
            show: false,
          },
          fontFamily: "inherit",
        },

        colors: [
          "#c6a96b",
        ],

        plotOptions: {
          bar: {
            horizontal: true,
            borderRadius: 6,
            barHeight: "55%",
          },
        },

        dataLabels: {
          enabled: false,
        },

        grid: {
          borderColor:
            "rgba(185, 188, 179, 0.35)",
          strokeDashArray: 4,
        },

        xaxis: {
          categories:
            relatorio
              ?.financeiro
              ?.despesasPorCategoria
              ?.map(
                (
                  item,
                ) =>
                  item.nome,
              ) ??
            [],

          labels: {
            formatter: (
              valor: string,
            ) =>
              new Intl.NumberFormat(
                "pt-BR",
                {
                  notation:
                    "compact",
                },
              ).format(
                Number(valor),
              ),

            style: {
              colors: "#6f7a72",
            },
          },
        },

        yaxis: {
          labels: {
            style: {
              colors: "#6f7a72",
            },
          },
        },

        tooltip: {
          y: {
            formatter: (
              valor: number,
            ) =>
              formatarMoeda(valor),
          },
        },
      }),
      [
        relatorio,
      ],
    );

  const opcoesPacientes =
    useMemo<ApexOptions>(
      () => ({
        chart: {
          type: "donut",
          toolbar: {
            show: false,
          },
          fontFamily: "inherit",
        },

        labels:
          relatorio
            ?.pacientes
            ?.porStatus
            ?.map(
              (
                item,
              ) =>
                formatarEnum(
                  item.nome,
                ),
            ) ??
          [],

        colors: [
          "#c6a96b",
          "#6f7a72",
          "#b9bcb3",
        ],

        stroke: {
          width: 3,
          colors: [
            "#ffffff",
          ],
        },

        dataLabels: {
          enabled: false,
        },

        legend: {
          position: "bottom",
          labels: {
            colors: "#657068",
          },
        },

        plotOptions: {
          pie: {
            donut: {
              size: "70%",

              labels: {
                show: true,

                total: {
                  show: true,
                  label: "Pacientes",
                  color: "#6f7a72",

                  formatter: (
                    contexto,
                  ) =>
                    formatarNumero(
                      contexto
                        .globals
                        .seriesTotals
                        .reduce(
                          (
                            total: number,
                            valor: number,
                          ) =>
                            total +
                            valor,
                          0,
                        ),
                    ),
                },
              },
            },
          },
        },
      }),
      [
        relatorio,
      ],
    );

  if (carregando) {
    return (
      <main className="management-reports-page">
        <div className="management-reports-loading">
          <FiRefreshCw />

          <strong>
            Carregando relatórios gerenciais...
          </strong>
        </div>
      </main>
    );
  }

  if (!relatorio) {
    return (
      <main className="management-reports-page">
        <div className="management-reports-empty">
          <FiAlertCircle />

          <strong>
            Relatórios indisponíveis
          </strong>

          <span>
            {erro ||
              "Não foi possível consultar os dados."}
          </span>

          <button
            type="button"
            onClick={() =>
              void carregarRelatorio(
                filtros,
                true,
              )
            }
          >
            Tentar novamente
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="management-reports-page">
      <header className="management-reports-header">
        <div>
          <span className="management-reports-eyebrow">
            Análise estratégica
          </span>

          <h1>
            Relatórios Gerenciais
          </h1>

          <p>
            Visão integrada das finanças, pacientes,
            agenda, orçamentos, procedimentos e estoque.
          </p>
        </div>

        <div className="management-reports-header-actions">
          <div className="management-reports-generated">
            <FiCheckCircle />

            <div>
              <strong>
                Dados atualizados
              </strong>

              <span>
                {formatarDataHora(
                  relatorio.geradoEm,
                )}
              </span>
            </div>
          </div>

          <div className="management-reports-export-actions">
            <button
              type="button"
              className="management-report-export-button pdf"
              onClick={() =>
                void exportarPdf()
              }
              disabled={
                exportando !==
                null
              }
            >
              <FiFileText />

              {exportando ===
              "pdf"
                ? "Gerando PDF..."
                : "Exportar PDF"}
            </button>

            <button
              type="button"
              className="management-report-export-button excel"
              onClick={() =>
                void exportarExcel()
              }
              disabled={
                exportando !==
                null
              }
            >
              <FiDownload />

              {exportando ===
              "excel"
                ? "Gerando Excel..."
                : "Exportar Excel"}
            </button>
          </div>
        </div>
      </header>

      <form
        className="management-reports-filter"
        onSubmit={
          aplicarFiltros
        }
      >
        <div className="management-reports-filter-title">
          <FiFilter />

          <div>
            <strong>
              Filtros do relatório
            </strong>

            <span>
              Defina o período e os critérios da análise.
            </span>
          </div>
        </div>

        <div className="management-reports-filter-grid">
          <label>
            <span>
              Data inicial
            </span>

            <input
              type="date"
              value={
                filtros.dataInicio
              }
              onChange={(
                event,
              ) =>
                alterarFiltro(
                  "dataInicio",
                  event.target.value,
                )
              }
            />
          </label>

          <label>
            <span>
              Data final
            </span>

            <input
              type="date"
              value={
                filtros.dataFim
              }
              onChange={(
                event,
              ) =>
                alterarFiltro(
                  "dataFim",
                  event.target.value,
                )
              }
            />
          </label>

          <label>
            <span>
              Paciente
            </span>

            <select
              value={
                filtros.pacienteId
              }
              onChange={(
                event,
              ) =>
                alterarFiltro(
                  "pacienteId",
                  event.target.value,
                )
              }
            >
              <option value="">
                Todos os pacientes
              </option>

              {opcoes.pacientes.map(
                (
                  paciente,
                ) => (
                  <option
                    key={
                      paciente.id
                    }
                    value={
                      paciente.id
                    }
                  >
                    {paciente.nome}
                    {paciente.areaSistema
                      ? ` — ${paciente.areaSistema === "ODONTOLOGIA" ? "Odontologia" : paciente.areaSistema === "HARMONIZACAO" ? "Harmonização" : "Ambas as áreas"}`
                      : paciente.areasAtendimento?.length
                        ? ` — ${paciente.areasAtendimento.map((a) => a.areaSistema === "ODONTOLOGIA" ? "Odontologia" : "Harmonização").join(" + ")}`
                        : ""}
                  </option>
                ),
              )}
            </select>
          </label>

          <label>
            <span>
              Profissional
            </span>

            <select
              value={
                filtros.profissionalId
              }
              onChange={(
                event,
              ) =>
                alterarFiltro(
                  "profissionalId",
                  event.target.value,
                )
              }
            >
              <option value="">
                Todos os profissionais
              </option>

              {opcoes.profissionais.map(
                (
                  profissional,
                ) => (
                  <option
                    key={
                      profissional.id
                    }
                    value={
                      profissional.id
                    }
                  >
                    {profissional.nome}
                    {profissional.areasPermitidas?.length
                      ? ` — ${profissional.areasPermitidas.map((a) => a === "ODONTOLOGIA" ? "Odontologia" : a === "HARMONIZACAO" ? "Harmonização" : "Ambas as áreas").join(" + ")}`
                      : profissional.areaSistema
                        ? ` — ${profissional.areaSistema === "ODONTOLOGIA" ? "Odontologia" : "Harmonização"}`
                        : ""}
                  </option>
                ),
              )}
            </select>
          </label>

          <label>
            <span>
              Categoria financeira
            </span>

            <select
              value={
                filtros.categoriaId
              }
              onChange={(
                event,
              ) =>
                alterarFiltro(
                  "categoriaId",
                  event.target.value,
                )
              }
            >
              <option value="">
                Todas as categorias
              </option>

              {opcoes
                .categoriasFinanceiras
                .map(
                  (
                    categoria,
                  ) => (
                    <option
                      key={
                        categoria.id
                      }
                      value={
                        categoria.id
                      }
                    >
                      {rotuloOpcaoArea(categoria.nome, categoria.areaSistema)}
                    </option>
                  ),
                )}
            </select>
          </label>

          <label>
            <span>
              Status do paciente
            </span>

            <select
              value={
                filtros.statusPaciente
              }
              onChange={(
                event,
              ) =>
                alterarFiltro(
                  "statusPaciente",
                  event.target.value,
                )
              }
            >
              <option value="">
                Todos os status
              </option>

              {opcoes.statusPacientes.map(
                (
                  status,
                ) => (
                  <option
                    key={
                      status
                    }
                    value={
                      status
                    }
                  >
                    {formatarEnum(
                      status,
                    )}
                  </option>
                ),
              )}
            </select>
          </label>

          <label>
            <span>
              Status da agenda
            </span>

            <select
              value={
                filtros.statusAgendamento
              }
              onChange={(
                event,
              ) =>
                alterarFiltro(
                  "statusAgendamento",
                  event.target.value,
                )
              }
            >
              <option value="">
                Todos os status
              </option>

              {opcoes.statusAgendamentos.map(
                (
                  status,
                ) => (
                  <option
                    key={
                      status
                    }
                    value={
                      status
                    }
                  >
                    {formatarEnum(
                      status,
                    )}
                  </option>
                ),
              )}
            </select>
          </label>

          <label>
            <span>
              Procedimento
            </span>

            <select
              value={
                filtros.procedimento
              }
              onChange={(
                event,
              ) =>
                alterarFiltro(
                  "procedimento",
                  event.target.value,
                )
              }
            >
              <option value="">
                Todos os procedimentos
              </option>

              {opcoes.procedimentos.map(
                (
                  procedimento,
                ) => (
                  <option
                    key={
                      procedimento.id
                    }
                    value={
                      procedimento.nome
                    }
                  >
                    {procedimento.nome}
                  </option>
                ),
              )}
            </select>
          </label>
        </div>

        <div className="management-reports-filter-actions">
          <button
            type="button"
            className="management-report-button secondary"
            onClick={
              limparFiltros
            }
          >
            Limpar filtros
          </button>

          <button
            type="submit"
            className="management-report-button primary"
            disabled={
              atualizando
            }
          >
            <FiRefreshCw
              className={
                atualizando
                  ? "is-spinning"
                  : ""
              }
            />

            {atualizando
              ? "Atualizando..."
              : "Gerar relatório"}
          </button>
        </div>
      </form>

      <section className="management-reports-alert" role="note">
        Período aplicado: {formatarData(relatorio.filtros.dataInicio)} a{" "}
        {formatarData(relatorio.filtros.dataFim)} • Gerado em{" "}
        {formatarDataHora(relatorio.geradoEm)}.
        {relatorio.filtros.limite > 0 &&
          ` As listas detalhadas exibem no máximo ${relatorio.filtros.limite} registros (mais recentes primeiro quando há data); os totais dos cards consideram todo o período e os filtros, por isso podem ser maiores que a quantidade de linhas exibidas.`}
        {" "}Estoque é a posição atual dos produtos, não a movimentação do período.
        {" "}“A receber” é o saldo de parcelas em aberto com vencimento
        até o fim do período (inclui vencidas de antes; exclui
        vencimentos futuros), não o pendente total.
        {relatorio.filtros.pacienteId &&
          " Com filtro de paciente, as despesas gerais da clínica ficam fora de Despesas, Resultado e A pagar."}
      </section>

      {erro && (
        <div className="management-reports-alert">
          <FiAlertCircle />

          {erro}
        </div>
      )}

      {avisoExportacao && (
        <div
          className="management-reports-alert"
          role="status"
          aria-live="polite"
        >
          <FiCheckCircle />

          {avisoExportacao}
        </div>
      )}

      <section className="management-reports-kpis">
        <CardResumo
          titulo="Receitas"
          valor={
            formatarMoeda(
              relatorio.resumo.receitas,
            )
          }
          descricao="Pagamentos recebidos no período"
          Icone={
            FiDollarSign
          }
          destaque
        />

        <CardResumo
          titulo="Despesas"
          valor={
            formatarMoeda(
              relatorio.resumo.despesas,
            )
          }
          descricao={relatorio.filtros.pacienteId ? "Despesas gerais fora com filtro de paciente" : "Pagamentos realizados no período"}
          Icone={
            FiClipboard
          }
        />

        <CardResumo
          titulo="Resultado"
          valor={
            formatarMoeda(
              relatorio.resumo.resultado,
            )
          }
          descricao={relatorio.filtros.pacienteId ? "Receitas do paciente no período (despesas gerais fora)" : "Receitas menos despesas no período"}
          Icone={
            FiTrendingUp
          }
          destaque
        />

        <CardResumo
          titulo={`A receber até ${formatarData(relatorio.filtros.dataFim)}`}
          valor={
            formatarMoeda(
              relatorio
                .resumo
                .contasReceberAbertas,
            )
          }
          descricao="Parcelas em aberto vencendo até o fim do período (sem vencimentos futuros)"
          Icone={
            FiFileText
          }
        />

        <CardResumo
          titulo="Novos pacientes"
          valor={
            formatarNumero(
              relatorio
                .resumo
                .novosPacientes,
            )
          }
          descricao="Cadastros realizados no período"
          Icone={
            FiUsers
          }
        />

        <CardResumo
          titulo="Atendimentos"
          valor={
            formatarNumero(
              relatorio
                .resumo
                .atendimentos,
            )
          }
          descricao={`Comparecimento de ${formatarPercentual(
            relatorio
              .resumo
              .taxaComparecimento,
          )}`}
          Icone={
            FiCalendar
          }
        />

        <CardResumo
          titulo="Conversão de orçamentos"
          valor={
            formatarPercentual(
              relatorio
                .resumo
                .taxaConversaoOrcamentos,
            )
          }
          descricao={formatarMoeda(
            relatorio
              .resumo
              .valorAprovado,
          )}
          Icone={
            FiBarChart2
          }
        />

        <CardResumo
          titulo="Estoque atual"
          valor={
            formatarMoeda(
              relatorio
                .resumo
                .valorAtualEstoque,
            )
          }
          descricao={`${formatarNumero(
            relatorio
              .resumo
              .produtosAbaixoMinimo,
          )} ${relatorio.resumo.produtosAbaixoMinimo === 1 ? "produto" : "produtos"} abaixo do mínimo`}
          Icone={
            FiPackage
          }
        />
      </section>

      <section className="management-reports-charts">
        <article className="management-report-card management-report-chart-wide">
          <div className="management-report-card-header">
            <div>
              <span>
                Evolução financeira
              </span>

              <h2>
                Receitas, despesas e resultado
              </h2>

              <p>
                Comparativo mensal dentro do período selecionado.
              </p>
            </div>

            <FiTrendingUp />
          </div>

          <ReactApexChart
            type="line"
            height={340}
            options={
              opcoesEvolucao
            }
            series={[
              {
                name: "Receitas",

                data:
                  relatorio
                    .evolucaoMensal
                    .map(
                      (
                        item,
                      ) =>
                        item.receitas,
                    ),
              },
              {
                name: "Despesas",

                data:
                  relatorio
                    .evolucaoMensal
                    .map(
                      (
                        item,
                      ) =>
                        item.despesas,
                    ),
              },
              {
                name: "Resultado",

                data:
                  relatorio
                    .evolucaoMensal
                    .map(
                      (
                        item,
                      ) =>
                        item.resultado,
                    ),
              },
            ]}
          />
        </article>

        <article className="management-report-card">
          <div className="management-report-card-header">
            <div>
              <span>
                Pacientes
              </span>

              <h2>
                Novos pacientes por status
              </h2>
            </div>

            <FiUsers />
          </div>

          {relatorio
            .pacientes
            .porStatus
            .length ===
          0 ? (
            <div className="management-report-no-data">
              Nenhum paciente encontrado no período.
            </div>
          ) : (
            <ReactApexChart
              type="donut"
              height={315}
              options={
                opcoesPacientes
              }
              series={
                relatorio
                  .pacientes
                  .porStatus
                  .map(
                    (
                      item,
                    ) =>
                      item.quantidade,
                  )
              }
            />
          )}
        </article>

        <article className="management-report-card">
          <div className="management-report-card-header">
            <div>
              <span>
                Financeiro
              </span>

              <h2>
                Despesas por categoria
              </h2>
            </div>

            <FiBarChart2 />
          </div>

          {relatorio
            .financeiro
            .despesasPorCategoria
            .length ===
          0 ? (
            <div className="management-report-no-data">
              Nenhuma despesa encontrada no período.
            </div>
          ) : (
            <ReactApexChart
              type="bar"
              height={315}
              options={
                opcoesDespesas
              }
              series={[
                {
                  name: "Despesas",

                  data:
                    relatorio
                      .financeiro
                      .despesasPorCategoria
                      .map(
                        (
                          item,
                        ) =>
                          item.valor,
                      ),
                },
              ]}
            />
          )}
        </article>
      </section>

      <section className="management-reports-details">
        <div className="management-reports-tabs">
          <button
            type="button"
            className={
              abaAtiva ===
              "financeiro"
                ? "active"
                : ""
            }
            onClick={() =>
              setAbaAtiva(
                "financeiro",
              )
            }
          >
            <FiDollarSign />
            Financeiro
          </button>

          <button
            type="button"
            className={
              abaAtiva ===
              "pacientes"
                ? "active"
                : ""
            }
            onClick={() =>
              setAbaAtiva(
                "pacientes",
              )
            }
          >
            <FiUsers />
            Pacientes
          </button>

          <button
            type="button"
            className={
              abaAtiva ===
              "agenda"
                ? "active"
                : ""
            }
            onClick={() =>
              setAbaAtiva(
                "agenda",
              )
            }
          >
            <FiCalendar />
            Agenda
          </button>

          <button
            type="button"
            className={
              abaAtiva ===
              "orcamentos"
                ? "active"
                : ""
            }
            onClick={() =>
              setAbaAtiva(
                "orcamentos",
              )
            }
          >
            <FiFileText />
            Orçamentos
          </button>

          <button
            type="button"
            className={
              abaAtiva ===
              "procedimentos"
                ? "active"
                : ""
            }
            onClick={() =>
              setAbaAtiva(
                "procedimentos",
              )
            }
          >
            <FiBarChart2 />
            Procedimentos
          </button>

          <button
            type="button"
            className={
              abaAtiva ===
              "producaoRepasses"
                ? "active"
                : ""
            }
            onClick={() =>
              setAbaAtiva(
                "producaoRepasses",
              )
            }
          >
            <FiBarChart2 />
            Produção e repasses
          </button>
          <button
            type="button"
            className={
              abaAtiva ===
              "estoque"
                ? "active"
                : ""
            }
            onClick={() =>
              setAbaAtiva(
                "estoque",
              )
            }
          >
            <FiPackage />
            Estoque
          </button>
        </div>

        {abaAtiva ===
          "financeiro" && (
          <div className="management-report-detail-grid">
            <article className="management-report-card">
              <div className="management-report-card-header">
                <div>
                  <span>
                    Entradas
                  </span>

                  <h2>
                    Recebimentos
                  </h2>
                </div>
              </div>

              <div className="management-report-table-wrapper">
                <table>
                  <thead>
                    <tr>
                      <th>Data</th>
                      <th>Paciente</th>
                      <th>Forma</th>
                      <th>Valor</th>
                    </tr>
                  </thead>

                  <tbody>
                    {relatorio
                      .financeiro
                      .recebimentos
                      .slice(
                        0,
                        20,
                      )
                      .map(
                        (
                          item,
                        ) => (
                          <tr
                            key={
                              item.id
                            }
                          >
                            <td>
                              {formatarData(
                                item.dataPagamento,
                              )}
                            </td>

                            <td>
                              {item
                                .paciente
                                ?.nome ||
                                "Não informado"}
                            </td>

                            <td>
                              {formatarEnum(
                                item.formaPagamento,
                              )}
                            </td>

                            <td className="value-positive">
                              {formatarMoeda(
                                item.valor,
                              )}
                            </td>
                          </tr>
                        ),
                      )}
                  </tbody>
                </table>
              </div>
            </article>

            <article className="management-report-card">
              <div className="management-report-card-header">
                <div>
                  <span>
                    Saídas
                  </span>

                  <h2>
                    Pagamentos
                  </h2>
                </div>
              </div>

              <div className="management-report-table-wrapper">
                <table>
                  <thead>
                    <tr>
                      <th>Data</th>
                      <th>Descrição</th>
                      <th>Categoria</th>
                      <th>Valor</th>
                    </tr>
                  </thead>

                  <tbody>
                    {relatorio
                      .financeiro
                      .pagamentos
                      .slice(
                        0,
                        20,
                      )
                      .map(
                        (
                          item,
                        ) => (
                          <tr
                            key={
                              item.id
                            }
                          >
                            <td>
                              {formatarData(
                                item.dataPagamento,
                              )}
                            </td>

                            <td>
                              {item.descricao}
                            </td>

                            <td>
                              {item
                                .categoria
                                ?.nome ||
                                "Não informada"}
                            </td>

                            <td className="value-expense">
                              {formatarMoeda(
                                item.valor,
                              )}
                            </td>
                          </tr>
                        ),
                      )}
                  </tbody>
                </table>
              </div>
            </article>
          </div>
        )}

        {abaAtiva ===
          "pacientes" && (
          <article className="management-report-card">
            <div className="management-report-card-header">
              <div>
                <span>
                  Relacionamento
                </span>

                <h2>
                  Pacientes cadastrados no período
                </h2>
              </div>

              <strong className="management-report-count">
                {formatarNumero(
                  relatorio
                    .pacientes
                    .totalNovos,
                )}
              </strong>
            </div>

            <div className="management-report-table-wrapper">
              <table>
                <thead>
                  <tr>
                    <th>Cadastro</th>
                    <th>Paciente</th>
                    <th>Status</th>
                    <th>Classificação</th>
                    <th>Origem</th>
                    <th>Responsável</th>
                    <th>NPS</th>
                  </tr>
                </thead>

                <tbody>
                  {relatorio
                    .pacientes
                    .itens
                    .slice(
                      0,
                      30,
                    )
                    .map(
                      (
                        paciente,
                      ) => (
                        <tr
                          key={
                            paciente.id
                          }
                        >
                          <td>
                            {formatarData(
                              paciente.createdAt,
                            )}
                          </td>

                          <td>
                            <strong>
                              {paciente.nome}
                            </strong>

                            <small>
                              {paciente.cidade ||
                                paciente.whatsapp ||
                                "Sem localização"}
                            </small>
                          </td>

                          <td>
                            <span
                              className={`management-report-status status-${classeStatus(
                                paciente.statusPaciente,
                              )}`}
                            >
                              {formatarEnum(
                                paciente.statusPaciente,
                              )}
                            </span>
                          </td>

                          <td>
                            {formatarEnum(
                              paciente.classificacaoPaciente,
                            )}
                          </td>

                          <td>
                            {paciente
                              .origemPaciente
                              ?.nome ||
                              "Não informada"}
                          </td>

                          <td>
                            {paciente
                              .responsavelAtendimento
                              ?.nome ||
                              "Não definido"}
                          </td>

                          <td>
                            {paciente.nps ===
                            null
                              ? "--"
                              : `${paciente.nps}/10`}
                          </td>
                        </tr>
                      ),
                    )}
                </tbody>
              </table>
            </div>
          </article>
        )}

        {abaAtiva ===
          "agenda" && (
          <article className="management-report-card">
            <div className="management-report-card-header">
              <div>
                <span>
                  Atendimentos
                </span>

                <h2>
                  Agenda do período
                </h2>
              </div>

              <strong className="management-report-count">
                {formatarNumero(
                  relatorio
                    .agenda
                    .total,
                )}
              </strong>
            </div>

            <div className="management-report-table-wrapper">
              <table>
                <thead>
                  <tr>
                    <th>Data e hora</th>
                    <th>Paciente</th>
                    <th>Procedimento</th>
                    <th>Profissional</th>
                    <th>Tipo</th>
                    <th>Status</th>
                  </tr>
                </thead>

                <tbody>
                  {relatorio
                    .agenda
                    .itens
                    .slice(
                      0,
                      30,
                    )
                    .map(
                      (
                        item,
                      ) => (
                        <tr
                          key={
                            item.id
                          }
                        >
                          <td>
                            {formatarDataHora(
                              item.inicio,
                            )}
                          </td>

                          <td>
                            {item
                              .paciente
                              ?.nome ||
                              "Não informado"}
                          </td>

                          <td>
                            {item.procedimento ||
                              item.titulo}
                          </td>

                          <td>
                            {item
                              .profissional
                              ?.nome ||
                              "Não definido"}
                          </td>

                          <td>
                            {formatarEnum(
                              item.tipo,
                            )}
                          </td>

                          <td>
                            <span
                              className={`management-report-status status-${classeStatus(
                                item.status,
                              )}`}
                            >
                              {formatarEnum(
                                item.status,
                              )}
                            </span>
                          </td>
                        </tr>
                      ),
                    )}
                </tbody>
              </table>
            </div>
          </article>
        )}

        {abaAtiva ===
          "orcamentos" && (
          <article className="management-report-card">
            <div className="management-report-card-header">
              <div>
                <span>
                  Comercial
                </span>

                <h2>
                  Orçamentos do período
                </h2>
              </div>

              <strong className="management-report-count">
                {formatarMoeda(
                  relatorio
                    .orcamentos
                    .valorTotal,
                )}
              </strong>
            </div>

            <div className="management-report-table-wrapper">
              <table>
                <thead>
                  <tr>
                    <th>Data</th>
                    <th>Paciente</th>
                    <th>Título</th>
                    <th>Status</th>
                    <th>Forma de pagamento</th>
                    <th>Valor</th>
                  </tr>
                </thead>

                <tbody>
                  {relatorio
                    .orcamentos
                    .itens
                    .slice(
                      0,
                      30,
                    )
                    .map(
                      (
                        item,
                      ) => (
                        <tr
                          key={
                            item.id
                          }
                        >
                          <td>
                            {formatarData(
                              item.data,
                            )}
                          </td>

                          <td>
                            {item
                              .paciente
                              ?.nome ||
                              "Não informado"}
                          </td>

                          <td>
                            {item.titulo ||
                              "Orçamento"}
                          </td>

                          <td>
                            <span
                              className={`management-report-status status-${classeStatus(
                                item.status,
                              )}`}
                            >
                              {formatarEnum(
                                item.status,
                              )}
                            </span>
                          </td>

                          <td>
                            {item.formaPagamento ||
                              "Não informada"}
                          </td>

                          <td>
                            {formatarMoeda(
                              item.valor,
                            )}
                          </td>
                        </tr>
                      ),
                    )}
                </tbody>
              </table>
            </div>
          </article>
        )}

        {abaAtiva ===
          "procedimentos" && (
          <article className="management-report-card">
            <div className="management-report-card-header">
              <div>
                <span>
                  Produção clínica
                </span>

                <h2>
                  Ranking de procedimentos
                </h2>
              </div>

              <strong className="management-report-count">
                {formatarNumero(
                  relatorio
                    .procedimentos
                    .totalCatalogados,
                )}
              </strong>
            </div>

            <div className="management-report-table-wrapper">
              <table>
                <thead>
                  <tr>
                    <th>Procedimento</th>
                    <th>Categoria</th>
                    <th>Atendimentos</th>
                    <th>Qtd. orçada</th>
                    <th>Valor orçado</th>
                    <th>Custo estimado</th>
                    <th>Margem estimada</th>
                  </tr>
                </thead>

                <tbody>
                  {relatorio
                    .procedimentos
                    .ranking
                    .slice(
                      0,
                      30,
                    )
                    .map(
                      (
                        item,
                      ) => (
                        <tr
                          key={
                            item.nome
                          }
                        >
                          <td>
                            <strong>
                              {item.nome}
                            </strong>
                          </td>

                          <td>
                            {item.categoria ||
                              "Não informada"}
                          </td>

                          <td>
                            {formatarNumero(
                              item.atendimentos,
                            )}
                          </td>

                          <td>
                            {formatarNumero(
                              item.quantidadeOrcada,
                            )}
                          </td>

                          <td>
                            {formatarMoeda(
                              item.valorOrcado,
                            )}
                          </td>

                          <td>
                            {item.custoEstimado ===
                            null
                              ? "--"
                              : formatarMoeda(
                                  item.custoEstimado,
                                )}
                          </td>

                          <td>
                            {item.margemEstimada ===
                            null
                              ? "--"
                              : formatarMoeda(
                                  item.margemEstimada,
                                )}
                          </td>
                        </tr>
                      ),
                    )}
                </tbody>
              </table>
            </div>

            <p className="management-report-observation">
              {relatorio
                .procedimentos
                .observacao}
            </p>
          </article>
        )}

        {abaAtiva ===
          "producaoRepasses" && (
          <RelatorioProducaoRepasses
            dados={
              relatorio.producaoRepasses
            }
          />
        )}
        {abaAtiva ===
          "estoque" && (
          <article className="management-report-card">
            <div className="management-report-card-header">
              <div>
                <span>
                  Materiais e produtos
                </span>

                <h2>
                  Posição atual do estoque
                </h2>
              </div>

              <strong className="management-report-count">
                {formatarMoeda(
                  relatorio
                    .estoque
                    .resumo
                    .valorAtual,
                )}
              </strong>
            </div>

            <div className="management-report-table-wrapper">
              <table>
                <thead>
                  <tr>
                    <th>Produto</th>
                    <th>Categoria</th>
                    <th>Estoque atual</th>
                    <th>Estoque mínimo</th>
                    <th>Custo unitário</th>
                    <th>Valor do estoque</th>
                    <th>Validade</th>
                    <th>Situação</th>
                  </tr>
                </thead>

                <tbody>
                  {relatorio
                    .estoque
                    .produtos
                    .slice(
                      0,
                      40,
                    )
                    .map(
                      (
                        produto,
                      ) => (
                        <tr
                          key={
                            produto.id
                          }
                        >
                          <td>
                            <strong>
                              {produto.nome}
                            </strong>

                            <small>
                              {produto.codigoInterno ||
                                produto.marca ||
                                "Sem código"}
                            </small>
                          </td>

                          <td>
                            {produto.categoria}
                          </td>

                          <td>
                            {formatarNumero(
                              produto.estoqueAtual,
                            )}{" "}
                            {produto.unidadeMedida}
                          </td>

                          <td>
                            {formatarNumero(
                              produto.estoqueMinimo,
                            )}
                          </td>

                          <td>
                            {formatarMoeda(
                              produto.custoUnitario,
                            )}
                          </td>

                          <td>
                            {formatarMoeda(
                              produto.valorEstoque,
                            )}
                          </td>

                          <td>
                            {formatarData(
                              produto.dataValidade,
                            )}
                          </td>

                          <td>
                            {produto.abaixoMinimo ? (
                              <span className="management-report-status status-alerta">
                                Abaixo do mínimo
                              </span>
                            ) : (
                              <span className="management-report-status status-ativo">
                                Regular
                              </span>
                            )}
                          </td>
                        </tr>
                      ),
                    )}
                </tbody>
              </table>
            </div>

            <p className="management-report-observation">
              {relatorio
                .estoque
                .observacao}
            </p>
          </article>
        )}
      </section>
    </main>
  );
}

export default Relatorios;