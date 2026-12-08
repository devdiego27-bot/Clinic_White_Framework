$ErrorActionPreference = "Stop"

$Projeto = Split-Path -Parent $PSScriptRoot
$Frontend = Join-Path $Projeto "frontend"

$ArquivoTipos = Join-Path `
    $Frontend `
    "src\types\dashboard-pacientes.ts"

$PastaPagina = Join-Path `
    $Frontend `
    "src\pages\DashboardPacientes"

$ArquivoPagina = Join-Path `
    $PastaPagina `
    "index.tsx"

$ArquivoCss = Join-Path `
    $PastaPagina `
    "dashboard-pacientes.css"

$ArquivoApp = Join-Path `
    $Frontend `
    "src\App.tsx"

$ArquivoSidebar = Join-Path `
    $Frontend `
    "src\components\Sidebar.tsx"

$ArquivoPermissoes = Join-Path `
    $Frontend `
    "src\utils\permissoes.ts"

$DataBackup = Get-Date -Format "yyyy-MM-dd_HH-mm-ss"

$PastaBackup = Join-Path `
    $Projeto `
    "backups\dashboard-pacientes-frontend\$DataBackup"

$Utf8SemBom = New-Object System.Text.UTF8Encoding($false)

function Mostrar-Etapa {
    param(
        [string]$Mensagem
    )

    Write-Host ""
    Write-Host "============================================================" -ForegroundColor DarkGray
    Write-Host $Mensagem -ForegroundColor Cyan
    Write-Host "============================================================" -ForegroundColor DarkGray
    Write-Host ""
}

function Confirmar-Arquivo {
    param(
        [string]$Caminho
    )

    if (-not (Test-Path -LiteralPath $Caminho)) {
        throw "Arquivo nao encontrado: $Caminho"
    }
}

