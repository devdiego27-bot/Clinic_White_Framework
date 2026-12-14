// Fluxo de caixa e DRE gerencial (Parte 3).
//
// Tudo aqui vem do banco da clínica: pagamentos de contas a receber
// (entradas) e de contas a pagar (saídas), realizados ou previstos.
// Regime de caixa: receitas e despesas contam na data do pagamento
// (realizado) ou do vencimento (previsto). Não há saldo inicial
// cadastrado no sistema, por isso o saldo é o do período consultado.

import prisma from "../lib/prisma-multiarea.js";

const STATUS_PARCELA_EM_ABERTO = [
  "PENDENTE",
  "PARCIAL",
  "ATRASADA",
];

const MESES_MAXIMOS_PERIODO = 24;

const ENUMS_FORMA_PAGAMENTO = new Set([
  "DINHEIRO", "PIX", "CARTAO_CREDITO", "CARTAO_DEBITO",
  "BOLETO", "TRANSFERENCIA", "CHEQUE", "MISTO", "OUTRO",
]);

function criarErroValidacao(
  mensagem,
  statusCode = 400,
) {
  const error = new Error(
    mensagem,
  );

  error.statusCode =
    statusCode;

  return error;
}

function converterDataConsulta(
  valor,
  nomeCampo,
  valorPadrao,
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
      `${nomeCampo} deve estar no formato AAAA-MM-DD.`,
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

  return data;
}

function adicionarDias(
  dataOriginal,
  quantidade,
) {
  const data =
    new Date(
      dataOriginal,
    );

  data.setUTCDate(
    data.getUTCDate() +
      quantidade,
  );

  return data;
}

function primeiroDiaMes(
  dataOriginal,
) {
  return new Date(
    Date.UTC(
      dataOriginal.getUTCFullYear(),
      dataOriginal.getUTCMonth(),
      1,
    ),
  );
}

function normalizarDia(
  dataOriginal,
) {
  const data =
    new Date(
      dataOriginal,
    );

  return new Date(
    Date.UTC(
      data.getUTCFullYear(),
      data.getUTCMonth(),
      data.getUTCDate(),
    ),
  );
}

function dataParaTexto(
  data,
) {
  return data
    .toISOString()
    .slice(0, 10);
}

function obterChaveMes(
  dataOriginal,
) {
  const data =
    new Date(
      dataOriginal,
    );

  return `${data.getUTCFullYear()}-${String(
    data.getUTCMonth() + 1,
  ).padStart(2, "0")}`;
}

