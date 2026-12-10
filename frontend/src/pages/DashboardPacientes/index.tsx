import {
  type FormEvent,
  useEffect,
  useMemo,
  useState,
} from "react";

import axios from "axios";

import type {
  ApexOptions,
} from "apexcharts";

import ReactApexChart from "react-apexcharts";

import {
  FiActivity,
  FiAlertCircle,
  FiArrowDown,
  FiArrowRight,
  FiArrowUp,
  FiBarChart2,
  FiCalendar,
  FiCheckCircle,
  FiClock,
  FiDollarSign,
  FiGift,
  FiPieChart,
  FiRefreshCw,
  FiStar,
  FiTrendingUp,
  FiUserCheck,
  FiUserPlus,
  FiUsers,
} from "react-icons/fi";

import type {
  IconType,
} from "react-icons";

import {
  Link,
} from "react-router-dom";

import api from "../../services/api";
import { obterCorPrincipalTema } from "../../utils/tema";

import type {
  DashboardPacientes as DashboardPacientesType,
  PacienteResumoDashboard,
} from "../../types/dashboard-pacientes";

import "./dashboard-pacientes.css";

interface FiltroPeriodo {
  dataInicio: string;
  dataFim: string;
}

interface CardKpiProps {
  titulo: string;
  valor: string;
  descricao: string;
  Icone: IconType;
  destaque?: boolean;
}

const coresGraficos = [
  obterCorPrincipalTema(),
  "#6f7a72",
  "#b9bcb3",
  "#d9c69c",
  "#909a93",
];

function obterDataLocal(
  data: Date,
) {
  const dataLocal =
    new Date(
      data.getTime() -
        data.getTimezoneOffset() *
          60 *
          1000,
    );

  return dataLocal
    .toISOString()
    .slice(0, 10);
}

function criarFiltroInicial():
  FiltroPeriodo {
  const hoje =
    new Date();

  const primeiroDia =
    new Date(
      hoje.getFullYear(),
      hoje.getMonth(),
      1,
    );

  return {
    dataInicio:
      obterDataLocal(
        primeiroDia,
      ),

    dataFim:
      obterDataLocal(
        hoje,
      ),
  };
}

