$ErrorActionPreference = "Stop"

$Projeto = Split-Path -Parent $PSScriptRoot
$Frontend = Join-Path $Projeto "frontend"

$PastaPagina = Join-Path `
    $Frontend `
    "src\pages\Relatorios"

$ArquivoPagina = Join-Path `
    $PastaPagina `
    "index.tsx"

$ArquivoCss = Join-Path `
    $PastaPagina `
    "relatorios.css"

$ArquivoTipos = Join-Path `
    $Frontend `
    "src\types\relatorios-gerenciais.ts"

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
    "backups\relatorios-gerenciais-frontend\$DataBackup"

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

Mostrar-Etapa -Mensagem "1. VERIFICANDO A ESTRUTURA"

Confirmar-Arquivo -Caminho $ArquivoApp
Confirmar-Arquivo -Caminho $ArquivoSidebar
Confirmar-Arquivo -Caminho $ArquivoPermissoes

New-Item `
    -ItemType Directory `
    -Path $PastaPagina `
    -Force |
    Out-Null

Write-Host "Estrutura localizada corretamente." -ForegroundColor Green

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
        -Destination (Join-Path $PastaBackup "Relatorios-index.tsx") `
        -Force
}

if (Test-Path -LiteralPath $ArquivoCss) {
    Copy-Item `
        -LiteralPath $ArquivoCss `
        -Destination (Join-Path $PastaBackup "relatorios.css") `
        -Force
}

if (Test-Path -LiteralPath $ArquivoTipos) {
    Copy-Item `
        -LiteralPath $ArquivoTipos `
        -Destination (Join-Path $PastaBackup "relatorios-gerenciais.ts") `
        -Force
}

Write-Host "Backup criado em:" -ForegroundColor Green
Write-Host $PastaBackup -ForegroundColor White

Mostrar-Etapa -Mensagem "3. CRIANDO OS TIPOS TYPESCRIPT"

$ConteudoTipos = @'
export interface ItemQuantidadeRelatorio {
  nome: string;
  quantidade: number;
}

export interface ItemValorRelatorio {
  nome: string;
  valor: number;
}

export interface PacienteResumoRelatorio {
  id: string;
  nome: string;
  cpf: string | null;
  telefone: string | null;
  whatsapp: string | null;
  email: string | null;
  cidade: string | null;
  statusPaciente: string;
  classificacaoPaciente: string;
}

export interface ProfissionalResumoRelatorio {
  id: string;
  nome: string;
  email: string;
  perfil: string;
}

export interface OpcoesRelatoriosGerenciais {
  pacientes: Array<{
    id: string;
    nome: string;
    cpf: string | null;
    statusPaciente: string;
  }>;

  profissionais:
    ProfissionalResumoRelatorio[];

  categoriasFinanceiras: Array<{
    id: string;
    nome: string;
    tipo: string;
    natureza: string;
  }>;

  procedimentos: Array<{
    id: string;
    nome: string;
    categoria: string;
    valorPadrao: number;
    custoEstimado: number | null;
  }>;

  statusPacientes: string[];
  statusAgendamentos: string[];
  statusOrcamentos: string[];
}

export interface RelatoriosGerenciais {
  geradoEm: string;

  filtros: {
    dataInicio: string;
    dataFim: string;
    pacienteId: string | null;
    profissionalId: string | null;
    categoriaId: string | null;
    statusPaciente: string | null;
    statusAgendamento: string | null;
    procedimento: string | null;
    limite: number;
  };

  resumo: {
    receitas: number;
    despesas: number;
    resultado: number;
    contasReceberAbertas: number;
    contasPagarAbertas: number;
    novosPacientes: number;
    atendimentos: number;
    faltas: number;
    cancelamentos: number;
    taxaComparecimento: number;
    totalOrcamentos: number;
    valorOrcado: number;
    valorAprovado: number;
    taxaConversaoOrcamentos: number;
    npsMedio: number | null;
    produtosAbaixoMinimo: number;
    valorAtualEstoque: number;
  };

  evolucaoMensal: Array<{
    chave: string;
    ano: number;
    mes: number;
    receitas: number;
    despesas: number;
    resultado: number;
    novosPacientes: number;
    atendimentos: number;
  }>;

