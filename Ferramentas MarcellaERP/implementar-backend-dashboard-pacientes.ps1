$ErrorActionPreference = "Stop"

$Projeto = Split-Path -Parent $PSScriptRoot
$Backend = Join-Path $Projeto "backend"

$ArquivoController = Join-Path `
    $Backend `
    "src\controllers\dashboard-pacientes.controller.js"

$ArquivoRotas = Join-Path `
    $Backend `
    "src\routes\paciente.routes.js"

$DataBackup = Get-Date -Format "yyyy-MM-dd_HH-mm-ss"

$PastaBackup = Join-Path `
    $Projeto `
    "backups\dashboard-pacientes-backend\$DataBackup"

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

Mostrar-Etapa -Mensagem "1. VERIFICANDO O PROJETO"

Confirmar-Arquivo -Caminho $ArquivoRotas

Write-Host "Projeto localizado corretamente." -ForegroundColor Green
Write-Host $Projeto -ForegroundColor White

Mostrar-Etapa -Mensagem "2. CRIANDO BACKUP"

New-Item `
    -ItemType Directory `
    -Path $PastaBackup `
    -Force |
    Out-Null

Copy-Item `
    -LiteralPath $ArquivoRotas `
    -Destination (Join-Path $PastaBackup "paciente.routes.js") `
    -Force