function decimalParaCentavos(
  valor,
) {
  return Math.round(
    Number(valor || 0) *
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

function obterPeriodo(
  request,
) {
  const agora =
    new Date();

  const hoje =
    normalizarDia(
      agora,
    );

  const dataInicio =
    converterDataConsulta(
      request.query
        .dataInicio,
      "Data inicial",
      primeiroDiaMes(
        hoje,
      ),
    );

  const dataFim =
    converterDataConsulta(
      request.query
        .dataFim,
      "Data final",
      hoje,
    );

  if (
    dataInicio > dataFim
  ) {
    throw criarErroValidacao(
      "A data inicial não pode ser maior que a data final.",
    );
  }

  const meses =
    (dataFim.getUTCFullYear() -
      dataInicio.getUTCFullYear()) *
      12 +
    (dataFim.getUTCMonth() -
      dataInicio.getUTCMonth()) +
    1;

  if (
    meses >
    MESES_MAXIMOS_PERIODO
  ) {
    throw criarErroValidacao(
      `O período não pode passar de ${MESES_MAXIMOS_PERIODO} meses.`,
    );
  }

  return {
    dataInicio,
    dataFim,
    dataFimExclusiva:
      adicionarDias(
        dataFim,
        1,
      ),
  };
}

function tratarErro(
  error,
  response,
) {
  console.error(error);

  if (error.statusCode) {
    return response
      .status(
        error.statusCode,
      )
      .json({
        erro: error.message,
      });
  }

  return response
    .status(500)
    .json({
      erro:
        error.message ||
        "Erro interno do servidor.",
    });
}

/*
 * Funções puras de agregação (exportadas para testes sem banco).
 */

export function somarCentavos(
  valores,
) {
  return valores.reduce(
    (
      total,
      valor,
    ) =>
      total +
      decimalParaCentavos(
        valor,
      ),
    0,
  );
}

export function saldoParcelaCentavos(
  parcela,
) {
  return Math.max(
    0,
    decimalParaCentavos(
      parcela.valor,
    ) -
      decimalParaCentavos(
        parcela.valorPago,
      ),
  );
}

export function criarMesesPeriodo(
  dataInicio,
  dataFim,
) {
  const meses = [];

  let atual =
    primeiroDiaMes(
      dataInicio,
    );

  const ultimo =
    primeiroDiaMes(
      dataFim,
    );

  while (
    atual <= ultimo
  ) {
    meses.push(
      obterChaveMes(
        atual,
      ),
    );

    atual = new Date(
      Date.UTC(
        atual.getUTCFullYear(),
        atual.getUTCMonth() + 1,
        1,
      ),
    );
  }

  return meses;
}

export function agruparPorMes(
  itens,
  dataInicio,
  dataFim,
) {
  const porMes = new Map();

  for (
    const mes of criarMesesPeriodo(
      dataInicio,
      dataFim,
    )
  ) {
    porMes.set(mes, 0);
  }

  for (
    const item of itens
  ) {
    const chave =
      obterChaveMes(
        item.data,
      );

    if (
      !porMes.has(chave)
    ) {
      continue;
    }

    porMes.set(
      chave,
      porMes.get(chave) +
        decimalParaCentavos(
          item.valor,
        ),
    );
  }

  return [...porMes.entries()].map(
    ([
      mes,
      centavos,
    ]) => ({
      mes,
      total:
        centavosParaNumero(
          centavos,
        ),
    }),
  );
}

export function agruparPorFormaPagamento(
  pagamentos,
) {
  const porForma = new Map();

  for (
    const pagamento of pagamentos
  ) {
    // Nome cadastrado manda no agrupamento (varreduras 7/8): duas
    // formas Pix diferentes não viram uma só, e nome não vira Outro.
    // Pagamento antigo sem nome gravado usa a forma combinada na
    // conta (nome cadastrado); enum solto não é nome.
    const nomeConta = String(
      pagamento.contaReceber?.formaPagamento ||
        pagamento.contaPagar?.formaPagamento ||
        "",
    ).trim();
    const nomeGravado = String(pagamento.formaPagamentoNome || "").trim();
    const forma =
      (nomeGravado && !ENUMS_FORMA_PAGAMENTO.has(nomeGravado.toUpperCase())
        ? nomeGravado
        : null) ||
      (nomeConta && !ENUMS_FORMA_PAGAMENTO.has(nomeConta.toUpperCase())
        ? nomeConta
        : null) ||
      pagamento.formaPagamento ||
      "OUTRO";

    porForma.set(
      forma,
      (porForma.get(forma) || 0) +
        decimalParaCentavos(
          pagamento.valor,
        ),
    );
  }

  return [...porForma.entries()]
    .map(
      ([
        formaPagamento,
        centavos,
      ]) => ({
        formaPagamento,
        formaPagamentoNome: formaPagamento,
        total:
          centavosParaNumero(
            centavos,
          ),
      }),
    )
    .sort(
      (
        a,
        b,
      ) =>
        b.total -
        a.total,
    );
}

export function agruparDespesasPorCategoria(
  pagamentos,
) {
  const porCategoria = new Map();

  for (
    const pagamento of pagamentos
  ) {
    const categoria =
      pagamento.categoria ||
      (pagamento.origem === "REPASSE_PROFISSIONAL"
        ? { id: "repasse-profissional", nome: "Repasse profissional", tipo: "DESPESA", natureza: "FOLHA" }
        : null);

    const chave =
      categoria?.id ||
      "sem-categoria";

    const atual =
      porCategoria.get(
        chave,
      ) || {
        categoriaId:
          categoria?.id ||
          null,

        categoria:
          categoria?.nome ||
          "Sem categoria",

        tipo:
          categoria?.tipo ||
          null,

        natureza:
          categoria?.natureza ||
          null,

        centavos: 0,
      };

    atual.centavos +=
      decimalParaCentavos(
        pagamento.valor,
      );

    porCategoria.set(
      chave,
      atual,
    );
  }

  return [...porCategoria.values()]
    .map(
      ({
        centavos,
        ...resto
      }) => ({
        ...resto,

        total:
          centavosParaNumero(
            centavos,
          ),
      }),
    )
    .sort(
      (
        a,
        b,
      ) =>
        b.total -
        a.total,
    );
}

export function calcularFluxoCaixa(
  {
    entradasRealizadas,
    saidasRealizadas,
    entradasPrevistas,
    saidasPrevistas,
    dataInicio,
    dataFim,
  },
) {
  const entradasRealizadasCentavos =
    somarCentavos(
      entradasRealizadas.map(
        (
          pagamento,
        ) => pagamento.valor,
      ),
    );

  const saidasRealizadasCentavos =
    somarCentavos(
      saidasRealizadas.map(
        (
          pagamento,
        ) => pagamento.valor,
      ),
    );

  const entradasPrevistasCentavos =
    entradasPrevistas.reduce(
      (
        total,
        parcela,
      ) =>
        total +
        saldoParcelaCentavos(
          parcela,
        ),
      0,
    );

  const saidasPrevistasCentavos =
    saidasPrevistas.reduce(
      (
        total,
        parcela,
      ) =>
        total +
        saldoParcelaCentavos(
          parcela,
        ),
      0,
    );

  const entradasPorMes =
    agruparPorMes(
      entradasRealizadas.map(
        (
          pagamento,
        ) => ({
          data: pagamento.dataPagamento,
          valor: pagamento.valor,
        }),
      ),
      dataInicio,
      dataFim,
    );

  const saidasPorMes =
    agruparPorMes(
      saidasRealizadas.map(
        (
          pagamento,
        ) => ({
          data: pagamento.dataPagamento,
          valor: pagamento.valor,
        }),
      ),
      dataInicio,
      dataFim,
    );

  const porMes =
    entradasPorMes.map(
      (
        entrada,
        indice,
      ) => {
        const saida =
          saidasPorMes[indice];

        return {
          mes: entrada.mes,
          entradas: entrada.total,
          saidas: saida.total,

          saldo:
            centavosParaNumero(
              decimalParaCentavos(
                entrada.total,
              ) -
                decimalParaCentavos(
                  saida.total,
                ),
            ),
        };
      },
    );

  return {
    realizado: {
      entradas:
        centavosParaNumero(
          entradasRealizadasCentavos,
        ),

      saidas:
        centavosParaNumero(
          saidasRealizadasCentavos,
        ),

      saldo:
        centavosParaNumero(
          entradasRealizadasCentavos -
            saidasRealizadasCentavos,
        ),
    },

    previsto: {
      entradas:
        centavosParaNumero(
          entradasPrevistasCentavos,
        ),

      saidas:
        centavosParaNumero(
          saidasPrevistasCentavos,
        ),

      saldo:
        centavosParaNumero(
          entradasPrevistasCentavos -
            saidasPrevistasCentavos,
        ),
    },

    porMes,

    entradasPorFormaPagamento:
      agruparPorFormaPagamento(
        entradasRealizadas,
      ),

    saidasPorFormaPagamento:
      agruparPorFormaPagamento(
        saidasRealizadas,
      ),
  };
}

export function percentualSobreReceitas(valorCentavos, receitasCentavos) {
  if (!receitasCentavos) return null;
  return Number(((valorCentavos / receitasCentavos) * 100).toFixed(1));
}

export function calcularDre(
  {
    receitasRealizadas,
    despesasRealizadas,
    receitasPrevistas,
    despesasPrevistas,
  },
) {
  const receitasCentavos =
    somarCentavos(
      receitasRealizadas.map(
        (
          pagamento,
        ) => pagamento.valor,
      ),
    );

  const despesasCentavos =
    somarCentavos(
      despesasRealizadas.map(
        (
          pagamento,
        ) => pagamento.valor,
      ),
    );

  const receitasPrevistasCentavos =
    receitasPrevistas.reduce(
      (
        total,
        parcela,
      ) =>
        total +
        saldoParcelaCentavos(
          parcela,
        ),
      0,
    );

  const despesasPrevistasCentavos =
    despesasPrevistas.reduce(
      (
        total,
        parcela,
      ) =>
        total +
        saldoParcelaCentavos(
          parcela,
        ),
      0,
    );

  return {
    receitas: {
      total:
        centavosParaNumero(
          receitasCentavos,
        ),
      percentual: receitasCentavos ? 100 : null,
    },

    despesas: {
      total:
        centavosParaNumero(
          despesasCentavos,
        ),

      percentual: percentualSobreReceitas(despesasCentavos, receitasCentavos),

      porCategoria:
        agruparDespesasPorCategoria(
          despesasRealizadas,
        ).map((categoria) => ({
          ...categoria,
          percentual: percentualSobreReceitas(
            decimalParaCentavos(categoria.total),
            receitasCentavos,
          ),
        })),
    },

    resultado:
      centavosParaNumero(
        receitasCentavos -
          despesasCentavos,
      ),

    resultadoPercentual: percentualSobreReceitas(
      receitasCentavos - despesasCentavos,
      receitasCentavos,
    ),

    previsto: {
      receitas:
        centavosParaNumero(
          receitasPrevistasCentavos,
        ),

      despesas:
        centavosParaNumero(
          despesasPrevistasCentavos,
        ),

      resultado:
        centavosParaNumero(
          receitasPrevistasCentavos -
            despesasPrevistasCentavos,
        ),
    },
  };
}

async function buscarPagamentosReceber(
  dataInicio,
  dataFimExclusiva,
) {
  return prisma.pagamentoReceber.findMany({
    where: {
      estornado: false,

      dataPagamento: {
        gte: dataInicio,
        lt: dataFimExclusiva,
      },

      contaReceber: {
        status: {
          not: "CANCELADA",
        },
      },
    },

    select: {
      valor: true,
      dataPagamento: true,
      formaPagamento: true,
      formaPagamentoNome: true,
      contaReceber: {
        select: { formaPagamento: true },
      },
    },

    orderBy: {
      dataPagamento: "asc",
    },
  });
}

async function buscarPagamentosPagar(
  dataInicio,
  dataFimExclusiva,
) {
  return prisma.pagamentoPagar.findMany({
    where: {
      estornado: false,

      dataPagamento: {
        gte: dataInicio,
        lt: dataFimExclusiva,
      },

      contaPagar: {
        status: {
          not: "CANCELADA",
        },
      },
    },

    select: {
      valor: true,
      dataPagamento: true,
      formaPagamento: true,
      formaPagamentoNome: true,

      contaPagar: {
        select: {
          origem: true,
          categoria: {
            select: {
              id: true,
              nome: true,
              tipo: true,
              natureza: true,
            },
          },
        },
      },
    },

    orderBy: {
      dataPagamento: "asc",
    },
  });
}

async function buscarParcelasReceberPrevistas(
  dataInicio,
  dataFimExclusiva,
) {
  return prisma.parcelaReceber.findMany({
    where: {
      status: {
        in: STATUS_PARCELA_EM_ABERTO,
      },

      vencimento: {
        gte: dataInicio,
        lt: dataFimExclusiva,
      },

      contaReceber: {
        status: {
          not: "CANCELADA",
        },
      },
    },

    select: {
      valor: true,
      valorPago: true,
    },
  });
}

async function buscarParcelasPagarPrevistas(
  dataInicio,
  dataFimExclusiva,
) {
  return prisma.parcelaPagar.findMany({
    where: {
      status: {
        in: STATUS_PARCELA_EM_ABERTO,
      },

      vencimento: {
        gte: dataInicio,
        lt: dataFimExclusiva,
      },

      contaPagar: {
        status: {
          not: "CANCELADA",
        },
      },
    },

    select: {
      valor: true,
      valorPago: true,
    },
  });
}

export async function obterFluxoCaixa(
  request,
  response,
) {
  try {
    const {
      dataInicio,
      dataFim,
      dataFimExclusiva,
    } = obterPeriodo(
      request,
    );

    const [
      entradasRealizadas,
      saidasRealizadas,
      entradasPrevistas,
      saidasPrevistas,
    ] = await Promise.all([
      buscarPagamentosReceber(
        dataInicio,
        dataFimExclusiva,
      ),

      buscarPagamentosPagar(
        dataInicio,
        dataFimExclusiva,
      ),

      buscarParcelasReceberPrevistas(
        dataInicio,
        dataFimExclusiva,
      ),

      buscarParcelasPagarPrevistas(
        dataInicio,
        dataFimExclusiva,
      ),
    ]);

    return response.json({
      periodo: {
        dataInicio:
          dataParaTexto(
            dataInicio,
          ),

        dataFim:
          dataParaTexto(
            dataFim,
          ),
      },

      criterio: {
        areaSistema:
          request.areaAtiva || request.usuario?.areaAtiva || null,
        regime: "caixa",

      criterio: {
        areaSistema:
          request.areaAtiva || request.usuario?.areaAtiva || null,
        regime: "caixa",
        receitasDespesas:
          "Pagamentos não estornados com dataPagamento no período, de contas não canceladas (mesmo critério dos relatórios gerenciais e do dashboard).",
        previsto:
          "Saldo das parcelas PENDENTE/PARCIAL/ATRASADA com vencimento dentro do período.",
        percentuais:
          "Percentual sobre a receita realizada do período; null quando não há receita.",
        despesas:
          "Valor pago registrado (desconto/juros/multa informativos do pagamento não são somados).",
      },
        realizado:
          "Pagamentos não estornados com dataPagamento no período, de contas não canceladas.",
        previsto:
          "Saldo das parcelas PENDENTE/PARCIAL/ATRASADA com vencimento dentro do período.",
        despesas:
          "Valor pago registrado (desconto/juros/multa informativos do pagamento não são somados).",
      },

      ...calcularFluxoCaixa({
        entradasRealizadas,
        saidasRealizadas,
        entradasPrevistas,
        saidasPrevistas,
        dataInicio,
        dataFim,
      }),
    });
  } catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}

export async function obterDre(
  request,
  response,
) {
  try {
    const {
      dataInicio,
      dataFim,
      dataFimExclusiva,
    } = obterPeriodo(
      request,
    );

    const [
      receitasRealizadas,
      despesasRealizadas,
      receitasPrevistas,
      despesasPrevistas,
    ] = await Promise.all([
      buscarPagamentosReceber(
        dataInicio,
        dataFimExclusiva,
      ),

      buscarPagamentosPagar(
        dataInicio,
        dataFimExclusiva,
      ),

      buscarParcelasReceberPrevistas(
        dataInicio,
        dataFimExclusiva,
      ),

      buscarParcelasPagarPrevistas(
        dataInicio,
        dataFimExclusiva,
      ),
    ]);

    return response.json({
      periodo: {
        dataInicio:
          dataParaTexto(
            dataInicio,
          ),

        dataFim:
          dataParaTexto(
            dataFim,
          ),
      },

      regime: "caixa",

      ...calcularDre({
        receitasRealizadas,

        despesasRealizadas:
          despesasRealizadas.map(
            (
              pagamento,
            ) => ({
              valor:
                pagamento.valor,

              categoria:
                pagamento
                  .contaPagar
                  ?.categoria ||
                null,

              origem:
                pagamento
                  .contaPagar
                  ?.origem ||
                null,
            }),
          ),

        receitasPrevistas,
        despesasPrevistas,
      }),
    });
  } catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}
