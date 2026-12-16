import prisma from "../lib/prisma.js";
import { avaliarDesfazimentoFechamentoRepasse } from "./fechamento-repasse-profissional.service.js";

/*
 * HISTORICO_FECHAMENTO_REPASSE_PROFISSIONAL
 *
 * Consulta somente leitura.
 *
 * Varredura 5: o fechamento é por profissional, período E área
 * (areaSistema). Legados sem área exibem a área derivada das
 * produções do snapshot/conta a pagar, sem misturar os totais.
 */

const STATUS_VALIDOS =
  new Set([
    "AGUARDANDO_PAGAMENTO",
    "LIQUIDADO",
    "CANCELADO",
  ]);

function criarErro(
  mensagem,
  statusCode = 400,
  codigo = null,
) {
  const erro =
    new Error(
      mensagem,
    );

  erro.statusCode =
    statusCode;

  if (codigo) {
    erro.codigo =
      codigo;
  }

  return erro;
}

function exigirPermissao(
  usuario,
) {
  if (
    usuario?.perfil !==
      "ADMIN" &&
    usuario?.perfil !==
      "FINANCEIRO"
  ) {
    throw criarErro(
      "Somente administradores e usuários financeiros podem consultar o histórico de fechamentos de repasse.",
      403,
      "SEM_PERMISSAO_HISTORICO_REPASSE",
    );
  }
}

function textoOpcional(
  valor,
) {
  const texto =
    String(
      valor ??
      "",
    ).trim();

  return texto ||
    null;
}

function numero(
  valor,
) {
  return Number(
    valor ??
    0,
  );
}

function inteiroPositivo(
  valor,
  padrao,
  maximo = null,
) {
  const convertido =
    Number.parseInt(
      String(
        valor ??
        "",
      ),
      10,
    );

  if (
    !Number.isFinite(
      convertido,
    ) ||
    convertido <=
      0
  ) {
    return padrao;
  }

  if (
    maximo &&
    convertido >
      maximo
  ) {
    return maximo;
  }

  return convertido;
}

function converterDataFiltro(
  valor,
  fimDoDia = false,
) {
  const texto =
    textoOpcional(
      valor,
    );

  if (!texto) {
    return null;
  }

  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(
      texto,
    )
  ) {
    throw criarErro(
      "A data do histórico deve usar o formato AAAA-MM-DD.",
      400,
      "DATA_HISTORICO_REPASSE_INVALIDA",
    );
  }

  const data =
    new Date(
      texto +
        (
          fimDoDia
            ? "T23:59:59.999Z"
            : "T00:00:00.000Z"
        ),
    );

  if (
    Number.isNaN(
      data.getTime(),
    )
  ) {
    throw criarErro(
      "Data inválida para o histórico de repasses.",
      400,
      "DATA_HISTORICO_REPASSE_INVALIDA",
    );
  }

  return data;
}

function serializarPagamento(
  pagamento,
) {
  return {
    id:
      pagamento.id,

    parcelaId:
      pagamento.parcelaId,

    dataPagamento:
      pagamento.dataPagamento,

    valor:
      numero(
        pagamento.valor,
      ),

    formaPagamento:
      pagamento.formaPagamento,

    numeroDocumento:
      pagamento.numeroDocumento,

    estornado:
      pagamento.estornado,

    dataEstorno:
      pagamento.dataEstorno,

    motivoEstorno:
      pagamento.motivoEstorno,
  };
}

function serializarParcela(
  parcela,
) {
  return {
    id:
      parcela.id,

    numero:
      parcela.numero,

    vencimento:
      parcela.vencimento,

    valor:
      numero(
        parcela.valor,
      ),

    valorPago:
      numero(
        parcela.valorPago,
      ),

    status:
      parcela.status,

    dataQuitacao:
      parcela.dataQuitacao,
  };
}

function serializarContaPagar(
  conta,
) {
  if (!conta) {
    return null;
  }

  const pagamentos =
    conta.pagamentos.map(
      serializarPagamento,
    );

  const valorPagoAtivo =
    pagamentos
      .filter(
        (
          pagamento,
        ) =>
          !pagamento.estornado,
      )
      .reduce(
        (
          total,
          pagamento,
        ) =>
          total +
          numero(
            pagamento.valor,
          ),
        0,
      );

  return {
    id:
      conta.id,

    areaSistema: conta.areaSistema ?? null,

    descricao:
      conta.descricao,

    status:
      conta.status,

    origem:
      conta.origem,

    valorTotal:
      numero(
        conta.valorTotal,
      ),

    valorPagoAtivo:
      Math.round(
        valorPagoAtivo *
          100,
      ) /
      100,

    numeroDocumento:
      conta.numeroDocumento,

    dataCompetencia:
      conta.dataCompetencia,

    dataEmissao:
      conta.dataEmissao,

    parcelas:
      conta.parcelas.map(
        serializarParcela,
      ),

    pagamentos,
  };
}