function Salvar-Arquivo {
    param(
        [string]$Caminho,
        [string]$Conteudo
    )

    $Pasta = Split-Path -Parent $Caminho

    if (-not (Test-Path -LiteralPath $Pasta)) {
        New-Item `
            -ItemType Directory `
            -Path $Pasta `
            -Force |
            Out-Null
    }

    [System.IO.File]::WriteAllText(
        $Caminho,
        $Conteudo,
        $Utf8SemBom
    )
}

function Executar-Comando {
    param(
        [string]$Titulo,
        [string]$Executavel,
        [string[]]$Argumentos
    )

    Mostrar-Etapa -Mensagem $Titulo

    & $Executavel @Argumentos

    if ($LASTEXITCODE -ne 0) {
        throw "O comando '$Executavel $($Argumentos -join ' ')' terminou com codigo $LASTEXITCODE."
    }
}

Mostrar-Etapa -Mensagem "1. VERIFICANDO OS ARQUIVOS"

Confirmar-Arquivo -Caminho $ArquivoApp
Confirmar-Arquivo -Caminho $ArquivoSidebar
Confirmar-Arquivo -Caminho $ArquivoPermissoes

Write-Host "Estrutura do frontend localizada." -ForegroundColor Green

Mostrar-Etapa -Mensagem "2. CRIANDO BACKUP"

New-Item `
    -ItemType Directory `
    -Path $PastaBackup `
    -Force |
    Out-Null

Copy-Item `
    -LiteralPath $ArquivoApp `
    -Destination (Join-Path $PastaBackup "App.tsx") `
    -Force

Copy-Item `
    -LiteralPath $ArquivoSidebar `
    -Destination (Join-Path $PastaBackup "Sidebar.tsx") `
    -Force

Copy-Item `
    -LiteralPath $ArquivoPermissoes `
    -Destination (Join-Path $PastaBackup "permissoes.ts") `
    -Force

if (Test-Path -LiteralPath $ArquivoPagina) {
    Copy-Item `
        -LiteralPath $ArquivoPagina `
        -Destination (Join-Path $PastaBackup "DashboardPacientes-index.tsx") `
        -Force
}

if (Test-Path -LiteralPath $ArquivoCss) {
    Copy-Item `
        -LiteralPath $ArquivoCss `
        -Destination (Join-Path $PastaBackup "dashboard-pacientes.css") `
        -Force
}

if (Test-Path -LiteralPath $ArquivoTipos) {
    Copy-Item `
        -LiteralPath $ArquivoTipos `
        -Destination (Join-Path $PastaBackup "dashboard-pacientes.ts") `
        -Force
}

Write-Host "Backup criado em:" -ForegroundColor Green
Write-Host $PastaBackup -ForegroundColor White

Mostrar-Etapa -Mensagem "3. CRIANDO OS TIPOS DO DASHBOARD"

$ConteudoTipos = @'
export type StatusPacienteDashboard =
  | "ATIVO"
  | "INATIVO"
  | "PERDIDO";

export type ClassificacaoPacienteDashboard =
  | "PADRAO"
  | "BRONZE"
  | "PRATA"
  | "OURO"
  | "VIP";

export interface OrigemPacienteDashboard {
  id: string;
  nome: string;
  grupo: string;
  canal: string | null;
}

export interface PacienteResumoDashboard {
  id: string;
  nome: string;

  telefone: string | null;
  whatsapp: string | null;
  email: string | null;
  cidade: string | null;

  statusPaciente:
    StatusPacienteDashboard;

  classificacaoPaciente:
    ClassificacaoPacienteDashboard;

  origemPaciente:
    OrigemPacienteDashboard | null;
}

export interface ItemGraficoDashboardPaciente {
  nome: string;
  quantidade: number;
}

export interface MesDashboardPaciente {
  chave: string;
  mes: string;
  quantidade: number;
}

export interface AniversarianteDashboardPaciente {
  id: string;
  nome: string;

  telefone: string | null;
  whatsapp: string | null;

  dataNascimento: string;
  proximoAniversario: string;
  dias: number;
}

export interface RetornoDashboardPaciente {
  paciente:
    PacienteResumoDashboard;

  dataPrevistaRetorno: string;
  diasAtraso?: number;
}

export interface RankingDashboardPaciente {
  paciente:
    PacienteResumoDashboard;

  valor: number;
  pagamentos: number;
}

export interface NovoPacienteDashboard {
  paciente:
    PacienteResumoDashboard;

  criadoEm: string;
}

export interface DashboardPacientes {
  periodo: {
    dataInicio: string;
    dataFim: string;
  };

  resumo: {
    totalPacientes: number;

    pacientesAtivos: number;
    pacientesInativos: number;
    pacientesPerdidos: number;

    novosPacientes: number;

    crescimentoNovosPacientes:
      number;

    npsMedio:
      number | null;

    avaliacoesNps:
      number;

    receitaPeriodo:
      number;

    ticketMedioPaciente:
      number;

    taxaComparecimento:
      number;

    taxaRetorno:
      number;
  };

  agenda: {
    total: number;
    agendados: number;
    confirmados: number;
    emAtendimento: number;
    atendidos: number;
    faltas: number;
    cancelados: number;
  };

  orcamentos: {
    total: number;
    rascunhos: number;
    enviados: number;
    aprovados: number;
    recusados: number;
    cancelados: number;
    taxaConversao: number;
  };

  graficos: {
    novosPacientes:
      MesDashboardPaciente[];

    status:
      ItemGraficoDashboardPaciente[];

    classificacao:
      ItemGraficoDashboardPaciente[];

    origens:
      ItemGraficoDashboardPaciente[];

    cidades:
      ItemGraficoDashboardPaciente[];

    procedimentos:
      ItemGraficoDashboardPaciente[];
  };

  listas: {
    aniversariantes:
      AniversarianteDashboardPaciente[];

    retornosProximos:
      RetornoDashboardPaciente[];

    retornosAtrasados:
      RetornoDashboardPaciente[];

    rankingPacientes:
      RankingDashboardPaciente[];

    novosPacientes:
      NovoPacienteDashboard[];
  };
}
'@

Salvar-Arquivo `
    -Caminho $ArquivoTipos `
    -Conteudo $ConteudoTipos

Write-Host "Tipos criados." -ForegroundColor Green

Mostrar-Etapa -Mensagem "4. CRIANDO A PAGINA DO DASHBOARD"

$ConteudoPagina = @'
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
  "#c6a96b",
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
          "#c6a96b",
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
                          total,
                          valor,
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
        "#c6a96b",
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
        categories,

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

          <div className="patients-summary-grid">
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
'@

Salvar-Arquivo `
    -Caminho $ArquivoPagina `
    -Conteudo $ConteudoPagina

Write-Host "Pagina criada." -ForegroundColor Green

Mostrar-Etapa -Mensagem "5. CRIANDO O DESIGN DO DASHBOARD"

$ConteudoCss = @'
.patients-dashboard-page,
.patients-dashboard-page * {
  box-sizing: border-box;
}

.patients-dashboard-page {
  min-height: 100%;
  padding: 30px;
  color: #59635d;
}

.patients-dashboard-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 24px;
  margin-bottom: 22px;
}