  financeiro: {
    resumo: {
      quantidadeRecebimentos: number;
      quantidadePagamentos: number;
      parcelasReceberAbertas: number;
      parcelasPagarAbertas: number;
    };

    receitasPorForma:
      ItemValorRelatorio[];

    despesasPorForma:
      ItemValorRelatorio[];

    despesasPorCategoria:
      ItemValorRelatorio[];

    despesasPorFornecedor:
      ItemValorRelatorio[];

    recebimentos: Array<{
      id: string;
      dataPagamento: string;
      valor: number;
      formaPagamento: string;
      numeroDocumento: string | null;
      descricao: string;
      paciente:
        PacienteResumoRelatorio;
    }>;

    pagamentos: Array<{
      id: string;
      dataPagamento: string;
      valor: number;
      formaPagamento: string;
      numeroDocumento: string | null;
      descricao: string;

      categoria: {
        id: string;
        nome: string;
        natureza: string;
      } | null;

      fornecedor: {
        id: string;
        nomeFantasia: string;
        razaoSocial: string | null;
      } | null;
    }>;

    contasReceberAbertas: Array<{
      id: string;
      numero: number;
      vencimento: string;
      status: string;
      valor: number;
      valorPago: number;
      saldo: number;
      descricao: string;
      paciente:
        PacienteResumoRelatorio;
    }>;

    contasPagarAbertas: Array<{
      id: string;
      numero: number;
      vencimento: string;
      status: string;
      valor: number;
      valorPago: number;
      saldo: number;
      descricao: string;

      categoria: {
        id: string;
        nome: string;
        natureza: string;
      } | null;

      fornecedor: {
        id: string;
        nomeFantasia: string;
        razaoSocial: string | null;
      } | null;
    }>;
  };

  pacientes: {
    totalNovos: number;
    npsMedio: number | null;
    avaliacoesNps: number;

    porStatus:
      ItemQuantidadeRelatorio[];

    porClassificacao:
      ItemQuantidadeRelatorio[];

    porOrigem:
      ItemQuantidadeRelatorio[];

    porCidade:
      ItemQuantidadeRelatorio[];

    porResponsavel:
      ItemQuantidadeRelatorio[];

    itens: Array<
      PacienteResumoRelatorio & {
        dataNascimento: string | null;
        createdAt: string;
        nps: number | null;

        origemPaciente: {
          id: string;
          nome: string;
          grupo: string;
          canal: string | null;
        } | null;

        responsavelAtendimento:
          ProfissionalResumoRelatorio | null;
      }
    >;
  };

  agenda: {
    total: number;
    atendidos: number;
    faltas: number;
    cancelados: number;
    taxaComparecimento: number;

    porStatus:
      ItemQuantidadeRelatorio[];

    porTipo:
      ItemQuantidadeRelatorio[];

    porOrigem:
      ItemQuantidadeRelatorio[];

    porProfissional:
      ItemQuantidadeRelatorio[];

    porProcedimento:
      ItemQuantidadeRelatorio[];

    itens: Array<{
      id: string;
      titulo: string;
      procedimento: string | null;
      tipo: string;
      status: string;
      origem: string;
      inicio: string;
      fim: string;
      sala: string | null;
      motivoCancelamento: string | null;
      paciente:
        PacienteResumoRelatorio;

      profissional:
        ProfissionalResumoRelatorio | null;
    }>;
  };

  orcamentos: {
    total: number;
    valorTotal: number;
    valorAprovado: number;
    taxaConversao: number;

    porStatus:
      ItemQuantidadeRelatorio[];

    itens: Array<{
      id: string;
      data: string;
      validade: string | null;
      status: string;
      titulo: string | null;
      formaPagamento: string | null;
      parcelas: number;
      valor: number;
      paciente:
        PacienteResumoRelatorio;
    }>;
  };

  procedimentos: {
    totalCatalogados: number;

    ranking: Array<{
      nome: string;
      categoria: string | null;
      atendimentos: number;
      quantidadeOrcada: number;
      valorOrcado: number;
      valorPadrao: number | null;
      custoEstimado: number | null;
      margemEstimada: number | null;
    }>;

    observacao: string;
  };