function serializarFechamento(
  fechamento,
) {
  return {
    id:
      fechamento.id,

    numero:
      fechamento.numero,

    areaSistema:
      fechamento.areaSistema ??
      (() => {
        const areas = [
          ...new Set(
            (Array.isArray(fechamento.itensSnapshot)
              ? fechamento.itensSnapshot
              : []
            )
              .map((item) => item.areaSistema)
              .filter(Boolean),
          ),
        ];
        return areas.length === 1
          ? areas[0]
          : fechamento.contaPagar?.areaSistema ?? null;
      })(),

    profissionalId:
      fechamento.profissionalId,

    profissionalNome:
      fechamento.profissionalNome,

    periodoInicio:
      fechamento.periodoInicio,

    periodoFim:
      fechamento.periodoFim,

    quantidadeProducoes:
      fechamento.quantidadeProducoes,

    valorRepasseBruto:
      numero(
        fechamento.valorRepasseBruto,
      ),

    valorCustosProfissionais:
      numero(
        fechamento.valorCustosProfissionais,
      ),

    valorLiquidoPeriodo:
      numero(
        fechamento.valorLiquidoPeriodo,
      ),

    saldoAnterior:
      numero(
        fechamento.saldoAnterior,
      ),

    saldoFechamento:
      numero(
        fechamento.saldoFechamento,
      ),

    valorPagar:
      numero(
        fechamento.valorPagar,
      ),

    saldoTransportado:
      numero(
        fechamento.saldoTransportado,
      ),

    status:
      fechamento.status,

    // Desfazer (varredura 16): a tela só oferece a ação quando o
    // backend aceita; bloqueado nomeia o motivo (já pago etc.).
    ...(() => {
      const avaliacao = avaliarDesfazimentoFechamentoRepasse(fechamento);
      return {
        podeDesfazer: avaliacao.podeDesfazer,
        motivoBloqueioDesfazimento: avaliacao.motivoBloqueio,
      };
    })(),

    fechadoEm:
      fechamento.fechadoEm,

    liquidadoEm:
      fechamento.liquidadoEm,

    canceladoEm:
      fechamento.canceladoEm,

    fechadoPorId:
      fechamento.fechadoPorId,

    fechadoPorNome:
      fechamento.fechadoPorNome,

    canceladoPorId:
      fechamento.canceladoPorId,

    canceladoPorNome:
      fechamento.canceladoPorNome,

    motivoCancelamento:
      fechamento.motivoCancelamento,

    observacoes:
      fechamento.observacoes,

    contaPagarId:
      fechamento.contaPagarId,

    contaPagar:
      serializarContaPagar(
        fechamento.contaPagar,
      ),

    // Itens que compuseram o fechamento (snapshot da criacao),
    // para rastrear evolucao -> conta recebida -> repasse.
    itens:
      Array.isArray(fechamento.itensSnapshot)
        ? fechamento.itensSnapshot
        : [],

    createdAt:
      fechamento.createdAt,

    updatedAt:
      fechamento.updatedAt,
  };
}

function criarResumoStatus() {
  return {
    AGUARDANDO_PAGAMENTO: {
      quantidade:
        0,

      valorPagar:
        0,
    },

    LIQUIDADO: {
      quantidade:
        0,

      valorPagar:
        0,
    },

    CANCELADO: {
      quantidade:
        0,

      valorPagar:
        0,
    },
  };
}