function formatarMoeda(
  valor: number,
) {
  return new Intl.NumberFormat(
    "pt-BR",
    {
      style: "currency",
      currency: "BRL",
    },
  ).format(valor);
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
  ).format(valor)}%`;
}

function formatarNumero(
  valor: number,
) {
  return new Intl.NumberFormat(
    "pt-BR",
  ).format(valor);
}

function formatarData(
  valor:
    | string
    | null
    | undefined,
) {
  if (!valor) {
    return "Nao informada";
  }

  return new Intl.DateTimeFormat(
    "pt-BR",
    {
      timeZone: "UTC",
    },
  ).format(
    new Date(valor),
  );
}

function obterContato(
  paciente:
    PacienteResumoDashboard,
) {
  return (
    paciente.whatsapp ||
    paciente.telefone ||
    paciente.email ||
    "Contato nao informado"
  );
}

function CardKpi({
  titulo,
  valor,
  descricao,
  Icone,
  destaque = false,
}: CardKpiProps) {
  return (
    <article
      className={`patients-kpi-card ${
        destaque
          ? "patients-kpi-highlight"
          : ""
      }`}
    >
      <div className="patients-kpi-icon">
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

function DashboardPacientes() {
  const [
    filtro,
    setFiltro,
  ] =
    useState<FiltroPeriodo>(
      criarFiltroInicial,
    );

  const [
    dashboard,
    setDashboard,
  ] =
    useState<DashboardPacientesType | null>(
      null,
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

  async function carregarDashboard(
    filtroAtual =
      filtro,
    primeiraCarga =
      false,
  ) {
    try {
      if (primeiraCarga) {
        setCarregando(true);
      } else {
        setAtualizando(true);
      }

      setErro("");

      const response =
        await api.get<DashboardPacientesType>(
          "/pacientes/dashboard/geral",
          {
            params:
              filtroAtual,
          },
        );

      setDashboard(
        response.data,
      );
    } catch (error) {
      console.error(error);

      if (
        axios.isAxiosError(
          error,
        )
      ) {
        setErro(
          error.response?.data?.erro ||
            "Nao foi possivel carregar o Dashboard de Pacientes.",
        );
      } else {
        setErro(
          "Nao foi possivel carregar o Dashboard de Pacientes.",
        );
      }
    } finally {
      setCarregando(false);
      setAtualizando(false);
    }
  }

  useEffect(() => {
    void carregarDashboard(
      filtro,
      true,
    );
  }, []);

  function aplicarFiltro(
    event:
      FormEvent,
  ) {
    event.preventDefault();

    void carregarDashboard();
  }

  const opcoesNovosPacientes =
    useMemo<ApexOptions>(
      () => ({
        chart: {
          type:
            "area",

          toolbar: {
            show:
              false,
          },

          fontFamily:
            "inherit",

          zoom: {
            enabled:
              false,
          },
        },

        colors: [
          obterCorPrincipalTema(),
        ],

        stroke: {
          curve:
            "smooth",

          width:
            3,
        },

        fill: {
          type:
            "gradient",

          gradient: {
            shadeIntensity:
              0.2,

            opacityFrom:
              0.4,

            opacityTo:
              0.04,

            stops: [
              0,
              90,
              100,
            ],
          },
        },

        dataLabels: {
          enabled:
            false,
        },

        grid: {
          borderColor:
            "rgba(185, 188, 179, 0.35)",

          strokeDashArray:
            4,
        },

        xaxis: {
          categories:
            dashboard
              ?.graficos
              .novosPacientes
              .map(
                (
                  item,
                ) =>
                  item.mes,
              ) ||
            [],

          labels: {
            style: {
              colors:
                "#6f7a72",
            },
          },

          axisBorder: {
            show:
              false,
          },

          axisTicks: {
            show:
              false,
          },
        },

        yaxis: {
          min:
            0,

          forceNiceScale:
            true,

          labels: {
            formatter: (
              valor,
            ) =>
              String(
                Math.round(
                  valor,
                ),
              ),

            style: {
              colors:
                "#6f7a72",
            },
          },
        },

        tooltip: {
          y: {
            formatter: (
              valor,
            ) =>
              `${formatarNumero(
                valor,
              )} paciente(s)`,
          },
        },
      }),
      [
        dashboard,
      ],
    );

  function criarOpcoesRosca(
    nomes: string[],
  ): ApexOptions {
    return {
      chart: {
        type:
          "donut",

        toolbar: {
          show:
            false,
        },

        fontFamily:
          "inherit",
      },

      labels:
        nomes,

      colors:
        coresGraficos,

      stroke: {
        width:
          3,

        colors: [
          "#ffffff",
        ],
      },

      dataLabels: {
        enabled:
          false,
      },

      legend: {
        position:
          "bottom",

        fontSize:
          "11px",

        labels: {
          colors:
            "#657068",
        },

        markers: {
          size:
            6,
        },
      },

      plotOptions: {
        pie: {
          donut: {
            size:
              "70%",

            labels: {
              show:
                true,

              name: {
                show:
                  true,

                color:
                  "#6f7a72",
              },

              value: {
                show:
                  true,

                color:
                  "#59635d",

                fontWeight:
                  800,
              },

              total: {
                show:
                  true,

                label:
                  "Total",

                color:
                  "#6f7a72",

                formatter: (
                  contexto,
                ) =>
                  formatarNumero(
                    contexto.globals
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
    };
  }

  function criarOpcoesBarras(
    categorias:
      string[],
    horizontal =
      false,
  ): ApexOptions {
    return {
      chart: {
        type:
          "bar",

        toolbar: {
          show:
            false,
        },

        fontFamily:
          "inherit",
      },

      colors: [
        obterCorPrincipalTema(),
      ],

      plotOptions: {
        bar: {
          horizontal,

          borderRadius:
            6,

          columnWidth:
            "48%",

          distributed:
            false,
        },
      },

      dataLabels: {
        enabled:
          false,
      },

      grid: {
        borderColor:
          "rgba(185, 188, 179, 0.35)",

        strokeDashArray:
          4,
      },

      xaxis: {
        categories: categorias,
        labels: {
          trim:
            true,

          style: {
            colors:
              "#6f7a72",
          },
        },

        axisBorder: {
          show:
            false,
        },

        axisTicks: {
          show:
            false,
        },
      },

      yaxis: {
        labels: {
          style: {
            colors:
              "#6f7a72",
          },
        },
      },

      tooltip: {
        y: {
          formatter: (
            valor,
          ) =>
            `${formatarNumero(
              valor,
            )} paciente(s)`,
        },
      },
    };
  }

  if (
    carregando
  ) {
    return (
      <main className="patients-dashboard-page">
        <div className="patients-dashboard-loading">
          <FiRefreshCw />

          <strong>
            {"Carregando Dashboard de Pacientes..."}
          </strong>
        </div>
      </main>
    );
  }

  if (
    !dashboard
  ) {
    return (
      <main className="patients-dashboard-page">
        <div className="patients-dashboard-empty">
          <FiAlertCircle />

          <strong>
            {"Dashboard indisponivel"}
          </strong>

          <span>
            {erro ||
              "Nao foi possivel consultar os indicadores."}
          </span>

          <button
            type="button"
            onClick={() =>
              void carregarDashboard(
                filtro,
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

  const crescimento =
    dashboard.resumo
      .crescimentoNovosPacientes;

  return (
    <main className="patients-dashboard-page">
      <header className="patients-dashboard-header">
        <div>
          <span className="patients-dashboard-eyebrow">
            {"Gestao de relacionamento"}
          </span>

          <h1>
            Dashboard de Pacientes
          </h1>

          <p>
            {
              "Vis\u00e3o completa da base de pacientes, fideliza\u00e7\u00e3o, origem, agenda e receita."
            }
          </p>
        </div>

        <Link
          to="/pacientes"
          className="patients-dashboard-primary-link"
        >
          <FiUsers />

          Gerenciar pacientes

          <FiArrowRight />
        </Link>
      </header>

      <form
        className="patients-dashboard-filter"
        onSubmit={
          aplicarFiltro
        }
      >
        <label>
          <span>
            Data inicial
          </span>

          <input
            type="date"
            value={
              filtro.dataInicio
            }
            onChange={(
              event,
            ) =>
              setFiltro(
                (
                  atual,
                ) => ({
                  ...atual,

                  dataInicio:
                    event.target
                      .value,
                }),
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
              filtro.dataFim
            }
            onChange={(
              event,
            ) =>
              setFiltro(
                (
                  atual,
                ) => ({
                  ...atual,

                  dataFim:
                    event.target
                      .value,
                }),
              )
            }
          />
        </label>

        <button
          type="submit"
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
            : "Atualizar dashboard"}
        </button>
      </form>

      {erro && (
        <div className="patients-dashboard-alert">
          <FiAlertCircle />

          {erro}
        </div>
      )}

      <section className="patients-dashboard-kpis">
        <CardKpi
          titulo="Total de pacientes"
          valor={
            formatarNumero(
              dashboard
                .resumo
                .totalPacientes,
            )
          }
          descricao="Base completa cadastrada"
          Icone={
            FiUsers
          }
          destaque
        />

        <CardKpi
          titulo="Pacientes ativos"
          valor={
            formatarNumero(
              dashboard
                .resumo
                .pacientesAtivos,
            )
          }
          descricao="Relacionamento ativo"
          Icone={
            FiUserCheck
          }
        />

        <CardKpi
          titulo="Novos no periodo"
          valor={
            formatarNumero(
              dashboard
                .resumo
                .novosPacientes,
            )
          }
          descricao={
            crescimento >=
            0
              ? `Crescimento de ${formatarPercentual(
                  crescimento,
                )}`
              : `Reducao de ${formatarPercentual(
                  Math.abs(
                    crescimento,
                  ),
                )}`
          }
          Icone={
            FiUserPlus
          }
        />

        <CardKpi
          titulo="NPS medio"
          valor={
            dashboard
              .resumo
              .npsMedio ===
            null
              ? "--"
              : `${dashboard.resumo.npsMedio}/10`
          }
          descricao={`${formatarNumero(
            dashboard
              .resumo
              .avaliacoesNps,
          )} avaliacao(oes)`}
          Icone={
            FiStar
          }
        />

        <CardKpi
          titulo="Receita do periodo"
          valor={
            formatarMoeda(
              dashboard
                .resumo
                .receitaPeriodo,
            )
          }
          descricao="Pagamentos nao estornados"
          Icone={
            FiDollarSign
          }
          destaque
        />

        <CardKpi
          titulo="Ticket medio"
          valor={
            formatarMoeda(
              dashboard
                .resumo
                .ticketMedioPaciente,
            )
          }
          descricao="Por paciente pagante"
          Icone={
            FiTrendingUp
          }
        />

        <CardKpi
          titulo="Comparecimento"
          valor={
            formatarPercentual(
              dashboard
                .resumo
                .taxaComparecimento,
            )
          }
          descricao="Atendidos sobre atendidos e faltas"
          Icone={
            FiCheckCircle
          }
        />

        <CardKpi
          titulo="Taxa de retorno"
          valor={
            formatarPercentual(
              dashboard
                .resumo
                .taxaRetorno,
            )
          }
          descricao="Pacientes com dois ou mais atendimentos"
          Icone={
            FiActivity
          }
        />
      </section>

      <section className="patients-dashboard-main-grid">
        <article className="patients-dashboard-card patients-dashboard-card-wide">
          <div className="patients-dashboard-card-header">
            <div>
              <span>
                {"Evolu\u00e7\u00e3o"}
              </span>

              <h2>
                {"Novos pacientes por m\u00eas"}
              </h2>

              <p>
                Ultimos doze meses com base na data de cadastro.
              </p>
            </div>

            <div
              className={`patients-growth-badge ${
                crescimento >=
                0
                  ? "positive"
                  : "negative"
              }`}
            >
              {crescimento >=
              0 ? (
                <FiArrowUp />
              ) : (
                <FiArrowDown />
              )}

              {formatarPercentual(
                Math.abs(
                  crescimento,
                ),
              )}
            </div>
          </div>

          <ReactApexChart
            type="area"
            height={330}
            options={
              opcoesNovosPacientes
            }
            series={[
              {
                name:
                  "Novos pacientes",

                data:
                  dashboard
                    .graficos
                    .novosPacientes
                    .map(
                      (
                        item,
                      ) =>
                        item.quantidade,
                    ),
              },
            ]}
          />
        </article>

        <article className="patients-dashboard-card">
          <div className="patients-dashboard-card-header">
            <div>
              <span>
                Base de pacientes
              </span>

              <h2>
                Status
              </h2>
            </div>

            <FiPieChart />
          </div>

          <ReactApexChart
            type="donut"
            height={310}
            options={
              criarOpcoesRosca(
                dashboard
                  .graficos
                  .status
                  .map(
                    (
                      item,
                    ) =>
                      item.nome,
                  ),
              )
            }
            series={
              dashboard
                .graficos
                .status
                .map(
                  (
                    item,
                  ) =>
                    item.quantidade,
                )
            }
          />
        </article>

        <article className="patients-dashboard-card">
          <div className="patients-dashboard-card-header">
            <div>
              <span>
                Fidelidade
              </span>

              <h2>
                {
                  "Classifica\u00e7\u00e3o"
                }
              </h2>
            </div>

            <FiStar />
          </div>

          <ReactApexChart
            type="donut"
            height={310}
            options={
              criarOpcoesRosca(
                dashboard
                  .graficos
                  .classificacao
                  .map(
                    (
                      item,
                    ) =>
                      item.nome,
                  ),
              )
            }
            series={
              dashboard
                .graficos
                .classificacao
                .map(
                  (
                    item,
                  ) =>
                    item.quantidade,
                )
            }
          />
        </article>
      </section>

      <section className="patients-dashboard-chart-grid">
        <article className="patients-dashboard-card">
          <div className="patients-dashboard-card-header">
            <div>
              <span>
                Marketing
              </span>

              <h2>
                Origens dos pacientes
              </h2>
            </div>

            <FiTrendingUp />
          </div>

          {dashboard
            .graficos
            .origens
            .length ===
          0 ? (
            <div className="patients-dashboard-no-data">
              Nenhuma origem encontrada no periodo.
            </div>
          ) : (
            <ReactApexChart
              type="bar"
              height={330}
              options={
                criarOpcoesBarras(
                  dashboard
                    .graficos
                    .origens
                    .map(
                      (
                        item,
                      ) =>
                        item.nome,
                    ),
                  true,
                )
              }
              series={[
                {
                  name:
                    "Pacientes",

                  data:
                    dashboard
                      .graficos
                      .origens
                      .map(
                        (
                          item,
                        ) =>
                          item.quantidade,
                      ),
                },
              ]}
            />
          )}
        </article>

        <article className="patients-dashboard-card">
          <div className="patients-dashboard-card-header">
            <div>
              <span>
                {"Localiza\u00e7\u00e3o"}
              </span>

              <h2>
                Pacientes por cidade
              </h2>
            </div>

            <FiBarChart2 />
          </div>

          {dashboard
            .graficos
            .cidades
            .length ===
          0 ? (
            <div className="patients-dashboard-no-data">
              Nenhuma cidade encontrada no periodo.
            </div>
          ) : (
            <ReactApexChart
              type="bar"
              height={330}
              options={
                criarOpcoesBarras(
                  dashboard
                    .graficos
                    .cidades
                    .map(
                      (
                        item,
                      ) =>
                        item.nome,
                    ),
                  true,
                )
              }
              series={[
                {
                  name:
                    "Pacientes",

                  data:
                    dashboard
                      .graficos
                      .cidades
                      .map(
                        (
                          item,
                        ) =>
                          item.quantidade,
                      ),
                },
              ]}
            />
          )}
        </article>

        <article className="patients-dashboard-card">
          <div className="patients-dashboard-card-header">
            <div>
              <span>
                Clinica
              </span>

              <h2>
                Procedimentos realizados
              </h2>
            </div>

            <FiActivity />
          </div>

          {dashboard
            .graficos
            .procedimentos
            .length ===
          0 ? (
            <div className="patients-dashboard-no-data">
              Nenhum procedimento atendido no periodo.
            </div>
          ) : (
            <ReactApexChart
              type="bar"
              height={330}
              options={
                criarOpcoesBarras(
                  dashboard
                    .graficos
                    .procedimentos
                    .map(
                      (
                        item,
                      ) =>
                        item.nome,
                    ),
                  true,
                )
              }
              series={[
                {
                  name:
                    "Atendimentos",

                  data:
                    dashboard
                      .graficos
                      .procedimentos
                      .map(
                        (
                          item,
                        ) =>
                          item.quantidade,
                      ),
                },
              ]}
            />
          )}
        </article>
      </section>

      <section className="patients-dashboard-summary-grid">
        <article className="patients-dashboard-card patients-summary-card">
          <div className="patients-dashboard-card-header">
            <div>
              <span>
                Agenda
              </span>

              <h2>
                Resumo de atendimentos
              </h2>
            </div>

            <FiCalendar />
          </div>

          <div className="patients-summary-grid">
            <div>
              <span>
                Total
              </span>

              <strong>
                {formatarNumero(
                  dashboard
                    .agenda
                    .total,
                )}
              </strong>
            </div>

            <div>
              <span>
                Confirmados
              </span>

              <strong>
                {formatarNumero(
                  dashboard
                    .agenda
                    .confirmados,
                )}
              </strong>
            </div>

            <div>
              <span>
                Atendidos
              </span>

              <strong>
                {formatarNumero(
                  dashboard
                    .agenda
                    .atendidos,
                )}
              </strong>
            </div>

            <div>
              <span>
                Faltas
              </span>

              <strong>
                {formatarNumero(
                  dashboard
                    .agenda
                    .faltas,
                )}
              </strong>
            </div>

            <div>
              <span>
                Cancelados
              </span>

              <strong>
                {formatarNumero(
                  dashboard
                    .agenda
                    .cancelados,
                )}
              </strong>
            </div>
          </div>
        </article>

        <article className="patients-dashboard-card patients-summary-card">
          <div className="patients-dashboard-card-header">
            <div>
              <span>
                {
                  "Or\u00e7amentos"
                }
              </span>

              <h2>
                {
                  "Convers\u00e3o comercial"
                }
              </h2>
            </div>

            <FiTrendingUp />
          </div>

          <div className="patients-budget-conversion">
            <strong>
              {formatarPercentual(
                dashboard
                  .orcamentos
                  .taxaConversao,
              )}
            </strong>

            <span>
              {
                "Taxa de convers\u00e3o dos or\u00e7amentos decididos"
              }
            </span>
          </div>

          <div className="patients-summary-grid patients-summary-grid--quatro">
            <div>
              <span>
                Total
              </span>

              <strong>
                {formatarNumero(
                  dashboard
                    .orcamentos
                    .total,
                )}
              </strong>
            </div>

            <div>
              <span>
                Aprovados
              </span>

              <strong>
                {formatarNumero(
                  dashboard
                    .orcamentos
                    .aprovados,
                )}
              </strong>
            </div>

            <div>
              <span>
                Enviados
              </span>

              <strong>
                {formatarNumero(
                  dashboard
                    .orcamentos
                    .enviados,
                )}
              </strong>
            </div>

            <div>
              <span>
                Recusados
              </span>

              <strong>
                {formatarNumero(
                  dashboard
                    .orcamentos
                    .recusados,
                )}
              </strong>
            </div>
          </div>
        </article>
      </section>

      <section className="patients-dashboard-list-grid">
        <article className="patients-dashboard-card">
          <div className="patients-dashboard-card-header">
            <div>
              <span>
                Relacionamento
              </span>

              <h2>
                Aniversariantes
              </h2>
            </div>

            <FiGift />
          </div>

          <div className="patients-dashboard-list">
            {dashboard
              .listas
              .aniversariantes
              .length ===
            0 ? (
              <div className="patients-dashboard-no-data">
                Nenhum aniversariante encontrado.
              </div>
            ) : (
              dashboard
                .listas
                .aniversariantes
                .map(
                  (
                    aniversariante,
                  ) => (
                    <Link
                      key={
                        aniversariante.id
                      }
                      to={`/pacientes/${aniversariante.id}`}
                      className="patients-dashboard-list-item"
                    >
                      <div className="patients-list-avatar">
                        {aniversariante.nome
                          .charAt(0)
                          .toUpperCase()}
                      </div>

                      <div>
                        <strong>
                          {aniversariante.nome}
                        </strong>

                        <span>
                          {formatarData(
                            aniversariante
                              .proximoAniversario,
                          )}
                        </span>
                      </div>

                      <small>
                        {aniversariante.dias ===
                        0
                          ? "Hoje"
                          : `Em ${aniversariante.dias} dia(s)`}
                      </small>
                    </Link>
                  ),
                )
            )}
          </div>
        </article>

        <article className="patients-dashboard-card">
          <div className="patients-dashboard-card-header">
            <div>
              <span>
                {
                  "Pr\u00f3ximos contatos"
                }
              </span>

              <h2>
                Retornos previstos
              </h2>
            </div>

            <FiClock />
          </div>

          <div className="patients-dashboard-list">
            {dashboard
              .listas
              .retornosProximos
              .length ===
            0 ? (
              <div className="patients-dashboard-no-data">
                Nenhum retorno previsto para os proximos 30 dias.
              </div>
            ) : (
              dashboard
                .listas
                .retornosProximos
                .map(
                  (
                    retorno,
                  ) => (
                    <Link
                      key={
                        retorno
                          .paciente
                          .id
                      }
                      to={`/pacientes/${retorno.paciente.id}`}
                      className="patients-dashboard-list-item"
                    >
                      <div className="patients-list-avatar">
                        {retorno
                          .paciente
                          .nome
                          .charAt(0)
                          .toUpperCase()}
                      </div>

                      <div>
                        <strong>
                          {
                            retorno
                              .paciente
                              .nome
                          }
                        </strong>

                        <span>
                          {obterContato(
                            retorno.paciente,
                          )}
                        </span>
                      </div>

                      <small>
                        {formatarData(
                          retorno
                            .dataPrevistaRetorno,
                        )}
                      </small>
                    </Link>
                  ),
                )
            )}
          </div>
        </article>

        <article className="patients-dashboard-card">
          <div className="patients-dashboard-card-header">
            <div>
              <span>
                {
                  "Aten\u00e7\u00e3o"
                }
              </span>

              <h2>
                Retornos atrasados
              </h2>
            </div>

            <FiAlertCircle />
          </div>

          <div className="patients-dashboard-list">
            {dashboard
              .listas
              .retornosAtrasados
              .length ===
            0 ? (
              <div className="patients-dashboard-no-data">
                Nenhum retorno atrasado.
              </div>
            ) : (
              dashboard
                .listas
                .retornosAtrasados
                .map(
                  (
                    retorno,
                  ) => (
                    <Link
                      key={
                        retorno
                          .paciente
                          .id
                      }
                      to={`/pacientes/${retorno.paciente.id}`}
                      className="patients-dashboard-list-item patients-list-warning"
                    >
                      <div className="patients-list-avatar">
                        {retorno
                          .paciente
                          .nome
                          .charAt(0)
                          .toUpperCase()}
                      </div>

                      <div>
                        <strong>
                          {
                            retorno
                              .paciente
                              .nome
                          }
                        </strong>

                        <span>
                          {formatarData(
                            retorno
                              .dataPrevistaRetorno,
                          )}
                        </span>
                      </div>

                      <small>
                        {retorno.diasAtraso} dia(s)
                      </small>
                    </Link>
                  ),
                )
            )}
          </div>
        </article>

        <article className="patients-dashboard-card">
          <div className="patients-dashboard-card-header">
            <div>
              <span>
                Receita
              </span>

              <h2>
                Ranking de pacientes
              </h2>
            </div>

            <FiDollarSign />
          </div>

          <div className="patients-dashboard-ranking">
            {dashboard
              .listas
              .rankingPacientes
              .length ===
            0 ? (
              <div className="patients-dashboard-no-data">
                Nenhum pagamento encontrado no periodo.
              </div>
            ) : (
              dashboard
                .listas
                .rankingPacientes
                .map(
                  (
                    item,
                    indice,
                  ) => (
                    <Link
                      key={
                        item
                          .paciente
                          .id
                      }
                      to={`/pacientes/${item.paciente.id}`}
                      className="patients-ranking-item"
                    >
                      <span>
                        {indice +
                          1}
                      </span>

                      <div>
                        <strong>
                          {
                            item
                              .paciente
                              .nome
                          }
                        </strong>

                        <small>
                          {item.pagamentos} pagamento(s)
                        </small>
                      </div>

                      <b>
                        {formatarMoeda(
                          item.valor,
                        )}
                      </b>
                    </Link>
                  ),
                )
            )}
          </div>
        </article>

        <article className="patients-dashboard-card">
          <div className="patients-dashboard-card-header">
            <div>
              <span>
                {
                  "Aquisi\u00e7\u00e3o"
                }
              </span>

              <h2>
                Novos pacientes
              </h2>
            </div>

            <FiUserPlus />
          </div>

          <div className="patients-dashboard-list">
            {dashboard
              .listas
              .novosPacientes
              .length ===
            0 ? (
              <div className="patients-dashboard-no-data">
                Nenhum paciente cadastrado no periodo.
              </div>
            ) : (
              dashboard
                .listas
                .novosPacientes
                .map(
                  (
                    item,
                  ) => (
                    <Link
                      key={
                        item
                          .paciente
                          .id
                      }
                      to={`/pacientes/${item.paciente.id}`}
                      className="patients-dashboard-list-item"
                    >
                      <div className="patients-list-avatar">
                        {item
                          .paciente
                          .nome
                          .charAt(0)
                          .toUpperCase()}
                      </div>

                      <div>
                        <strong>
                          {
                            item
                              .paciente
                              .nome
                          }
                        </strong>

                        <span>
                          {item
                            .paciente
                            .origemPaciente
                            ?.nome ||
                            "Origem nao informada"}
                        </span>
                      </div>

                      <small>
                        {formatarData(
                          item.criadoEm,
                        )}
                      </small>
                    </Link>
                  ),
                )
            )}
          </div>
        </article>
      </section>
    </main>
  );
}

export default DashboardPacientes;