  estoque: {
    resumo: {
      produtosAtivos: number;
      quantidadeAtual: number;
      valorAtual: number;
      abaixoMinimo: number;
      proximosVencimento: number;
    };

    produtosAbaixoMinimo:
      ProdutoRelatorio[];

    produtosProximosVencimento:
      ProdutoRelatorio[];

    produtos:
      ProdutoRelatorio[];

    possuiHistoricoMovimentacoes:
      boolean;

    observacao: string;
  };
}

export interface ProdutoRelatorio {
  id: string;
  nome: string;
  codigoInterno: string | null;
  categoria: string;
  marca: string | null;
  fornecedor: string | null;
  unidadeMedida: string;
  lote: string | null;
  dataValidade: string | null;
  estoqueAtual: number;
  estoqueMinimo: number;
  custoUnitario: number;
  valorEstoque: number;
  abaixoMinimo: boolean;
  proximoVencimento: boolean;
}
'@

Salvar-Arquivo `
    -Caminho $ArquivoTipos `
    -Conteudo $ConteudoTipos

Write-Host "Tipos criados." -ForegroundColor Green

Mostrar-Etapa -Mensagem "4. CRIANDO A PAGINA DE RELATORIOS"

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
  FiAlertCircle,
  FiBarChart2,
  FiCalendar,
  FiCheckCircle,
  FiClipboard,
  FiDollarSign,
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

import type {
  OpcoesRelatoriosGerenciais,
  RelatoriosGerenciais as RelatoriosGerenciaisType,
} from "../../types/relatorios-gerenciais";

import "./relatorios.css";

type AbaRelatorio =
  | "financeiro"
  | "pacientes"
  | "agenda"
  | "orcamentos"
  | "procedimentos"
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

