import {
  randomUUID,
} from "node:crypto";
import { filtrarPorBuscaSemAcento } from "../utils/normalizacao-texto.js";
import { paraCentavos } from "../utils/dinheiro.js";

import prisma from "../lib/prisma-multiarea.js";
import { obterAreaAtivaContexto } from "../lib/contexto-area-requisicao.js";

import {
  calcularResumoContasPagarGestao,
} from "../services/resumo-financeiro-gestao.service.js";
import {
  sincronizarFechamentoRepassePorContaPagar,
} from "../services/sincronizacao-fechamento-repasse.service.js";
import {
  limparTextoFinanceiroVisivel,
  saldoContaCentavos,
  saldoParcelaCentavos,
} from "../services/cobranca-unica.service.js";
import { deCentavos } from "../utils/dinheiro.js";
import {
  formaPagamentoParaEnum,
  validarFormaPagamentoCadastrada,
} from "../services/orcamento-unificado.service.js";

/*
 * SINCRONIZACAO_PAGAMENTO_REPASSE_PROFISSIONAL
 */

const statusContaPermitidos =
  new Set([
    "PENDENTE",
    "PARCIAL",
    "PAGA",
    "ATRASADA",
    "CANCELADA",
  ]);

const origensPermitidas =
  new Set([
    "MANUAL",
    "RECORRENTE",
    "ESTOQUE",
    "MANUTENCAO",
    "IMPOSTO",
    "FOLHA",
    "COMPRA",
    "OUTRA",
  ]);

const periodicidadesPermitidas =
  new Set([
    "NAO_RECORRENTE",
    "SEMANAL",
    "QUINZENAL",
    "MENSAL",
    "BIMESTRAL",
    "TRIMESTRAL",
    "SEMESTRAL",
    "ANUAL",
  ]);

const formasPagamentoPermitidas =
  new Set([
    "DINHEIRO",
    "PIX",
    "CARTAO_CREDITO",
    "CARTAO_DEBITO",
    "BOLETO",
    "TRANSFERENCIA",
    "CHEQUE",
    "MISTO",
    "OUTRO",
  ]);

const includeContaPagar = {
  pedidoCompra: { select: { id: true, numero: true, status: true } },
  recebimentoCompra: { select: { id: true, recebidoEm: true, estornadoEm: true } },
  categoria: {
    select: {
      id: true,
      nome: true,
      tipo: true,
      natureza: true,
      ativa: true,
      areaSistema: true,
    },
  },

  fornecedor: {
    select: {
      id: true,
      nomeFantasia: true,
      razaoSocial: true,
      cpfCnpj: true,
      telefone: true,
      whatsapp: true,
      email: true,
      ativo: true,
      areaSistema: true,
    },
  },

  parcelas: {
    orderBy: {
      numero: "asc",
    },

    include: {
      pagamentos: {
        orderBy: {
          dataPagamento: "desc",
        },
      },
    },
  },

  pagamentos: {
    orderBy: {
      dataPagamento: "desc",
    },
  },
};

// Ordem da lista de contas a pagar (varredura 6): abertas primeiro
// pelo vencimento da próxima parcela (atrasada mais antiga no topo),
// pagas/canceladas por último. Antes era status alfabético +
// competência, que parecia fora de ordem na tela.
export function ordenarContasPagar(contas) {
  const grupo = (conta) =>
    conta.status === "CANCELADA" ? 2 : conta.status === "PAGA" ? 1 : 0;
  const proximoVencimento = (conta) => {
    const abertas = (conta.parcelas ?? [])
      .filter((parcela) => !["PAGA", "CANCELADA"].includes(parcela.status))
      .map((parcela) => new Date(parcela.vencimento).getTime())
      .filter(Number.isFinite);
    return abertas.length ? Math.min(...abertas) : Number.POSITIVE_INFINITY;
  };
  return [...(contas ?? [])].sort((a, b) => {
    if (grupo(a) !== grupo(b)) return grupo(a) - grupo(b);
    const vencimento = proximoVencimento(a) - proximoVencimento(b);
    if (vencimento !== 0) return vencimento;
    return (
      new Date(b.dataCompetencia ?? 0) - new Date(a.dataCompetencia ?? 0) ||
      new Date(b.createdAt ?? 0) - new Date(a.createdAt ?? 0)
    );
  });
}

function criarErro(
  mensagem,
  statusCode = 400,
) {
  const error =
    new Error(
      mensagem,
    );

  error.statusCode =
    statusCode;

  return error;
}

function propriedadeExiste(
  objeto,
  propriedade,
) {
  return Object.prototype
    .hasOwnProperty.call(
      objeto,
      propriedade,
    );
}

function normalizarTexto(
  valor,
) {
  if (
    valor === undefined ||
    valor === null
  ) {
    return null;
  }

  const texto =
    String(
      valor,
    ).trim();

  return texto || null;
}

function normalizarEnum(
  valor,
  valoresPermitidos,
  mensagem,
) {
  const valorNormalizado =
    String(
      valor || "",
    )
      .trim()
      .toUpperCase();

  if (
    !valoresPermitidos.has(
      valorNormalizado,
    )
  ) {
    throw criarErro(
      mensagem,
    );
  }

  return valorNormalizado;
}

function normalizarInteiro({
  valor,
  padrao,
  minimo,
  maximo,
  nomeCampo,
}) {
  if (
    valor === undefined ||
    valor === null ||
    valor === ""
  ) {
    return padrao;
  }

  const numero =
    Number.parseInt(
      String(
        valor,
      ),
      10,
    );

  if (
    Number.isNaN(
      numero,
    ) ||
    numero < minimo ||
    numero > maximo
  ) {
    throw criarErro(
      `${nomeCampo} deve estar entre ${minimo} e ${maximo}.`,
    );
  }

  return numero;
}

function converterValorNumerico(
  valor,
) {
  if (
    typeof valor ===
    "number"
  ) {
    return valor;
  }

  let texto =
    String(
      valor || "",
    )
      .trim()
      .replace(
        /R\$/gi,
        "",
      )
      .replace(
        /\s/g,
        "",
      );

  if (
    texto.includes(",")
  ) {
    texto =
      texto
        .replace(
          /\./g,
          "",
        )
        .replace(
          ",",
          ".",
        );
  }

  return Number(
    texto,
  );
}

