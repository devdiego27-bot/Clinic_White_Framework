import prisma from "../lib/prisma-multiarea.js";

import {
  obterAreaAtivaContexto,
} from "../lib/contexto-area-requisicao.js";

const STATUS_PRODUCAO = [
  "PREVISTO",
  "LIBERADO",
  "EM_FECHAMENTO",
  "COMPENSADO",
  "PAGO",
  "CANCELADO",
  "CORTESIA",
];

function decimalParaCentavos(valor) {
  const numero = Number(valor ?? 0);

  if (!Number.isFinite(numero)) {
    return 0;
  }

  return Math.round(numero * 100);
}

function centavosParaNumero(valor) {
  return Number((valor / 100).toFixed(2));
}

function novoAcumulador() {
  return {
    quantidade: 0,
    valorCobradoCentavos: 0,
    valorBaseRepasseCentavos: 0,
    valorRepasseCentavos: 0,
    valorCustosProfissionaisCentavos: 0,
    valorRepasseLiquidoCentavos: 0,
  };
}

function acumular(destino, producao) {
  destino.quantidade += 1;

  destino.valorCobradoCentavos +=
    decimalParaCentavos(
      producao.valorCobrado,
    );

  destino.valorBaseRepasseCentavos +=
    decimalParaCentavos(
      producao.valorBaseRepasse,
    );

  destino.valorRepasseCentavos +=
    decimalParaCentavos(
      producao.valorRepasse,
    );

  destino.valorCustosProfissionaisCentavos +=
    decimalParaCentavos(
      producao.valorCustosProfissionais,
    );

  destino.valorRepasseLiquidoCentavos +=
    decimalParaCentavos(
      producao.valorRepasseLiquido,
    );
}

function serializarAcumulador(acumulador) {
  return {
    quantidade:
      acumulador.quantidade,

    valorCobrado:
      centavosParaNumero(
        acumulador.valorCobradoCentavos,
      ),

    valorBaseRepasse:
      centavosParaNumero(
        acumulador.valorBaseRepasseCentavos,
      ),

    valorRepasse:
      centavosParaNumero(
        acumulador.valorRepasseCentavos,
      ),

    valorCustosProfissionais:
      centavosParaNumero(
        acumulador.valorCustosProfissionaisCentavos,
      ),

    valorRepasseLiquido:
      centavosParaNumero(
        acumulador.valorRepasseLiquidoCentavos,
      ),
  };
}

// Totais do relatório (varreduras 13/18): dinheiro soma só
// produções com cobrança/repasse; canceladas e cortesias ficam
// separadas (porStatus.CANCELADO/CORTESIA e resumo). A quantidade
// conta as concluídas válidas, incluindo cortesia. Mesma regra da
// tela de Produção/Repasse.
export function agregarProducoesRelatorio(producoes = []) {
  const total = novoAcumulador();
  const porStatus = Object.fromEntries(
    STATUS_PRODUCAO.map((status) => [status, novoAcumulador()]),
  );
  const porProfissional = new Map();
  const porProcedimento = new Map();
  for (const producao of producoes) {
    if (porStatus[producao.statusRepasse]) {
      acumular(porStatus[producao.statusRepasse], producao);
    }
    let profissional = porProfissional.get(producao.profissionalId);
    if (!profissional) {
      profissional = {
        profissionalId: producao.profissionalId,
        profissionalNome: producao.profissionalNome,
        ...novoAcumulador(),
        cancelados: novoAcumulador(),
        cortesias: novoAcumulador(),
        status: Object.fromEntries(STATUS_PRODUCAO.map((status) => [status, 0])),
      };
      porProfissional.set(producao.profissionalId, profissional);
    }
    if (Object.prototype.hasOwnProperty.call(profissional.status, producao.statusRepasse)) {
      profissional.status[producao.statusRepasse] += 1;
    }
    const chaveProcedimento = producao.procedimentoId || producao.procedimentoNome || "SEM_PROCEDIMENTO";
    let procedimentoItem = porProcedimento.get(chaveProcedimento);
    if (!procedimentoItem) {
      procedimentoItem = {
        procedimentoId: producao.procedimentoId,
        procedimentoNome: producao.procedimentoNome || "Procedimento nao informado",
        ...novoAcumulador(),
        cancelados: novoAcumulador(),
        cortesias: novoAcumulador(),
      };
      porProcedimento.set(chaveProcedimento, procedimentoItem);
    }
    if (producao.statusRepasse === "CANCELADO") {
      acumular(profissional.cancelados, producao);
      acumular(procedimentoItem.cancelados, producao);
    } else if (producao.statusRepasse === "CORTESIA") {
      // Concluída: conta na quantidade, fora do dinheiro.
      total.quantidade += 1;
      profissional.quantidade += 1;
      procedimentoItem.quantidade += 1;
      acumular(profissional.cortesias, producao);
      acumular(procedimentoItem.cortesias, producao);
    } else {
      acumular(total, producao);
      acumular(profissional, producao);
      acumular(procedimentoItem, producao);
    }
  }
  return { total, porStatus, porProfissional, porProcedimento };
}