.patients-dashboard-eyebrow {
  display: block;
  margin-bottom: 7px;
  color: #a48346;
  font-size: 10px;
  font-weight: 850;
  letter-spacing: 0.14em;
  text-transform: uppercase;
}

.patients-dashboard-header h1 {
  margin: 0;
  color: #4f5953;
  font-size: clamp(28px, 3vw, 42px);
  line-height: 1.05;
}

.patients-dashboard-header p {
  max-width: 720px;
  margin: 10px 0 0;
  color: #7b847e;
  font-size: 13px;
  line-height: 1.7;
}

.patients-dashboard-primary-link {
  display: inline-flex;
  min-height: 46px;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  gap: 9px;
  padding: 0 17px;
  border: 1px solid rgba(198, 169, 107, 0.45);
  border-radius: 13px;
  background:
    linear-gradient(
      135deg,
      #c6a96b,
      #b39454
    );
  box-shadow: 0 12px 25px rgba(198, 169, 107, 0.2);
  color: #ffffff;
  font-size: 11px;
  font-weight: 800;
  text-decoration: none;
}

.patients-dashboard-filter {
  display: flex;
  flex-wrap: wrap;
  gap: 13px;
  align-items: flex-end;
  margin-bottom: 22px;
  padding: 17px;
  border: 1px solid rgba(198, 169, 107, 0.24);
  border-radius: 17px;
  background: rgba(255, 255, 255, 0.86);
  box-shadow: 0 12px 30px rgba(111, 122, 114, 0.06);
}

.patients-dashboard-filter label {
  min-width: 180px;
}

