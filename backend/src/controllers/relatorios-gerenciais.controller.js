import prisma from "../lib/prisma-multiarea.js";
import { filtrarPorBuscaSemAcento } from "../utils/normalizacao-texto.js";
import { obterAreaAtivaContexto } from "../lib/contexto-area-requisicao.js";

import {
  obterRelatorioProducaoRepasses,
} from "../services/relatorios-producao-repasses.service.js";
import { whereProfissionaisDaArea } from "../lib/profissionais-area.js";

const UM_DIA =
  24 *
  60 *
  60 *
  1000;

const STATUS_ABERTOS = [
  "PENDENTE",
  "PARCIAL",
  "ATRASADA",
];

const STATUS_ORCAMENTOS_APROVADOS = [
  "APROVADO",
  "CONCLUIDO",
];

const STATUS_ORCAMENTOS_DECIDIDOS = [
  "APROVADO",
  "CONCLUIDO",
  "RECUSADO",
  "CANCELADO",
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

function primeiroDiaMesUtc(
  data,
) {
  return new Date(
    Date.UTC(
      data.getUTCFullYear(),
      data.getUTCMonth(),
      1,
      0,
      0,
      0,
      0,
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
      `${nomeCampo} inválida.`,
    );
  }

  return fimDoDia
    ? fimDiaUtc(data)
    : inicioDiaUtc(data);
}

function textoOuNull(
  valor,
) {
  if (
    valor === undefined ||
    valor === null
  ) {
    return null;
  }

  const texto =
    String(valor).trim();

  return texto || null;
}

function inteiroConsulta(
  valor,
  valorPadrao,
  minimo,
  maximo,
) {
  if (
    valor === undefined ||
    valor === null ||
    valor === ""
  ) {
    return valorPadrao;
  }

  const numero =
    Number(valor);

  if (
    !Number.isInteger(numero) ||
    numero < minimo ||
    numero > maximo
  ) {
    throw criarErroValidacao(
      `O limite deve estar entre ${minimo} e ${maximo}.`,
    );
  }

  return numero;
}

function decimalParaCentavos(
  valor,
) {
  return Math.round(
    Number(
      valor || 0,
    ) *
      100,
  );
}

function centavosParaNumero(
  valor,
) {
  return Number(
    (
      valor /
      100
    ).toFixed(2),
  );
}

function percentual(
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
      (
        valor /
        total
      ) *
      100
    ).toFixed(1),
  );
}

function nomeOuPadrao(
  valor,
  padrao,
) {
  const texto =
    textoOuNull(valor);

  return texto ||
    padrao;
}

function chaveTexto(
  valor,
) {
  return String(
    valor || "",
  )
    .trim()
    .toLocaleLowerCase(
      "pt-BR",
    );
}

function chaveMes(
  data,
) {
  return [
    data.getUTCFullYear(),
    String(
      data.getUTCMonth() +
        1,
    ).padStart(
      2,
      "0",
    ),
  ].join("-");
}

function criarMesesPeriodo(
  dataInicio,
  dataFim,
) {
  const meses = [];

  let cursor =
    new Date(
      Date.UTC(
        dataInicio.getUTCFullYear(),
        dataInicio.getUTCMonth(),
        1,
      ),
    );

  const ultimoMes =
    new Date(
      Date.UTC(
        dataFim.getUTCFullYear(),
        dataFim.getUTCMonth(),
        1,
      ),
    );

  while (
    cursor.getTime() <=
    ultimoMes.getTime()
  ) {
    meses.push({
      chave:
        chaveMes(cursor),

      ano:
        cursor.getUTCFullYear(),

      mes:
        cursor.getUTCMonth() +
        1,

      receitas:
        0,

      despesas:
        0,

      resultado:
        0,

      novosPacientes:
        0,

      atendimentos:
        0,
    });

    cursor =
      new Date(
        Date.UTC(
          cursor.getUTCFullYear(),
          cursor.getUTCMonth() +
            1,
          1,
        ),
      );

    if (
      meses.length >
      36
    ) {
      throw criarErroValidacao(
        "O período máximo permitido para o relatório é de 36 meses.",
      );
    }
  }

  return meses;
}

function incrementarMapa(
  mapa,
  chave,
  quantidade = 1,
) {
  const nome =
    nomeOuPadrao(
      chave,
      "Não informado",
    );

  mapa.set(
    nome,
    (
      mapa.get(nome) ||
      0
    ) +
      quantidade,
  );
}

function incrementarMapaValor(
  mapa,
  chave,
  valorCentavos,
) {
  const nome =
    nomeOuPadrao(
      chave,
      "Não informado",
    );

  mapa.set(
    nome,
    (
      mapa.get(nome) ||
      0
    ) +
      valorCentavos,
  );
}

function mapaQuantidadeParaLista(
  mapa,
  limite = null,
) {
  const itens =
    Array.from(
      mapa.entries(),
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
      );

  return limite
    ? itens.slice(
        0,
        limite,
      )
    : itens;
}

function mapaValorParaLista(
  mapa,
  limite = null,
) {
  const itens =
    Array.from(
      mapa.entries(),
    )
      .map(
        ([
          nome,
          valorCentavos,
        ]) => ({
          nome,

          valor:
            centavosParaNumero(
              valorCentavos,
            ),
        }),
      )
      .sort(
        (
          itemA,
          itemB,
        ) =>
          itemB.valor -
          itemA.valor,
      );

  return limite
    ? itens.slice(
        0,
        limite,
      )
    : itens;
}

function serializarPaciente(
  paciente,
) {
  if (!paciente) {
    return null;
  }

  return {
    id:
      paciente.id,

    nome:
      nomeOuPadrao(
        paciente.nome,
        "Paciente sem nome",
      ),

    cpf:
      paciente.cpf ||
      null,

    telefone:
      paciente.telefone ||
      null,

    whatsapp:
      paciente.whatsapp ||
      null,

    email:
      paciente.email ||
      null,

    cidade:
      paciente.cidade ||
      null,

    statusPaciente:
      paciente.statusPaciente,

    classificacaoPaciente:
      paciente.classificacaoPaciente,
  };
}

