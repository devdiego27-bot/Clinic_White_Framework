import { arredondarCentavos } from "../utils/dinheiro.js";

const AREA_ODONTOLOGIA =
  "ODONTOLOGIA";

const ORIGEM_ODONTOLOGIA =
  "ODONTOLOGIA_PLANO_ITEM";

function criarErroIntegracao(
  mensagem,
  status = 422,
  codigo =
    "ERRO_INTEGRACAO_PRODUCAO_RECEBIMENTO",
) {
  const erro =
    new Error(
      mensagem,
    );

  erro.status =
    status;

  erro.statusCode =
    status;

  erro.codigo =
    codigo;

  return erro;
}

function arredondarMoeda(valor) {
  return arredondarCentavos(valor ?? 0);
}

function descricaoContaPlano(
  plano,
) {
  const titulo =
    String(
      plano.titulo ||
      "",
    ).trim();

  if (titulo) {
    return titulo;
  }

  return "Plano de tratamento odontologico";
}

export async function garantirContaReceberPlanoOdontologico({
  cliente,
  pacienteId,
  planoId,
  dataCompetencia = null,
}) {
  if (!cliente) {
    throw criarErroIntegracao(
      "Cliente de banco nao informado.",
      500,
      "CLIENTE_PRISMA_NAO_INFORMADO",
    );
  }

  const plano =
    await cliente
      .planoTratamentoOdontologico
      .findFirst({
        where: {
          id:
            planoId,

          areaSistema:
            AREA_ODONTOLOGIA,

          prontuario: {
            pacienteId,

            areaSistema:
              AREA_ODONTOLOGIA,
          },
        },

        select: {
          id:
            true,

          titulo:
            true,

          valorTotal:
            true,

          concluidoEm:
            true,

          prontuario: {
            select: {
              pacienteId:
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

          itens: {
            where: {
              areaSistema:
                AREA_ODONTOLOGIA,

              status: {
                not:
                  "CANCELADO",
              },
            },

            select: {
              id:
                true,

              procedimentoId: true,

              procedimentoNome: true,

              status:
                true,

              valorTotal:
                true,

              statusFechamentoFinanceiro:
                true,

              contaReceber: {
                select: {
                  id:
                    true,
                },
              },
            },
          },
        },
      });

  if (!plano) {
    throw criarErroIntegracao(
      "Plano odontologico nao encontrado para criar a conta a receber.",
      404,
      "PLANO_FINANCEIRO_NAO_ENCONTRADO",
    );
  }

  if (
    plano.itens.length ===
    0
  ) {
    throw criarErroIntegracao(
      "O plano nao possui itens validos para cobranca.",
      409,
      "PLANO_SEM_ITENS_PARA_COBRANCA",
    );
  }

  const itemIds =
    plano.itens.map(
      (
        item,
      ) =>
        item.id,
    );

  const producoes =
    await cliente
      .producaoProfissional
      .findMany({
        where: {
          areaSistema:
            AREA_ODONTOLOGIA,

          pacienteId,

          origem:
            ORIGEM_ODONTOLOGIA,

          origemRegistroId: {
            in:
              itemIds,
          },
        },

        select: {
          id:
            true,

          origemRegistroId:
            true,

          contaReceberId:
            true,

          valorCobrado:
            true,
        },

        orderBy: {
          createdAt:
            "asc",
        },
      });

  if (
    producoes.length !==
    itemIds.length
  ) {
    throw criarErroIntegracao(
      "Nem todos os itens concluidos possuem producao profissional registrada.",
      409,
      "PRODUCOES_DO_PLANO_INCOMPLETAS",
    );
  }

  const itemIdsComProducao =
    new Set(
      producoes.map(
        (
          producao,
        ) =>
          producao
            .origemRegistroId,
      ),
    );

  const itemSemProducao =
    itemIds.find(
      (
        itemId,
      ) =>
        !itemIdsComProducao.has(
          itemId,
        ),
    );

  if (itemSemProducao) {
    throw criarErroIntegracao(
      "Existe item concluido sem producao vinculavel.",
      409,
      "ITEM_SEM_PRODUCAO",
    );
  }

  /* FLUXO_FINANCEIRO_INDIVIDUAL_PRIORITARIO */
  const itensComFluxoFinanceiroIndividual =
    plano.itens.filter(
      (item) =>
        item.statusFechamentoFinanceiro ===
          "FECHADO" ||
        Boolean(
          item.contaReceber,
        ),
    );

  if (
    itensComFluxoFinanceiroIndividual.length >
    0
  ) {
    for (
      const item
      of plano.itens
    ) {
      const contaReceberId =
        item.contaReceber
          ?.id ??
        null;

      if (
        !contaReceberId
      ) {
        continue;
      }

      await cliente
        .producaoProfissional
        .updateMany({
          where: {
            areaSistema:
              AREA_ODONTOLOGIA,

            pacienteId,

            origem:
              ORIGEM_ODONTOLOGIA,

            origemRegistroId:
              item.id,

            contaReceberId:
              null,
          },

          data: {
            contaReceberId,
          },
        });
    }

    const producoesAtualizadas =
      await cliente
        .producaoProfissional
        .findMany({
          where: {
            id: {
              in:
                producoes.map(
                  (producao) =>
                    producao.id,
                ),
            },
          },

          select: {
            id:
              true,

            origemRegistroId:
              true,

            contaReceberId:
              true,

            valorCobrado:
              true,
          },
        });

    return {
      criada:
        false,

      conta:
        null,

      producoes:
        producoesAtualizadas,

      motivo:
        "FLUXO_FINANCEIRO_INDIVIDUAL",
    };
  }
  const contasJaVinculadas =
    [
      ...new Set(
        producoes
          .map(
            (
              producao,
            ) =>
              producao
                .contaReceberId,
          )
          .filter(
            Boolean,
          ),
      ),
    ];

  if (
    contasJaVinculadas.length >
    1
  ) {
    throw criarErroIntegracao(
      "As producoes do plano estao vinculadas a contas diferentes.",
      409,
      "PRODUCOES_VINCULADAS_A_CONTAS_DIFERENTES",
    );
  }

  if (
    contasJaVinculadas.length ===
    1
  ) {
    const contaReceberId =
      contasJaVinculadas[0];

    const algumaSemConta =
      producoes.some(
        (
          producao,
        ) =>
          !producao
            .contaReceberId,
      );

    if (algumaSemConta) {
      throw criarErroIntegracao(
        "Parte das producoes ja possui conta e parte ainda nao possui.",
        409,
        "VINCULO_FINANCEIRO_PARCIAL",
      );
    }

    const contaExistente =
      await cliente
        .contaReceber
        .findUnique({
          where: {
            id:
              contaReceberId,
          },

          include: {
            parcelas: {
              orderBy: {
                numero:
                  "asc",
              },
            },
          },
        });

    if (!contaExistente) {
      throw criarErroIntegracao(
        "A conta vinculada as producoes nao foi encontrada.",
        409,
        "CONTA_VINCULADA_NAO_ENCONTRADA",
      );
    }

    return {
      criada:
        false,

      conta:
        contaExistente,

      producoes,
    };
  }

  // Idempotência/vínculo explícito: se já existe conta do plano
  // (aprovação unificada ou conclusão anterior), reutiliza e vincula
  // as produções a ela em vez de criar a segunda cobrança.
  const contaDoPlano = await cliente.contaReceber.findFirst({
    where: {
      planoTratamentoOdontologicoId: plano.id,
      status: { not: "CANCELADA" },
    },
    include: { parcelas: { orderBy: { numero: "asc" } } },
  }).catch(() => null);
  if (contaDoPlano) {
    await cliente.producaoProfissional.updateMany({
      where: {
        id: { in: producoes.map((producao) => producao.id) },
        contaReceberId: null,
      },
      data: { contaReceberId: contaDoPlano.id },
    });
    return { criada: false, conta: contaDoPlano, producoes, motivo: "CONTA_DO_PLANO_EXISTENTE" };
  }

  const totalPlano =
    arredondarMoeda(
      plano.valorTotal,
    );

  const totalProducoes =
    arredondarMoeda(
      producoes.reduce(
        (
          total,
          producao,
        ) =>
          total +
          Number(
            producao
              .valorCobrado,
          ),
        0,
      ),
    );

  const valorTotal =
    totalPlano >
    0
      ? totalPlano
      : totalProducoes;

  if (
    valorTotal <=
    0
  ) {
    // Varredura 15: plano cortesia (total zero) conclui SEM
    // conta a receber — nunca conta de R$ 0,00 nem erro que
    // trava a conclusão clínica.
    return {
      criada: false,
      conta: null,
      producoes,
      motivo: "CORTESIA_SEM_CONTA",
      cortesia: true,
    };
  }

  // Orçamento aprovado (multi-item) já gerou a conta destes
  // procedimentos: concluir o plano reutiliza/vincula, não duplica.
  if (cliente.orcamento?.findMany) {
    const procedimentoIdsPlano = new Set(
      plano.itens.map((item) => item.procedimentoId).filter(Boolean),
    );
    const orcamentos = await cliente.orcamento.findMany({
      where: {
        pacienteId,
        areaSistema: AREA_ODONTOLOGIA,
        status: { in: ["APROVADO", "CONCLUIDO"] },
      },
      include: { itens: true, contaReceber: { include: { parcelas: { orderBy: { numero: "asc" } } } } },
    }).catch(() => []);
    const candidatos = (orcamentos || []).filter((orcamento) =>
      orcamento.contaReceber &&
      orcamento.contaReceber.status !== "CANCELADA" &&
      (orcamento.itens || []).some((item) =>
        procedimentoIdsPlano.has(item.procedimentoId)));
    if (candidatos.length === 1 &&
        Math.round(Number(candidatos[0].contaReceber.valorTotal) * 100) === Math.round(valorTotal * 100)) {
      const contaOrcamento = candidatos[0].contaReceber;
      await cliente.producaoProfissional.updateMany({
        where: { id: { in: producoes.map((producao) => producao.id) }, contaReceberId: null },
        data: { contaReceberId: contaOrcamento.id },
      });
      return { criada: false, conta: contaOrcamento, producoes, motivo: "CONTA_DO_ORCAMENTO_EXISTENTE" };
    }
    if (candidatos.length > 0) {
      const erro = criarErroIntegracao(
        "Já existe conta de orçamento aprovado para procedimentos deste plano e concluir geraria cobrança duplicada. Confira a conta existente no financeiro do paciente.",
        409,
        "COBRANCA_POSSIVEL_DUPLICADA",
      );
      erro.contasExistentes = candidatos.map((orcamento) => ({
        id: orcamento.contaReceber.id,
        descricao: orcamento.contaReceber.descricao,
        valorTotal: Number(orcamento.contaReceber.valorTotal),
        status: orcamento.contaReceber.status,
        origem: "ORCAMENTO",
      }));
      throw erro;
    }
  }

  const competencia =
    dataCompetencia ||
    plano.concluidoEm ||
    new Date();

  const conta =
    await cliente
      .contaReceber
      .create({
        data: {
          areaSistema:
            AREA_ODONTOLOGIA,

          pacienteId:
            plano
              .prontuario
              .pacienteId,

          planoTratamentoOdontologicoId: plano.id,

          descricao:
            descricaoContaPlano(
              plano,
            ),

          dataCompetencia:
            competencia,

          valorTotal,

          numeroParcelas:
            1,

          status:
            "PENDENTE",

          observacoes:
            "Conta criada automaticamente pela conclusão do plano odontológico.",

          parcelas: {
            create: {
              numero:
                1,

              vencimento:
                competencia,

              valor:
                valorTotal,

              valorPago:
                0,

              status:
                "PENDENTE",

              dataQuitacao:
                null,

              observacoes:
                "Parcela criada automaticamente na conclusao do plano.",
            },
          },
        },

        include: {
          parcelas: {
            orderBy: {
              numero:
                "asc",
            },
          },
        },
      });

  const resultadoVinculo =
    await cliente
      .producaoProfissional
      .updateMany({
        where: {
          id: {
            in:
              producoes.map(
                (
                  producao,
                ) =>
                  producao.id,
              ),
          },

          contaReceberId:
            null,
        },

        data: {
          contaReceberId:
            conta.id,
        },
      });

  if (
    resultadoVinculo.count !==
    producoes.length
  ) {
    throw criarErroIntegracao(
      "Nao foi possivel vincular todas as producoes a conta criada.",
      409,
      "VINCULO_PRODUCOES_CONTA_INCOMPLETO",
    );
  }

  const producoesVinculadas =
    await cliente
      .producaoProfissional
      .findMany({
        where: {
          id: {
            in:
              producoes.map(
                (
                  producao,
                ) =>
                  producao.id,
              ),
          },
        },

        select: {
          id:
            true,

          origemRegistroId:
            true,

          contaReceberId:
            true,

          valorCobrado:
            true,

          valorRepasse:
            true,

          statusRepasse:
            true,
        },
      });

  if (
    producoesVinculadas.some(
      (
        producao,
      ) =>
        producao
          .contaReceberId !==
        conta.id,
    )
  ) {
    throw criarErroIntegracao(
      "A verificacao final do vinculo financeiro falhou.",
      500,
      "VERIFICACAO_VINCULO_FINANCEIRO_FALHOU",
    );
  }

  return {
    criada:
      true,

    conta,

    producoes:
      producoesVinculadas,
  };
}