.patients-dashboard-filter label span {
  display: block;
  margin-bottom: 7px;
  color: #747d77;
  font-size: 9px;
  font-weight: 800;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.patients-dashboard-filter input {
  width: 100%;
  height: 43px;
  padding: 0 12px;
  border: 1px solid rgba(185, 188, 179, 0.6);
  border-radius: 11px;
  outline: none;
  background: #ffffff;
  color: #59635d;
}

.patients-dashboard-filter input:focus {
  border-color: #c6a96b;
  box-shadow: 0 0 0 3px rgba(198, 169, 107, 0.12);
}

.patients-dashboard-filter button {
  display: inline-flex;
  min-height: 43px;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 0 16px;
  border: 1px solid rgba(111, 122, 114, 0.32);
  border-radius: 11px;
  background:
    linear-gradient(
      135deg,
      #6f7a72,
      #89938c
    );
  color: #ffffff;
  font-size: 10px;
  font-weight: 800;
  cursor: pointer;
}

.patients-dashboard-filter button:disabled {
  cursor: wait;
  opacity: 0.7;
}

.is-spinning {
  animation: patients-dashboard-spin 0.8s linear infinite;
}

@keyframes patients-dashboard-spin {
  to {
    transform: rotate(360deg);
  }
}

.patients-dashboard-alert {
  display: flex;
  align-items: center;
  gap: 9px;
  margin-bottom: 20px;
  padding: 13px 15px;
  border: 1px solid rgba(198, 169, 107, 0.34);
  border-radius: 13px;
  background: #f7f1e5;
  color: #77623d;
  font-size: 11px;
  font-weight: 700;
}

.patients-dashboard-kpis {
  display: grid;
  grid-template-columns:
    repeat(
      4,
      minmax(0, 1fr)
    );
  gap: 15px;
  margin-bottom: 20px;
}

.patients-kpi-card {
  display: flex;
  min-height: 126px;
  align-items: flex-start;
  gap: 13px;
  padding: 19px;
  border: 1px solid rgba(185, 188, 179, 0.45);
  border-radius: 18px;
  background:
    linear-gradient(
      145deg,
      #ffffff,
      #faf9f5
    );
  box-shadow: 0 13px 30px rgba(111, 122, 114, 0.07);
}

.patients-kpi-highlight {
  border-color: rgba(198, 169, 107, 0.38);
  background:
    linear-gradient(
      145deg,
      rgba(230, 224, 211, 0.6),
      #ffffff
    );
}

.patients-kpi-icon {
  display: flex;
  width: 42px;
  height: 42px;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  border: 1px solid rgba(198, 169, 107, 0.3);
  border-radius: 13px;
  background: #f3ead8;
  color: #a57f3d;
  font-size: 19px;
}

.patients-kpi-card > div:last-child {
  min-width: 0;
}

.patients-kpi-card span {
  display: block;
  color: #778079;
  font-size: 9px;
  font-weight: 800;
  letter-spacing: 0.05em;
  text-transform: uppercase;
}

.patients-kpi-card strong {
  display: block;
  margin-top: 8px;
  overflow-wrap: anywhere;
  color: #59635d;
  font-size: clamp(20px, 2vw, 29px);
  line-height: 1;
}

.patients-kpi-card small {
  display: block;
  margin-top: 9px;
  color: #8a918c;
  font-size: 9px;
  line-height: 1.5;
}

.patients-dashboard-main-grid {
  display: grid;
  grid-template-columns:
    minmax(0, 2fr)
    minmax(280px, 1fr)
    minmax(280px, 1fr);
  gap: 16px;
  margin-bottom: 16px;
}

.patients-dashboard-card {
  min-width: 0;
  padding: 21px;
  border: 1px solid rgba(185, 188, 179, 0.45);
  border-radius: 19px;
  background:
    linear-gradient(
      145deg,
      #ffffff,
      #fbfaf7
    );
  box-shadow: 0 14px 35px rgba(111, 122, 114, 0.07);
}

.patients-dashboard-card-wide {
  grid-row: span 1;
}

.patients-dashboard-card-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 15px;
  margin-bottom: 14px;
}

.patients-dashboard-card-header > svg {
  flex-shrink: 0;
  color: #b08d4c;
  font-size: 20px;
}

.patients-dashboard-card-header span {
  display: block;
  margin-bottom: 4px;
  color: #a48346;
  font-size: 8px;
  font-weight: 850;
  letter-spacing: 0.11em;
  text-transform: uppercase;
}

.patients-dashboard-card-header h2 {
  margin: 0;
  color: #59635d;
  font-size: 17px;
}

.patients-dashboard-card-header p {
  margin: 6px 0 0;
  color: #87908a;
  font-size: 10px;
  line-height: 1.5;
}

.patients-growth-badge {
  display: inline-flex;
  min-height: 29px;
  align-items: center;
  gap: 5px;
  padding: 0 10px;
  border-radius: 999px;
  font-size: 9px;
  font-weight: 850;
}

.patients-growth-badge.positive {
  border: 1px solid rgba(111, 122, 114, 0.32);
  background: rgba(111, 122, 114, 0.12);
  color: #5e6962;
}

.patients-growth-badge.negative {
  border: 1px solid rgba(198, 169, 107, 0.38);
  background: rgba(198, 169, 107, 0.13);
  color: #826936;
}