function valorParaCentavos(
  valor,
  nomeCampo = "O valor",
) {
  const numero =
    converterValorNumerico(
      valor,
    );

  if (
    !Number.isFinite(
      numero,
    ) ||
    numero <= 0
  ) {
    throw criarErro(
      `${nomeCampo} deve ser maior que zero.`,
    );
  }

  return Math.round(
    numero * 100,
  );
}

function valorNaoNegativoParaCentavos(valor, nomeCampo) {
  const centavos = paraCentavos(valor ?? 0);
  if (centavos === null || centavos < 0) throw criarErro(`${nomeCampo} deve ser maior ou igual a zero.`);
  return centavos;
}

// Desconto do pagamento maior que o saldo da parcela é erro claro
// (varredura 11), nunca clamp silencioso.
export function validarDescontoPagamentoPagar({ desconto, saldoCentavos }) {
  const descontoCentavos = valorNaoNegativoParaCentavos(desconto, "O desconto");
  if (descontoCentavos > saldoCentavos) {
    const erro = criarErro(
      "O desconto é maior que o saldo da parcela. Ajuste o desconto.",
      422,
    );
    erro.codigo = "DESCONTO_MAIOR_QUE_TOTAL";
    throw erro;
  }
  return descontoCentavos;
}

function centavosParaDecimal(
  centavos,
) {
  return (
    centavos / 100
  ).toFixed(2);
}

function decimalParaCentavos(
  valor,
) {
  return paraCentavos(valor ?? 0) ?? 0;
}

function converterData(
  valor,
  nomeCampo,
) {
  if (!valor) {
    return null;
  }

  let data;

  if (
    /^\d{4}-\d{2}-\d{2}$/.test(
      String(
        valor,
      ),
    )
  ) {
    data =
      new Date(
        `${valor}T12:00:00.000Z`,
      );
  } else {
    data =
      new Date(
        valor,
      );
  }

  if (
    Number.isNaN(
      data.getTime(),
    )
  ) {
    throw criarErro(
      `${nomeCampo} é inválida.`,
    );
  }

  return data;
}

function obterInicioDoDia(
  data = new Date(),
) {
  const resultado =
    new Date(
      data,
    );

  resultado.setHours(
    0,
    0,
    0,
    0,
  );

  return resultado;
}

function obterFimDoDia(
  data,
) {
  const resultado =
    new Date(
      data,
    );

  resultado.setHours(
    23,
    59,
    59,
    999,
  );

  return resultado;
}

function adicionarDias(
  data,
  quantidade,
) {
  const resultado =
    new Date(
      data,
    );

  resultado.setUTCDate(
    resultado.getUTCDate() +
      quantidade,
  );

  return resultado;
}

function adicionarMeses(
  data,
  quantidade,
) {
  const resultado =
    new Date(
      data,
    );

  const diaOriginal =
    resultado.getUTCDate();

  resultado.setUTCDate(
    1,
  );

  resultado.setUTCMonth(
    resultado.getUTCMonth() +
      quantidade,
  );

  const ultimoDiaDoMes =
    new Date(
      Date.UTC(
        resultado.getUTCFullYear(),
        resultado.getUTCMonth() + 1,
        0,
        12,
        0,
        0,
      ),
    ).getUTCDate();

  resultado.setUTCDate(
    Math.min(
      diaOriginal,
      ultimoDiaDoMes,
    ),
  );

  return resultado;
}

function adicionarPeriodicidade(
  data,
  periodicidade,
  quantidade = 1,
) {
  const multiplicador =
    Math.max(
      quantidade,
      0,
    );

  if (
    periodicidade ===
    "SEMANAL"
  ) {
    return adicionarDias(
      data,
      7 * multiplicador,
    );
  }

  if (
    periodicidade ===
    "QUINZENAL"
  ) {
    return adicionarDias(
      data,
      15 * multiplicador,
    );
  }

  const mesesPorPeriodicidade = {
    MENSAL: 1,
    BIMESTRAL: 2,
    TRIMESTRAL: 3,
    SEMESTRAL: 6,
    ANUAL: 12,
  };

  const quantidadeMeses =
    mesesPorPeriodicidade[
      periodicidade
    ];

  if (
    quantidadeMeses
  ) {
    return adicionarMeses(
      data,
      quantidadeMeses *
        multiplicador,
    );
  }

  return new Date(
    data,
  );
}

function gerarParcelas({
  valorTotalCentavos,
  numeroParcelas,
  primeiroVencimento,
}) {
  const valorBase =
    Math.floor(
      valorTotalCentavos /
        numeroParcelas,
    );

  const resto =
    valorTotalCentavos %
    numeroParcelas;

  return Array.from(
    {
      length:
        numeroParcelas,
    },

    (
      _,
      indice,
    ) => {
      const valorCentavos =
        valorBase +
        (
          indice < resto
            ? 1
            : 0
        );

      return {
        numero:
          indice + 1,

        vencimento:
          adicionarMeses(
            primeiroVencimento,
            indice,
          ),

        valor:
          centavosParaDecimal(
            valorCentavos,
          ),

        valorPago:
          "0.00",

        status:
          "PENDENTE",
      };
    },
  );
}

function serializarPagamento(
  pagamento,
) {
  return {
    ...pagamento,

    valor:
      Number(
        pagamento.valor,
      ),
  };
}

export function serializarParcelaPagar(
  parcela,
) {
  const saldoCentavos = saldoParcelaCentavos(parcela);
  return {
    ...parcela,

    valor:
      Number(
        parcela.valor,
      ),

    valorPago:
      Number(
        parcela.valorPago,
      ),

    // Saldo aberto do backend (varredura 17): parcela/conta
    // cancelada = 0; a tela não calcula total-pago por conta.
    saldo: deCentavos(saldoCentavos),
    saldoCentavos,

    pagamentos:
      parcela.pagamentos?.map(
        serializarPagamento,
      ) || [],
  };
}