export async function listarFechamentosRepasseProfissional({
  usuario,
  filtros = {},
}) {
  exigirPermissao(
    usuario,
  );

  const pagina =
    inteiroPositivo(
      filtros.pagina,
      1,
    );

  const limite =
    inteiroPositivo(
      filtros.limite,
      20,
      100,
    );

  const profissionalId =
    textoOpcional(
      filtros.profissionalId,
    );

  const status =
    textoOpcional(
      filtros.status,
    );

  if (
    status &&
    !STATUS_VALIDOS.has(
      status,
    )
  ) {
    throw criarErro(
      "Status de fechamento de repasse inválido.",
      400,
      "STATUS_FECHAMENTO_REPASSE_INVALIDO",
    );
  }

  const dataInicio =
    converterDataFiltro(
      filtros.dataInicio,
      false,
    );

  const dataFim =
    converterDataFiltro(
      filtros.dataFim,
      true,
    );

  if (
    dataInicio &&
    dataFim &&
    dataInicio >
      dataFim
  ) {
    throw criarErro(
      "A data inicial não pode ser posterior à data final.",
      400,
      "PERIODO_HISTORICO_REPASSE_INVALIDO",
    );
  }

  const areaSistema =
    textoOpcional(filtros.areaSistema)?.toUpperCase() || null;

  if (
    areaSistema &&
    areaSistema !== "HARMONIZACAO" &&
    areaSistema !== "ODONTOLOGIA"
  ) {
    throw criarErro(
      "Área de fechamento de repasse inválida.",
      400,
      "AREA_FECHAMENTO_REPASSE_INVALIDA",
    );
  }

  const where =
    {};

  if (areaSistema) {
    // Só fechamentos da área ativa; legado sem área aparece apenas
    // sem filtro de área (backfill da migration o aloca).
    where.areaSistema = areaSistema;
  }

  if (
    profissionalId
  ) {
    where.profissionalId =
      profissionalId;
  }

  if (
    status
  ) {
    where.status =
      status;
  }

  if (
    dataInicio ||
    dataFim
  ) {
    where.fechadoEm =
      {};

    if (
      dataInicio
    ) {
      where.fechadoEm.gte =
        dataInicio;
    }

    if (
      dataFim
    ) {
      where.fechadoEm.lte =
        dataFim;
    }
  }

  const [
    total,
    totais,
    totaisPorStatus,
    fechamentos,
  ] =
    await Promise.all([
      prisma
        .fechamentoRepasseProfissional
        .count({
          where,
        }),

      prisma
        .fechamentoRepasseProfissional
        .aggregate({
          // Resumo de valores nunca soma fechamento desfeito
          // (CANCELADO) como a pagar; só entra quando o filtro é
          // explicitamente o histórico de cancelados.
          where: status
            ? where
            : { ...where, status: { not: "CANCELADO" } },

          _sum: {
            valorRepasseBruto:
              true,

            valorCustosProfissionais:
              true,

            valorLiquidoPeriodo:
              true,

            valorPagar:
              true,
          },
        }),

      prisma
        .fechamentoRepasseProfissional
        .groupBy({
          by: [
            "status",
          ],

          where,

          _count: {
            _all:
              true,
          },

          _sum: {
            valorPagar:
              true,
          },
        }),

      prisma
        .fechamentoRepasseProfissional
        .findMany({
          where,

          orderBy: [
            {
              fechadoEm:
                "desc",
            },
            {
              numero:
                "desc",
            },
            {
              id:
                "desc",
            },
          ],

          skip:
            (
              pagina -
              1
            ) *
            limite,

          take:
            limite,

          include: {
            contaPagar: {
              select: {
                id:
                  true,

                areaSistema: true,

                descricao:
                  true,

                status:
                  true,

                origem:
                  true,

                valorTotal:
                  true,

                numeroDocumento:
                  true,

                dataCompetencia:
                  true,

                dataEmissao:
                  true,

                parcelas: {
                  orderBy: {
                    numero:
                      "asc",
                  },

                  select: {
                    id:
                      true,

                    numero:
                      true,

                    vencimento:
                      true,

                    valor:
                      true,

                    valorPago:
                      true,

                    status:
                      true,

                    dataQuitacao:
                      true,
                  },
                },

                pagamentos: {
                  orderBy: [
                    {
                      dataPagamento:
                        "desc",
                    },
                    {
                      createdAt:
                        "desc",
                    },
                  ],

                  select: {
                    id:
                      true,

                    parcelaId:
                      true,

                    dataPagamento:
                      true,

                    valor:
                      true,

                    formaPagamento:
                      true,

                    numeroDocumento:
                      true,

                    estornado:
                      true,

                    dataEstorno:
                      true,

                    motivoEstorno:
                      true,
                  },
                },
              },
            },
          },
        }),
    ]);

  const porStatus =
    criarResumoStatus();

  for (
    const item of
    totaisPorStatus
  ) {
    if (
      !porStatus[
        item.status
      ]
    ) {
      continue;
    }

    porStatus[
      item.status
    ] = {
      quantidade:
        item
          ._count
          ._all,

      valorPagar:
        numero(
          item
            ._sum
            .valorPagar,
        ),
    };
  }

  const totalPaginas =
    Math.max(
      1,
      Math.ceil(
        total /
        limite,
      ),
    );

  return {
    filtrosAplicados: {
      areaSistema,

      profissionalId,

      status,

      dataInicio:
        dataInicio
          ? dataInicio
              .toISOString()
          : null,

      dataFim:
        dataFim
          ? dataFim
              .toISOString()
          : null,
    },

    resumo: {
      quantidade:
        total,

      valorRepasseBruto:
        numero(
          totais
            ._sum
            .valorRepasseBruto,
        ),

      valorCustosProfissionais:
        numero(
          totais
            ._sum
            .valorCustosProfissionais,
        ),

      valorLiquidoPeriodo:
        numero(
          totais
            ._sum
            .valorLiquidoPeriodo,
        ),

      valorPagar:
        numero(
          totais
            ._sum
            .valorPagar,
        ),

      porStatus,
    },

    paginacao: {
      pagina,

      limite,

      total,

      totalPaginas,
    },

    fechamentos:
      fechamentos.map(
        serializarFechamento,
      ),
  };
}