.patients-dashboard-chart-grid {
  display: grid;
  grid-template-columns:
    repeat(
      3,
      minmax(0, 1fr)
    );
  gap: 16px;
  margin-bottom: 16px;
}

.patients-dashboard-summary-grid {
  display: grid;
  grid-template-columns:
    repeat(
      2,
      minmax(0, 1fr)
    );
  gap: 16px;
  margin-bottom: 16px;
}

.patients-summary-grid {
  display: grid;
  grid-template-columns:
    repeat(
      5,
      minmax(0, 1fr)
    );
  gap: 9px;
}

.patients-summary-grid > div {
  padding: 13px;
  border: 1px solid rgba(185, 188, 179, 0.42);
  border-radius: 13px;
  background: #faf9f5;
}

.patients-summary-grid span {
  display: block;
  color: #818983;
  font-size: 8px;
  font-weight: 800;
  text-transform: uppercase;
}

.patients-summary-grid strong {
  display: block;
  margin-top: 6px;
  color: #59635d;
  font-size: 18px;
}

.patients-budget-conversion {
  display: flex;
  align-items: center;
  gap: 13px;
  margin-bottom: 14px;
  padding: 15px;
  border: 1px solid rgba(198, 169, 107, 0.32);
  border-radius: 14px;
  background: #f5eddd;
}

.patients-budget-conversion strong {
  color: #a47d38;
  font-size: 25px;
}

.patients-budget-conversion span {
  color: #776f62;
  font-size: 10px;
  line-height: 1.5;
}

.patients-dashboard-list-grid {
  display: grid;
  grid-template-columns:
    repeat(
      3,
      minmax(0, 1fr)
    );
  gap: 16px;
}

.patients-dashboard-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.patients-dashboard-list-item {
  display: grid;
  grid-template-columns:
    38px
    minmax(0, 1fr)
    auto;
  gap: 10px;
  align-items: center;
  padding: 10px;
  border: 1px solid rgba(185, 188, 179, 0.38);
  border-radius: 13px;
  background: #faf9f5;
  color: inherit;
  text-decoration: none;
  transition:
    border-color 0.2s ease,
    transform 0.2s ease,
    background 0.2s ease;
}

.patients-dashboard-list-item:hover {
  border-color: rgba(198, 169, 107, 0.48);
  background: #ffffff;
  transform: translateY(-1px);
}

.patients-list-warning {
  border-color: rgba(198, 169, 107, 0.42);
  background: #f7f0e3;
}

.patients-list-avatar {
  display: flex;
  width: 38px;
  height: 38px;
  align-items: center;
  justify-content: center;
  border-radius: 12px;
  background:
    linear-gradient(
      135deg,
      #c6a96b,
      #b39454
    );
  color: #ffffff;
  font-size: 12px;
  font-weight: 850;
}

.patients-dashboard-list-item > div:nth-child(2) {
  min-width: 0;
}

