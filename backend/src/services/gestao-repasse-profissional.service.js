import prisma from "../lib/prisma.js";
import {
  dadosRepasseProducaoPrevista,
} from "./repasse-procedimento.js";

const PERFIS_GESTAO_REPASSE =
  new Set([
    "ADMIN",
    "FINANCEIRO",
  ]);

function criarErro(
  mensagem,
  statusCode = 400,
  codigo = null,
) {
  const error =
    new Error(
      mensagem,
    );

  error.statusCode =
    statusCode;

  error.codigo =
    codigo;

  return error;
}

function numero(
  valor,
) {
  return Number(
    valor ?? 0,
  );
}

function arredondarMoeda(
  valor,
) {
  return (
    Math.round(
      Number(
        valor ??
        0,
      ) *
      100,
    ) / 100
  );
}

function usuarioPodeGerenciar(
  usuario,
) {
  return PERFIS_GESTAO_REPASSE.has(
    String(
      usuario?.perfil ??
      "",
    ).toUpperCase(),
  );
}

function calcularRecebido(
  conta,
) {
  return arredondarMoeda(
    (
      conta?.pagamentos ??
      []
    )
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
      ),
  );
}

function contaEstaQuitada(
  conta,
) {
  if (!conta) {
    return false;
  }

  const valorTotal =
    arredondarMoeda(
      conta.valorTotal,
    );

  const recebido =
    calcularRecebido(
      conta,
    );

  return (
    conta.status ===
      "PAGA" ||
    (
      valorTotal > 0 &&
      recebido >=
        valorTotal
    )
  );
}

function serializarResultado(
  producao,
  {
    jaLiberada = false,
  } = {},
) {
  const conta =
    producao.contaReceber;

  const recebido =
    calcularRecebido(
      conta,
    );

  const valorTotal =
    arredondarMoeda(
      conta?.valorTotal ??
      0,
    );

  return {
    producao: {
      id:
        producao.id,

      profissionalId:
        producao.profissionalId,

      profissionalNome:
        producao.profissionalNome,

      pacienteId:
        producao.pacienteId,

      pacienteNome:
        producao.pacienteNome,

      procedimentoNome:
        producao.procedimentoNome,

      statusRepasse:
        producao.statusRepasse,

      produzidoEm:
        producao.produzidoEm,

      liberadoEm:
        producao.liberadoEm,

      pagoEm:
        producao.pagoEm,

      canceladoEm:
        producao.canceladoEm,

      valorRepasse:
        numero(
          producao.valorRepasse,
        ),

      valorCustosProfissionais:
        numero(
          producao
            .valorCustosProfissionais,
        ),

      valorRepasseLiquido:
        numero(
          producao
            .valorRepasseLiquido,
        ),

      contaReceberId:
        producao.contaReceberId,
    },

    contaReceber:
      conta
        ? {
            id:
              conta.id,

            status:
              conta.status,

            valorTotal,

            valorRecebido:
              recebido,

            saldo:
              arredondarMoeda(
                valorTotal -
                recebido,
              ),

            quitada:
              contaEstaQuitada(
                conta,
              ),
          }
        : null,

    liberacao: {
      liberada:
        producao.statusRepasse ===
        "LIBERADO",

      jaLiberada,
    },
  };
}

/*
 * REGRA_LIBERACAO_REPASSE_APOS_QUITACAO
 *
 * PREVISTO -> LIBERADO somente depois da quitacao integral
 * da conta vinculada ao procedimento.
 *
 * Repasse liquido negativo pode ser liberado normalmente.
 * O valor negativo compoe o saldo financeiro do profissional
 * para compensacao em fechamento posterior.
 */