function serializarProfissional(
  profissional,
) {
  if (!profissional) {
    return null;
  }

  return {
    id:
      profissional.id,

    nome:
      profissional.nome,

    email:
      profissional.email,

    perfil:
      profissional.perfil,
  };
}

function tratarErro(
  error,
  response,
) {
  console.error(
    "Erro em relatórios gerenciais:",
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
        "Não foi possível gerar os relatórios gerenciais.",
    });
}

export async function obterOpcoesRelatorios(
  request,
  response,
) {
  try {
    const [
      pacientes,
      profissionais,
      categoriasFinanceiras,
      procedimentos,
    ] =
      await Promise.all([
        prisma.paciente.findMany({
          where: obterAreaAtivaContexto()
            ? { areasAtendimento: { some: { areaSistema: obterAreaAtivaContexto() } } }
            : {},
          select: {
            id:
              true,

            nome:
              true,

            cpf:
              true,

            statusPaciente:
              true,

            areasAtendimento: { select: { areaSistema: true } },
          },

          orderBy: [
            {
              nome:
                "asc",
            },
            {
              createdAt:
                "desc",
            },
          ],

          take:
            1000,
        }),

        prisma.usuario.findMany({
          where: whereProfissionaisDaArea(obterAreaAtivaContexto()),

          select: {
            id:
              true,

            nome:
              true,

            email:
              true,

            perfil:
              true,
          },

          orderBy: {
            nome:
              "asc",
          },
        }),

        prisma.categoriaFinanceira.findMany({
          where: {
            ativa: true,
            ...(obterAreaAtivaContexto()
              ? { OR: [{ areaSistema: obterAreaAtivaContexto() }, { areaSistema: null }] }
              : {}),
          },

          select: {
            id: true,
            nome: true,
            tipo: true,
            natureza: true,
            areaSistema: true,
          },

          orderBy: {
            nome:
              "asc",
          },
        }),

        prisma.procedimento.findMany({
          where: {
            ativo: true,
            deletedAt: null,
            ...(obterAreaAtivaContexto()
              ? { areaSistema: obterAreaAtivaContexto() }
              : {}),
          },

          select: {
            id:
              true,

            nome:
              true,

            categoria:
              true,

            valorPadrao:
              true,

            custoEstimado:
              true,
          },

          orderBy: {
            nome:
              "asc",
          },
        }),
      ]);

    return response.json({
      pacientes:
        pacientes.map(
          (
            paciente,
          ) => ({
            id:
              paciente.id,

            nome:
              nomeOuPadrao(
                paciente.nome,
                "Paciente sem nome",
              ),

            cpf:
              paciente.cpf,

            statusPaciente:
              paciente.statusPaciente,

            pacienteCompartilhado:
              (paciente.areasAtendimento || []).length > 1,

            escopoPacienteRotulo:
              (paciente.areasAtendimento || []).length > 1
                ? "Paciente das duas áreas"
                : "Paciente desta área",
          }),
        ),

      profissionais,

      categoriasFinanceiras,

      procedimentos:
        procedimentos.map(
          (
            procedimento,
          ) => ({
            ...procedimento,

            valorPadrao:
              Number(
                procedimento.valorPadrao,
              ),

            custoEstimado:
              procedimento.custoEstimado ===
              null
                ? null
                : Number(
                    procedimento.custoEstimado,
                  ),
          }),
        ),

      statusPacientes: [
        "ATIVO",
        "INATIVO",
        "PERDIDO",
      ],

      statusAgendamentos: [
        "AGENDADO",
        "CONFIRMADO",
        "EM_ATENDIMENTO",
        "ATENDIDO",
        "FALTOU",
        "CANCELADO",
      ],

      statusOrcamentos: [
        "RASCUNHO",
        "ENVIADO",
        "APROVADO",
        "RECUSADO",
        "CANCELADO",
        "CONCLUIDO",
      ],
    });
  } catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}

