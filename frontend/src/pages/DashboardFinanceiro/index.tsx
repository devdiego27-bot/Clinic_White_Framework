import {
  useEffect,
  useMemo,
  useState,
} from "react";

import type {
  FormEvent,
} from "react";

import axios from "axios";

import type {
  ApexOptions,
} from "apexcharts";

import ReactApexChart from "react-apexcharts";

import {
  FiAlertTriangle,
  FiArrowRight,
  FiCalendar,
  FiCheckCircle,
  FiClock,
  FiDollarSign,
  FiFileText,
  FiRefreshCw,
  FiTrendingUp,
  FiUsers,
} from "react-icons/fi";

import {
  Link,
} from "react-router-dom";

import api from "../../services/api";
import { useAuth } from "../../contexts/AuthContext";
import {
  moduloTenantHabilitado,
} from "../../services/tenant-contexto";
import type { ResumoAlertasEstoque } from "../../types/alertas-estoque";

import type {
  DashboardFinanceiro as DashboardFinanceiroType,
  PagamentoRecenteDashboard,
  ParcelaDashboardFinanceiro,
} from "../../types/dashboard-financeiro";

import type {
  FormaPagamentoFinanceiro,
} from "../../types/financeiro";

import "./dashboard-financeiro.css";

interface FiltroPeriodo {
  dataInicio: string;
  dataFim: string;
}

const nomesFormaPagamento: Record<
  FormaPagamentoFinanceiro,
  string
> = {
  DINHEIRO: "Dinheiro",
  PIX: "Pix",
  CARTAO_CREDITO:
    "Cartão de crédito",
  CARTAO_DEBITO:
    "Cartão de débito",
  BOLETO: "Boleto",
  TRANSFERENCIA:
    "Transferência",
  CHEQUE: "Cheque",
  MISTO: "Misto",
  OUTRO: "Outro",
};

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
  ).format(
    Number(
      valor || 0,
    ),
  );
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

  return new Intl.DateTimeFormat(
    "pt-BR",
    {
      timeZone: "UTC",
    },
  ).format(
    new Date(valor),
  );
}

function formatarDataHora(
  valor:
    | string
    | null
    | undefined,
) {
  if (!valor) {
    return "Não informada";
  }

  return new Intl.DateTimeFormat(
    "pt-BR",
    {
      dateStyle: "short",
      timeStyle: "short",
    },
  ).format(
    new Date(valor),
  );
}

function extrairMensagemErro(
  error: unknown,
) {
  if (
    axios.isAxiosError(
      error,
    )
  ) {
    const codigo =
      error.response?.data?.erro;

    // Nunca exibir o código interno cru para quem usa o sistema.
    if (codigo === "modulo_desabilitado_para_clinica") {
      return "Este módulo não está habilitado para esta clínica.";
    }

    return (
      codigo ||
      "Não foi possível carregar o dashboard financeiro."
    );
  }

  return "Não foi possível carregar o dashboard financeiro.";
}

function calcularDiasAteVencimento(
  valor: string,
) {
  const hoje =
    new Date();

  hoje.setHours(
    0,
    0,
    0,
    0,
  );

  const vencimento =
    new Date(valor);

  vencimento.setHours(
    0,
    0,
    0,
    0,
  );

  return Math.round(
    (
      vencimento.getTime() -
      hoje.getTime()
    ) /
      (
        1000 *
        60 *
        60 *
        24
      ),
  );
}

function obterTextoVencimento(
  parcela:
    ParcelaDashboardFinanceiro,
) {
  const dias =
    calcularDiasAteVencimento(
      parcela.vencimento,
    );

  if (
    dias === 0
  ) {
    return "Vence hoje";
  }

  if (
    dias === 1
  ) {
    return "Vence amanhã";
  }

  if (
    dias > 1
  ) {
    return `Vence em ${dias} dias`;
  }

  const diasAtraso =
    Math.abs(
      dias,
    );

  return diasAtraso === 1
    ? "Atrasada há 1 dia"
    : `Atrasada há ${diasAtraso} dias`;
}