if (Test-Path -LiteralPath $ArquivoController) {
    Copy-Item `
        -LiteralPath $ArquivoController `
        -Destination (Join-Path $PastaBackup "dashboard-pacientes.controller.js") `
        -Force
}

Write-Host "Backup criado em:" -ForegroundColor Green
Write-Host $PastaBackup -ForegroundColor White

Mostrar-Etapa -Mensagem "3. CRIANDO O CONTROLLER DO DASHBOARD"

$ConteudoController = @'
import prisma from "../lib/prisma.js";

const UM_DIA =
  24 *
  60 *
  60 *
  1000;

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

function criarErroValidacao(
  mensagem,
  statusCode = 400,
) {
  const error =
    new Error(mensagem);

  error.statusCode =
    statusCode;

  return error;
}

function inicioDiaUtc(
  data,
) {
  return new Date(
    Date.UTC(
      data.getUTCFullYear(),
      data.getUTCMonth(),
      data.getUTCDate(),
      0,
      0,
      0,
      0,
    ),
  );
}

function fimDiaUtc(
  data,
) {
  return new Date(
    Date.UTC(
      data.getUTCFullYear(),
      data.getUTCMonth(),
      data.getUTCDate(),
      23,
      59,
      59,
      999,
    ),
  );
}

function converterDataConsulta(
  valor,
  nomeCampo,
  valorPadrao,
  fimDoDia = false,
) {
  if (
    valor === undefined ||
    valor === null ||
    valor === ""
  ) {
    return valorPadrao;
  }

  const texto =
    String(valor).trim();

  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(
      texto,
    )
  ) {
    throw criarErroValidacao(
      `${nomeCampo} deve usar o formato AAAA-MM-DD.`,
    );
  }

  const data =
    new Date(
      `${texto}T00:00:00.000Z`,
    );

  if (
    Number.isNaN(
      data.getTime(),
    )
  ) {
    throw criarErroValidacao(
      `${nomeCampo} invalida.`,
    );
  }

  return fimDoDia
    ? fimDiaUtc(data)
    : inicioDiaUtc(data);
}

function calcularPercentual(
  valor,
  total,
) {
  if (
    !total ||
    total <= 0
  ) {
    return 0;
  }

  return Number(
    (
      (valor / total) *
      100
    ).toFixed(1),
  );
}

function calcularCrescimento(
  atual,
  anterior,
) {
  if (
    anterior === 0
  ) {
    return atual > 0
      ? 100
      : 0;
  }

  return Number(
    (
      (
        (atual - anterior) /
        anterior
      ) *
      100
    ).toFixed(1),
  );
}

function normalizarNome(
  nome,
) {
  return (
    String(
      nome ||
        "Paciente sem nome",
    ).trim() ||
    "Paciente sem nome"
  );
}

function normalizarCidade(
  cidade,
) {
  return (
    String(
      cidade ||
        "",
    ).trim() ||
    null
  );
}

function criarResumoPaciente(
  paciente,
) {
  return {
    id:
      paciente.id,

    nome:
      normalizarNome(
        paciente.nome,
      ),

    telefone:
      paciente.telefone,

    whatsapp:
      paciente.whatsapp,

    email:
      paciente.email,

    cidade:
      paciente.cidade,

    statusPaciente:
      paciente.statusPaciente,

    classificacaoPaciente:
      paciente.classificacaoPaciente,

    origemPaciente:
      paciente.origemPaciente
        ? {
            id:
              paciente
                .origemPaciente
                .id,

            nome:
              paciente
                .origemPaciente
                .nome,

            grupo:
              paciente
                .origemPaciente
                .grupo,

            canal:
              paciente
                .origemPaciente
                .canal,
          }
        : null,
  };
}

function criarMesesGrafico(
  dataFinal,
) {
  const meses = [];

  const primeiroMes =
    new Date(
      Date.UTC(
        dataFinal.getUTCFullYear(),
        dataFinal.getUTCMonth() -
          11,
        1,
      ),
    );

  for (
    let indice = 0;
    indice < 12;
    indice += 1
  ) {
    const data =
      new Date(
        Date.UTC(
          primeiroMes.getUTCFullYear(),
          primeiroMes.getUTCMonth() +
            indice,
          1,
        ),
      );

    const chave =
      [
        data.getUTCFullYear(),
        String(
          data.getUTCMonth() +
            1,
        ).padStart(
          2,
          "0",
        ),
      ].join("-");

    meses.push({
      chave,

      mes:
        `${nomesMeses[
          data.getUTCMonth()
        ]}/${String(
          data.getUTCFullYear(),
        ).slice(-2)}`,

      quantidade:
        0,
    });
  }

  return {
    meses,
    primeiroMes,
  };
}

function calcularProximoAniversario(
  dataNascimento,
  hoje,
) {
  const nascimento =
    new Date(
      dataNascimento,
    );

  let ano =
    hoje.getUTCFullYear();

  let proximo =
    new Date(
      Date.UTC(
        ano,
        nascimento.getUTCMonth(),
        nascimento.getUTCDate(),
        12,
        0,
        0,
        0,
      ),
    );

  if (
    proximo.getTime() <
    hoje.getTime()
  ) {
    ano += 1;

    proximo =
      new Date(
        Date.UTC(
          ano,
          nascimento.getUTCMonth(),
          nascimento.getUTCDate(),
          12,
          0,
          0,
          0,
        ),
      );
  }

  const dias =
    Math.max(
      0,
      Math.ceil(
        (
          proximo.getTime() -
          hoje.getTime()
        ) /
          UM_DIA,
      ),
    );

  return {
    data:
      proximo,

    dias,
  };
}

function tratarErro(
  error,
  response,
) {
  console.error(
    error,
  );

  return response
    .status(
      error.statusCode ||
        500,
    )
    .json({
      erro:
        error.message ||
        "Erro interno do servidor.",
    });
}

export async function obterDashboardPacientes(
  request,
  response,
) {
  try {
    const agora =
      new Date();

    const hoje =
      inicioDiaUtc(
        agora,
      );

    const dataFimPadrao =
      fimDiaUtc(
        agora,
      );

    const dataInicioPadrao =
      new Date(
        Date.UTC(
          agora.getUTCFullYear(),
          0,
          1,
          0,
          0,
          0,
          0,
        ),
      );

    const dataInicio =
      converterDataConsulta(
        request.query.dataInicio,
        "Data inicial",
        dataInicioPadrao,
      );

    const dataFim =
      converterDataConsulta(
        request.query.dataFim,
        "Data final",
        dataFimPadrao,
        true,
      );

    if (
      dataInicio.getTime() >
      dataFim.getTime()
    ) {
      throw criarErroValidacao(
        "A data inicial nao pode ser posterior a data final.",
      );
    }

    const duracaoPeriodo =
      dataFim.getTime() -
      dataInicio.getTime() +
      1;

    const fimPeriodoAnterior =
      new Date(
        dataInicio.getTime() -
          1,
      );

    const inicioPeriodoAnterior =
      new Date(
        fimPeriodoAnterior.getTime() -
          duracaoPeriodo +
          1,
      );

    const emTrintaDias =
      new Date(
        hoje.getTime() +
          30 *
            UM_DIA,
      );

    const {
      meses:
        graficoMensal,
      primeiroMes:
        inicioGraficoMensal,
    } =
      criarMesesGrafico(
        dataFim,
      );

    const [
      totalPacientes,
      pacientesPorStatus,
      pacientesPorClassificacao,
      novosPacientesPeriodo,
      novosPacientesAnterior,
      novosPacientesGrafico,
      pacientesPorOrigem,
      pacientesPorCidade,
      retornosProximos,
      retornosAtrasados,
      pacientesComNascimento,
      agendamentosPorStatus,
      pacientesAtendidos,
      pagamentosPeriodo,
      orcamentosPorStatus,
      novosPacientesLista,
      resumoNps,
    ] =
      await Promise.all([
        prisma.paciente.count(),

        prisma.paciente.groupBy({
          by: [
            "statusPaciente",
          ],

          _count: {
            _all:
              true,
          },
        }),

        prisma.paciente.groupBy({
          by: [
            "classificacaoPaciente",
          ],

          _count: {
            _all:
              true,
          },
        }),

        prisma.paciente.count({
          where: {
            createdAt: {
              gte:
                dataInicio,

              lte:
                dataFim,
            },
          },
        }),

        prisma.paciente.count({
          where: {
            createdAt: {
              gte:
                inicioPeriodoAnterior,

              lte:
                fimPeriodoAnterior,
            },
          },
        }),

        prisma.paciente.findMany({
          where: {
            createdAt: {
              gte:
                inicioGraficoMensal,

              lte:
                dataFim,
            },
          },

          select: {
            createdAt:
              true,
          },
        }),

        prisma.paciente.groupBy({
          by: [
            "origemPacienteId",
          ],

          where: {
            createdAt: {
              gte:
                dataInicio,

              lte:
                dataFim,
            },
          },

          _count: {
            _all:
              true,
          },
        }),

        prisma.paciente.groupBy({
          by: [
            "cidade",
          ],

          where: {
            createdAt: {
              gte:
                dataInicio,

              lte:
                dataFim,
            },

            cidade: {
              not:
                null,
            },
          },

          _count: {
            _all:
              true,
          },
        }),

        prisma.paciente.findMany({
          where: {
            statusPaciente:
              "ATIVO",

            dataPrevistaRetorno: {
              gte:
                hoje,

              lte:
                emTrintaDias,
            },
          },

          include: {
            origemPaciente: {
              select: {
                id:
                  true,

                nome:
                  true,

                grupo:
                  true,

                canal:
                  true,
              },
            },
          },

          orderBy: {
            dataPrevistaRetorno:
              "asc",
          },

          take:
            10,
        }),

        prisma.paciente.findMany({
          where: {
            statusPaciente:
              "ATIVO",

            dataPrevistaRetorno: {
              lt:
                hoje,
            },
          },

          include: {
            origemPaciente: {
              select: {
                id:
                  true,

                nome:
                  true,

                grupo:
                  true,

                canal:
                  true,
              },
            },
          },

          orderBy: {
            dataPrevistaRetorno:
              "asc",
          },

          take:
            10,
        }),

        prisma.paciente.findMany({
          where: {
            statusPaciente:
              "ATIVO",

            dataNascimento: {
              not:
                null,
            },
          },

          select: {
            id:
              true,

            nome:
              true,

            telefone:
              true,

            whatsapp:
              true,

            dataNascimento:
              true,
          },
        }),

        prisma.agendamento.groupBy({
          by: [
            "status",
          ],

          where: {
            inicio: {
              gte:
                dataInicio,

              lte:
                dataFim,
            },
          },

          _count: {
            _all:
              true,
          },
        }),

        prisma.agendamento.groupBy({
          by: [
            "pacienteId",
          ],

          where: {
            status:
              "ATENDIDO",

            inicio: {
              gte:
                dataInicio,

              lte:
                dataFim,
            },
          },

          _count: {
            _all:
              true,
          },
        }),

        prisma.pagamentoReceber.findMany({
          where: {
            estornado:
              false,

            dataPagamento: {
              gte:
                dataInicio,

              lte:
                dataFim,
            },
          },

          select: {
            valor:
              true,

            contaReceber: {
              select: {
                paciente: {
                  select: {
                    id:
                      true,

                    nome:
                      true,

                    telefone:
                      true,

                    whatsapp:
                      true,

                    email:
                      true,

                    cidade:
                      true,

                    statusPaciente:
                      true,

                    classificacaoPaciente:
                      true,

                    origemPaciente: {
                      select: {
                        id:
                          true,

                        nome:
                          true,

                        grupo:
                          true,

                        canal:
                          true,
                      },
                    },
                  },
                },
              },
            },
          },
        }),

        prisma.orcamento.groupBy({
          by: [
            "status",
          ],

          where: {
            data: {
              gte:
                dataInicio,

              lte:
                dataFim,
            },
          },

          _count: {
            _all:
              true,
          },
        }),

        prisma.paciente.findMany({
          where: {
            createdAt: {
              gte:
                dataInicio,

              lte:
                dataFim,
            },
          },

          include: {
            origemPaciente: {
              select: {
                id:
                  true,

                nome:
                  true,

                grupo:
                  true,

                canal:
                  true,
              },
            },
          },

          orderBy: {
            createdAt:
              "desc",
          },

          take:
            10,
        }),

        prisma.paciente.aggregate({
          where: {
            nps: {
              not:
                null,
            },
          },

          _avg: {
            nps:
              true,
          },

          _count: {
            nps:
              true,
          },
        }),
      ]);

    for (
      const paciente of
      novosPacientesGrafico
    ) {
      const data =
        paciente.createdAt;

      const chave =
        [
          data.getUTCFullYear(),
          String(
            data.getUTCMonth() +
              1,
          ).padStart(
            2,
            "0",
          ),
        ].join("-");

      const mes =
        graficoMensal.find(
          (
            item,
          ) =>
            item.chave ===
            chave,
        );

      if (mes) {
        mes.quantidade +=
          1;
      }
    }

    const idsOrigens =
      pacientesPorOrigem
        .map(
          (
            item,
          ) =>
            item.origemPacienteId,
        )
        .filter(Boolean);

    const origens =
      idsOrigens.length >
      0
        ? await prisma.origemPaciente.findMany({
            where: {
              id: {
                in:
                  idsOrigens,
              },
            },

            select: {
              id:
                true,

              nome:
                true,
            },
          })
        : [];

    const nomesOrigens =
      new Map(
        origens.map(
          (
            origem,
          ) => [
            origem.id,
            origem.nome,
          ],
        ),
      );

    const graficoOrigens =
      pacientesPorOrigem
        .map(
          (
            item,
          ) => ({
            nome:
              item.origemPacienteId
                ? nomesOrigens.get(
                    item.origemPacienteId,
                  ) ||
                  "Origem removida"
                : "Nao informada",

            quantidade:
              item._count._all,
          }),
        )
        .sort(
          (
            itemA,
            itemB,
          ) =>
            itemB.quantidade -
            itemA.quantidade,
        )
        .slice(
          0,
          10,
        );

    const graficoCidades =
      pacientesPorCidade
        .map(
          (
            item,
          ) => ({
            nome:
              normalizarCidade(
                item.cidade,
              ) ||
              "Nao informada",

            quantidade:
              item._count._all,
          }),
        )
        .sort(
          (
            itemA,
            itemB,
          ) =>
            itemB.quantidade -
            itemA.quantidade,
        )
        .slice(
          0,
          10,
        );

    const mapaStatus =
      Object.fromEntries(
        pacientesPorStatus.map(
          (
            item,
          ) => [
            item.statusPaciente,
            item._count._all,
          ],
        ),
      );

    const mapaClassificacao =
      Object.fromEntries(
        pacientesPorClassificacao.map(
          (
            item,
          ) => [
            item.classificacaoPaciente,
            item._count._all,
          ],
        ),
      );

    const mapaAgenda =
      Object.fromEntries(
        agendamentosPorStatus.map(
          (
            item,
          ) => [
            item.status,
            item._count._all,
          ],
        ),
      );

    const mapaOrcamentos =
      Object.fromEntries(
        orcamentosPorStatus.map(
          (
            item,
          ) => [
            item.status,
            item._count._all,
          ],
        ),
      );

    const totalAgendamentos =
      agendamentosPorStatus.reduce(
        (
          total,
          item,
        ) =>
          total +
          item._count._all,
        0,
      );

    const totalAtendidos =
      mapaAgenda.ATENDIDO ||
      0;

    const totalFaltas =
      mapaAgenda.FALTOU ||
      0;

    const totalCancelamentos =
      mapaAgenda.CANCELADO ||
      0;

    const baseComparecimento =
      totalAtendidos +
      totalFaltas;

    const pacientesAtendidosUnicos =
      pacientesAtendidos.length;

    const pacientesRecorrentes =
      pacientesAtendidos.filter(
        (
          item,
        ) =>
          item._count._all >=
          2,
      ).length;

    const taxaRetorno =
      calcularPercentual(
        pacientesRecorrentes,
        pacientesAtendidosUnicos,
      );

    const taxaComparecimento =
      calcularPercentual(
        totalAtendidos,
        baseComparecimento,
      );

    const rankingPacientesMap =
      new Map();

    let receitaPeriodo =
      0;

    for (
      const pagamento of
      pagamentosPeriodo
    ) {
      const valor =
        Number(
          pagamento.valor,
        );

      receitaPeriodo +=
        valor;

      const paciente =
        pagamento
          .contaReceber
          .paciente;

      const atual =
        rankingPacientesMap.get(
          paciente.id,
        ) || {
          paciente:
            criarResumoPaciente(
              paciente,
            ),

          valor:
            0,

          pagamentos:
            0,
        };

      atual.valor +=
        valor;

      atual.pagamentos +=
        1;

      rankingPacientesMap.set(
        paciente.id,
        atual,
      );
    }

    const rankingPacientes =
      Array.from(
        rankingPacientesMap.values(),
      )
        .sort(
          (
            itemA,
            itemB,
          ) =>
            itemB.valor -
            itemA.valor,
        )
        .slice(
          0,
          10,
        )
        .map(
          (
            item,
          ) => ({
            ...item,

            valor:
              Number(
                item.valor.toFixed(
                  2,
                ),
              ),
          }),
        );

    const ticketMedioPaciente =
      rankingPacientesMap.size >
      0
        ? receitaPeriodo /
          rankingPacientesMap.size
        : 0;

    const totalOrcamentos =
      orcamentosPorStatus.reduce(
        (
          total,
          item,
        ) =>
          total +
          item._count._all,
        0,
      );

    const orcamentosAprovados =
      (
        mapaOrcamentos.APROVADO ||
        0
      ) +
      (
        mapaOrcamentos.CONCLUIDO ||
        0
      );

    const orcamentosRecusados =
      mapaOrcamentos.RECUSADO ||
      0;

    const orcamentosCancelados =
      mapaOrcamentos.CANCELADO ||
      0;

    const orcamentosDecididos =
      orcamentosAprovados +
      orcamentosRecusados +
      orcamentosCancelados;

    const taxaConversaoOrcamentos =
      calcularPercentual(
        orcamentosAprovados,
        orcamentosDecididos,
      );

    const agendamentosProcedimentos =
      await prisma.agendamento.findMany({
        where: {
          status:
            "ATENDIDO",

          inicio: {
            gte:
              dataInicio,

            lte:
              dataFim,
          },

          procedimento: {
            not:
              null,
          },
        },

        select: {
          procedimento:
            true,
        },
      });

    const procedimentosMap =
      new Map();

    for (
      const agendamento of
      agendamentosProcedimentos
    ) {
      const procedimento =
        String(
          agendamento.procedimento ||
            "",
        ).trim();

      if (!procedimento) {
        continue;
      }

      procedimentosMap.set(
        procedimento,
        (
          procedimentosMap.get(
            procedimento,
          ) ||
          0
        ) +
          1,
      );
    }

    const graficoProcedimentos =
      Array.from(
        procedimentosMap.entries(),
      )
        .map(
          ([
            nome,
            quantidade,
          ]) => ({
            nome,
            quantidade,
          }),
        )
        .sort(
          (
            itemA,
            itemB,
          ) =>
            itemB.quantidade -
            itemA.quantidade,
        )
        .slice(
          0,
          10,
        );

    const aniversariantes =
      pacientesComNascimento
        .map(
          (
            paciente,
          ) => {
            const proximo =
              calcularProximoAniversario(
                paciente.dataNascimento,
                hoje,
              );

            return {
              id:
                paciente.id,

              nome:
                normalizarNome(
                  paciente.nome,
                ),

              telefone:
                paciente.telefone,

              whatsapp:
                paciente.whatsapp,

              dataNascimento:
                paciente.dataNascimento,

              proximoAniversario:
                proximo.data,

              dias:
                proximo.dias,
            };
          },
        )
        .sort(
          (
            itemA,
            itemB,
          ) =>
            itemA.dias -
            itemB.dias,
        )
        .slice(
          0,
          10,
        );

    const graficoStatus = [
      {
        nome:
          "Ativos",

        quantidade:
          mapaStatus.ATIVO ||
          0,
      },
      {
        nome:
          "Inativos",

        quantidade:
          mapaStatus.INATIVO ||
          0,
      },
      {
        nome:
          "Perdidos",

        quantidade:
          mapaStatus.PERDIDO ||
          0,
      },
    ];

    const graficoClassificacao = [
      {
        nome:
          "Padrao",

        quantidade:
          mapaClassificacao.PADRAO ||
          0,
      },
      {
        nome:
          "Bronze",

        quantidade:
          mapaClassificacao.BRONZE ||
          0,
      },
      {
        nome:
          "Prata",

        quantidade:
          mapaClassificacao.PRATA ||
          0,
      },
      {
        nome:
          "Ouro",

        quantidade:
          mapaClassificacao.OURO ||
          0,
      },
      {
        nome:
          "VIP",

        quantidade:
          mapaClassificacao.VIP ||
          0,
      },
    ];

    return response.json({
      periodo: {
        dataInicio:
          dataInicio
            .toISOString()
            .slice(
              0,
              10,
            ),

        dataFim:
          dataFim
            .toISOString()
            .slice(
              0,
              10,
            ),
      },

      resumo: {
        totalPacientes,

        pacientesAtivos:
          mapaStatus.ATIVO ||
          0,

        pacientesInativos:
          mapaStatus.INATIVO ||
          0,

        pacientesPerdidos:
          mapaStatus.PERDIDO ||
          0,

        novosPacientes:
          novosPacientesPeriodo,

        crescimentoNovosPacientes:
          calcularCrescimento(
            novosPacientesPeriodo,
            novosPacientesAnterior,
          ),

        npsMedio:
          resumoNps._avg.nps ===
          null
            ? null
            : Number(
                Number(
                  resumoNps
                    ._avg
                    .nps,
                ).toFixed(
                  1,
                ),
              ),

        avaliacoesNps:
          resumoNps._count.nps,

        receitaPeriodo:
          Number(
            receitaPeriodo.toFixed(
              2,
            ),
          ),

        ticketMedioPaciente:
          Number(
            ticketMedioPaciente.toFixed(
              2,
            ),
          ),

        taxaComparecimento,

        taxaRetorno,
      },

      agenda: {
        total:
          totalAgendamentos,

        agendados:
          mapaAgenda.AGENDADO ||
          0,

        confirmados:
          mapaAgenda.CONFIRMADO ||
          0,

        emAtendimento:
          mapaAgenda.EM_ATENDIMENTO ||
          0,

        atendidos:
          totalAtendidos,

        faltas:
          totalFaltas,

        cancelados:
          totalCancelamentos,
      },

      orcamentos: {
        total:
          totalOrcamentos,

        rascunhos:
          mapaOrcamentos.RASCUNHO ||
          0,

        enviados:
          mapaOrcamentos.ENVIADO ||
          0,

        aprovados:
          orcamentosAprovados,

        recusados:
          orcamentosRecusados,

        cancelados:
          orcamentosCancelados,

        taxaConversao:
          taxaConversaoOrcamentos,
      },

      graficos: {
        novosPacientes:
          graficoMensal,

        status:
          graficoStatus,

        classificacao:
          graficoClassificacao,

        origens:
          graficoOrigens,

        cidades:
          graficoCidades,

        procedimentos:
          graficoProcedimentos,
      },

      listas: {
        aniversariantes,

        retornosProximos:
          retornosProximos.map(
            (
              paciente,
            ) => ({
              paciente:
                criarResumoPaciente(
                  paciente,
                ),

              dataPrevistaRetorno:
                paciente.dataPrevistaRetorno,
            }),
          ),

        retornosAtrasados:
          retornosAtrasados.map(
            (
              paciente,
            ) => ({
              paciente:
                criarResumoPaciente(
                  paciente,
                ),

              dataPrevistaRetorno:
                paciente.dataPrevistaRetorno,

              diasAtraso:
                Math.max(
                  1,
                  Math.floor(
                    (
                      hoje.getTime() -
                      paciente
                        .dataPrevistaRetorno
                        .getTime()
                    ) /
                      UM_DIA,
                  ),
                ),
            }),
          ),

        rankingPacientes,

        novosPacientes:
          novosPacientesLista.map(
            (
              paciente,
            ) => ({
              paciente:
                criarResumoPaciente(
                  paciente,
                ),

              criadoEm:
                paciente.createdAt,
            }),
          ),
      },
    });
  } catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}
'@

Salvar-Arquivo `
    -Caminho $ArquivoController `
    -Conteudo $ConteudoController

Write-Host "Controller criado em:" -ForegroundColor Green
Write-Host $ArquivoController -ForegroundColor White

Mostrar-Etapa -Mensagem "4. INTEGRANDO O ENDPOINT NAS ROTAS"

$ConteudoRotas = [System.IO.File]::ReadAllText(
    $ArquivoRotas
)

$ImportDashboard = @'
import {
  obterDashboardPacientes,
} from "../controllers/dashboard-pacientes.controller.js";

'@

if (
    -not $ConteudoRotas.Contains(
        "dashboard-pacientes.controller.js"
    )
) {
    $MarcadorImport = 'import { Router } from "express";'

    if (
        -not $ConteudoRotas.Contains(
            $MarcadorImport
        )
    ) {
        throw "Nao foi possivel localizar o import do Router."
    }

    $ConteudoRotas = $ConteudoRotas.Replace(
        $MarcadorImport,
        $MarcadorImport +
            "`r`n`r`n" +
            $ImportDashboard.TrimEnd()
    )
}

$RotaDashboard = @'
pacienteRoutes.get(
  "/dashboard/geral",
  obterDashboardPacientes,
);

'@

if (
    -not $ConteudoRotas.Contains(
        '"/dashboard/geral"'
    )
) {
    $MarcadorRota =
        'pacienteRoutes.get(' +
        "`r`n" +
        '  "/opcoes/cadastro",'

    if (
        -not $ConteudoRotas.Contains(
            $MarcadorRota
        )
    ) {
        $MarcadorRota =
            'pacienteRoutes.get(' +
            "`n" +
            '  "/opcoes/cadastro",'
    }

    if (
        -not $ConteudoRotas.Contains(
            $MarcadorRota
        )
    ) {
        throw "Nao foi possivel localizar a rota de opcoes do paciente."
    }

    $ConteudoRotas = $ConteudoRotas.Replace(
        $MarcadorRota,
        $RotaDashboard.TrimEnd() +
            "`r`n`r`n" +
            $MarcadorRota
    )
}