export async function liberarProducaoProfissional({
  producaoId,
  usuario,
}) {
  const id =
    String(
      producaoId ??
      "",
    ).trim();

  if (!id) {
    throw criarErro(
      "A produção profissional é obrigatória.",
      400,
      "PRODUCAO_OBRIGATORIA",
    );
  }

  if (
    !usuarioPodeGerenciar(
      usuario,
    )
  ) {
    throw criarErro(
      "Seu perfil não possui permissão para liberar repasses.",
      403,
      "PERFIL_SEM_PERMISSAO",
    );
  }

  return prisma.$transaction(
    async (
      transaction,
    ) => {

      const includeProducao = {
        contaReceber: {
          include: {
            pagamentos:
              true,
          },
        },
      };

      const producao =
        await transaction
          .producaoProfissional
          .findUnique({
            where: {
              id,
            },

            include:
              includeProducao,
          });

      if (!producao) {
        throw criarErro(
          "Produção profissional não encontrada.",
          404,
          "PRODUCAO_NAO_ENCONTRADA",
        );
      }

      /*
       * Requisicao repetida apos uma liberacao valida.
       * Mantemos a data original e retornamos sucesso.
       */
      if (
        producao.statusRepasse ===
        "LIBERADO"
      ) {
        return serializarResultado(
          producao,
          {
            jaLiberada:
              true,
          },
        );
      }

      if (
        producao.statusRepasse !==
        "PREVISTO"
      ) {
        throw criarErro(
          `A produção está com status ${producao.statusRepasse} e não pode ser liberada.`,
          409,
          "STATUS_REPASSE_INVALIDO",
        );
      }

      if (
        !producao.contaReceber
      ) {
        throw criarErro(
          "A produção não possui conta a receber vinculada.",
          409,
          "CONTA_RECEBER_NAO_VINCULADA",
        );
      }

      if (
        !contaEstaQuitada(
          producao.contaReceber,
        )
      ) {
        throw criarErro(
          "O repasse somente pode ser liberado após a quitação integral da conta do paciente.",
          409,
          "PACIENTE_NAO_QUITOU",
        );
      }

      // Antes de liberar, a produção prevista passa a valer pela
      // regra atual do procedimento (30% configurado depois da
      // evolução/conclusão não libera como "Sem repasse").
      let producaoParaLiberar = producao;
      if (producao.procedimentoId) {
        const procedimentoAtual = await transaction.procedimento.findFirst({
          where: { id: producao.procedimentoId },
        }).catch(() => null);
        const dados = dadosRepasseProducaoPrevista(producao, procedimentoAtual);
        if (dados) {
          producaoParaLiberar = await transaction.producaoProfissional.update({
            where: { id: producao.id },
            data: dados,
            include: includeProducao,
          });
        }
      }

      const agora =
        new Date();

      /*
       * LIBERACAO_REPASSE_ATOMICA
       *
       * O update exige que o status ainda seja PREVISTO.
       * Assim duas requisicoes simultaneas nao redefinem
       * liberadoEm.
       */
      const alteracao =
        await transaction
          .producaoProfissional
          .updateMany({
            where: {
              id:
                producao.id,

              statusRepasse:
                "PREVISTO",
            },

            data: {
              statusRepasse:
                "LIBERADO",

              liberadoEm:
                agora,

              pagoEm:
                null,

              canceladoEm:
                null,
            },
          });

      if (
        alteracao.count === 0
      ) {
        const atual =
          await transaction
            .producaoProfissional
            .findUnique({
              where: {
                id:
                  producao.id,
              },

              include:
                includeProducao,
            });

        if (
          atual?.statusRepasse ===
          "LIBERADO"
        ) {
          return serializarResultado(
            atual,
            {
              jaLiberada:
                true,
            },
          );
        }

        throw criarErro(
          "O status do repasse mudou durante a operação. Atualize a tela e tente novamente.",
          409,
          "CONCORRENCIA_STATUS_REPASSE",
        );
      }

      const atualizada =
        await transaction
          .producaoProfissional
          .findUnique({
            where: {
              id:
                producao.id,
            },

            include:
              includeProducao,
          });

      if (!atualizada) {
        throw criarErro(
          "Não foi possível consultar a produção após a liberação.",
          500,
          "PRODUCAO_POS_LIBERACAO_NAO_ENCONTRADA",
        );
      }

      return serializarResultado(
        atualizada,
      );
    },
  );
}
// Varredura 5: pagamento que quita a conta (orçamento/evolução/
// fechamento/manual adotada) libera o repasse das produções
// vinculadas automaticamente, com a mesma regra atual do
// procedimento aplicada na liberação manual. Idempotente: só
// PREVISTO -> LIBERADO.
export async function liberarProducoesDaContaQuitada(cliente, contaReceberId) {
  if (!cliente?.producaoProfissional?.findMany || !contaReceberId) return 0;
  // Legado duplicado (varredura 6): produção nasceu na conta da
  // evolução e o paciente pagou a conta do orçamento (mesma
  // cobrança). Quitar qualquer uma libera — não exige pagar as duas.
  let orcamentoId = null;
  if (cliente.contaReceber?.findUnique) {
    const conta = await cliente.contaReceber
      .findUnique({ where: { id: contaReceberId }, select: { orcamentoId: true } })
      .catch(() => null);
    orcamentoId = conta?.orcamentoId || null;
  }
  const where = orcamentoId
    ? {
        statusRepasse: "PREVISTO",
        OR: [
          { contaReceberId },
          { dadosSnapshot: { path: ["orcamentoId"], equals: orcamentoId } },
        ],
      }
    : { contaReceberId, statusRepasse: "PREVISTO" };
  const producoes = await cliente.producaoProfissional.findMany({ where });
  let liberadas = 0;
  for (const producao of producoes) {
    if (producao.procedimentoId && cliente.procedimento?.findFirst) {
      const procedimentoAtual = await cliente.procedimento
        .findFirst({ where: { id: producao.procedimentoId } })
        .catch(() => null);
      const dados = dadosRepasseProducaoPrevista(producao, procedimentoAtual);
      if (dados && cliente.producaoProfissional.update) {
        await cliente.producaoProfissional.update({
          where: { id: producao.id },
          data: dados,
        });
      }
    }
    const alteracao = await cliente.producaoProfissional.updateMany({
      where: { id: producao.id, statusRepasse: "PREVISTO" },
      data: { statusRepasse: "LIBERADO", liberadoEm: new Date(), pagoEm: null, canceladoEm: null },
    });
    liberadas += alteracao.count || 0;
  }
  return liberadas;
}

// Estorno que desquita a conta devolve produções ainda não fechadas
// para PREVISTO (não mexe em EM_FECHAMENTO/PAGO/COMPENSADO).
export async function reverterLiberacaoProducoesDaConta(cliente, contaReceberId) {
  if (!cliente?.producaoProfissional?.updateMany || !contaReceberId) return 0;
  let orcamentoId = null;
  if (cliente.contaReceber?.findUnique) {
    const conta = await cliente.contaReceber
      .findUnique({ where: { id: contaReceberId }, select: { orcamentoId: true } })
      .catch(() => null);
    orcamentoId = conta?.orcamentoId || null;
  }
  const alteracao = await cliente.producaoProfissional.updateMany({
    where: {
      ...(orcamentoId
        ? {
            OR: [
              { contaReceberId },
              { dadosSnapshot: { path: ["orcamentoId"], equals: orcamentoId } },
            ],
          }
        : { contaReceberId }),
      statusRepasse: "LIBERADO",
      fechamentoRepasseId: null,
    },
    data: { statusRepasse: "PREVISTO", liberadoEm: null },
  });
  return alteracao.count || 0;
}