function formatarNumero(
  valor: number,
) {
  return new Intl.NumberFormat(
    "pt-BR",
    {
      maximumFractionDigits: 3,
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

function formatarEnum(
  valor:
    | string
    | null
    | undefined,
) {
  if (!valor) {
    return "Não informado";
  }

  return valor
    .toLowerCase()
    .split("_")
    .map(
      (
        parte,
      ) =>
        parte.charAt(0)
          .toUpperCase() +
        parte.slice(1),
    )
    .join(" ");
}

function classeStatus(
  status:
    string,
) {
  return status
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

  async function carregarOpcoes() {
    const response =
      await api.get<OpcoesRelatoriosGerenciais>(
        "/relatorios/opcoes",
      );

    setOpcoes(
      response.data,
    );
  }

  async function carregarRelatorio(
    filtrosAtuais =
      filtros,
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

      setRelatorio(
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
            "Não foi possível carregar os relatórios gerenciais.",
        );
      } else {
        setErro(
          "Não foi possível carregar os relatórios gerenciais.",
        );
      }
    } finally {
      setCarregando(false);
      setAtualizando(false);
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
              .map(
                (
                  item,
                ) =>
                  `${nomesMeses[
                    item.mes - 1
                  ]}/${String(
                    item.ano,
                  ).slice(-2)}`,
              ) ||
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
              .despesasPorCategoria
              .map(
                (
                  item,
                ) =>
                  item.nome,
              ) ||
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
            .porStatus
            .map(
              (
                item,
              ) =>
                formatarEnum(
                  item.nome,
                ),
            ) ||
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
                      {categoria.nome}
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

      {erro && (
        <div className="management-reports-alert">
          <FiAlertCircle />

          {erro}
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
          descricao="Pagamentos realizados no período"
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
          descricao="Receitas menos despesas"
          Icone={
            FiTrendingUp
          }
          destaque
        />

        <CardResumo
          titulo="A receber"
          valor={
            formatarMoeda(
              relatorio
                .resumo
                .contasReceberAbertas,
            )
          }
          descricao="Saldo das parcelas em aberto"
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
          )} produto(s) abaixo do mínimo`}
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
                                .nome}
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
                              .nome}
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
                              .nome}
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
'@

Salvar-Arquivo `
    -Caminho $ArquivoPagina `
    -Conteudo $ConteudoPagina

Write-Host "Pagina criada." -ForegroundColor Green

Mostrar-Etapa -Mensagem "5. CRIANDO O DESIGN"

$ConteudoCss = @'
.management-reports-page,
.management-reports-page * {
  box-sizing: border-box;
}

.management-reports-page {
  min-height: 100%;
  padding: 30px;
  color: #59635d;
}

.management-reports-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 24px;
  margin-bottom: 22px;
}

.management-reports-eyebrow {
  display: block;
  margin-bottom: 7px;
  color: #a48346;
  font-size: 10px;
  font-weight: 850;
  letter-spacing: 0.14em;
  text-transform: uppercase;
}

.management-reports-header h1 {
  margin: 0;
  color: #4f5953;
  font-size: clamp(28px, 3vw, 42px);
  line-height: 1.05;
}

.management-reports-header p {
  max-width: 740px;
  margin: 10px 0 0;
  color: #7b847e;
  font-size: 13px;
  line-height: 1.7;
}

.management-reports-generated {
  display: flex;
  min-width: 200px;
  align-items: center;
  gap: 11px;
  padding: 13px 15px;
  border: 1px solid rgba(198, 169, 107, 0.3);
  border-radius: 14px;
  background: #ffffff;
}

.management-reports-generated > svg {
  color: #a88343;
  font-size: 20px;
}

.management-reports-generated strong,
.management-reports-generated span {
  display: block;
}

.management-reports-generated strong {
  color: #59635d;
  font-size: 10px;
}

.management-reports-generated span {
  margin-top: 4px;
  color: #8a918c;
  font-size: 9px;
}

.management-reports-filter {
  margin-bottom: 21px;
  padding: 20px;
  border: 1px solid rgba(198, 169, 107, 0.25);
  border-radius: 19px;
  background: #ffffff;
  box-shadow: 0 13px 30px rgba(111, 122, 114, 0.06);
}

.management-reports-filter-title {
  display: flex;
  align-items: center;
  gap: 11px;
  margin-bottom: 17px;
}

.management-reports-filter-title > svg {
  color: #a88343;
  font-size: 20px;
}

.management-reports-filter-title strong,
.management-reports-filter-title span {
  display: block;
}

.management-reports-filter-title strong {
  color: #59635d;
  font-size: 13px;
}

.management-reports-filter-title span {
  margin-top: 4px;
  color: #89908b;
  font-size: 10px;
}

.management-reports-filter-grid {
  display: grid;
  grid-template-columns:
    repeat(
      4,
      minmax(0, 1fr)
    );
  gap: 13px;
}

.management-reports-filter label span {
  display: block;
  margin-bottom: 7px;
  color: #747d77;
  font-size: 9px;
  font-weight: 800;
  letter-spacing: 0.05em;
  text-transform: uppercase;
}

.management-reports-filter input,
.management-reports-filter select {
  width: 100%;
  height: 43px;
  padding: 0 12px;
  border: 1px solid rgba(185, 188, 179, 0.65);
  border-radius: 11px;
  outline: none;
  background: #ffffff;
  color: #59635d;
}

.management-reports-filter input:focus,
.management-reports-filter select:focus {
  border-color: #c6a96b;
  box-shadow: 0 0 0 3px rgba(198, 169, 107, 0.12);
}

.management-reports-filter-actions {
  display: flex;
  justify-content: flex-end;
  gap: 9px;
  margin-top: 17px;
}

.management-report-button {
  display: inline-flex;
  min-height: 42px;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 0 16px;
  border-radius: 11px;
  font-size: 10px;
  font-weight: 800;
  cursor: pointer;
}

.management-report-button.primary {
  border: 1px solid rgba(198, 169, 107, 0.45);
  background:
    linear-gradient(
      135deg,
      #c6a96b,
      #b39454
    );
  color: #ffffff;
}

.management-report-button.secondary {
  border: 1px solid rgba(185, 188, 179, 0.65);
  background: #f7f5ef;
  color: #66716a;
}

.management-report-button:disabled {
  cursor: wait;
  opacity: 0.7;
}

.is-spinning {
  animation: management-report-spin 0.8s linear infinite;
}

@keyframes management-report-spin {
  to {
    transform: rotate(360deg);
  }
}

.management-reports-alert {
  display: flex;
  align-items: center;
  gap: 9px;
  margin-bottom: 20px;
  padding: 13px 15px;
  border: 1px solid rgba(198, 169, 107, 0.35);
  border-radius: 13px;
  background: #f7f1e5;
  color: #77623d;
  font-size: 11px;
  font-weight: 700;
}

.management-reports-kpis {
  display: grid;
  grid-template-columns:
    repeat(
      4,
      minmax(0, 1fr)
    );
  gap: 15px;
  margin-bottom: 18px;
}

.management-report-kpi {
  display: flex;
  min-height: 126px;
  align-items: flex-start;
  gap: 13px;
  padding: 19px;
  border: 1px solid rgba(185, 188, 179, 0.46);
  border-radius: 18px;
  background:
    linear-gradient(
      145deg,
      #ffffff,
      #faf9f5
    );
  box-shadow: 0 13px 30px rgba(111, 122, 114, 0.07);
}

.management-report-kpi-highlight {
  border-color: rgba(198, 169, 107, 0.38);
  background:
    linear-gradient(
      145deg,
      rgba(230, 224, 211, 0.62),
      #ffffff
    );
}

.management-report-kpi-icon {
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

.management-report-kpi span {
  display: block;
  color: #778079;
  font-size: 9px;
  font-weight: 800;
  letter-spacing: 0.05em;
  text-transform: uppercase;
}

.management-report-kpi strong {
  display: block;
  margin-top: 8px;
  color: #59635d;
  font-size: clamp(19px, 2vw, 28px);
  line-height: 1.05;
  overflow-wrap: anywhere;
}

.management-report-kpi small {
  display: block;
  margin-top: 9px;
  color: #8a918c;
  font-size: 9px;
  line-height: 1.5;
}

.management-reports-charts {
  display: grid;
  grid-template-columns:
    minmax(0, 2fr)
    minmax(280px, 1fr)
    minmax(280px, 1fr);
  gap: 16px;
  margin-bottom: 18px;
}

.management-report-card {
  min-width: 0;
  padding: 21px;
  border: 1px solid rgba(185, 188, 179, 0.46);
  border-radius: 19px;
  background:
    linear-gradient(
      145deg,
      #ffffff,
      #fbfaf7
    );
  box-shadow: 0 14px 35px rgba(111, 122, 114, 0.07);
}

.management-report-card-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 15px;
  margin-bottom: 14px;
}

.management-report-card-header > svg {
  color: #b08d4c;
  font-size: 20px;
}

.management-report-card-header span {
  display: block;
  margin-bottom: 4px;
  color: #a48346;
  font-size: 8px;
  font-weight: 850;
  letter-spacing: 0.11em;
  text-transform: uppercase;
}

.management-report-card-header h2 {
  margin: 0;
  color: #59635d;
  font-size: 17px;
}

.management-report-card-header p {
  margin: 6px 0 0;
  color: #87908a;
  font-size: 10px;
}

.management-reports-details {
  min-width: 0;
}

.management-reports-tabs {
  display: flex;
  gap: 8px;
  margin-bottom: 13px;
  overflow-x: auto;
  padding-bottom: 3px;
}

.management-reports-tabs button {
  display: inline-flex;
  min-height: 40px;
  flex-shrink: 0;
  align-items: center;
  gap: 7px;
  padding: 0 14px;
  border: 1px solid rgba(185, 188, 179, 0.55);
  border-radius: 11px;
  background: #ffffff;
  color: #707972;
  font-size: 10px;
  font-weight: 750;
  cursor: pointer;
}

.management-reports-tabs button.active {
  border-color: rgba(198, 169, 107, 0.48);
  background:
    linear-gradient(
      135deg,
      #c6a96b,
      #b39454
    );
  color: #ffffff;
}

.management-report-detail-grid {
  display: grid;
  grid-template-columns:
    repeat(
      2,
      minmax(0, 1fr)
    );
  gap: 16px;
}

.management-report-table-wrapper {
  width: 100%;
  overflow-x: auto;
}

.management-report-table-wrapper table {
  width: 100%;
  min-width: 720px;
  border-collapse: collapse;
}

.management-report-table-wrapper th {
  padding: 11px 12px;
  border-bottom: 1px solid #dedbd3;
  color: #7a827c;
  font-size: 8px;
  font-weight: 850;
  letter-spacing: 0.05em;
  text-align: left;
  text-transform: uppercase;
  white-space: nowrap;
}

.management-report-table-wrapper td {
  padding: 12px;
  border-bottom: 1px solid #eeebe5;
  color: #626b65;
  font-size: 10px;
  vertical-align: middle;
}

.management-report-table-wrapper td strong,
.management-report-table-wrapper td small {
  display: block;
}

.management-report-table-wrapper td strong {
  color: #59635d;
  font-size: 10px;
}

.management-report-table-wrapper td small {
  margin-top: 4px;
  color: #8c938e;
  font-size: 8px;
}

.value-positive {
  color: #68766d !important;
  font-weight: 850;
}

.value-expense {
  color: #9a7840 !important;
  font-weight: 850;
}

.management-report-status {
  display: inline-flex;
  min-height: 26px;
  align-items: center;
  justify-content: center;
  padding: 0 9px;
  border: 1px solid rgba(185, 188, 179, 0.6);
  border-radius: 999px;
  background: #f4f2ed;
  color: #68716a;
  font-size: 8px;
  font-weight: 850;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  white-space: nowrap;
}

.status-ativo,
.status-atendido,
.status-aprovado,
.status-concluido,
.status-paga {
  border-color: rgba(111, 122, 114, 0.32);
  background: rgba(111, 122, 114, 0.12);
  color: #5c6860;
}

.status-confirmado,
.status-enviado,
.status-parcial {
  border-color: rgba(198, 169, 107, 0.38);
  background: #f5eddd;
  color: #816a3c;
}

.status-inativo,
.status-pendente,
.status-agendado,
.status-rascunho {
  border-color: rgba(185, 188, 179, 0.7);
  background: #efede8;
  color: #686d68;
}

.status-perdido,
.status-cancelado,
.status-cancelada,
.status-recusado,
.status-faltou,
.status-atrasada,
.status-alerta {
  border-color: rgba(198, 169, 107, 0.48);
  background: #eee2cf;
  color: #795f32;
}

.management-report-count {
  color: #a47d38;
  font-size: 18px;
}

.management-report-observation {
  margin: 15px 0 0;
  padding: 12px 14px;
  border: 1px solid rgba(198, 169, 107, 0.28);
  border-radius: 12px;
  background: #f8f3e9;
  color: #776f62;
  font-size: 9px;
  line-height: 1.6;
}

.management-report-no-data {
  display: flex;
  min-height: 180px;
  align-items: center;
  justify-content: center;
  padding: 20px;
  border: 1px dashed rgba(185, 188, 179, 0.65);
  border-radius: 14px;
  background: #faf9f5;
  color: #8a918c;
  font-size: 10px;
  text-align: center;
}

.management-reports-loading,
.management-reports-empty {
  display: flex;
  min-height: 430px;
  align-items: center;
  justify-content: center;
  flex-direction: column;
  gap: 12px;
  color: #6f7a72;
}

.management-reports-loading svg,
.management-reports-empty svg {
  color: #c6a96b;
  font-size: 30px;
}

.management-reports-loading svg {
  animation: management-report-spin 0.8s linear infinite;
}

.management-reports-empty strong {
  font-size: 18px;
}

.management-reports-empty span {
  color: #87908a;
  font-size: 11px;
}

.management-reports-empty button {
  min-height: 40px;
  padding: 0 16px;
  border: 0;
  border-radius: 11px;
  background: #6f7a72;
  color: #ffffff;
  cursor: pointer;
}

@media (max-width: 1350px) {
  .management-reports-kpis {
    grid-template-columns:
      repeat(
        2,
        minmax(0, 1fr)
      );
  }

  .management-reports-charts {
    grid-template-columns:
      repeat(
        2,
        minmax(0, 1fr)
      );
  }

  .management-report-chart-wide {
    grid-column: 1 / -1;
  }

  .management-reports-filter-grid {
    grid-template-columns:
      repeat(
        2,
        minmax(0, 1fr)
      );
  }
}

@media (max-width: 900px) {
  .management-reports-page {
    padding: 20px;
  }

  .management-reports-header {
    flex-direction: column;
  }

  .management-reports-generated {
    width: 100%;
  }

  .management-reports-charts,
  .management-report-detail-grid {
    grid-template-columns: 1fr;
  }

  .management-report-chart-wide {
    grid-column: auto;
  }
}

@media (max-width: 600px) {
  .management-reports-page {
    padding: 15px;
  }

  .management-reports-kpis,
  .management-reports-filter-grid {
    grid-template-columns: 1fr;
  }

  .management-reports-filter-actions {
    flex-direction: column;
  }

  .management-report-button {
    width: 100%;
  }

  .management-report-card {
    padding: 16px;
  }
}
'@

Salvar-Arquivo `
    -Caminho $ArquivoCss `
    -Conteudo $ConteudoCss

Write-Host "Design criado com a paleta oficial." -ForegroundColor Green

Mostrar-Etapa -Mensagem "6. REGISTRANDO A ROTA NO APP"

$ConteudoApp = [System.IO.File]::ReadAllText(
    $ArquivoApp
)

if (
    -not $ConteudoApp.Contains(
        'import Relatorios from "./pages/Relatorios";'
    )
) {
    $MarcadorImport =
        'import GestaoFinanceira from "./pages/GestaoFinanceira";'

    if (
        -not $ConteudoApp.Contains(
            $MarcadorImport
        )
    ) {
        throw "Nao foi localizado o import de GestaoFinanceira."
    }

    $ConteudoApp = $ConteudoApp.Replace(
        $MarcadorImport,
        $MarcadorImport +
            "`r`n" +
            'import Relatorios from "./pages/Relatorios";'
    )
}

if (
    -not $ConteudoApp.Contains(
        'path="/relatorios"'
    )
) {
    $PadraoRotaFinanceiro = [regex]::new(
        '(?ms)(\s*<Route\s+path="/financeiro"\s+element=\{\s*<GestaoFinanceira\s*/>\s*\}\s*/>)'
    )

    if (
        -not $PadraoRotaFinanceiro.IsMatch(
            $ConteudoApp
        )
    ) {
        throw "Nao foi localizada a rota /financeiro."
    }

    $NovaRota = @'

              <Route
                path="/relatorios"
                element={
                  <Relatorios />
                }
              />
'@

    $ConteudoApp = $PadraoRotaFinanceiro.Replace(
        $ConteudoApp,
        '$1' +
            $NovaRota,
        1
    )
}

Salvar-Arquivo `
    -Caminho $ArquivoApp `
    -Conteudo $ConteudoApp

Write-Host "Rota /relatorios registrada." -ForegroundColor Green

Mostrar-Etapa -Mensagem "7. ATUALIZANDO AS PERMISSOES"

$ConteudoPermissoes = [System.IO.File]::ReadAllText(
    $ArquivoPermissoes
)

if (
    -not $ConteudoPermissoes.Contains(
        '"RELATORIOS"'
    )
) {
    $MarcadorTipo =
        '  | "GESTAO_FINANCEIRA"'

    if (
        -not $ConteudoPermissoes.Contains(
            $MarcadorTipo
        )
    ) {
        throw "Nao foi localizado GESTAO_FINANCEIRA no tipo de recursos."
    }

    $ConteudoPermissoes = $ConteudoPermissoes.Replace(
        $MarcadorTipo,
        $MarcadorTipo +
            "`r`n" +
            '  | "RELATORIOS"'
    )

    $PadraoPermissao = [regex]::new(
        '(?ms)(\s*GESTAO_FINANCEIRA:\s*\[\s*"ADMIN",\s*"FINANCEIRO",\s*\],)'
    )

    if (
        -not $PadraoPermissao.IsMatch(
            $ConteudoPermissoes
        )
    ) {
        throw "Nao foi localizada a permissao de GESTAO_FINANCEIRA."
    }

    $NovaPermissao = @'

  RELATORIOS: [
    "ADMIN",
    "FINANCEIRO",
  ],
'@

    $ConteudoPermissoes = $PadraoPermissao.Replace(
        $ConteudoPermissoes,
        '$1' +
            $NovaPermissao,
        1
    )
}

Salvar-Arquivo `
    -Caminho $ArquivoPermissoes `
    -Conteudo $ConteudoPermissoes

Write-Host "Permissoes adicionadas para ADMIN e FINANCEIRO." -ForegroundColor Green

Mostrar-Etapa -Mensagem "8. ADICIONANDO O ITEM AO MENU"

$ConteudoSidebar = [System.IO.File]::ReadAllText(
    $ArquivoSidebar
)

if (
    -not $ConteudoSidebar.Contains(
        "FiFileText,"
    )
) {
    $ConteudoSidebar = $ConteudoSidebar.Replace(
        "  FiDollarSign,",
        "  FiDollarSign,`r`n  FiFileText,"
    )
}

if (
    -not $ConteudoSidebar.Contains(
        'to="/relatorios"'
    )
) {
    $PadraoGestaoFinanceira = [regex]::new(
        '(?ms)(\s*\{usuarioPodeAcessar\(\s*usuario\.perfil,\s*"GESTAO_FINANCEIRA",\s*\)\s*&&\s*\(\s*<NavLink\s+to="/financeiro".*?</NavLink>\s*\)\})'
    )

    if (
        -not $PadraoGestaoFinanceira.IsMatch(
            $ConteudoSidebar
        )
    ) {
        throw "Nao foi localizado o item Gestao Financeira na Sidebar."
    }

    $ItemRelatorios = @'

          {usuarioPodeAcessar(
            usuario.perfil,
            "RELATORIOS",
          ) && (
            <NavLink
              to="/relatorios"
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
              <FiFileText />

              <span>
                Relatórios Gerenciais
              </span>
            </NavLink>
          )}
'@

    $ConteudoSidebar = $PadraoGestaoFinanceira.Replace(
        $ConteudoSidebar,
        '$1' +
            $ItemRelatorios,
        1
    )
}

Salvar-Arquivo `
    -Caminho $ArquivoSidebar `
    -Conteudo $ConteudoSidebar

Write-Host "Relatorios Gerenciais adicionado abaixo de Gestao Financeira." -ForegroundColor Green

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

Mostrar-Etapa -Mensagem "FRONTEND DOS RELATORIOS IMPLEMENTADO"

Write-Host "Implementacao concluida com sucesso." -ForegroundColor Green
Write-Host ""
Write-Host "Endereco:" -ForegroundColor Cyan
Write-Host "http://localhost:5173/relatorios"
Write-Host ""
Write-Host "Recursos implementados:" -ForegroundColor Cyan
Write-Host "  - Filtros por periodo"
Write-Host "  - Filtro por paciente"
Write-Host "  - Filtro por profissional"
Write-Host "  - Filtro por categoria financeira"
Write-Host "  - Filtro por status"
Write-Host "  - Filtro por procedimento"
Write-Host "  - Indicadores gerenciais"
Write-Host "  - Evolucao financeira"
Write-Host "  - Graficos de pacientes e despesas"
Write-Host "  - Relatorio financeiro"
Write-Host "  - Relatorio de pacientes"
Write-Host "  - Relatorio de agenda"
Write-Host "  - Relatorio de orcamentos"
Write-Host "  - Relatorio de procedimentos"
Write-Host "  - Relatorio de estoque"
Write-Host ""
Write-Host "Menu:" -ForegroundColor Cyan
Write-Host "  Gestao Financeira"
Write-Host "  Relatorios Gerenciais"
Write-Host ""
Write-Host "Backup:" -ForegroundColor Cyan
Write-Host $PastaBackup
Write-Host ""
Write-Host "Atualize o sistema com Ctrl + F5." -ForegroundColor Yellow