function obterNomePaciente(
  nome:
    | string
    | null
    | undefined,
) {
  return (
    nome ||
    "Paciente sem nome"
  );
}

function DashboardFinanceiro() {
  const { areaAtiva, contextoTenant } = useAuth();

  // Estoque é módulo opcional: desligado, a seção de alertas some e o
  // dashboard não chama /estoque/alertas (que responderia 403).
  const estoqueHabilitado = moduloTenantHabilitado(
    contextoTenant?.modulos ?? null,
    "ESTOQUE",
  );
  const [
    dashboard,
    setDashboard,
  ] =
    useState<DashboardFinanceiroType | null>(
      null,
    );
  const [alertasEstoque, setAlertasEstoque] =
    useState<ResumoAlertasEstoque | null>(null);

  const [
    filtro,
    setFiltro,
  ] =
    useState<FiltroPeriodo>(
      criarFiltroInicial(),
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
    periodo:
      FiltroPeriodo,
    mostrarCarregamento = true,
  ) {
    try {
      if (
        mostrarCarregamento
      ) {
        setCarregando(
          true,
        );
      } else {
        setAtualizando(
          true,
        );
      }

      setErro("");

      const response = await api.get<DashboardFinanceiroType>(
        "/financeiro/dashboard",
        {
          params: {
            dataInicio:
              periodo.dataInicio,

            dataFim:
              periodo.dataFim,
          },
        },
      );

      setDashboard(
        response.data,
      );

      // Alertas de estoque são opcionais: se o módulo estiver desligado
      // para a clínica, a API responde 403 e a seção é escondida — sem
      // derrubar o dashboard financeiro nem exibir o código do erro.
      if (estoqueHabilitado) {
        try {
          const respostaAlertas = await api.get<ResumoAlertasEstoque>(
            "/estoque/alertas",
          );

          setAlertasEstoque(respostaAlertas.data);
        } catch (error) {
          if (
            !axios.isAxiosError(error) ||
            error.response?.data?.erro !==
              "modulo_desabilitado_para_clinica"
          ) {
            console.error(error);
          }

          setAlertasEstoque(null);
        }
      } else {
        setAlertasEstoque(null);
      }
    } catch (error) {
      console.error(
        error,
      );

      setErro(
        extrairMensagemErro(
          error,
        ),
      );
    } finally {
      setCarregando(
        false,
      );

      setAtualizando(
        false,
      );
    }
  }

  useEffect(() => {
    void carregarDashboard(
      filtro,
    );
  }, [areaAtiva]);

  function alterarFiltro(
    campo:
      keyof FiltroPeriodo,
    valor: string,
  ) {
    setFiltro(
      (
        estadoAtual,
      ) => ({
        ...estadoAtual,
        [campo]: valor,
      }),
    );
  }

  function aplicarFiltro(
    event: FormEvent,
  ) {
    event.preventDefault();

    void carregarDashboard(
      filtro,
      false,
    );
  }

  function usarMesAtual() {
    const novoFiltro =
      criarFiltroInicial();

    setFiltro(
      novoFiltro,
    );

    void carregarDashboard(
      novoFiltro,
      false,
    );
  }

  const seriesGrafico =
    useMemo(
      () => [
        {
          name:
            "Contratado",

          data:
            dashboard?.graficoMensal.map(
              (
                item,
              ) =>
                item.contratado,
            ) || [],
        },

        {
          name:
            "Recebido",

          data:
            dashboard?.graficoMensal.map(
              (
                item,
              ) =>
                item.recebido,
            ) || [],
        },
      ],
      [
        dashboard,
      ],
    );

  const opcoesGrafico =
    useMemo<ApexOptions>(
      () => ({
        chart: {
          type:
            "area",

          toolbar: {
            show:
              false,
          },

          zoom: {
            enabled:
              false,
          },

          fontFamily:
            "Inter, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif",
        },

        colors: [
          "#B38B49",
          "#4D9368",
        ],

        dataLabels: {
          enabled:
            false,
        },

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
              1,

            opacityFrom:
              0.26,

            opacityTo:
              0.03,

            stops: [
              0,
              90,
              100,
            ],
          },
        },

        grid: {
          borderColor:
            "#ECE6DD",

          strokeDashArray:
            4,

          padding: {
            left:
              4,

            right:
              12,
          },
        },

        xaxis: {
          categories:
            dashboard?.graficoMensal.map(
              (
                item,
              ) =>
                item.mes,
            ) || [],

          axisBorder: {
            show:
              false,
          },

          axisTicks: {
            show:
              false,
          },

          labels: {
            style: {
              colors:
                "#8C8479",

              fontSize:
                "10px",
            },
          },
        },

        yaxis: {
          labels: {
            formatter: (
              valor,
            ) =>
              new Intl.NumberFormat(
                "pt-BR",
                {
                  notation:
                    "compact",

                  maximumFractionDigits:
                    1,
                },
              ).format(
                valor,
              ),

            style: {
              colors:
                "#8C8479",

              fontSize:
                "10px",
            },
          },
        },

        tooltip: {
          y: {
            formatter: (
              valor,
            ) =>
              formatarMoeda(
                valor,
              ),
          },
        },

        legend: {
          position:
            "top",

          horizontalAlign:
            "right",

          fontSize:
            "11px",

          labels: {
            colors:
              "#665E53",
          },
        },

        markers: {
          size:
            4,

          strokeWidth:
            3,

          hover: {
            size:
              6,
          },
        },
      }),
      [
        dashboard,
      ],
    );

  if (
    carregando
  ) {
    return (
      <main className="dashboard-page">
        <div className="dashboard-loading">
          <FiRefreshCw />

          <span>
            Carregando dashboard financeiro...
          </span>
        </div>
      </main>
    );
  }

  return (
    <main className="dashboard-page">
      <header className="dashboard-header">
        <div>
          <span className="dashboard-eyebrow">
            VISÃO EXECUTIVA
          </span>

          <h1>
            Dashboard financeiro
          </h1>

          <p>
            Acompanhe os recebimentos, contas em aberto e vencimentos da clínica.
          </p>
        </div>

        <form
          className="dashboard-period-filter"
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
                alterarFiltro(
                  "dataInicio",
                  event.target
                    .value,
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
                alterarFiltro(
                  "dataFim",
                  event.target
                    .value,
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
              ? "Atualizando"
              : "Aplicar"}
          </button>

          <button
            type="button"
            className="dashboard-month-button"
            onClick={
              usarMesAtual
            }
          >
            Mês atual
          </button>
        </form>
      </header>

      {erro && (
        <div className="dashboard-error">
          <FiAlertTriangle />

          <span>
            {erro}
          </span>
        </div>
      )}

      {estoqueHabilitado && alertasEstoque && (
      <section className="dashboard-kpi-grid dashboard-stock-alerts" aria-label="Alertas de estoque">
        <Link className="dashboard-kpi stock-low" to="/produto-estoque">
          <div className="dashboard-kpi-icon"><FiAlertTriangle /></div>
          <div><span>Estoque baixo</span><strong>{alertasEstoque?.estoqueBaixo.quantidade ?? 0}</strong><small>produtos na área ativa</small></div>
        </Link>
        <Link className="dashboard-kpi stock-expired" to="/produto-lote">
          <div className="dashboard-kpi-icon"><FiAlertTriangle /></div>
          <div><span>Lotes vencidos</span><strong>{alertasEstoque?.validade.vencidos.length ?? 0}</strong><small>lotes com saldo</small></div>
        </Link>
        <Link className="dashboard-kpi stock-soon" to="/produto-lote">
          <div className="dashboard-kpi-icon"><FiClock /></div>
          <div><span>Vencem em até 30 dias</span><strong>{alertasEstoque?.validade.ate30Dias.length ?? 0}</strong><small>lotes com saldo</small></div>
        </Link>
        <Link className="dashboard-kpi stock-watch" to="/produto-lote">
          <div className="dashboard-kpi-icon"><FiCalendar /></div>
          <div><span>Vencem em 31–60 dias</span><strong>{alertasEstoque?.validade.de31a60Dias.length ?? 0}</strong><small>lotes com saldo</small></div>
        </Link>
      </section>
      )}

      <section className="dashboard-kpi-grid">
        <article className="dashboard-kpi contracted">
          <div className="dashboard-kpi-icon">
            <FiFileText />
          </div>

          <div>
            <span>
              Contratado no período
            </span>

            <strong>
              {formatarMoeda(
                dashboard?.resumo
                  .totalContratado ||
                  0,
              )}
            </strong>

            <small>
              {dashboard?.resumo
                .contasNovas ||
                0}{" "}
              novas contas
            </small>
          </div>
        </article>

        <article className="dashboard-kpi received">
          <div className="dashboard-kpi-icon">
            <FiCheckCircle />
          </div>

          <div>
            <span>
              Recebido no período
            </span>

            <strong>
              {formatarMoeda(
                dashboard?.resumo
                  .totalRecebido ||
                  0,
              )}
            </strong>

            <small>
              {dashboard?.resumo
                .pagamentosRealizados ||
                0}{" "}
              recebimentos
            </small>
          </div>
        </article>

        <article className="dashboard-kpi pending">
          <div className="dashboard-kpi-icon">
            <FiClock />
          </div>

          <div>
            <span>
              Total a receber
            </span>

            <strong>
              {formatarMoeda(
                dashboard?.resumo
                  .totalPendente ||
                  0,
              )}
            </strong>

            <small>
              {dashboard?.resumo
                .parcelasAbertas ||
                0}{" "}
              parcelas em aberto
            </small>
          </div>
        </article>

        <article className="dashboard-kpi overdue">
          <div className="dashboard-kpi-icon">
            <FiAlertTriangle />
          </div>

          <div>
            <span>
              Total atrasado
            </span>

            <strong>
              {formatarMoeda(
                dashboard?.resumo
                  .totalAtrasado ||
                  0,
              )}
            </strong>

            <small>
              {dashboard?.resumo
                .parcelasAtrasadas ||
                0}{" "}
              parcelas vencidas
            </small>
          </div>
        </article>
      </section>

      <section className="dashboard-primary-grid">
        <article className="dashboard-card dashboard-chart-card">
          <div className="dashboard-card-header">
            <div>
              <span className="dashboard-card-label">
                EVOLUÇÃO FINANCEIRA
              </span>

              <h2>
                Contratado x recebido
              </h2>

              <p>
                Comparativo dos últimos seis meses.
              </p>
            </div>

            <div className="dashboard-chart-badge">
              <FiTrendingUp />

              <span>
                6 meses
              </span>
            </div>
          </div>

          <div className="dashboard-chart">
            <ReactApexChart
              type="area"
              height={320}
              options={
                opcoesGrafico
              }
              series={
                seriesGrafico
              }
            />
          </div>
        </article>

        <aside className="dashboard-card dashboard-operation-card">
          <div className="dashboard-card-header">
            <div>
              <span className="dashboard-card-label">
                RESUMO OPERACIONAL
              </span>

              <h2>
                Indicadores do período
              </h2>
            </div>
          </div>

          <div className="dashboard-operation-list">
            <div>
              <span className="dashboard-operation-icon">
                <FiUsers />
              </span>

              <div>
                <span>
                  Contas em aberto
                </span>

                <strong>
                  {dashboard?.resumo
                    .contasAbertas ||
                    0}
                </strong>
              </div>
            </div>

            <div>
              <span className="dashboard-operation-icon danger">
                <FiAlertTriangle />
              </span>

              <div>
                <span>
                  Contas atrasadas
                </span>

                <strong>
                  {dashboard?.resumo
                    .contasAtrasadas ||
                    0}
                </strong>
              </div>
            </div>

            <div>
              <span className="dashboard-operation-icon success">
                <FiDollarSign />
              </span>

              <div>
                <span>
                  Ticket médio recebido
                </span>

                <strong>
                  {formatarMoeda(
                    dashboard?.resumo
                      .ticketMedioRecebido ||
                      0,
                  )}
                </strong>
              </div>
            </div>

            <div>
              <span className="dashboard-operation-icon">
                <FiCalendar />
              </span>

              <div>
                <span>
                  Período analisado
                </span>

                <strong className="dashboard-operation-date">
                  {formatarData(
                    dashboard?.periodo
                      .dataInicio,
                  )}
                  {" até "}
                  {formatarData(
                    dashboard?.periodo
                      .dataFim,
                  )}
                </strong>
              </div>
            </div>
          </div>

          <Link
            to="/pacientes"
            className="dashboard-main-link"
          >
            Ver pacientes

            <FiArrowRight />
          </Link>
        </aside>
      </section>

      <section className="dashboard-lists-grid">
        <article className="dashboard-card">
          <div className="dashboard-card-header">
            <div>
              <span className="dashboard-card-label">
                AGENDA FINANCEIRA
              </span>

              <h2>
                Próximos vencimentos
              </h2>

              <p>
                Parcelas que ainda irão vencer.
              </p>
            </div>

            <span className="dashboard-count-badge">
              {dashboard
                ?.proximosVencimentos
                .length || 0}
            </span>
          </div>

          <div className="dashboard-finance-list">
            {dashboard
              ?.proximosVencimentos
              .length ? (
              dashboard.proximosVencimentos.map(
                (
                  parcela,
                ) => (
                  <ParcelaFinanceiraItem
                    key={
                      parcela.id
                    }
                    parcela={
                      parcela
                    }
                    atrasada={
                      false
                    }
                  />
                ),
              )
            ) : (
              <div className="dashboard-empty">
                <FiCalendar />

                <strong>
                  Nenhum vencimento futuro
                </strong>

                <p>
                  Não existem parcelas futuras pendentes.
                </p>
              </div>
            )}
          </div>
        </article>

        <article className="dashboard-card">
          <div className="dashboard-card-header">
            <div>
              <span className="dashboard-card-label danger">
                ATENÇÃO NECESSÁRIA
              </span>

              <h2>
                Parcelas atrasadas
              </h2>

              <p>
                Valores que precisam de acompanhamento.
              </p>
            </div>

            <span className="dashboard-count-badge danger">
              {dashboard
                ?.parcelasAtrasadas
                .length || 0}
            </span>
          </div>

          <div className="dashboard-finance-list">
            {dashboard
              ?.parcelasAtrasadas
              .length ? (
              dashboard.parcelasAtrasadas.map(
                (
                  parcela,
                ) => (
                  <ParcelaFinanceiraItem
                    key={
                      parcela.id
                    }
                    parcela={
                      parcela
                    }
                    atrasada
                  />
                ),
              )
            ) : (
              <div className="dashboard-empty success">
                <FiCheckCircle />

                <strong>
                  Nenhuma parcela atrasada
                </strong>

                <p>
                  Os pagamentos estão em dia.
                </p>
              </div>
            )}
          </div>
        </article>
      </section>

      <section className="dashboard-card dashboard-payments-card">
        <div className="dashboard-card-header">
          <div>
            <span className="dashboard-card-label">
              MOVIMENTAÇÕES
            </span>

            <h2>
              Pagamentos recentes
            </h2>

            <p>
              Últimos recebimentos registrados no sistema.
            </p>
          </div>

          <span className="dashboard-count-badge">
            {dashboard
              ?.pagamentosRecentes
              .length || 0}
          </span>
        </div>

        {dashboard
          ?.pagamentosRecentes
          .length ? (
          <div className="dashboard-table-wrapper">
            <table className="dashboard-payments-table">
              <thead>
                <tr>
                  <th>
                    Paciente
                  </th>

                  <th>
                    Descrição
                  </th>

                  <th>
                    Data
                  </th>

                  <th>
                    Forma
                  </th>

                  <th>
                    Valor
                  </th>

                  <th />
                </tr>
              </thead>

              <tbody>
                {dashboard.pagamentosRecentes.map(
                  (
                    pagamento,
                  ) => (
                    <PagamentoRecenteLinha
                      key={
                        pagamento.id
                      }
                      pagamento={
                        pagamento
                      }
                    />
                  ),
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="dashboard-empty">
            <FiDollarSign />

            <strong>
              Nenhum pagamento encontrado
            </strong>

            <p>
              Não existem pagamentos registrados.
            </p>
          </div>
        )}
      </section>
    </main>
  );
}

interface ParcelaFinanceiraItemProps {
  parcela:
    ParcelaDashboardFinanceiro;

  atrasada:
    boolean;
}

function ParcelaFinanceiraItem({
  parcela,
  atrasada,
}: ParcelaFinanceiraItemProps) {
  return (
    <article
      className={`dashboard-finance-item ${
        atrasada
          ? "is-overdue"
          : ""
      }`}
    >
      <div className="dashboard-finance-date">
        <span>
          {new Intl.DateTimeFormat(
            "pt-BR",
            {
              month:
                "short",

              timeZone:
                "UTC",
            },
          )
            .format(
              new Date(
                parcela.vencimento,
              ),
            )
            .replace(
              ".",
              "",
            )
            .toUpperCase()}
        </span>

        <strong>
          {new Date(
            parcela.vencimento,
          )
            .getUTCDate()
            .toString()
            .padStart(
              2,
              "0",
            )}
        </strong>
      </div>

      <div className="dashboard-finance-description">
        <Link
          to={`/pacientes/${parcela.paciente.id}`}
        >
          {obterNomePaciente(
            parcela.paciente
              .nome,
          )}
        </Link>

        <strong>
          {
            parcela.descricao
          }
        </strong>

        <span>
          Parcela{" "}
          {parcela.numero}/
          {
            parcela.quantidadeParcelas
          }
          {" • "}
          {obterTextoVencimento(
            parcela,
          )}
        </span>
      </div>

      <div className="dashboard-finance-value">
        <strong>
          {formatarMoeda(
            parcela.saldo,
          )}
        </strong>

        <span>
          Saldo
        </span>
      </div>

      <Link
        to={`/pacientes/${parcela.paciente.id}`}
        className="dashboard-item-link"
        aria-label="Abrir paciente"
      >
        <FiArrowRight />
      </Link>
    </article>
  );
}

interface PagamentoRecenteLinhaProps {
  pagamento:
    PagamentoRecenteDashboard;
}

function PagamentoRecenteLinha({
  pagamento,
}: PagamentoRecenteLinhaProps) {
  return (
    <tr>
      <td>
        <Link
          to={`/pacientes/${pagamento.paciente.id}`}
          className="dashboard-patient-cell"
        >
          <span>
            {obterNomePaciente(
              pagamento
                .paciente.nome,
            )
              .charAt(0)
              .toUpperCase()}
          </span>

          <div>
            <strong>
              {obterNomePaciente(
                pagamento
                  .paciente.nome,
              )}
            </strong>

            <small>
              Paciente
            </small>
          </div>
        </Link>
      </td>

      <td>
        <strong className="dashboard-table-description">
          {
            pagamento.descricao
          }
        </strong>

        <small className="dashboard-table-detail">
          {pagamento.parcelaNumero
            ? `Parcela ${pagamento.parcelaNumero}`
            : "Pagamento"}
        </small>
      </td>

      <td>
        <strong className="dashboard-table-date">
          {formatarDataHora(
            pagamento.dataPagamento,
          )}
        </strong>
      </td>

      <td>
        <span className="dashboard-payment-method">
          {
            nomesFormaPagamento[
              pagamento
                .formaPagamento
            ]
          }
        </span>
      </td>

      <td>
        <strong className="dashboard-payment-value">
          {formatarMoeda(
            pagamento.valor,
          )}
        </strong>
      </td>

      <td>
        <Link
          to={`/pacientes/${pagamento.paciente.id}`}
          className="dashboard-table-link"
          aria-label="Abrir paciente"
        >
          <FiArrowRight />
        </Link>
      </td>
    </tr>
  );
}

export default DashboardFinanceiro;