.patients-dashboard-list-item strong {
  display: block;
  overflow: hidden;
  color: #59635d;
  font-size: 10px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.patients-dashboard-list-item span {
  display: block;
  margin-top: 4px;
  overflow: hidden;
  color: #878f89;
  font-size: 8px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.patients-dashboard-list-item small {
  color: #9a7b43;
  font-size: 8px;
  font-weight: 800;
  white-space: nowrap;
}

.patients-dashboard-ranking {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.patients-ranking-item {
  display: grid;
  grid-template-columns:
    29px
    minmax(0, 1fr)
    auto;
  gap: 10px;
  align-items: center;
  padding: 10px;
  border: 1px solid rgba(185, 188, 179, 0.38);
  border-radius: 13px;
  background: #faf9f5;
  color: inherit;
  text-decoration: none;
}

.patients-ranking-item > span {
  display: flex;
  width: 29px;
  height: 29px;
  align-items: center;
  justify-content: center;
  border-radius: 9px;
  background: #e6e0d3;
  color: #7b6a49;
  font-size: 9px;
  font-weight: 850;
}

.patients-ranking-item div {
  min-width: 0;
}

.patients-ranking-item strong {
  display: block;
  overflow: hidden;
  color: #59635d;
  font-size: 10px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.patients-ranking-item small {
  display: block;
  margin-top: 3px;
  color: #8b928d;
  font-size: 8px;
}

.patients-ranking-item b {
  color: #a47d38;
  font-size: 10px;
  white-space: nowrap;
}

.patients-dashboard-no-data {
  display: flex;
  min-height: 145px;
  align-items: center;
  justify-content: center;
  padding: 20px;
  border: 1px dashed rgba(185, 188, 179, 0.62);
  border-radius: 14px;
  background: #faf9f5;
  color: #8a918c;
  font-size: 10px;
  text-align: center;
}

.patients-dashboard-loading,
.patients-dashboard-empty {
  display: flex;
  min-height: 420px;
  align-items: center;
  justify-content: center;
  flex-direction: column;
  gap: 12px;
  color: #6f7a72;
}

.patients-dashboard-loading svg,
.patients-dashboard-empty svg {
  color: #c6a96b;
  font-size: 30px;
}

.patients-dashboard-loading svg {
  animation: patients-dashboard-spin 0.8s linear infinite;
}

.patients-dashboard-empty strong {
  font-size: 18px;
}

.patients-dashboard-empty span {
  color: #87908a;
  font-size: 11px;
}

.patients-dashboard-empty button {
  min-height: 40px;
  padding: 0 16px;
  border: 0;
  border-radius: 11px;
  background: #6f7a72;
  color: #ffffff;
  cursor: pointer;
}

@media (max-width: 1350px) {
  .patients-dashboard-kpis {
    grid-template-columns:
      repeat(
        2,
        minmax(0, 1fr)
      );
  }

  .patients-dashboard-main-grid {
    grid-template-columns:
      repeat(
        2,
        minmax(0, 1fr)
      );
  }

  .patients-dashboard-card-wide {
    grid-column: 1 / -1;
  }

  .patients-dashboard-chart-grid,
  .patients-dashboard-list-grid {
    grid-template-columns:
      repeat(
        2,
        minmax(0, 1fr)
      );
  }
}

@media (max-width: 900px) {
  .patients-dashboard-page {
    padding: 20px;
  }

  .patients-dashboard-header {
    flex-direction: column;
  }

  .patients-dashboard-primary-link {
    width: 100%;
  }

  .patients-dashboard-main-grid,
  .patients-dashboard-chart-grid,
  .patients-dashboard-summary-grid,
  .patients-dashboard-list-grid {
    grid-template-columns: 1fr;
  }

  .patients-dashboard-card-wide {
    grid-column: auto;
  }

  .patients-summary-grid {
    grid-template-columns:
      repeat(
        2,
        minmax(0, 1fr)
      );
  }
}

@media (max-width: 600px) {
  .patients-dashboard-page {
    padding: 15px;
  }

  .patients-dashboard-kpis {
    grid-template-columns: 1fr;
  }

  .patients-dashboard-filter {
    align-items: stretch;
    flex-direction: column;
  }

  .patients-dashboard-filter label {
    min-width: 0;
  }

  .patients-dashboard-filter button {
    width: 100%;
  }

  .patients-dashboard-card {
    padding: 16px;
  }

  .patients-summary-grid {
    grid-template-columns: 1fr;
  }

  .patients-dashboard-list-item {
    grid-template-columns:
      38px
      minmax(0, 1fr);
  }

  .patients-dashboard-list-item small {
    grid-column: 2;
  }
}
'@

Salvar-Arquivo `
    -Caminho $ArquivoCss `
    -Conteudo $ConteudoCss

Write-Host "Design criado com a paleta oficial." -ForegroundColor Green

Mostrar-Etapa -Mensagem "6. INTEGRANDO A ROTA NO APP"

$ConteudoApp = [System.IO.File]::ReadAllText(
    $ArquivoApp
)

if (
    -not $ConteudoApp.Contains(
        "lazy,"
    )
) {
    $PadraoReact = [regex]::new(
        '(?ms)import\s*\{\s*Suspense,\s*\}\s*from\s*"react";'
    )

    if (
        -not $PadraoReact.IsMatch(
            $ConteudoApp
        )
    ) {
        throw "Nao foi possivel localizar o import de Suspense no App.tsx."
    }

    $ConteudoApp = $PadraoReact.Replace(
        $ConteudoApp,
        @'
import {
  lazy,
  Suspense,
} from "react";
'@,
        1
    )
}

if (
    -not $ConteudoApp.Contains(
        'import("./pages/DashboardPacientes")'
    )
) {
    $MarcadorFuncao = "function RedirecionamentoInicial()"

    if (
        -not $ConteudoApp.Contains(
            $MarcadorFuncao
        )
    ) {
        throw "Nao foi possivel localizar RedirecionamentoInicial."
    }

    $CarregamentoDashboard = @'
const DashboardPacientes =
  lazy(
    () =>
      import(
        "./pages/DashboardPacientes"
      ),
  );

'@

    $ConteudoApp = $ConteudoApp.Replace(
        $MarcadorFuncao,
        $CarregamentoDashboard +
            $MarcadorFuncao
    )
}

if (
    -not $ConteudoApp.Contains(
        'path="/dashboard-pacientes"'
    )
) {
    $PadraoRotaPacientes = [regex]::new(
        '(?ms)(\s*<Route\s+path="/pacientes"\s+element=\{\s*<Pacientes\s*/>\s*\}\s*/>)'
    )

    if (
        -not $PadraoRotaPacientes.IsMatch(
            $ConteudoApp
        )
    ) {
        throw "Nao foi possivel localizar a rota /pacientes."
    }

    $NovaRota = @'

              <Route
                path="/dashboard-pacientes"
                element={
                  <Suspense
                    fallback={
                      <div>
                        Carregando dashboard...
                      </div>
                    }
                  >
                    <DashboardPacientes />
                  </Suspense>
                }
              />
'@

    $ConteudoApp = $PadraoRotaPacientes.Replace(
        $ConteudoApp,
        $NovaRota +
            '$1',
        1
    )
}

Salvar-Arquivo `
    -Caminho $ArquivoApp `
    -Conteudo $ConteudoApp

Write-Host "Rota /dashboard-pacientes integrada." -ForegroundColor Green

Mostrar-Etapa -Mensagem "7. ATUALIZANDO AS PERMISSOES"

$ConteudoPermissoes = [System.IO.File]::ReadAllText(
    $ArquivoPermissoes
)

if (
    -not $ConteudoPermissoes.Contains(
        '"DASHBOARD_PACIENTES"'
    )
) {
    $PadraoTipoDashboard = [regex]::new(
        '(?m)^(\s*\|\s*"DASHBOARD"\s*)$'
    )

    if (
        -not $PadraoTipoDashboard.IsMatch(
            $ConteudoPermissoes
        )
    ) {
        throw "Nao foi possivel localizar DASHBOARD no tipo de recursos."
    }

    $ConteudoPermissoes = $PadraoTipoDashboard.Replace(
        $ConteudoPermissoes,
        '$1' +
            "`r`n" +
            '  | "DASHBOARD_PACIENTES"',
        1
    )

    $PadraoMapaDashboard = [regex]::new(
        '(?ms)(\s*DASHBOARD:\s*\[\s*"ADMIN",\s*"FINANCEIRO",\s*\],)'
    )

    if (
        -not $PadraoMapaDashboard.IsMatch(
            $ConteudoPermissoes
        )
    ) {
        throw "Nao foi possivel localizar as permissoes do DASHBOARD."
    }

    $PermissaoDashboardPacientes = @'

  DASHBOARD_PACIENTES: [
    "ADMIN",
    "RECEPCAO",
    "PROFISSIONAL",
    "FINANCEIRO",
  ],
'@

    $ConteudoPermissoes = $PadraoMapaDashboard.Replace(
        $ConteudoPermissoes,
        '$1' +
            $PermissaoDashboardPacientes,
        1
    )
}

Salvar-Arquivo `
    -Caminho $ArquivoPermissoes `
    -Conteudo $ConteudoPermissoes

Write-Host "Permissoes adicionadas para todos os perfis autorizados." -ForegroundColor Green

Mostrar-Etapa -Mensagem "8. ADICIONANDO O ITEM AO MENU"

$ConteudoSidebar = [System.IO.File]::ReadAllText(
    $ArquivoSidebar
)

if (
    -not $ConteudoSidebar.Contains(
        'to="/dashboard-pacientes"'
    )
) {
    $PadraoItemPacientes = [regex]::new(
        '(?ms)(\s*\{usuarioPodeAcessar\(\s*usuario\.perfil,\s*"PACIENTES",\s*\)\s*&&\s*\(\s*<NavLink\s+to="/pacientes")'
    )

    if (
        -not $PadraoItemPacientes.IsMatch(
            $ConteudoSidebar
        )
    ) {
        throw "Nao foi possivel localizar o item Pacientes na Sidebar."
    }

    $ItemDashboardPacientes = @'

          {usuarioPodeAcessar(
            usuario.perfil,
            "DASHBOARD_PACIENTES",
          ) && (
            <NavLink
              to="/dashboard-pacientes"
              onClick={
                aoFechar
              }
              className={({
                isActive,
              }) =>
                isActive
                  ? "active"
                  : ""
              }
            >
              <FiBarChart2 />

              <span>
                Dashboard de Pacientes
              </span>
            </NavLink>
          )}

'@

    $ConteudoSidebar = $PadraoItemPacientes.Replace(
        $ConteudoSidebar,
        $ItemDashboardPacientes +
            '$1',
        1
    )
}

Salvar-Arquivo `
    -Caminho $ArquivoSidebar `
    -Conteudo $ConteudoSidebar

Write-Host "Item Dashboard de Pacientes adicionado ao menu." -ForegroundColor Green

Push-Location $Frontend

try {
    Executar-Comando `
        -Titulo "9. EXECUTANDO O BUILD DO FRONTEND" `
        -Executavel "npm.cmd" `
        -Argumentos @(
            "run",
            "build"
        )
}
finally {
    Pop-Location
}

Mostrar-Etapa -Mensagem "DASHBOARD DE PACIENTES IMPLEMENTADO"

Write-Host "Frontend implementado com sucesso." -ForegroundColor Green
Write-Host ""
Write-Host "Pagina criada:" -ForegroundColor Cyan
Write-Host "http://localhost:5173/dashboard-pacientes"
Write-Host ""
Write-Host "Recursos implementados:" -ForegroundColor Cyan
Write-Host "  - Indicadores de pacientes"
Write-Host "  - Receita e ticket medio"
Write-Host "  - NPS"
Write-Host "  - Comparecimento e retorno"
Write-Host "  - Grafico de crescimento"
Write-Host "  - Grafico por status"
Write-Host "  - Grafico por classificacao"
Write-Host "  - Grafico por origem"
Write-Host "  - Grafico por cidade"
Write-Host "  - Procedimentos realizados"
Write-Host "  - Resumo da agenda"
Write-Host "  - Conversao de orcamentos"
Write-Host "  - Aniversariantes"
Write-Host "  - Retornos previstos e atrasados"
Write-Host "  - Ranking de pacientes"
Write-Host "  - Novos pacientes"
Write-Host ""
Write-Host "Paleta utilizada:" -ForegroundColor Cyan
Write-Host "  - Dourado #c6a96b"
Write-Host "  - Verde acinzentado #6f7a72"
Write-Host "  - Cinza claro #b9bcb3"
Write-Host "  - Off-white #e6e0d3"
Write-Host "  - Branco #ffffff"
Write-Host ""
Write-Host "Backup:" -ForegroundColor Cyan
Write-Host $PastaBackup
Write-Host ""
Write-Host "Atualize o navegador com Ctrl + F5." -ForegroundColor Yellow