function serializarProducao(producao) {
  return {
    id:
      producao.id,

    areaSistema:
      producao.areaSistema,

    pacienteId:
      producao.pacienteId,

    pacienteNome:
      producao.pacienteNome,

    profissionalId:
      producao.profissionalId,

    profissionalNome:
      producao.profissionalNome,

    procedimentoId:
      producao.procedimentoId,

    procedimentoNome:
      producao.procedimentoNome,

    origem:
      producao.origem,

    valorTabela:
      Number(
        producao.valorTabela,
      ),

    valorCobrado:
      Number(
        producao.valorCobrado,
      ),

    valorBaseRepasse:
      Number(
        producao.valorBaseRepasse,
      ),

    valorRepasse:
      Number(
        producao.valorRepasse,
      ),

    valorCustosProfissionais:
      Number(
        producao.valorCustosProfissionais,
      ),

    valorRepasseLiquido:
      Number(
        producao.valorRepasseLiquido,
      ),

    statusRepasse:
      producao.statusRepasse,

    cortesia:
      producao.statusRepasse === "CORTESIA",

    produzidoEm:
      producao.produzidoEm,

    liberadoEm:
      producao.liberadoEm,

    pagoEm:
      producao.pagoEm,

    fechamentoRepasseId:
      producao.fechamentoRepasseId,
  };
}

function serializarFechamento(fechamento) {
  const areas =
    Array.from(
      new Set(
        fechamento.producoes.map(
          (item) =>
            item.areaSistema,
        ),
      ),
    );

  return {
    id:
      fechamento.id,

    numero:
      fechamento.numero,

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
      Number(
        fechamento.valorRepasseBruto,
      ),

    valorCustosProfissionais:
      Number(
        fechamento.valorCustosProfissionais,
      ),

    valorLiquidoPeriodo:
      Number(
        fechamento.valorLiquidoPeriodo,
      ),

    saldoAnterior:
      Number(
        fechamento.saldoAnterior,
      ),

    saldoFechamento:
      Number(
        fechamento.saldoFechamento,
      ),

    valorPagar:
      Number(
        fechamento.valorPagar,
      ),

    saldoTransportado:
      Number(
        fechamento.saldoTransportado,
      ),

    status:
      fechamento.status,

    contaPagarId:
      fechamento.contaPagarId,

    fechadoEm:
      fechamento.fechadoEm,

    liquidadoEm:
      fechamento.liquidadoEm,

    canceladoEm:
      fechamento.canceladoEm,

    areasProducoes:
      areas,

    areaSistema:
      fechamento.areaSistema ??
      (areas.length === 1 ? areas[0] : null),

    escopoFinanceiro:
      "PROFISSIONAL_POR_AREA",
  };
}

function ordenarMapaPorValor(mapa) {
  return Array.from(
    mapa.values(),
  ).sort(
    (a, b) =>
      b.valorCobradoCentavos -
      a.valorCobradoCentavos,
  );
}