export function serializarContaPagar(
  conta,
) {
  const saldoCentavos = saldoContaCentavos(conta);
  const valorPagoCentavos = Math.max(
    0,
    (paraCentavos(conta.valorTotal) ?? 0)
      - (String(conta.status || "").toUpperCase().startsWith("CANCELAD")
        ? (paraCentavos(conta.valorTotal) ?? 0)
        : saldoCentavos),
  );
  return {
    ...conta,

    // Contrato varredura 17: saldo aberto vem do backend e conta
    // cancelada é 0 (valorTotal histórico preservado).
    saldo: deCentavos(saldoCentavos),
    saldoCentavos,
    valorPago: deCentavos(
      // Pago histórico: pagamentos ativos/parcelas, sem inventar.
      Math.max(
        valorPagoCentavos,
        (conta.pagamentos || [])
          .filter((pagamento) => !pagamento.estornado)
          .reduce((total, pagamento) => total + (paraCentavos(pagamento.valor) ?? 0), 0),
        (conta.parcelas || [])
          .filter((parcela) => parcela.status !== "CANCELADA")
          .reduce((total, parcela) => total + (paraCentavos(parcela.valorPago) ?? 0), 0),
      ),
    ),

    descricao:
      limparTextoFinanceiroVisivel(conta.descricao) || conta.descricao,
    observacoes: limparTextoFinanceiroVisivel(conta.observacoes),

    valorTotal:
      Number(
        conta.valorTotal,
      ),

    parcelas:
      conta.parcelas?.map(
        serializarParcelaPagar,
      ) || [],

    pagamentos:
      conta.pagamentos?.map(
        serializarPagamento,
      ) || [],
  };
}

async function validarCategoriaDespesa(
  categoriaId,
) {
  if (!categoriaId) {
    throw criarErro(
      "Selecione uma categoria financeira para a despesa.",
    );
  }

  const categoria =
    await prisma.categoriaFinanceira.findUnique({
      where: {
        id:
          categoriaId,
      },

      select: {
        id: true,
        nome: true,
        tipo: true,
        ativa: true,
      },
    });

  if (!categoria) {
    throw criarErro(
      "Categoria financeira não encontrada.",
      404,
    );
  }

  if (
    categoria.tipo !==
    "DESPESA"
  ) {
    throw criarErro(
      "A categoria selecionada deve ser do tipo DESPESA.",
    );
  }

  if (
    !categoria.ativa
  ) {
    throw criarErro(
      "A categoria selecionada está desativada.",
    );
  }

  return categoria;
}

async function validarFornecedor(
  fornecedorId,
) {
  if (!fornecedorId) {
    return null;
  }

  const fornecedor =
    await prisma.fornecedor.findUnique({
      where: {
        id:
          fornecedorId,
      },

      select: {
        id: true,
        nomeFantasia: true,
        ativo: true,
      },
    });

  if (!fornecedor) {
    throw criarErro(
      "Fornecedor não encontrado.",
      404,
    );
  }

  if (
    !fornecedor.ativo
  ) {
    throw criarErro(
      "O fornecedor selecionado está desativado.",
    );
  }

  return fornecedor;
}

async function buscarContaOuFalhar(
  id,
  cliente = prisma,
) {
  const conta =
    await cliente.contaPagar.findUnique({
      where: {
        id,
      },

      include:
        includeContaPagar,
    });

  if (!conta) {
    throw criarErro(
      "Conta a pagar não encontrada.",
      404,
    );
  }

  return conta;
}

async function atualizarStatusVencidos() {
  const inicioHoje =
    obterInicioDoDia();

  await prisma.$transaction(
    async (transaction) => {
      await transaction.parcelaPagar.updateMany({
        where: {
          vencimento: {
            lt:
              inicioHoje,
          },

          status: {
            in: [
              "PENDENTE",
              "PARCIAL",
            ],
          },
        },

        data: {
          status:
            "ATRASADA",
        },
      });

      await transaction.contaPagar.updateMany({
        where: {
          status: {
            in: [
              "PENDENTE",
              "PARCIAL",
            ],
          },

          parcelas: {
            some: {
              status:
                "ATRASADA",
            },
          },
        },

        data: {
          status:
            "ATRASADA",
        },
      });
    },
  );
}

async function recalcularConta(
  cliente,
  contaPagarId,
) {
  const parcelas =
    await cliente.parcelaPagar.findMany({
      where: {
        contaPagarId,
      },

      orderBy: {
        numero:
          "asc",
      },

      include: {
        pagamentos: {
          where: {
            estornado:
              false,
          },

          orderBy: {
            dataPagamento:
              "asc",
          },
        },
      },
    });

  const inicioHoje =
    obterInicioDoDia();

  let possuiPagamento =
    false;

  let possuiAtrasada =
    false;

  let todasQuitadas =
    true;

  let quantidadeAtivas =
    0;

  for (
    const parcela of parcelas
  ) {
    if (
      parcela.status ===
      "CANCELADA"
    ) {
      continue;
    }

    quantidadeAtivas +=
      1;

    const valorCentavos =
      decimalParaCentavos(
        parcela.valor,
      );

    const valorPagoCentavos =
      parcela.pagamentos.reduce(
        (
          total,
          pagamento,
        ) =>
          total +
          decimalParaCentavos(
            pagamento.valor,
          ),
        0,
      );

    const quitada =
      valorPagoCentavos >=
      valorCentavos;

    const possuiPagamentoParcela =
      valorPagoCentavos >
      0;

    const atrasada =
      !quitada &&
      parcela.vencimento <
        inicioHoje;

    let status =
      "PENDENTE";

    if (quitada) {
      status =
        "PAGA";
    } else if (atrasada) {
      status =
        "ATRASADA";
    } else if (
      possuiPagamentoParcela
    ) {
      status =
        "PARCIAL";
    }

    const ultimoPagamento =
      parcela.pagamentos[
        parcela.pagamentos.length -
          1
      ] || null;

    await cliente.parcelaPagar.update({
      where: {
        id:
          parcela.id,
      },

      data: {
        valorPago:
          centavosParaDecimal(
            valorPagoCentavos,
          ),

        status,

        dataQuitacao:
          quitada
            ? ultimoPagamento
                ?.dataPagamento ||
              new Date()
            : null,
      },
    });

    if (
      possuiPagamentoParcela
    ) {
      possuiPagamento =
        true;
    }

    if (atrasada) {
      possuiAtrasada =
        true;
    }

    if (!quitada) {
      todasQuitadas =
        false;
    }
  }

  let statusConta =
    "PENDENTE";

  if (
    quantidadeAtivas ===
    0
  ) {
    statusConta =
      "CANCELADA";
  } else if (
    todasQuitadas
  ) {
    statusConta =
      "PAGA";
  } else if (
    possuiAtrasada
  ) {
    statusConta =
      "ATRASADA";
  } else if (
    possuiPagamento
  ) {
    statusConta =
      "PARCIAL";
  }

  await cliente.contaPagar.update({
    where: {
      id:
        contaPagarId,
    },

    data: {
      status:
        statusConta,
    },
  });

  return buscarContaOuFalhar(
    contaPagarId,
    cliente,
  );
}

