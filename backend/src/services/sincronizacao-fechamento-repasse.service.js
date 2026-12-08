function criarErroIntegridade(
  mensagem,
  codigo,
) {
  const error =
    new Error(
      mensagem,
    );

  error.statusCode =
    409;

  error.codigo =
    codigo;

  return error;
}

function numero(
  valor,
) {
  return Number(
    valor ??
    0,
  );
}

/*
 * SINCRONIZACAO_PAGAMENTO_REPASSE_PROFISSIONAL
 *
 * Esta rotina deve ser executada dentro da mesma transaction
 * que registra ou estorna PagamentoPagar.
 *
 * ContaPagar PAGA:
 *   AGUARDANDO_PAGAMENTO -> LIQUIDADO
 *   EM_FECHAMENTO -> PAGO
 *
 * ContaPagar deixa de estar PAGA:
 *   LIQUIDADO -> AGUARDANDO_PAGAMENTO
 *   PAGO -> EM_FECHAMENTO
 *
 * Fechamentos COMPENSADOS nao possuem ContaPagar.
 */
export async function sincronizarFechamentoRepassePorContaPagar({
  cliente,
  contaPagarId,
}) {
  if (
    !cliente ||
    !contaPagarId
  ) {
    return {
      aplicavel:
        false,

      motivo:
        "PARAMETROS_AUSENTES",
    };
  }

  const fechamento =
    await cliente
      .fechamentoRepasseProfissional
      .findUnique({
        where: {
          contaPagarId,
        },

        select: {
          id:
            true,

          numero:
            true,

          profissionalId:
            true,

          profissionalNome:
            true,

          quantidadeProducoes:
            true,

          valorPagar:
            true,

          status:
            true,

          liquidadoEm:
            true,

          contaPagarId:
            true,
        },
      });

  /*
   * Conta financeira normal da clinica.
   */
  if (!fechamento) {
    return {
      aplicavel:
        false,

      motivo:
        "CONTA_SEM_FECHAMENTO_REPASSE",
    };
  }

  if (
    fechamento.status ===
    "CANCELADO"
  ) {
    throw criarErroIntegridade(
      "O fechamento de repasse vinculado a esta conta esta cancelado.",
      "FECHAMENTO_REPASSE_CANCELADO",
    );
  }

  if (
    numero(
      fechamento.valorPagar,
    ) <=
    0
  ) {
    throw criarErroIntegridade(
      "Um fechamento sem valor positivo nao deveria possuir ContaPagar.",
      "CONTA_REPASSE_INCONSISTENTE",
    );
  }

  const conta =
    await cliente
      .contaPagar
      .findUnique({
        where: {
          id:
            contaPagarId,
        },

        select: {
          id:
            true,

          status:
            true,

          origem:
            true,

          valorTotal:
            true,
        },
      });

  if (!conta) {
    throw criarErroIntegridade(
      "A ContaPagar vinculada ao fechamento nao foi encontrada.",
      "CONTA_REPASSE_NAO_ENCONTRADA",
    );
  }

  if (
    conta.origem !==
    "REPASSE_PROFISSIONAL"
  ) {
    throw criarErroIntegridade(
      "A ContaPagar vinculada ao fechamento possui origem invalida.",
      "ORIGEM_CONTA_REPASSE_INVALIDA",
    );
  }

  const producoes =
    await cliente
      .producaoProfissional
      .findMany({
        where: {
          fechamentoRepasseId:
            fechamento.id,
        },

        select: {
          id:
            true,

          statusRepasse:
            true,

          pagoEm:
            true,
        },
      });

  if (
    producoes.length !==
    fechamento.quantidadeProducoes
  ) {
    throw criarErroIntegridade(
      "A quantidade de producoes vinculadas ao fechamento esta inconsistente.",
      "QUANTIDADE_PRODUCOES_FECHAMENTO_INCONSISTENTE",
    );
  }

  const producoesInvalidas =
    producoes.filter(
      (
        producao,
      ) =>
        producao.statusRepasse !==
          "EM_FECHAMENTO" &&
        producao.statusRepasse !==
          "PAGO",
    );

  if (
    producoesInvalidas.length >
    0
  ) {
    throw criarErroIntegridade(
      "Existem producoes com status incompatível com fechamento positivo.",
      "STATUS_PRODUCAO_FECHAMENTO_INCONSISTENTE",
    );
  }

  /*
   * PAGAMENTO_TOTAL_REPASSE
   */
  if (
    conta.status ===
    "PAGA"
  ) {
    if (
      fechamento.status !==
        "AGUARDANDO_PAGAMENTO" &&
      fechamento.status !==
        "LIQUIDADO"
    ) {
      throw criarErroIntegridade(
        "O fechamento possui status incompatível com ContaPagar quitada.",
        "STATUS_FECHAMENTO_REPASSE_INCONSISTENTE",
      );
    }

    const ultimoPagamento =
      await cliente
        .pagamentoPagar
        .findFirst({
          where: {
            contaPagarId,

            estornado:
              false,
          },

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
            dataPagamento:
              true,
          },
        });

    const dataLiquidacao =
      ultimoPagamento
        ?.dataPagamento ??
      fechamento.liquidadoEm ??
      new Date();

    if (
      fechamento.status !==
        "LIQUIDADO" ||
      !fechamento.liquidadoEm
    ) {
      await cliente
        .fechamentoRepasseProfissional
        .update({
          where: {
            id:
              fechamento.id,
          },

          data: {
            status:
              "LIQUIDADO",

            liquidadoEm:
              dataLiquidacao,
          },
        });
    }

    const producoesPagas =
      await cliente
        .producaoProfissional
        .updateMany({
          where: {
            fechamentoRepasseId:
              fechamento.id,

            statusRepasse:
              "EM_FECHAMENTO",
          },

          data: {
            statusRepasse:
              "PAGO",

            pagoEm:
              dataLiquidacao,
          },
        });

    return {
      aplicavel:
        true,

      acao:
        "LIQUIDADO",

      fechamentoId:
        fechamento.id,

      fechamentoNumero:
        fechamento.numero,

      contaPagarId:
        conta.id,

      statusContaPagar:
        conta.status,

      statusFechamento:
        "LIQUIDADO",

      producoesAlteradas:
        producoesPagas.count,

      dataLiquidacao,
    };
  }

  /*
   * ESTORNO_OU_PAGAMENTO_PARCIAL_REPASSE
   */
  if (
    fechamento.status !==
      "AGUARDANDO_PAGAMENTO" &&
    fechamento.status !==
      "LIQUIDADO"
  ) {
    throw criarErroIntegridade(
      "O fechamento possui status incompatível com ContaPagar em aberto.",
      "STATUS_FECHAMENTO_REPASSE_INCONSISTENTE",
    );
  }

  if (
    fechamento.status ===
    "LIQUIDADO"
  ) {
    await cliente
      .fechamentoRepasseProfissional
      .update({
        where: {
          id:
            fechamento.id,
        },

        data: {
          status:
            "AGUARDANDO_PAGAMENTO",

          liquidadoEm:
            null,
        },
      });
  }

  const producoesReabertas =
    await cliente
      .producaoProfissional
      .updateMany({
        where: {
          fechamentoRepasseId:
            fechamento.id,

          statusRepasse:
            "PAGO",
        },

        data: {
          statusRepasse:
            "EM_FECHAMENTO",

          pagoEm:
            null,
        },
      });

  return {
    aplicavel:
      true,

    acao:
      "AGUARDANDO_PAGAMENTO",

    fechamentoId:
      fechamento.id,

    fechamentoNumero:
      fechamento.numero,

    contaPagarId:
      conta.id,

    statusContaPagar:
      conta.status,

    statusFechamento:
      "AGUARDANDO_PAGAMENTO",

    producoesAlteradas:
      producoesReabertas.count,

    dataLiquidacao:
      null,
  };
}