export async function obterRelatorioProducaoRepasses({
  dataInicio,
  dataFim,
  pacienteId = null,
  profissionalId = null,
  procedimento = null,
  limite = 100,
}) {
  const areaSistema =
    obterAreaAtivaContexto();

  if (
    areaSistema !== "ODONTOLOGIA" &&
    areaSistema !== "HARMONIZACAO"
  ) {
    const erro =
      new Error(
        "Nao foi possivel identificar o ambiente ativo para o relatorio de producao e repasses.",
      );

    erro.statusCode = 400;

    throw erro;
  }

  const whereProducao = {
    areaSistema,

    produzidoEm: {
      gte:
        dataInicio,

      lte:
        dataFim,
    },
  };

  if (pacienteId) {
    whereProducao.pacienteId =
      pacienteId;
  }

  if (profissionalId) {
    whereProducao.profissionalId =
      profissionalId;
  }

  if (procedimento) {
    whereProducao.procedimentoNome = {
      contains:
        procedimento,

      mode:
        "insensitive",
    };
  }

  const whereFechamento = {
    periodoInicio: {
      lte:
        dataFim,
    },

    periodoFim: {
      gte:
        dataInicio,
    },

    // Fechamento da área ativa (legado sem área só entra se tiver
    // produção da área, para não sumir do relatório).
    OR: [
      { areaSistema },
      {
        areaSistema: null,
        producoes: { some: { areaSistema } },
      },
    ],
  };

  if (profissionalId) {
    whereFechamento.profissionalId =
      profissionalId;
  }

  const [
    producoes,
    fechamentos,
    totalFechamentos,
  ] =
    await Promise.all([
      prisma.producaoProfissional.findMany({
        where:
          whereProducao,

        orderBy: [
          {
            produzidoEm:
              "desc",
          },

          {
            createdAt:
              "desc",
          },
        ],
      }),

      prisma.fechamentoRepasseProfissional.findMany({
        where:
          whereFechamento,

        orderBy: {
          fechadoEm:
            "desc",
        },

        take:
          Math.min(
            Math.max(
              Number(limite) || 100,
              1,
            ),
            200,
          ),

        include: {
          producoes: {
            select: {
              areaSistema:
                true,
            },
          },
        },
      }),

      prisma.fechamentoRepasseProfissional.count({
        where:
          whereFechamento,
      }),
    ]);

  const {
    total,
    porStatus,
    porProfissional,
    porProcedimento,
  } = agregarProducoesRelatorio(producoes);

  const statusSerializados =
    Object.fromEntries(
      STATUS_PRODUCAO.map(
        (status) => [
          status,
          serializarAcumulador(
            porStatus[
              status
            ],
          ),
        ],
      ),
    );

  const profissionais =
    ordenarMapaPorValor(
      porProfissional,
    ).map(
      (item) => ({
        profissionalId:
          item.profissionalId,

        profissionalNome:
          item.profissionalNome,

        ...serializarAcumulador(
          item,
        ),

        cancelados: serializarAcumulador(item.cancelados),

        cortesias: serializarAcumulador(item.cortesias),

        status:
          item.status,
      }),
    );

  const procedimentos =
    ordenarMapaPorValor(
      porProcedimento,
    ).map(
      (item) => ({
        procedimentoId:
          item.procedimentoId,

        procedimentoNome:
          item.procedimentoNome,

        ...serializarAcumulador(
          item,
        ),

        cancelados: serializarAcumulador(item.cancelados),

        cortesias: serializarAcumulador(item.cortesias),
      }),
    );

  const totalSerializado =
    serializarAcumulador(
      total,
    );

  const valorPago =
    statusSerializados.PAGO
      .valorRepasseLiquido;

  const valorPendente =
    Number(
      (
        statusSerializados.PREVISTO
          .valorRepasseLiquido +
        statusSerializados.LIBERADO
          .valorRepasseLiquido +
        statusSerializados.EM_FECHAMENTO
          .valorRepasseLiquido
      ).toFixed(
        2,
      ),
    );

  const saldoClinicaAposRepasseLiquido =
    Number(
      (
        totalSerializado.valorCobrado -
        totalSerializado.valorRepasseLiquido
      ).toFixed(
        2,
      ),
    );

  return {
    areaSistema,

    resumo: {
      ...totalSerializado,

      quantidadeRegistros: producoes.length,

      cancelados: statusSerializados.CANCELADO,

      cortesias: statusSerializados.CORTESIA,

      definicaoTotais:
        "Totais de dinheiro excluem produções canceladas e cortesias (valor zero, sem repasse); canceladas e cortesias aparecem separadas, e a quantidade inclui as cortesias concluídas.",

      valorPago,

      valorPendente,

      valorCompensado:
        statusSerializados.COMPENSADO
          .valorRepasseLiquido,

      saldoClinicaAposRepasseLiquido,
    },

    porStatus:
      statusSerializados,

    porProfissional:
      profissionais.slice(
        0,
        limite,
      ),

    porProcedimento:
      procedimentos.slice(
        0,
        limite,
      ),

    producoes:
      producoes
        .slice(
          0,
          limite,
        )
        .map(
          serializarProducao,
        ),

    fechamentos: {
      total:
        totalFechamentos,

      itens:
        fechamentos.map(
          serializarFechamento,
        ),

      escopo:
        "GLOBAL_PROFISSIONAL",

      observacao:
        "Os fechamentos de repasse sao globais por profissional e periodo. Saldo anterior, saldo transportado e valor a pagar nao sao rateados artificialmente entre Odontologia e Harmonizacao.",
    },

    filtrosAplicados: {
      areaSistema,

      periodo: {
        dataInicio,
        dataFim,
      },

      pacienteId,
      profissionalId,
      procedimento,
    },
  };
}