export async function obterRelatoriosGerenciais(
  request,
  response,
) {
  try {
    const agora =
      new Date();

    const dataInicioPadrao =
      primeiroDiaMesUtc(
        agora,
      );

    const dataFimPadrao =
      fimDiaUtc(
        agora,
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
        "A data inicial não pode ser posterior a data final.",
      );
    }

    const pacienteId =
      textoOuNull(
        request.query.pacienteId,
      );

    const profissionalId =
      textoOuNull(
        request.query.profissionalId,
      );

    const categoriaId =
      textoOuNull(
        request.query.categoriaId,
      );

    const statusPaciente =
      textoOuNull(
        request.query.statusPaciente,
      )?.toUpperCase() ||
      null;

    const statusAgendamento =
      textoOuNull(
        request.query.statusAgendamento,
      )?.toUpperCase() ||
      null;

    const procedimentoFiltro =
      textoOuNull(
        request.query.procedimento,
      );

    const limite =
      inteiroConsulta(
        request.query.limite,
        250,
        10,
        1000,
      );

    const meses =
      criarMesesPeriodo(
        dataInicio,
        dataFim,
      );

    const mesesPorChave =
      new Map(
        meses.map(
          (
            mes,
          ) => [
            mes.chave,
            mes,
          ],
        ),
      );

    const whereRecebimentos = {
      estornado:
        false,

      dataPagamento: {
        gte:
          dataInicio,

        lte:
          dataFim,
      },
    };

    whereRecebimentos.contaReceber = {
      status: { not: "CANCELADA" },
      ...(pacienteId ? { pacienteId } : {}),
    };

    const wherePagamentos = {
      estornado:
        false,

      dataPagamento: {
        gte:
          dataInicio,

        lte:
          dataFim,
      },
    };

    wherePagamentos.contaPagar = {
      status: { not: "CANCELADA" },
      ...(categoriaId ? { categoriaId } : {}),
    };

    const wherePacientes = {
      ...(obterAreaAtivaContexto()
        ? { areasAtendimento: { some: { areaSistema: obterAreaAtivaContexto() } } }
        : {}),

      createdAt: {
        gte:
          dataInicio,

        lte:
          dataFim,
      },
    };

    if (statusPaciente) {
      wherePacientes.statusPaciente =
        statusPaciente;
    }

    if (pacienteId) {
      wherePacientes.id =
        pacienteId;
    }

    const whereAgendamentos = {
      inicio: {
        gte:
          dataInicio,

        lte:
          dataFim,
      },
    };

    if (pacienteId) {
      whereAgendamentos.pacienteId =
        pacienteId;
    }

    if (profissionalId) {
      whereAgendamentos.profissionalId =
        profissionalId;
    }

    if (statusAgendamento) {
      whereAgendamentos.status =
        statusAgendamento;
    }

    // Filtro de procedimento sem acento em memória (varredura 10).

    const whereOrcamentos = {
      data: {
        gte:
          dataInicio,

        lte:
          dataFim,
      },
    };

    if (pacienteId) {
      whereOrcamentos.pacienteId =
        pacienteId;
    }

    const whereItensOrcamentos = {
      orcamento: {
        data: {
          gte:
            dataInicio,

          lte:
            dataFim,
        },

        status: {
          in:
            STATUS_ORCAMENTOS_APROVADOS,
        },
      },
    };

    if (pacienteId) {
      whereItensOrcamentos.orcamento.pacienteId =
        pacienteId;
    }

    // Filtro de procedimento sem acento em memória (varredura 10).

    const [
      recebimentos,
      pagamentos,
      parcelasReceberAbertas,
      parcelasPagarAbertas,
      pacientesNovos,
      agendamentosBrutos,
      orcamentos,
      itensOrcamentosBrutos,
      produtos,
      procedimentosCadastro,
    ] =
      await Promise.all([
        prisma.pagamentoReceber.findMany({
          where:
            whereRecebimentos,

          include: {
            contaReceber: {
              select: {
                id:
                  true,

                descricao:
                  true,

                paciente: {
                  select: {
                    id:
                      true,

                    nome:
                      true,

                    cpf:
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
                  },
                },
              },
            },

            parcela: {
              select: {
                id:
                  true,

                numero:
                  true,

                vencimento:
                  true,
              },
            },
          },

          orderBy: {
            dataPagamento:
              "desc",
          },
        }),

        // Filtro por paciente: despesa geral da clínica não é do
        // paciente — fora do resultado (antes mantinha e misturava).
        pacienteId
          ? Promise.resolve([])
          : prisma.pagamentoPagar.findMany({
          where:
            wherePagamentos,

          include: {
            contaPagar: {
              select: {
                id:
                  true,

                descricao:
                  true,

                categoria: {
                  select: {
                    id:
                      true,

                    nome:
                      true,

                    natureza:
                      true,
                  },
                },

                fornecedor: {
                  select: {
                    id:
                      true,

                    nomeFantasia:
                      true,

                    razaoSocial:
                      true,
                  },
                },
              },
            },

            parcela: {
              select: {
                id:
                  true,

                numero:
                  true,

                vencimento:
                  true,
              },
            },
          },

          orderBy: {
            dataPagamento:
              "desc",
          },
        }),

        prisma.parcelaReceber.findMany({
          where: {
            status: {
              in:
                STATUS_ABERTOS,
            },

            vencimento: {
              lte:
                dataFim,
            },

            contaReceber: {
              status: { not: "CANCELADA" },
              ...(pacienteId ? { pacienteId } : {}),
            },
          },

          include: {
            contaReceber: {
              select: {
                id:
                  true,

                descricao:
                  true,

                paciente: {
                  select: {
                    id:
                      true,

                    nome:
                      true,

                    cpf:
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
                  },
                },
              },
            },
          },

          orderBy: {
            vencimento:
              "asc",
          },
        }),

        pacienteId
          ? Promise.resolve([])
          : prisma.parcelaPagar.findMany({
          where: {
            status: {
              in:
                STATUS_ABERTOS,
            },

            vencimento: {
              lte:
                dataFim,
            },

            contaPagar: {
              status: { not: "CANCELADA" },
              ...(categoriaId ? { categoriaId } : {}),
            },
          },

          include: {
            contaPagar: {
              select: {
                id:
                  true,

                descricao:
                  true,

                categoria: {
                  select: {
                    id:
                      true,

                    nome:
                      true,

                    natureza:
                      true,
                  },
                },

                fornecedor: {
                  select: {
                    id:
                      true,

                    nomeFantasia:
                      true,

                    razaoSocial:
                      true,
                  },
                },
              },
            },
          },

          orderBy: {
            vencimento:
              "asc",
          },
        }),

        prisma.paciente.findMany({
          where:
            wherePacientes,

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

            responsavelAtendimento: {
              select: {
                id:
                  true,

                nome:
                  true,

                email:
                  true,

                perfil:
                  true,
              },
            },
          },

          orderBy: {
            createdAt:
              "desc",
          },
        }),

        prisma.agendamento.findMany({
          where:
            whereAgendamentos,

          include: {
            paciente: {
              select: {
                id:
                  true,

                nome:
                  true,

                cpf:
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
              },
            },

            profissional: {
              select: {
                id:
                  true,

                nome:
                  true,

                email:
                  true,

                perfil:
                  true,
              },
            },
          },

          orderBy: {
            inicio:
              "desc",
          },
        }),

        prisma.orcamento.findMany({
          where:
            whereOrcamentos,

          include: {
            paciente: {
              select: {
                id:
                  true,

                nome:
                  true,

                cpf:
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
              },
            },

            itens: {
              select: {
                quantidade:
                  true,

                valorUnitario:
                  true,
              },
            },
          },

          orderBy: {
            data:
              "desc",
          },
        }),

        prisma.orcamentoItem.findMany({
          where:
            whereItensOrcamentos,

          include: {
            orcamento: {
              select: {
                id:
                  true,

                status:
                  true,

                data:
                  true,

                paciente: {
                  select: {
                    id:
                      true,

                    nome:
                      true,
                  },
                },
              },
            },
          },
        }),

        prisma.produto.findMany({
          where: {
            ativo:
              true,

            deletedAt:
              null,
          },

          include: {
            // Saldo operacional da área ativa (varredura 13): o
            // relatório lia o estoqueAtual legado do produto, que
            // não acompanha movimentações, e divergia de Produtos/
            // Estoque por Área/Dashboard.
            construtorIaProdutoEstoqueProdutoId: {
              where: {
                deletedAt: null,
                ...(obterAreaAtivaContexto()
                  ? { areaSistema: obterAreaAtivaContexto() }
                  : {}),
              },
              select: { areaSistema: true, saldoAtual: true, estoqueMinimo: true },
            },

            categoriaCadastro: {
              select: {
                id:
                  true,

                nome:
                  true,

                grupo:
                  true,
              },
            },

            marcaCadastro: {
              select: {
                id:
                  true,

                nome:
                  true,
              },
            },

            fornecedorCadastro: {
              select: {
                id:
                  true,

                nomeFantasia:
                  true,
              },
            },

            unidadeCadastro: {
              select: {
                id:
                  true,

                nome:
                  true,

                sigla:
                  true,
              },
            },
          },

          orderBy: {
            nome:
              "asc",
          },
        }),

        prisma.procedimento.findMany({
          where: {
            ativo: true,
            deletedAt: null,
            ...(obterAreaAtivaContexto()
              ? { areaSistema: obterAreaAtivaContexto() }
              : {}),
          },

          select: {
            id:
              true,

            nome:
              true,

            categoria:
              true,

            valorPadrao:
              true,

            custoEstimado:
              true,

            duracaoMinutos:
              true,

            prazoRetornoDias:
              true,
          },
        }),
      ]);

    let totalReceitasCentavos =
      0;

    let totalDespesasCentavos =
      0;

    let totalReceberAbertoCentavos =
      0;

    let totalPagarAbertoCentavos =
      0;

    const agendamentos = filtrarPorBuscaSemAcento(
      agendamentosBrutos, procedimentoFiltro, ["procedimento"],
    );
    const itensOrcamentos = filtrarPorBuscaSemAcento(
      itensOrcamentosBrutos, procedimentoFiltro, ["procedimento"],
    );
    const receitasPorForma =
      new Map();

    const despesasPorForma =
      new Map();

    const despesasPorCategoria =
      new Map();

    const despesasPorFornecedor =
      new Map();

    for (
      const recebimento of
      recebimentos
    ) {
      const valorCentavos =
        decimalParaCentavos(
          recebimento.valor,
        );

      totalReceitasCentavos +=
        valorCentavos;

      incrementarMapaValor(
        receitasPorForma,
        recebimento.formaPagamentoNome || recebimento.formaPagamento,
        valorCentavos,
      );

      const mes =
        mesesPorChave.get(
          chaveMes(
            recebimento.dataPagamento,
          ),
        );

      if (mes) {
        mes.receitas +=
          centavosParaNumero(
            valorCentavos,
          );
      }
    }

    for (
      const pagamento of
      pagamentos
    ) {
      const valorCentavos =
        decimalParaCentavos(
          pagamento.valor,
        );

      totalDespesasCentavos +=
        valorCentavos;

      incrementarMapaValor(
        despesasPorForma,
        pagamento.formaPagamentoNome || pagamento.formaPagamento,
        valorCentavos,
      );

      incrementarMapaValor(
        despesasPorCategoria,
        pagamento.contaPagar
          .categoria
          ?.nome,
        valorCentavos,
      );

      incrementarMapaValor(
        despesasPorFornecedor,
        pagamento.contaPagar
          .fornecedor
          ?.nomeFantasia ||
          pagamento.contaPagar
            .fornecedor
            ?.razaoSocial,
        valorCentavos,
      );

      const mes =
        mesesPorChave.get(
          chaveMes(
            pagamento.dataPagamento,
          ),
        );

      if (mes) {
        mes.despesas +=
          centavosParaNumero(
            valorCentavos,
          );
      }
    }

    for (
      const parcela of
      parcelasReceberAbertas
    ) {
      const saldoCentavos =
        Math.max(
          0,
          decimalParaCentavos(
            parcela.valor,
          ) -
            decimalParaCentavos(
              parcela.valorPago,
            ),
        );

      totalReceberAbertoCentavos +=
        saldoCentavos;
    }

    for (
      const parcela of
      parcelasPagarAbertas
    ) {
      const saldoCentavos =
        Math.max(
          0,
          decimalParaCentavos(
            parcela.valor,
          ) -
            decimalParaCentavos(
              parcela.valorPago,
            ),
        );

      totalPagarAbertoCentavos +=
        saldoCentavos;
    }

    const pacientesPorStatus =
      new Map();

    const pacientesPorClassificacao =
      new Map();

    const pacientesPorOrigem =
      new Map();

    const pacientesPorCidade =
      new Map();

    const pacientesPorResponsavel =
      new Map();

    let totalNps =
      0;

    let quantidadeNps =
      0;

    for (
      const paciente of
      pacientesNovos
    ) {
      incrementarMapa(
        pacientesPorStatus,
        paciente.statusPaciente,
      );

      incrementarMapa(
        pacientesPorClassificacao,
        paciente.classificacaoPaciente,
      );

      incrementarMapa(
        pacientesPorOrigem,
        paciente.origemPaciente
          ?.nome,
      );

      incrementarMapa(
        pacientesPorCidade,
        paciente.cidade,
      );

      incrementarMapa(
        pacientesPorResponsavel,
        paciente
          .responsavelAtendimento
          ?.nome,
      );

      if (
        paciente.nps !==
        null
      ) {
        totalNps +=
          paciente.nps;

        quantidadeNps +=
          1;
      }

      const mes =
        mesesPorChave.get(
          chaveMes(
            paciente.createdAt,
          ),
        );

      if (mes) {
        mes.novosPacientes +=
          1;
      }
    }

    const agendaPorStatus =
      new Map();

    const agendaPorTipo =
      new Map();

    const agendaPorOrigem =
      new Map();

    const agendaPorProfissional =
      new Map();

    const agendaPorProcedimento =
      new Map();

    let atendidos =
      0;

    let faltas =
      0;

    let cancelados =
      0;

    for (
      const agendamento of
      agendamentos
    ) {
      incrementarMapa(
        agendaPorStatus,
        agendamento.status,
      );

      incrementarMapa(
        agendaPorTipo,
        agendamento.tipo,
      );

      incrementarMapa(
        agendaPorOrigem,
        agendamento.origem,
      );

      incrementarMapa(
        agendaPorProfissional,
        agendamento.profissional
          ?.nome,
      );

      incrementarMapa(
        agendaPorProcedimento,
        agendamento.procedimento ||
          agendamento.titulo,
      );

      if (
        agendamento.status ===
        "ATENDIDO"
      ) {
        atendidos +=
          1;

        const mes =
          mesesPorChave.get(
            chaveMes(
              agendamento.inicio,
            ),
          );

        if (mes) {
          mes.atendimentos +=
            1;
        }
      }

      if (
        agendamento.status ===
        "FALTOU"
      ) {
        faltas +=
          1;
      }

      if (
        agendamento.status ===
        "CANCELADO"
      ) {
        cancelados +=
          1;
      }
    }

    const orcamentosPorStatus =
      new Map();

    let valorTotalOrcadoCentavos =
      0;

    let valorAprovadoCentavos =
      0;

    let orcamentosAprovados =
      0;

    let orcamentosDecididos =
      0;

    for (
      const orcamento of
      orcamentos
    ) {
      incrementarMapa(
        orcamentosPorStatus,
        orcamento.status,
      );

      let subtotalCentavos =
        0;

      for (
        const item of
        orcamento.itens
      ) {
        subtotalCentavos +=
          Math.round(
            Number(
              item.quantidade,
            ) *
              Number(
                item.valorUnitario,
              ) *
              100,
          );
      }

      const totalCentavos =
        Math.max(
          0,
          subtotalCentavos -
            decimalParaCentavos(
              orcamento.desconto,
            ) +
            decimalParaCentavos(
              orcamento.acrescimo,
            ),
        );

      valorTotalOrcadoCentavos +=
        totalCentavos;

      if (
        STATUS_ORCAMENTOS_APROVADOS.includes(
          orcamento.status,
        )
      ) {
        orcamentosAprovados +=
          1;

        valorAprovadoCentavos +=
          totalCentavos;
      }

      if (
        STATUS_ORCAMENTOS_DECIDIDOS.includes(
          orcamento.status,
        )
      ) {
        orcamentosDecididos +=
          1;
      }
    }

    const procedimentosCadastroPorNome =
      new Map(
        procedimentosCadastro.map(
          (
            procedimento,
          ) => [
            chaveTexto(
              procedimento.nome,
            ),
            procedimento,
          ],
        ),
      );

    const rankingProcedimentos =
      new Map();

    for (
      const agendamento of
      agendamentos
    ) {
      if (
        agendamento.status !==
        "ATENDIDO"
      ) {
        continue;
      }

      const nome =
        nomeOuPadrao(
          agendamento.procedimento ||
            agendamento.titulo,
          "Procedimento não informado",
        );

      const chave =
        chaveTexto(nome);

      const atual =
        rankingProcedimentos.get(
          chave,
        ) || {
          nome,
          atendimentos:
            0,
          quantidadeOrcada:
            0,
          valorOrcadoCentavos:
            0,
        };

      atual.atendimentos +=
        1;

      rankingProcedimentos.set(
        chave,
        atual,
      );
    }

    for (
      const item of
      itensOrcamentos
    ) {
      const nome =
        nomeOuPadrao(
          item.procedimento,
          "Procedimento não informado",
        );

      const chave =
        chaveTexto(nome);

      const atual =
        rankingProcedimentos.get(
          chave,
        ) || {
          nome,
          atendimentos:
            0,
          quantidadeOrcada:
            0,
          valorOrcadoCentavos:
            0,
        };

      const quantidade =
        Number(
          item.quantidade,
        );

      atual.quantidadeOrcada +=
        quantidade;

      atual.valorOrcadoCentavos +=
        Math.round(
          quantidade *
            Number(
              item.valorUnitario,
            ) *
            100,
        );

      rankingProcedimentos.set(
        chave,
        atual,
      );
    }

    const procedimentos =
      Array.from(
        rankingProcedimentos.entries(),
      )
        .map(
          ([
            chave,
            item,
          ]) => {
            const cadastro =
              procedimentosCadastroPorNome.get(
                chave,
              );

            const valorPadrao =
              cadastro
                ? Number(
                    cadastro.valorPadrao,
                  )
                : null;

            const custoEstimado =
              cadastro
                ?.custoEstimado ===
              null ||
              cadastro
                ?.custoEstimado ===
              undefined
                ? null
                : Number(
                    cadastro.custoEstimado,
                  );

            const margemEstimada =
              valorPadrao ===
              null
                ? null
                : (
                    valorPadrao -
                    (
                      custoEstimado ||
                      0
                    )
                  ) *
                  item.atendimentos;

            return {
              nome:
                item.nome,

              categoria:
                cadastro?.categoria ||
                null,

              atendimentos:
                item.atendimentos,

              quantidadeOrcada:
                Number(
                  item.quantidadeOrcada.toFixed(
                    2,
                  ),
                ),

              valorOrcado:
                centavosParaNumero(
                  item.valorOrcadoCentavos,
                ),

              valorPadrao,

              custoEstimado,

              margemEstimada:
                margemEstimada ===
                null
                  ? null
                  : Number(
                      margemEstimada.toFixed(
                        2,
                      ),
                    ),
            };
          },
        )
        .sort(
          (
            itemA,
            itemB,
          ) =>
            itemB.atendimentos -
              itemA.atendimentos ||
            itemB.valorOrcado -
              itemA.valorOrcado,
        );

    const referenciaValidade =
      new Date(
        dataFim.getTime() +
          90 *
            UM_DIA,
      );

    let valorEstoqueCentavos =
      0;

    let quantidadeEstoque =
      0;

    const produtosAbaixoMinimo =
      [];

    const produtosProximosVencimento =
      [];

    const produtosSerializados =
      produtos.map(
        (
          produto,
        ) => {
          const saldoArea =
            produto.construtorIaProdutoEstoqueProdutoId?.[0];
          const estoqueAtual =
            Number(
              saldoArea?.saldoAtual ?? 0,
            );

          const estoqueMinimo =
            Number(
              produto.estoqueMinimo,
            );

          const custoUnitario =
            Number(
              produto.custoUnitario,
            );

          const valorEstoque =
            estoqueAtual *
            custoUnitario;

          quantidadeEstoque +=
            estoqueAtual;

          valorEstoqueCentavos +=
            Math.round(
              valorEstoque *
                100,
            );

          // Critério único (varredura 13): mínimo > 0 e saldo da
          // área <= mínimo — igual ao alerta do Dashboard.
          const abaixoMinimo =
            estoqueMinimo > 0 &&
            estoqueAtual <=
            estoqueMinimo;

          const proximoVencimento =
            Boolean(
              produto.dataValidade &&
              produto.dataValidade.getTime() <=
                referenciaValidade.getTime(),
            );

          const item = {
            id:
              produto.id,

            nome:
              produto.nome,

            codigoInterno:
              produto.codigoInterno,

            categoria:
              produto.categoriaCadastro
                ?.nome ||
              produto.categoria,

            marca:
              produto.marcaCadastro
                ?.nome ||
              produto.fabricante,

            fornecedor:
              produto.fornecedorCadastro
                ?.nomeFantasia ||
              produto.fornecedor,

            unidadeMedida:
              produto.unidadeCadastro
                ?.sigla ||
              produto.unidadeMedida,

            lote:
              produto.lote,

            dataValidade:
              produto.dataValidade,

            estoqueAtual,

            estoqueMinimo,

            custoUnitario,

            valorEstoque:
              Number(
                valorEstoque.toFixed(
                  2,
                ),
              ),

            abaixoMinimo,

            proximoVencimento,
          };

          if (abaixoMinimo) {
            produtosAbaixoMinimo.push(
              item,
            );
          }

          if (proximoVencimento) {
            produtosProximosVencimento.push(
              item,
            );
          }

          return item;
        },
      );

    for (
      const mes of
      meses
    ) {
      mes.receitas =
        Number(
          mes.receitas.toFixed(
            2,
          ),
        );

      mes.despesas =
        Number(
          mes.despesas.toFixed(
            2,
          ),
        );

      mes.resultado =
        Number(
          (
            mes.receitas -
            mes.despesas
          ).toFixed(
            2,
          ),
        );
    }

    const resultadoCentavos =
      totalReceitasCentavos -
      totalDespesasCentavos;


    const producaoRepasses =
      await obterRelatorioProducaoRepasses({
        dataInicio,
        dataFim,
        pacienteId,
        profissionalId,
        procedimento:
          procedimentoFiltro,
        limite,
      });

    return response.json({
      criterios: {
        receitasDespesas: "Pagamentos não estornados com data de pagamento no período.",
        aReceber:
          "Saldo de parcelas em aberto com vencimento até o fim do período (inclui vencidas de antes; exclui vencimentos futuros — não é o pendente total).",
        aPagar:
          "Saldo de parcelas a pagar em aberto com vencimento até o fim do período.",
        filtroPaciente: pacienteId
          ? "Com filtro de paciente, despesas gerais da clínica ficam fora de Despesas/Resultado/A pagar."
          : null,
      },
      producaoRepasses,
      geradoEm:
        new Date()
          .toISOString(),

      filtros: {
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

        pacienteId,

        profissionalId,

        categoriaId,

        statusPaciente,

        statusAgendamento,

        procedimento:
          procedimentoFiltro,

        limite,
      },

      resumo: {
        receitas:
          centavosParaNumero(
            totalReceitasCentavos,
          ),

        despesas:
          centavosParaNumero(
            totalDespesasCentavos,
          ),

        resultado:
          centavosParaNumero(
            resultadoCentavos,
          ),

        contasReceberAbertas:
          centavosParaNumero(
            totalReceberAbertoCentavos,
          ),

        contasPagarAbertas:
          centavosParaNumero(
            totalPagarAbertoCentavos,
          ),

        novosPacientes:
          pacientesNovos.length,

        atendimentos:
          atendidos,

        faltas,

        cancelamentos:
          cancelados,

        taxaComparecimento:
          percentual(
            atendidos,
            atendidos +
              faltas,
          ),

        totalOrcamentos:
          orcamentos.length,

        valorOrcado:
          centavosParaNumero(
            valorTotalOrcadoCentavos,
          ),

        valorAprovado:
          centavosParaNumero(
            valorAprovadoCentavos,
          ),

        taxaConversaoOrcamentos:
          percentual(
            orcamentosAprovados,
            orcamentosDecididos,
          ),

        npsMedio:
          quantidadeNps >
          0
            ? Number(
                (
                  totalNps /
                  quantidadeNps
                ).toFixed(
                  1,
                ),
              )
            : null,

        produtosAbaixoMinimo:
          produtosAbaixoMinimo.length,

        valorAtualEstoque:
          centavosParaNumero(
            valorEstoqueCentavos,
          ),
      },

      evolucaoMensal:
        meses,

      financeiro: {
        resumo: {
          quantidadeRecebimentos:
            recebimentos.length,

          quantidadePagamentos:
            pagamentos.length,

          parcelasReceberAbertas:
            parcelasReceberAbertas.length,

          parcelasPagarAbertas:
            parcelasPagarAbertas.length,
        },

        receitasPorForma:
          mapaValorParaLista(
            receitasPorForma,
          ),

        despesasPorForma:
          mapaValorParaLista(
            despesasPorForma,
          ),

        despesasPorCategoria:
          mapaValorParaLista(
            despesasPorCategoria,
            15,
          ),

        despesasPorFornecedor:
          mapaValorParaLista(
            despesasPorFornecedor,
            15,
          ),

        recebimentos:
          recebimentos
            .slice(
              0,
              limite,
            )
            .map(
              (
                recebimento,
              ) => ({
                id:
                  recebimento.id,

                dataPagamento:
                  recebimento.dataPagamento,

                valor:
                  Number(
                    recebimento.valor,
                  ),

                formaPagamento:
                  recebimento.formaPagamentoNome || recebimento.formaPagamento,

                formaPagamentoNome:
                  recebimento.formaPagamentoNome || null,

                formaPagamentoTipo:
                  recebimento.formaPagamento,

                numeroDocumento:
                  recebimento.numeroDocumento,

                descricao:
                  recebimento
                    .contaReceber
                    .descricao,

                paciente:
                  serializarPaciente(
                    recebimento
                      .contaReceber
                      .paciente,
                  ),

                parcela:
                  recebimento.parcela
                    ? {
                        id:
                          recebimento
                            .parcela
                            .id,

                        numero:
                          recebimento
                            .parcela
                            .numero,

                        vencimento:
                          recebimento
                            .parcela
                            .vencimento,
                      }
                    : null,
              }),
            ),

        pagamentos:
          pagamentos
            .slice(
              0,
              limite,
            )
            .map(
              (
                pagamento,
              ) => ({
                id:
                  pagamento.id,

                dataPagamento:
                  pagamento.dataPagamento,

                valor:
                  Number(
                    pagamento.valor,
                  ),

                formaPagamento:
                  pagamento.formaPagamentoNome || pagamento.formaPagamento,

                formaPagamentoNome:
                  pagamento.formaPagamentoNome || null,

                formaPagamentoTipo:
                  pagamento.formaPagamento,

                numeroDocumento:
                  pagamento.numeroDocumento,

                descricao:
                  pagamento
                    .contaPagar
                    .descricao,

                categoria:
                  pagamento
                    .contaPagar
                    .categoria,

                fornecedor:
                  pagamento
                    .contaPagar
                    .fornecedor,

                parcela:
                  pagamento.parcela
                    ? {
                        id:
                          pagamento
                            .parcela
                            .id,

                        numero:
                          pagamento
                            .parcela
                            .numero,

                        vencimento:
                          pagamento
                            .parcela
                            .vencimento,
                      }
                    : null,
              }),
            ),

        contasReceberAbertas:
          parcelasReceberAbertas
            .slice(
              0,
              limite,
            )
            .map(
              (
                parcela,
              ) => ({
                id:
                  parcela.id,

                numero:
                  parcela.numero,

                vencimento:
                  parcela.vencimento,

                status:
                  parcela.status,

                valor:
                  Number(
                    parcela.valor,
                  ),

                valorPago:
                  Number(
                    parcela.valorPago,
                  ),

                saldo:
                  centavosParaNumero(
                    Math.max(
                      0,
                      decimalParaCentavos(
                        parcela.valor,
                      ) -
                        decimalParaCentavos(
                          parcela.valorPago,
                        ),
                    ),
                  ),

                descricao:
                  parcela
                    .contaReceber
                    .descricao,

                paciente:
                  serializarPaciente(
                    parcela
                      .contaReceber
                      .paciente,
                  ),
              }),
            ),

        contasPagarAbertas:
          parcelasPagarAbertas
            .slice(
              0,
              limite,
            )
            .map(
              (
                parcela,
              ) => ({
                id:
                  parcela.id,

                numero:
                  parcela.numero,

                vencimento:
                  parcela.vencimento,

                status:
                  parcela.status,

                valor:
                  Number(
                    parcela.valor,
                  ),

                valorPago:
                  Number(
                    parcela.valorPago,
                  ),

                saldo:
                  centavosParaNumero(
                    Math.max(
                      0,
                      decimalParaCentavos(
                        parcela.valor,
                      ) -
                        decimalParaCentavos(
                          parcela.valorPago,
                        ),
                    ),
                  ),

                descricao:
                  parcela
                    .contaPagar
                    .descricao,

                categoria:
                  parcela
                    .contaPagar
                    .categoria,

                fornecedor:
                  parcela
                    .contaPagar
                    .fornecedor,
              }),
            ),

        truncado: {
          recebimentos:
            recebimentos.length >
            limite,

          pagamentos:
            pagamentos.length >
            limite,

          contasReceber:
            parcelasReceberAbertas.length >
            limite,

          contasPagar:
            parcelasPagarAbertas.length >
            limite,
        },
      },

      pacientes: {
        totalNovos:
          pacientesNovos.length,

        npsMedio:
          quantidadeNps >
          0
            ? Number(
                (
                  totalNps /
                  quantidadeNps
                ).toFixed(
                  1,
                ),
              )
            : null,

        avaliacoesNps:
          quantidadeNps,

        porStatus:
          mapaQuantidadeParaLista(
            pacientesPorStatus,
          ),

        porClassificacao:
          mapaQuantidadeParaLista(
            pacientesPorClassificacao,
          ),

        porOrigem:
          mapaQuantidadeParaLista(
            pacientesPorOrigem,
            15,
          ),

        porCidade:
          mapaQuantidadeParaLista(
            pacientesPorCidade,
            15,
          ),

        porResponsavel:
          mapaQuantidadeParaLista(
            pacientesPorResponsavel,
            15,
          ),

        itens:
          pacientesNovos
            .slice(
              0,
              limite,
            )
            .map(
              (
                paciente,
              ) => ({
                ...serializarPaciente(
                  paciente,
                ),

                dataNascimento:
                  paciente.dataNascimento,

                createdAt:
                  paciente.createdAt,

                nps:
                  paciente.nps,

                origemPaciente:
                  paciente.origemPaciente,

                responsavelAtendimento:
                  serializarProfissional(
                    paciente
                      .responsavelAtendimento,
                  ),
              }),
            ),

        truncado:
          pacientesNovos.length >
          limite,
      },

      agenda: {
        total:
          agendamentos.length,

        atendidos,

        faltas,

        cancelados,

        taxaComparecimento:
          percentual(
            atendidos,
            atendidos +
              faltas,
          ),

        porStatus:
          mapaQuantidadeParaLista(
            agendaPorStatus,
          ),

        porTipo:
          mapaQuantidadeParaLista(
            agendaPorTipo,
          ),

        porOrigem:
          mapaQuantidadeParaLista(
            agendaPorOrigem,
          ),

        porProfissional:
          mapaQuantidadeParaLista(
            agendaPorProfissional,
            15,
          ),

        porProcedimento:
          mapaQuantidadeParaLista(
            agendaPorProcedimento,
            15,
          ),

        itens:
          agendamentos
            .slice(
              0,
              limite,
            )
            .map(
              (
                agendamento,
              ) => ({
                id:
                  agendamento.id,

                titulo:
                  agendamento.titulo,

                procedimento:
                  agendamento.procedimento,

                tipo:
                  agendamento.tipo,

                status:
                  agendamento.status,

                origem:
                  agendamento.origem,

                inicio:
                  agendamento.inicio,

                fim:
                  agendamento.fim,

                sala:
                  agendamento.sala,

                motivoCancelamento:
                  agendamento.motivoCancelamento,

                paciente:
                  serializarPaciente(
                    agendamento.paciente,
                  ),

                profissional:
                  serializarProfissional(
                    agendamento.profissional,
                  ),
              }),
            ),

        truncado:
          agendamentos.length >
          limite,
      },

      orcamentos: {
        total:
          orcamentos.length,

        valorTotal:
          centavosParaNumero(
            valorTotalOrcadoCentavos,
          ),

        valorAprovado:
          centavosParaNumero(
            valorAprovadoCentavos,
          ),

        taxaConversao:
          percentual(
            orcamentosAprovados,
            orcamentosDecididos,
          ),

        porStatus:
          mapaQuantidadeParaLista(
            orcamentosPorStatus,
          ),

        itens:
          orcamentos
            .slice(
              0,
              limite,
            )
            .map(
              (
                orcamento,
              ) => {
                let subtotalCentavos =
                  0;

                for (
                  const item of
                  orcamento.itens
                ) {
                  subtotalCentavos +=
                    Math.round(
                      Number(
                        item.quantidade,
                      ) *
                        Number(
                          item.valorUnitario,
                        ) *
                        100,
                    );
                }

                const totalCentavos =
                  Math.max(
                    0,
                    subtotalCentavos -
                      decimalParaCentavos(
                        orcamento.desconto,
                      ) +
                      decimalParaCentavos(
                        orcamento.acrescimo,
                      ),
                  );

                return {
                  id:
                    orcamento.id,

                  data:
                    orcamento.data,

                  validade:
                    orcamento.validade,

                  status:
                    orcamento.status,

                  titulo:
                    orcamento.titulo,

                  formaPagamento:
                    orcamento.formaPagamento,

                  parcelas:
                    orcamento.parcelas,

                  valor:
                    centavosParaNumero(
                      totalCentavos,
                    ),

                  paciente:
                    serializarPaciente(
                      orcamento.paciente,
                    ),
                };
              },
            ),

        truncado:
          orcamentos.length >
          limite,
      },

      procedimentos: {
        totalCatalogados:
          procedimentosCadastro.length,

        ranking:
          procedimentos.slice(
            0,
            limite,
          ),

        truncado:
          procedimentos.length >
          limite,

        observacao:
          "A margem por procedimento e estimada a partir do valor padrão e do custo estimado do cadastro.",
      },

      estoque: {
        resumo: {
          produtosAtivos:
            produtos.length,

          quantidadeAtual:
            Number(
              quantidadeEstoque.toFixed(
                3,
              ),
            ),

          valorAtual:
            centavosParaNumero(
              valorEstoqueCentavos,
            ),

          abaixoMinimo:
            produtosAbaixoMinimo.length,

          proximosVencimento:
            produtosProximosVencimento.length,
        },

        produtosAbaixoMinimo:
          produtosAbaixoMinimo
            .sort(
              (
                itemA,
                itemB,
              ) =>
                (
                  itemA.estoqueAtual -
                  itemA.estoqueMinimo
                ) -
                (
                  itemB.estoqueAtual -
                  itemB.estoqueMinimo
                ),
            )
            .slice(
              0,
              limite,
            ),

        produtosProximosVencimento:
          produtosProximosVencimento
            .sort(
              (
                itemA,
                itemB,
              ) =>
                new Date(
                  itemA.dataValidade,
                ).getTime() -
                new Date(
                  itemB.dataValidade,
                ).getTime(),
            )
            .slice(
              0,
              limite,
            ),

        produtos:
          produtosSerializados.slice(
            0,
            limite,
          ),

        truncado:
          produtosSerializados.length >
          limite,

        possuiHistoricoMovimentacoes:
          true,

        observacao:
          "Saldo e estoque baixo são da área ativa: mínimo definido em Produtos (> 0) e saldo da área menor ou igual ao mínimo, mesmo critério do Dashboard e de Estoque por Área.",
      },

      // Reconciliação com dashboard/financeiro/DRE: mesmo corte
      // explícito, sem divergência silenciosa de critério.
      criterio: {
        areaSistema:
          request.areaAtiva || request.usuario?.areaAtiva || null,
        periodo: {
          dataInicio: dataInicio.toISOString().slice(0, 10),
          dataFim: dataFim.toISOString().slice(0, 10),
        },
        receitasDespesas:
          "Regime de caixa: pagamentos não estornados com dataPagamento no período, de contas não canceladas (mesmo critério do dashboard financeiro e do DRE).",
        contasAbertas:
          "Saldo (valor - valorPago) das parcelas PENDENTE/PARCIAL/ATRASADA com vencimento até o fim do período, incluindo vencidas anteriores ao início (estoque no corte, não fluxo do período).",
        orcamentos:
          "Orçamentos pela data de criação no período; valor aprovado só APROVADO/CONCLUIDO.",
        agendaPacientes:
          "Agendamentos pelo início e pacientes novos pela criação, dentro do período, somente pacientes com vínculo nesta área (PacienteArea); paciente das duas áreas aparece identificado como compartilhado.",
        producaoRepasses:
          "Produções pela data de produção no período, na área ativa; fechamentos que sobrepõem o período e são da área ativa.",
      },

      aplicacaoFiltros: {
        periodo:
          "Aplicado a recebimentos, pagamentos, pacientes, agenda e orcamentos.",

        paciente:
          "Aplicado a recebimentos, contas a receber, pacientes, agenda e orcamentos.",

        profissional:
          "Aplicado aos agendamentos.",

        categoria:
          "Aplicado a pagamentos e contas a pagar.",

        procedimento:
          "Aplicado a agenda e itens de orcamentos.",
      },
    });
  } catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}