function criarWhereListagem(
  request,
) {
  const busca =
    normalizarTexto(
      request.query.busca,
    );

  const categoriaId =
    normalizarTexto(
      request.query
        .categoriaId,
    );

  const fornecedorId =
    normalizarTexto(
      request.query
        .fornecedorId,
    );

  const statusInformado =
    normalizarTexto(
      request.query.status,
    );

  const origemInformada =
    normalizarTexto(
      request.query.origem,
    );

  const periodicidadeInformada =
    normalizarTexto(
      request.query
        .periodicidade,
    );

  const where = { areaSistema: obterAreaAtivaContexto() };

  // Busca sem acento em memória na listagem (varredura 10).
  void busca;
  if (categoriaId) {
    where.categoriaId =
      categoriaId;
  }

  if (fornecedorId) {
    where.fornecedorId =
      fornecedorId;
  }

  if (
    statusInformado &&
    statusInformado !==
      "TODOS"
  ) {
    where.status =
      normalizarEnum(
        statusInformado,
        statusContaPermitidos,
        "O status informado é inválido.",
      );
  }

  if (
    origemInformada &&
    origemInformada !==
      "TODAS"
  ) {
    where.origem =
      normalizarEnum(
        origemInformada,
        origensPermitidas,
        "A origem informada é inválida.",
      );
  }

  if (
    periodicidadeInformada &&
    periodicidadeInformada !==
      "TODAS"
  ) {
    where.periodicidade =
      normalizarEnum(
        periodicidadeInformada,
        periodicidadesPermitidas,
        "A periodicidade informada é inválida.",
      );
  }

  const competenciaInicio =
    converterData(
      request.query
        .competenciaInicio,
      "A data inicial de competência",
    );

  const competenciaFimBase =
    converterData(
      request.query
        .competenciaFim,
      "A data final de competência",
    );

  if (
    competenciaInicio ||
    competenciaFimBase
  ) {
    where.dataCompetencia = {};

    if (
      competenciaInicio
    ) {
      where.dataCompetencia.gte =
        obterInicioDoDia(
          competenciaInicio,
        );
    }

    if (
      competenciaFimBase
    ) {
      where.dataCompetencia.lte =
        obterFimDoDia(
          competenciaFimBase,
        );
    }
  }

  const vencimentoInicio =
    converterData(
      request.query
        .vencimentoInicio,
      "A data inicial de vencimento",
    );

  const vencimentoFimBase =
    converterData(
      request.query
        .vencimentoFim,
      "A data final de vencimento",
    );

  if (
    vencimentoInicio ||
    vencimentoFimBase
  ) {
    where.parcelas = {
      some: {
        vencimento: {
          ...(vencimentoInicio
            ? {
                gte:
                  obterInicioDoDia(
                    vencimentoInicio,
                  ),
              }
            : {}),

          ...(vencimentoFimBase
            ? {
                lte:
                  obterFimDoDia(
                    vencimentoFimBase,
                  ),
              }
            : {}),
        },
      },
    };
  }

  return where;
}

function tratarErro(
  error,
  response,
) {
  console.error(
    error,
  );

  if (
    error.statusCode
  ) {
    return response
      .status(
        error.statusCode,
      )
      .json({
        erro:
          error.message,
      });
  }

  if (
    error.code ===
    "P2025"
  ) {
    return response
      .status(404)
      .json({
        erro:
          "Registro financeiro não encontrado.",
      });
  }

  if (
    error.code ===
    "P2003"
  ) {
    return response
      .status(409)
      .json({
        erro:
          "A operação não pôde ser concluída porque existem registros vinculados.",
      });
  }

  return response
    .status(500)
    .json({
      erro:
        error.message ||
        "Não foi possível concluir a operação financeira.",
    });
}