Salvar-Arquivo `
    -Caminho $ArquivoRotas `
    -Conteudo $ConteudoRotas

Write-Host "Endpoint integrado nas rotas." -ForegroundColor Green
Write-Host "GET /api/pacientes/dashboard/geral" -ForegroundColor White

Push-Location $Backend

try {
    Executar-Comando `
        -Titulo "5. VALIDANDO O CONTROLLER" `
        -Executavel "node.exe" `
        -Argumentos @(
            "--check",
            "src\controllers\dashboard-pacientes.controller.js"
        )

    Executar-Comando `
        -Titulo "6. VALIDANDO AS ROTAS" `
        -Executavel "node.exe" `
        -Argumentos @(
            "--check",
            "src\routes\paciente.routes.js"
        )

    Executar-Comando `
        -Titulo "7. VALIDANDO O SCHEMA PRISMA" `
        -Executavel "npx.cmd" `
        -Argumentos @(
            "prisma",
            "validate"
        )
}
finally {
    Pop-Location
}

Mostrar-Etapa -Mensagem "BACKEND DO DASHBOARD IMPLEMENTADO"

Write-Host "Implementacao concluida com sucesso." -ForegroundColor Green
Write-Host ""
Write-Host "Endpoint criado:" -ForegroundColor Cyan
Write-Host "GET /api/pacientes/dashboard/geral"
Write-Host ""
Write-Host "Dados preparados:" -ForegroundColor Cyan
Write-Host "  - Indicadores gerais"
Write-Host "  - Crescimento de pacientes"
Write-Host "  - NPS"
Write-Host "  - Receita e ticket medio"
Write-Host "  - Taxa de comparecimento"
Write-Host "  - Taxa de retorno"
Write-Host "  - Novos pacientes por mes"
Write-Host "  - Status e classificacao"
Write-Host "  - Origens e cidades"
Write-Host "  - Procedimentos realizados"
Write-Host "  - Aniversariantes"
Write-Host "  - Retornos proximos e atrasados"
Write-Host "  - Ranking de pacientes"
Write-Host "  - Agenda e orcamentos"
Write-Host ""
Write-Host "Backup:" -ForegroundColor Cyan
Write-Host $PastaBackup
Write-Host ""
Write-Host "Reinicie o backend para carregar o novo controller." -ForegroundColor Yellow