export async function listarContasPagar(
  request,
  response,
) {
  try {
    await atualizarStatusVencidos();

    const pagina =
      normalizarInteiro({
        valor:
          request.query.pagina,

        padrao:
          1,

        minimo:
          1,

        maximo:
          100000,

        nomeCampo:
          "A página",
      });

    const limite =
      normalizarInteiro({
        valor:
          request.query.limite,

        padrao:
          30,

        minimo:
          1,

        maximo:
          100,

        nomeCampo:
          "O limite",
      });

    const where =
      criarWhereListagem(
        request,
      );

    const [
      contasTodas,
      contasResumo,
    ] =
      await Promise.all([
        prisma.contaPagar.findMany({
          where,
          include: includeContaPagar,
        }),

        /*
         * Cards da aba Pagar sobre o conjunto filtrado inteiro
         * (nao so a pagina): consulta leve para somar conta a
         * conta, sem cancelada no saldo/atraso e com historico
         * de pagamentos nao estornados no total pago.
         */
        prisma.contaPagar.findMany({
          where,

          select: {
            valorTotal: true,
            status: true,
            descricao: true,
            numeroDocumento: true,
            observacoes: true,
            fornecedor: { select: { nomeFantasia: true } },
            categoria: { select: { nome: true } },

            parcelas: {
              select: {
                valor: true,
                valorPago: true,
                status: true,
              },
            },

            pagamentos: {
              select: {
                valor: true,
                estornado: true,
              },
            },
          },
        }),
      ]);

    const buscaListagem = normalizarTexto(request.query.busca);
    const camposBuscaConta = [
      "descricao", "numeroDocumento", "observacoes",
      (conta) => conta.fornecedor?.nomeFantasia,
      (conta) => conta.categoria?.nome,
    ];
    const contasFiltradas = filtrarPorBuscaSemAcento(contasTodas, buscaListagem, camposBuscaConta);
    const contasResumoFiltradas = filtrarPorBuscaSemAcento(contasResumo, buscaListagem, camposBuscaConta);
    const contasOrdenadas = ordenarContasPagar(contasFiltradas);
    const total = contasOrdenadas.length;
    const contas = contasOrdenadas.slice(
      (pagina - 1) * limite,
      pagina * limite,
    );

    const resumo =
      calcularResumoContasPagarGestao(
        contasResumoFiltradas,
        {
          filtroCanceladas:
            where.status === "CANCELADA",
        },
      );

    return response.json({
      contas:
        contas.map(
          serializarContaPagar,
        ),

      resumo,

      paginacao: {
        pagina,
        limite,
        total,

        totalPaginas:
          Math.max(
            Math.ceil(
              total /
                limite,
            ),
            1,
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

export async function buscarContaPagar(
  request,
  response,
) {
  try {
    const conta =
      await buscarContaOuFalhar(
        request.params.id,
      );

    return response.json(
      serializarContaPagar(
        conta,
      ),
    );
  } catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}

export async function criarContaPagar(
  request,
  response,
) {
  try {
    const descricao =
      normalizarTexto(
        request.body
          .descricao,
      );

    const categoriaId =
      normalizarTexto(
        request.body
          .categoriaId,
      );

    const fornecedorId =
      normalizarTexto(
        request.body
          .fornecedorId,
      );

    const dataCompetencia =
      converterData(
        request.body
          .dataCompetencia ||
        new Date(),
        "A data de competência",
      );

    const dataEmissao =
      converterData(
        request.body
          .dataEmissao,
        "A data de emissão",
      );

    const primeiroVencimento =
      converterData(
        request.body
          .primeiroVencimento,
        "O primeiro vencimento",
      );

    const valorTotalCentavos =
      valorParaCentavos(
        request.body
          .valorTotal,
        "O valor total",
      );

    const numeroParcelas =
      normalizarInteiro({
        valor:
          request.body
            .numeroParcelas,

        padrao:
          1,

        minimo:
          1,

        maximo:
          120,

        nomeCampo:
          "O número de parcelas",
      });

    const periodicidade =
      normalizarEnum(
        request.body
          .periodicidade ||
          "NAO_RECORRENTE",

        periodicidadesPermitidas,

        "A periodicidade informada é inválida.",
      );

    let quantidadeRecorrencias =
      normalizarInteiro({
        valor:
          request.body
            .quantidadeRecorrencias,

        padrao:
          1,

        minimo:
          1,

        maximo:
          60,

        nomeCampo:
          "A quantidade de recorrências",
      });

    if (
      periodicidade ===
      "NAO_RECORRENTE"
    ) {
      quantidadeRecorrencias =
        1;
    }

    if (
      quantidadeRecorrencias >
        1 &&
      numeroParcelas >
        1
    ) {
      throw criarErro(
        "Não combine parcelamento e recorrência na mesma despesa. Para contas fixas recorrentes, utilize uma parcela por recorrência.",
      );
    }

    const origem =
      normalizarEnum(
        request.body.origem ||
          (
            quantidadeRecorrencias >
            1
              ? "RECORRENTE"
              : "MANUAL"
          ),

        origensPermitidas,

        "A origem da conta é inválida.",
      );

    const numeroDocumento =
      normalizarTexto(
        request.body
          .numeroDocumento,
      );

    const observacoes =
      normalizarTexto(
        request.body
          .observacoes,
      );

    if (!descricao) {
      throw criarErro(
        "Informe a descrição da conta a pagar.",
      );
    }

    if (
      descricao.length >
      180
    ) {
      throw criarErro(
        "A descrição deve possuir no máximo 180 caracteres.",
      );
    }

    if (
      !primeiroVencimento
    ) {
      throw criarErro(
        "Informe o vencimento da primeira parcela.",
      );
    }

    await validarCategoriaDespesa(
      categoriaId,
    );

    await validarFornecedor(
      fornecedorId,
    );

    const grupoRecorrenciaId =
      quantidadeRecorrencias >
      1
        ? randomUUID()
        : null;

    const contasCriadas =
      await prisma.$transaction(
        async (
          transaction,
        ) => {
          const resultado = [];

          for (
            let indice = 0;
            indice <
            quantidadeRecorrencias;
            indice += 1
          ) {
            const competenciaAtual =
              adicionarPeriodicidade(
                dataCompetencia,
                periodicidade,
                indice,
              );

            const vencimentoAtual =
              adicionarPeriodicidade(
                primeiroVencimento,
                periodicidade,
                indice,
              );

            const parcelas =
              gerarParcelas({
                valorTotalCentavos,

                numeroParcelas,

                primeiroVencimento:
                  vencimentoAtual,
              });

            const conta =
              await transaction.contaPagar.create({
                data: {
                  areaSistema: obterAreaAtivaContexto(),
                  categoriaId,
                  fornecedorId,
                  descricao,
                  dataCompetencia:
                    competenciaAtual,
                  dataEmissao,
                  valorTotal:
                    centavosParaDecimal(
                      valorTotalCentavos,
                    ),
                  numeroParcelas,
                  status:
                    "PENDENTE",
                  origem,
                  periodicidade,
                  grupoRecorrenciaId,
                  numeroDocumento,
                  observacoes,

                  parcelas: {
                    create:
                      parcelas,
                  },
                },

                include:
                  includeContaPagar,
              });

            resultado.push(
              conta,
            );
          }

          return resultado;
        },
        {
          maxWait: 15000,
          timeout: 60000,
        },
      );

    return response
      .status(201)
      .json({
        mensagem:
          quantidadeRecorrencias >
          1
            ? `${quantidadeRecorrencias} contas recorrentes foram criadas com sucesso.`
            : "Conta a pagar criada com sucesso.",

        contas:
          contasCriadas.map(
            serializarContaPagar,
          ),

        resumoCriacao: {
          quantidade:
            contasCriadas.length,

          valorPorConta:
            valorTotalCentavos /
            100,

          valorTotalGerado:
            (
              valorTotalCentavos *
              contasCriadas.length
            ) / 100,

          numeroParcelas,

          periodicidade,

          grupoRecorrenciaId,
        },
      });
  } catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}

export async function atualizarContaPagar(
  request,
  response,
) {
  try {
    const contaAtual =
      await buscarContaOuFalhar(
        request.params.id,
      );

    /*
     * PROTECAO_CRUD_CONTA_REPASSE_PROFISSIONAL
     *
     * Contas geradas pelo fechamento de repasse possuem
     * ciclo de vida proprio e nao podem ser alteradas pelo
     * CRUD financeiro generico.
     */
    if (
      ["REPASSE_PROFISSIONAL", "COMPRA"].includes(contaAtual.origem)
    ) {
      throw criarErro(
        contaAtual.origem === "REPASSE_PROFISSIONAL"
        ? "Conta de repasse profissional é somente leitura: para desfazer, use Produção/repasse > Fechamentos > Desfazer fechamento."
        : "Contas geradas automaticamente são controladas pelo módulo de origem e não podem ser editadas manualmente.",
        409,
      );
    }

    if (
      contaAtual.status ===
      "CANCELADA"
    ) {
      throw criarErro(
        "Uma conta cancelada não pode ser editada.",
        409,
      );
    }

    const descricao =
      propriedadeExiste(
        request.body,
        "descricao",
      )
        ? normalizarTexto(
            request.body
              .descricao,
          )
        : contaAtual.descricao;

    const categoriaId =
      propriedadeExiste(
        request.body,
        "categoriaId",
      )
        ? normalizarTexto(
            request.body
              .categoriaId,
          )
        : contaAtual
            .categoriaId;

    const fornecedorId =
      propriedadeExiste(
        request.body,
        "fornecedorId",
      )
        ? normalizarTexto(
            request.body
              .fornecedorId,
          )
        : contaAtual
            .fornecedorId;

    const dataCompetencia =
      propriedadeExiste(
        request.body,
        "dataCompetencia",
      )
        ? converterData(
            request.body
              .dataCompetencia,
            "A data de competência",
          )
        : contaAtual
            .dataCompetencia;

    const dataEmissao =
      propriedadeExiste(
        request.body,
        "dataEmissao",
      )
        ? converterData(
            request.body
              .dataEmissao,
            "A data de emissão",
          )
        : contaAtual
            .dataEmissao;

    const numeroDocumento =
      propriedadeExiste(
        request.body,
        "numeroDocumento",
      )
        ? normalizarTexto(
            request.body
              .numeroDocumento,
          )
        : contaAtual
            .numeroDocumento;

    const observacoes =
      propriedadeExiste(
        request.body,
        "observacoes",
      )
        ? normalizarTexto(
            request.body
              .observacoes,
          )
        : contaAtual
            .observacoes;

    const origem =
      propriedadeExiste(
        request.body,
        "origem",
      )
        ? normalizarEnum(
            request.body.origem,
            origensPermitidas,
            "A origem informada é inválida.",
          )
        : contaAtual.origem;

    const periodicidade =
      propriedadeExiste(
        request.body,
        "periodicidade",
      )
        ? normalizarEnum(
            request.body
              .periodicidade,
            periodicidadesPermitidas,
            "A periodicidade informada é inválida.",
          )
        : contaAtual
            .periodicidade;

    const numeroParcelas =
      propriedadeExiste(
        request.body,
        "numeroParcelas",
      )
        ? normalizarInteiro({
            valor:
              request.body
                .numeroParcelas,

            padrao:
              contaAtual
                .numeroParcelas,

            minimo:
              1,

            maximo:
              120,

            nomeCampo:
              "O número de parcelas",
          })
        : contaAtual
            .numeroParcelas;

    const valorTotalCentavos =
      propriedadeExiste(
        request.body,
        "valorTotal",
      )
        ? valorParaCentavos(
            request.body
              .valorTotal,
            "O valor total",
          )
        : decimalParaCentavos(
            contaAtual
              .valorTotal,
          );

    const primeiroVencimentoAtual =
      contaAtual.parcelas[0]
        ?.vencimento ||
      null;

    const primeiroVencimento =
      propriedadeExiste(
        request.body,
        "primeiroVencimento",
      )
        ? converterData(
            request.body
              .primeiroVencimento,
            "O primeiro vencimento",
          )
        : primeiroVencimentoAtual;

    if (!descricao) {
      throw criarErro(
        "Informe a descrição da conta a pagar.",
      );
    }

    if (!categoriaId) {
      throw criarErro(
        "Selecione uma categoria financeira.",
      );
    }

    if (
      !primeiroVencimento
    ) {
      throw criarErro(
        "Informe o primeiro vencimento.",
      );
    }

    if (
      categoriaId !==
      contaAtual.categoriaId
    ) {
      await validarCategoriaDespesa(
        categoriaId,
      );
    }

    if (
      fornecedorId !==
      contaAtual.fornecedorId
    ) {
      await validarFornecedor(
        fornecedorId,
      );
    }

    const estruturaFinanceiraAlterada =
      valorTotalCentavos !==
        decimalParaCentavos(
          contaAtual
            .valorTotal,
        ) ||
      numeroParcelas !==
        contaAtual
          .numeroParcelas ||
      primeiroVencimento.getTime() !==
        primeiroVencimentoAtual
          ?.getTime();

    const possuiHistoricoPagamentos =
      contaAtual.pagamentos.length >
      0;

    if (
      estruturaFinanceiraAlterada &&
      possuiHistoricoPagamentos
    ) {
      throw criarErro(
        "Não é possível alterar valor, quantidade de parcelas ou vencimentos porque esta conta possui histórico de pagamentos.",
        409,
      );
    }

    const contaAtualizada =
      await prisma.$transaction(
        async (
          transaction,
        ) => {
          await transaction.contaPagar.update({
            where: {
              id:
                contaAtual.id,
            },

            data: {
              descricao,
              categoriaId,
              fornecedorId,
              dataCompetencia,
              dataEmissao,
              valorTotal:
                centavosParaDecimal(
                  valorTotalCentavos,
                ),
              numeroParcelas,
              origem,
              periodicidade,
              numeroDocumento,
              observacoes,
            },
          });

          if (
            estruturaFinanceiraAlterada
          ) {
            await transaction.parcelaPagar.deleteMany({
              where: {
                contaPagarId:
                  contaAtual.id,
              },
            });

            const novasParcelas =
              gerarParcelas({
                valorTotalCentavos,
                numeroParcelas,
                primeiroVencimento,
              });

            await transaction.parcelaPagar.createMany({
              data:
                novasParcelas.map(
                  (
                    parcela,
                  ) => ({
                    ...parcela,

                    contaPagarId:
                      contaAtual.id,
                  }),
                ),
            });
          }

          return recalcularConta(
            transaction,
            contaAtual.id,
          );
        },
      );

    return response.json({
      mensagem:
        "Conta a pagar atualizada com sucesso.",

      conta:
        serializarContaPagar(
          contaAtualizada,
        ),
    });
  } catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}

export async function cancelarContaPagar(
  request,
  response,
) {
  try {
    const conta =
      await buscarContaOuFalhar(
        request.params.id,
      );

    /*
     * PROTECAO_CRUD_CONTA_REPASSE_PROFISSIONAL
     */
    if (
      ["REPASSE_PROFISSIONAL", "COMPRA"].includes(conta.origem)
    ) {
      throw criarErro(
        conta.origem === "REPASSE_PROFISSIONAL"
        ? "Conta de repasse profissional não cancela pelo financeiro: desfaça o fechamento em Produção/repasse > Fechamentos, que cancela esta conta junto."
        : "Contas geradas automaticamente são controladas pelo módulo de origem e não podem ser canceladas pelo financeiro comum.",
        409,
      );
    }

    if (
      conta.status ===
      "CANCELADA"
    ) {
      throw criarErro(
        "A conta já está cancelada.",
        409,
      );
    }

    const pagamentosAtivos =
      conta.pagamentos.filter(
        (
          pagamento,
        ) =>
          !pagamento.estornado,
      );

    if (
      pagamentosAtivos.length >
      0
    ) {
      throw criarErro(
        "A conta possui pagamentos ativos. Estorne os pagamentos antes de cancelar.",
        409,
      );
    }

    await prisma.$transaction(
      async (transaction) => {
        await transaction.parcelaPagar.updateMany({
          where: {
            contaPagarId:
              conta.id,
          },

          data: {
            status:
              "CANCELADA",

            dataQuitacao:
              null,

            valorPago:
              "0.00",
          },
        });

        await transaction.contaPagar.update({
          where: {
            id:
              conta.id,
          },

          data: {
            status:
              "CANCELADA",
          },
        });
      },
    );

    const contaCancelada =
      await buscarContaOuFalhar(
        conta.id,
      );

    return response.json({
      mensagem:
        "Conta a pagar cancelada com sucesso.",

      conta:
        serializarContaPagar(
          contaCancelada,
        ),
    });
  } catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}

export async function excluirContaPagar(
  request,
  response,
) {
  try {
    const conta =
      await buscarContaOuFalhar(
        request.params.id,
      );

    /*
     * PROTECAO_CRUD_CONTA_REPASSE_PROFISSIONAL
     */
    if (
      ["REPASSE_PROFISSIONAL", "COMPRA"].includes(conta.origem)
    ) {
      throw criarErro(
        conta.origem === "REPASSE_PROFISSIONAL"
        ? "Conta de repasse profissional não é excluída: desfaça o fechamento em Produção/repasse > Fechamentos, que cancela esta conta junto."
        : "Contas geradas automaticamente são controladas pelo módulo de origem e não podem ser excluídas.",
        409,
      );
    }

    if (
      conta.pagamentos.length >
      0
    ) {
      throw criarErro(
        "Esta conta possui histórico de pagamentos e não pode ser excluída. Cancele-a para preservar o histórico financeiro.",
        409,
      );
    }

    await prisma.contaPagar.delete({
      where: {
        id:
          conta.id,
      },
    });

    return response
      .status(204)
      .send();
  } catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}

export async function registrarPagamentoParcela(
  request,
  response,
) {
  try {
    const chaveIdempotencia = normalizarTexto(request.get("Idempotency-Key") || request.body.chaveIdempotencia);
    if (!chaveIdempotencia) throw criarErro("Informe a chave de idempotencia do pagamento.");
    const pagamentoExistente = await prisma.pagamentoPagar.findUnique({ where: { chaveIdempotencia } });
    if (pagamentoExistente) {
      const contaExistente = await buscarContaOuFalhar(pagamentoExistente.contaPagarId);
      return response.status(200).json({ mensagem: "Pagamento ja registrado.", idempotente: true, pagamento: serializarPagamento(pagamentoExistente), conta: serializarContaPagar(contaExistente) });
    }
    const parcela =
      await prisma.parcelaPagar.findUnique({
        where: {
          id:
            request.params
              .parcelaId,
        },

        include: {
          contaPagar: true,

          pagamentos: {
            where: {
              estornado:
                false,
            },
          },
        },
      });

    if (!parcela) {
      throw criarErro(
        "Parcela não encontrada.",
        404,
      );
    }

    if (
      parcela.status ===
        "CANCELADA" ||
      parcela.contaPagar
        .status ===
        "CANCELADA"
    ) {
      throw criarErro(
        "Não é possível pagar uma conta cancelada.",
        409,
      );
    }

    const valorCentavos =
      valorParaCentavos(
        request.body.valor,
        "O valor do pagamento",
      );

    const valorParcelaCentavos =
      decimalParaCentavos(
        parcela.valor,
      );

    const valorPagoAtivoCentavos =
      parcela.pagamentos.reduce(
        (
          total,
          pagamento,
        ) =>
          total +
          decimalParaCentavos(
            pagamento.valor,
          ),
        0,
      );

    const saldoCentavos =
      valorParcelaCentavos -
      valorPagoAtivoCentavos;

    if (
      saldoCentavos <=
      0
    ) {
      throw criarErro(
        "Esta parcela já está quitada.",
        409,
      );
    }

    if (
      valorCentavos >
      saldoCentavos
    ) {
      throw criarErro(
        `O pagamento não pode ser maior que o saldo de R$ ${centavosParaDecimal(
          saldoCentavos,
        ).replace(
          ".",
          ",",
        )}.`,
      );
    }

    // Dropdown envia o nome cadastrado (varredura 6); tipo puro
    // continua aceito. Grava enum + nome escolhido.
    let formaPagamento;
    let formaPagamentoNome = null;
    try {
      const formaCadastrada = await validarFormaPagamentoCadastrada(
        prisma,
        request.body.formaPagamentoNome || request.body.formaPagamento,
        { areaSistema: parcela.contaPagar.areaSistema },
      );
      if (!formaCadastrada) throw new Error("forma vazia");
      formaPagamento = formaPagamentoParaEnum(formaCadastrada.tipo || formaCadastrada.nome);
      formaPagamentoNome = formaCadastrada.nome;
    } catch (erroForma) {
      if (erroForma?.codigo === "FORMA_PAGAMENTO_OUTRA_AREA") throw erroForma;
      formaPagamento = normalizarEnum(
        request.body.formaPagamento,
        formasPagamentoPermitidas,
        "A forma de pagamento informada é inválida.",
      );
    }

    const dataPagamento =
      converterData(
        request.body
          .dataPagamento ||
        new Date(),
        "A data do pagamento",
      );

    const numeroDocumento =
      normalizarTexto(
        request.body
          .numeroDocumento,
      );

    const comprovanteUrl =
      normalizarTexto(
        request.body
          .comprovanteUrl,
      );

    const observacoes =
      normalizarTexto(
        request.body
          .observacoes,
      );

    const descontoCentavos = validarDescontoPagamentoPagar({
      desconto: request.body.desconto,
      saldoCentavos,
    });

    const resultado =
      await prisma.$transaction(
        async (
          transaction,
        ) => {
          await transaction.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`parcela-pagar:${parcela.id}`}, 0))`;
          const totalAtivo = await transaction.pagamentoPagar.aggregate({ where: { parcelaId: parcela.id, estornado: false }, _sum: { valor: true } });
          if (decimalParaCentavos(totalAtivo._sum.valor || 0) + valorCentavos > valorParcelaCentavos) throw criarErro("O pagamento excede o saldo atual da parcela.", 409);
          const pagamento =
            await transaction.pagamentoPagar.create({
              data: {
                contaPagarId:
                  parcela
                    .contaPagarId,

                parcelaId:
                  parcela.id,

                dataPagamento,

                valor:
                  centavosParaDecimal(
                    valorCentavos,
                  ),

                desconto: centavosParaDecimal(descontoCentavos),
                juros: centavosParaDecimal(valorNaoNegativoParaCentavos(request.body.juros, "Os juros")),
                multa: centavosParaDecimal(valorNaoNegativoParaCentavos(request.body.multa, "A multa")),
                chaveIdempotencia,
                registradoPorId: request.usuario?.id || null,

                formaPagamento,

                formaPagamentoNome,

                numeroDocumento,

                comprovanteUrl,

                observacoes,

                estornado:
                  false,
              },
            });

          const contaAtualizada =
            await recalcularConta(
              transaction,
              parcela
                .contaPagarId,
            );

          const sincronizacaoRepasse =
            await sincronizarFechamentoRepassePorContaPagar({
              cliente:
                transaction,

              contaPagarId:
                parcela
                  .contaPagarId,
            });

          return {
            pagamento,
            contaAtualizada,
            sincronizacaoRepasse,
          };
        },
        /*
         * TIMEOUT_TRANSACAO_PAGAMENTO_REPASSE
         *
         * A sincronizacao do fechamento adiciona consultas
         * ao fluxo normal de pagamento. O timeout padrao
         * de transacao interativa e insuficiente em algumas
         * conexoes com o Supabase.
         */
        {
          maxWait:
            15000,

          timeout:
            60000,
        },
      );

    return response
      .status(201)
      .json({
        mensagem:
          "Pagamento registrado com sucesso.",

        pagamento:
          serializarPagamento(
            resultado.pagamento,
          ),

        conta:
          serializarContaPagar(
            resultado.contaAtualizada,
          ),
      });
  } catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}

export async function estornarPagamentoPagar(
  request,
  response,
) {
  try {
    const motivoEstorno =
      normalizarTexto(
        request.body
          .motivoEstorno,
      );

    if (
      !motivoEstorno ||
      motivoEstorno.length <
        3
    ) {
      throw criarErro(
        "Informe o motivo do estorno.",
      );
    }

    const pagamento =
      await prisma.pagamentoPagar.findUnique({
        where: {
          id:
            request.params.id,
        },
      });

    if (!pagamento) {
      throw criarErro(
        "Pagamento não encontrado.",
        404,
      );
    }

    if (
      pagamento.estornado
    ) {
      throw criarErro(
        "Este pagamento já foi estornado.",
        409,
      );
    }

    const resultado =
      await prisma.$transaction(
        async (
          transaction,
        ) => {
          const pagamentoEstornado =
            await transaction.pagamentoPagar.update({
              where: {
                id:
                  pagamento.id,
              },

              data: {
                estornado:
                  true,

                dataEstorno:
                  new Date(),

                motivoEstorno,
                estornadoPorId: request.usuario?.id || null,
              },
            });

          const contaAtualizada =
            await recalcularConta(
              transaction,
              pagamento
                .contaPagarId,
            );

          const sincronizacaoRepasse =
            await sincronizarFechamentoRepassePorContaPagar({
              cliente:
                transaction,

              contaPagarId:
                pagamento
                  .contaPagarId,
            });

          return {
            pagamentoEstornado,
            contaAtualizada,
            sincronizacaoRepasse,
          };
        },
        {
          maxWait:
            15000,

          timeout:
            60000,
        },
      );

    return response.json({
      mensagem:
        "Pagamento estornado com sucesso.",

      pagamento:
        serializarPagamento(
          resultado
            .pagamentoEstornado,
        ),

      conta:
        serializarContaPagar(
          resultado
            .contaAtualizada,
        ),
    });
  } catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}
