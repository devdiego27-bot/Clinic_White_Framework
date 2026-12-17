import prisma from "../lib/prisma.js";
import { arredondarCentavos, deCentavos, paraCentavos } from "../utils/dinheiro.js";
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

function arredondarMoeda(valor) {
  return arredondarCentavos(valor ?? 0);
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

            // Conta cancelada: saldo aberto 0 (varredura 17).
            saldo:
              conta.status === "CANCELADA"
                ? 0
                : arredondarMoeda(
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

      if (producao.statusRepasse === "CORTESIA") {
        throw criarErro(
          "Produção de cortesia (valor zero) não gera repasse para liberar.",
          409,
          "CORTESIA_SEM_REPASSE",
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

      // Legado reaproveitado orçamento/plano+evolução: produção sem
      // contaReceberId, mas com o vínculo no snapshot. Resolve a
      // conta real e grava o vínculo — "Sem conta vinculada" com
      // cobrança existente nunca trava o repasse (varredura 14).
      let producaoComConta = producao;
      if (!producao.contaReceber) {
        const contaResolvida = await resolverContaDaProducao(
          transaction,
          producao,
        );
        if (contaResolvida) {
          // Vínculo gravado junto da liberação atômica abaixo,
          // depois de validar a quitação.
          producaoComConta = {
            ...producao,
            contaReceberId: contaResolvida.id,
            contaReceber: contaResolvida,
          };
        }
      }

      if (
        !producaoComConta.contaReceber
      ) {
        throw criarErro(
          "A produção não possui conta a receber vinculada.",
          409,
          "CONTA_RECEBER_NAO_VINCULADA",
        );
      }

      if (
        !contaEstaQuitada(
          producaoComConta.contaReceber,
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
      let producaoParaLiberar = producaoComConta;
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

              contaReceberId:
                producaoComConta.contaReceberId,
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
// Condições que ligam uma produção a uma conta a receber, em todas
// as origens (varredura 14): vínculo direto contaReceberId e, no
// legado reaproveitado sem esse vínculo, o snapshot da cobrança
// (orçamento, plano, item do plano, evolução). É a MESMA regra para
// liberar na quitação, reverter no estorno e reverter produção/
// repasse ao cancelar a conta — nenhum caminho enxerga uma conta
// diferente do outro.
export function condicoesProducoesDaConta(conta, contaIdAlternativo = null) {
  const contaId = conta?.id || contaIdAlternativo;
  if (!contaId && !conta) return [];
  const condicoes = contaId ? [{ contaReceberId: contaId }] : [];
  if (conta.orcamentoId) {
    condicoes.push({
      dadosSnapshot: { path: ["orcamentoId"], equals: conta.orcamentoId },
    });
  }
  if (conta.planoTratamentoOdontologicoId) {
    condicoes.push({
      dadosSnapshot: {
        path: ["planoId"],
        equals: conta.planoTratamentoOdontologicoId,
      },
    });
  }
  if (conta.planoTratamentoOdontologicoItemId) {
    condicoes.push({
      dadosSnapshot: {
        path: ["planoItemId"],
        equals: conta.planoTratamentoOdontologicoItemId,
      },
    });
    condicoes.push({
      origem: "ODONTOLOGIA_PLANO_ITEM",
      origemRegistroId: conta.planoTratamentoOdontologicoItemId,
    });
  }
  if (conta.evolucaoClinicaId) {
    condicoes.push({
      dadosSnapshot: {
        path: ["evolucaoId"],
        equals: conta.evolucaoClinicaId,
      },
    });
    condicoes.push({
      origem: { in: ["HARMONIZACAO_EVOLUCAO", "ODONTOLOGIA_EVOLUCAO"] },
      origemRegistroId: conta.evolucaoClinicaId,
    });
  }
  return condicoes;
}

const SELECT_VINCULOS_CONTA = {
  id: true,
  orcamentoId: true,
  planoTratamentoOdontologicoId: true,
  planoTratamentoOdontologicoItemId: true,
  evolucaoClinicaId: true,
  pacienteId: true,
  areaSistema: true,
  status: true,
};

async function buscarContaComVinculos(cliente, contaReceberId) {
  if (!cliente?.contaReceber?.findUnique || !contaReceberId) return null;
  return cliente.contaReceber
    .findUnique({ where: { id: contaReceberId }, select: SELECT_VINCULOS_CONTA })
    .catch(() => null);
}

// Conta real de uma produção legada sem contaReceberId, pelo
// snapshot do vínculo (orçamento/plano/item/evolução). Conta
// cancelada não resolve: produção sem cobrança ativa continua
// "sem conta" de verdade, nunca apontando para conta morta.
export async function resolverContaDaProducao(cliente, producao) {
  if (!cliente?.contaReceber?.findFirst || !producao) return null;
  if (producao.contaReceber) return producao.contaReceber;
  const snap = producao.dadosSnapshot || {};
  const candidatos = [];
  if (snap.orcamentoId) candidatos.push({ orcamentoId: snap.orcamentoId });
  if (snap.planoId) {
    candidatos.push({ planoTratamentoOdontologicoId: snap.planoId });
  }
  const planoItemId = snap.planoItemId
    || (producao.origem === "ODONTOLOGIA_PLANO_ITEM"
      ? producao.origemRegistroId
      : null);
  if (planoItemId) {
    candidatos.push({ planoTratamentoOdontologicoItemId: planoItemId });
  }
  const evolucaoId = snap.evolucaoId
    || (["HARMONIZACAO_EVOLUCAO", "ODONTOLOGIA_EVOLUCAO"].includes(producao.origem)
      ? producao.origemRegistroId
      : null);
  if (evolucaoId) candidatos.push({ evolucaoClinicaId: evolucaoId });
  for (const where of candidatos) {
    const conta = await cliente.contaReceber.findFirst({
      where: { ...where, status: { not: "CANCELADA" } },
      include: { pagamentos: true },
    }).catch(() => null);
    if (conta) return conta;
  }
  return null;
}

// Lista de produções (consulta): resolve em lote a conta das que
// estão sem vínculo direto, para a tela nunca mostrar "Sem conta
// vinculada" quando a cobrança reaproveitada existe. Leitura não
// grava: o vínculo definitivo é gravado na aprovação/fechamento/
// quitação/liberação.
export async function resolverContasProducoesSemVinculo(cliente, producoes = []) {
  const semConta = (producoes || []).filter(
    (producao) => producao && !producao.contaReceber && !producao.contaReceberId
      && !["CANCELADO", "CORTESIA"].includes(producao.statusRepasse),
  );
  if (!semConta.length || !cliente?.contaReceber?.findMany) return producoes;
  const orcamentoIds = [...new Set(semConta.map((p) => p.dadosSnapshot?.orcamentoId).filter(Boolean))];
  const planoIds = [...new Set(semConta.map((p) => p.dadosSnapshot?.planoId).filter(Boolean))];
  const itemIds = [...new Set(semConta.map((p) => p.dadosSnapshot?.planoItemId
    || (p.origem === "ODONTOLOGIA_PLANO_ITEM" ? p.origemRegistroId : null)).filter(Boolean))];
  const evolucaoIds = [...new Set(semConta.map((p) => p.dadosSnapshot?.evolucaoId
    || (["HARMONIZACAO_EVOLUCAO", "ODONTOLOGIA_EVOLUCAO"].includes(p.origem)
      ? p.origemRegistroId : null)).filter(Boolean))];
  const condicoes = [];
  if (orcamentoIds.length) condicoes.push({ orcamentoId: { in: orcamentoIds } });
  if (planoIds.length) condicoes.push({ planoTratamentoOdontologicoId: { in: planoIds } });
  if (itemIds.length) condicoes.push({ planoTratamentoOdontologicoItemId: { in: itemIds } });
  if (evolucaoIds.length) condicoes.push({ evolucaoClinicaId: { in: evolucaoIds } });
  if (!condicoes.length) return producoes;
  const contas = await cliente.contaReceber.findMany({
    where: { status: { not: "CANCELADA" }, OR: condicoes },
    include: { pagamentos: true },
  }).catch(() => []);
  if (!contas?.length) return producoes;
  const porChave = new Map();
  for (const conta of contas) {
    if (conta.orcamentoId) porChave.set(`orc:${conta.orcamentoId}`, conta);
    if (conta.planoTratamentoOdontologicoId) {
      porChave.set(`plano:${conta.planoTratamentoOdontologicoId}`, conta);
    }
    if (conta.planoTratamentoOdontologicoItemId) {
      porChave.set(`item:${conta.planoTratamentoOdontologicoItemId}`, conta);
    }
    if (conta.evolucaoClinicaId) porChave.set(`evo:${conta.evolucaoClinicaId}`, conta);
  }
  return producoes.map((producao) => {
    if (!producao || producao.contaReceber || producao.contaReceberId) return producao;
    const snap = producao.dadosSnapshot || {};
    const conta = porChave.get(`orc:${snap.orcamentoId}`)
      || porChave.get(`plano:${snap.planoId}`)
      || porChave.get(`item:${snap.planoItemId || producao.origemRegistroId}`)
      || porChave.get(`evo:${snap.evolucaoId || producao.origemRegistroId}`)
      || null;
    return conta
      ? { ...producao, contaReceberId: conta.id, contaReceber: conta }
      : producao;
  });
}

// Vincula à conta as produções PREVISTO/LIBERADO ainda sem conta
// que pertencem a esta cobrança (snapshot orçamento/plano/item ou
// origem item/evolução). Chamado na aprovação de orçamento/plano e
// no fechamento: produção nasce/conclui antes da conta existir e a
// conta reaproveitada passa a ser a conta dela — nunca "sem conta".
export async function vincularProducoesSemConta(cliente, {
  contaId,
  pacienteId = null,
  areaSistema = null,
  orcamentoId = null,
  orcamentoItemIds = [],
  planoId = null,
  planoItemIds = [],
  evolucaoIds = [],
} = {}) {
  if (!cliente?.producaoProfissional?.updateMany || !contaId) return 0;
  const condicoes = [];
  if (orcamentoId) {
    condicoes.push({ dadosSnapshot: { path: ["orcamentoId"], equals: orcamentoId } });
  }
  for (const itemId of orcamentoItemIds.filter(Boolean)) {
    condicoes.push({ dadosSnapshot: { path: ["orcamentoItemId"], equals: itemId } });
  }
  if (planoId) {
    condicoes.push({ dadosSnapshot: { path: ["planoId"], equals: planoId } });
  }
  for (const itemId of planoItemIds.filter(Boolean)) {
    condicoes.push({ dadosSnapshot: { path: ["planoItemId"], equals: itemId } });
    condicoes.push({ origem: "ODONTOLOGIA_PLANO_ITEM", origemRegistroId: itemId });
  }
  for (const evolucaoId of evolucaoIds.filter(Boolean)) {
    condicoes.push({ dadosSnapshot: { path: ["evolucaoId"], equals: evolucaoId } });
    condicoes.push({
      origem: { in: ["HARMONIZACAO_EVOLUCAO", "ODONTOLOGIA_EVOLUCAO"] },
      origemRegistroId: evolucaoId,
    });
  }
  if (!condicoes.length) return 0;
  const resultado = await cliente.producaoProfissional.updateMany({
    where: {
      contaReceberId: null,
      statusRepasse: { notIn: ["CANCELADO", "CORTESIA"] },
      ...(pacienteId ? { pacienteId } : {}),
      ...(areaSistema ? { areaSistema } : {}),
      OR: condicoes,
    },
    data: { contaReceberId: contaId },
  });
  return resultado.count || 0;
}

const STATUS_REPASSE_FECHADO_OU_PAGO = new Set([
  "EM_FECHAMENTO",
  "COMPENSADO",
  "PAGO",
]);

// Núcleo da reversão (varredura 14): cancelar a conta cancela a
// produção/repasse PREVISTO/LIBERADO sem fechamento, na mesma
// transação e com o motivo gravado. Aprovar cortesia sem conta
// (varredura 18) NÃO cancela: converte a produção concluída para
// CORTESIA zerando valor/repasse (anteriores no snapshot).
// Repasse EM_FECHAMENTO/COMPENSADO/PAGO ou com fechamento vinculado
// NUNCA some em silêncio: bloqueia 409 orientando cancelar/ajustar
// o fechamento antes. Produção já CANCELADA/CORTESIA é idempotente
// (cortesia não vira cancelada por reversão de conta).
export async function reverterProducoesVinculadas(
  cliente, producoes, { motivo, destinoCortesia = false } = {},
) {
  const ativas = (producoes || []).filter(
    (producao) => producao
      && !["CANCELADO", "CORTESIA"].includes(producao.statusRepasse),
  );
  const fechadasOuPagas = ativas.filter(
    (producao) => STATUS_REPASSE_FECHADO_OU_PAGO.has(producao.statusRepasse)
      || producao.fechamentoRepasseId,
  );
  if (fechadasOuPagas.length) {
    const valorRepasseCentavos = fechadasOuPagas.reduce(
      (total, producao) => total + (paraCentavos(producao.valorRepasseLiquido ?? producao.valorRepasse) ?? 0),
      0,
    );
    const erro = criarErro(
      `Não é possível ${destinoCortesia ? "converter para cortesia" : "cancelar"}: ${fechadasOuPagas.length} produção(ões) já está(ão) em fechamento de repasse ou com repasse pago (${deCentavos(valorRepasseCentavos).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}). Desfaça o fechamento de repasse do profissional em Produção/repasse > Fechamentos antes; repasse pago não é revertido em silêncio.`,
      409,
      "REPASSE_FECHADO_OU_PAGO_NAO_CANCELAVEL",
    );
    erro.producoesFechadasOuPagas = fechadasOuPagas.map((producao) => ({
      id: producao.id,
      profissionalNome: producao.profissionalNome ?? null,
      procedimentoNome: producao.procedimentoNome ?? null,
      statusRepasse: producao.statusRepasse,
      valorCobrado: deCentavos(paraCentavos(producao.valorCobrado) ?? 0),
      valorRepasse: deCentavos(paraCentavos(producao.valorRepasse) ?? 0),
    }));
    throw erro;
  }
  const agora = new Date();
  let valorProducaoCentavos = 0;
  let valorRepasseCentavos = 0;
  for (const producao of ativas) {
    valorProducaoCentavos += paraCentavos(producao.valorCobrado) ?? 0;
    valorRepasseCentavos += paraCentavos(producao.valorRepasse) ?? 0;
    const dados = destinoCortesia
      ? {
        statusRepasse: "CORTESIA",
        canceladoEm: null,
        liberadoEm: null,
        contaReceberId: null,
        valorCobrado: 0,
        valorBaseRepasse: 0,
        valorRepasse: 0,
        valorRepasseLiquido: 0,
        observacoes: motivo || producao.observacoes || null,
      }
      : {
        statusRepasse: "CANCELADO",
        canceladoEm: agora,
        liberadoEm: null,
        observacoes: motivo || producao.observacoes || null,
      };
    if (cliente.producaoProfissional.update) {
      await cliente.producaoProfissional.update({
        where: { id: producao.id },
        data: {
          ...dados,
          dadosSnapshot: {
            ...(producao.dadosSnapshot || {}),
            ...(destinoCortesia
              ? {
                cortesia: true,
                cortesiaConversao: {
                  motivo: motivo || null,
                  convertidoEm: agora.toISOString(),
                  statusRepasseAnterior: producao.statusRepasse,
                  valorCobradoAnterior: deCentavos(paraCentavos(producao.valorCobrado) ?? 0),
                  valorRepasseAnterior: deCentavos(paraCentavos(producao.valorRepasse) ?? 0),
                  valorRepasseLiquidoAnterior: deCentavos(
                    paraCentavos(producao.valorRepasseLiquido ?? producao.valorRepasse) ?? 0,
                  ),
                },
              }
              : {
                cancelamentoProducao: {
                  motivo: motivo || null,
                  canceladoEm: agora.toISOString(),
                  statusRepasseAnterior: producao.statusRepasse,
                },
              }),
          },
        },
      });
    } else if (cliente.producaoProfissional.updateMany) {
      await cliente.producaoProfissional.updateMany({
        where: {
          id: producao.id,
          statusRepasse: { notIn: ["CANCELADO", "CORTESIA"] },
        },
        data: dados,
      });
    }
  }
  return {
    quantidade: ativas.length,
    producaoIds: ativas.map((producao) => producao.id),
    valorProducao: deCentavos(valorProducaoCentavos),
    valorProducaoCentavos,
    valorRepasse: deCentavos(valorRepasseCentavos),
    valorRepasseCentavos,
    destinoCortesia: destinoCortesia === true,
    statusDestino: destinoCortesia ? "CORTESIA" : "CANCELADO",
  };
}

// Cancelar conta a receber (avulsa, orçamento, plano, item,
// evolução ou manual adotada) reverte produção/repasse vinculados
// na mesma transação (varredura 14 — antes a conta cancelava e a
// produção de R$ 450 / repasse de R$ 180 ficavam fantasmas nos
// totais). Produção cuja conta direta é OUTRA conta ainda ativa
// (legado duplicado) é preservada: a cobrança dela continua viva e
// cancelar esta conta não apaga a produção da outra.
export async function reverterProducoesAoCancelarConta(cliente, conta, { motivo } = {}) {
  const vazio = {
    quantidade: 0,
    producaoIds: [],
    valorProducao: 0,
    valorProducaoCentavos: 0,
    valorRepasse: 0,
    valorRepasseCentavos: 0,
    preservadasOutraContaAtiva: 0,
  };
  if (!cliente?.producaoProfissional?.findMany || !conta?.id) return vazio;
  const candidatas = await cliente.producaoProfissional.findMany({
    where: {
      statusRepasse: { not: "CANCELADO" },
      OR: condicoesProducoesDaConta(conta),
    },
    include: { contaReceber: { select: { id: true, status: true } } },
  });
  const paraReverter = [];
  let preservadas = 0;
  for (const producao of candidatas || []) {
    if (producao.contaReceberId && producao.contaReceberId !== conta.id
      && producao.contaReceber?.status !== "CANCELADA") {
      preservadas += 1;
      continue;
    }
    paraReverter.push(producao);
  }
  const resultado = await reverterProducoesVinculadas(cliente, paraReverter, {
    motivo: motivo
      || "Produção/repasse cancelados pelo cancelamento da conta a receber vinculada.",
  });
  return { ...resultado, preservadasOutraContaAtiva: preservadas };
}

// Varredura 5: pagamento que quita a conta (orçamento/evolução/
// fechamento/manual adotada) libera o repasse das produções
// vinculadas automaticamente, com a mesma regra atual do
// procedimento aplicada na liberação manual. Idempotente: só
// PREVISTO -> LIBERADO. Varredura 14: vale também para produção
// legada sem contaReceberId (snapshot orçamento/plano/item/
// evolução) e grava o vínculo com a conta quitada ao liberar.
export async function liberarProducoesDaContaQuitada(cliente, contaReceberId) {
  if (!cliente?.producaoProfissional?.findMany || !contaReceberId) return 0;
  const conta = await buscarContaComVinculos(cliente, contaReceberId);
  const where = conta
    ? { statusRepasse: "PREVISTO", OR: condicoesProducoesDaConta(conta, contaReceberId) }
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
      data: {
        statusRepasse: "LIBERADO",
        liberadoEm: new Date(),
        pagoEm: null,
        canceladoEm: null,
        // Vínculo reaproveitado gravado: a produção passa a apontar
        // para a conta que foi quitada (nunca "sem conta").
        contaReceberId,
      },
    });
    liberadas += alteracao.count || 0;
  }
  return liberadas;
}

// Varredura 15 (MÉDIA estorno com repasse em fechamento): estornar
// pagamento que desquita a conta enquanto o repasse vinculado já
// está EM_FECHAMENTO/COMPENSADO/PAGO criava estado contraditório
// (conta pendente, repasse a pagar/pago) e revertia só o LIBERADO
// sem fechamento — nada pela metade. Regra: bloqueia 409
// orientando desfazer/cancelar o fechamento de repasse antes do
// estorno; nenhuma escrita acontece. Estorno que NÃO desquita
// (recebido restante ainda cobre o total) segue permitido.
export async function garantirEstornoSemRepasseFechado(cliente, {
  contaReceberId,
  valorEstornoCentavos = null,
} = {}) {
  if (!cliente?.producaoProfissional?.findMany || !contaReceberId) return;
  const conta = cliente.contaReceber?.findUnique
    ? await cliente.contaReceber.findUnique({
      where: { id: contaReceberId },
      select: {
        ...SELECT_VINCULOS_CONTA,
        valorTotal: true,
        pagamentos: { select: { valor: true, estornado: true } },
      },
    }).catch(() => null)
    : null;
  if (conta && valorEstornoCentavos !== null) {
    const recebidoCentavos = (conta.pagamentos || [])
      .filter((pagamento) => !pagamento.estornado)
      .reduce((total, pagamento) => total + (paraCentavos(pagamento.valor) ?? 0), 0);
    const totalCentavos = paraCentavos(conta.valorTotal) ?? 0;
    if (totalCentavos > 0
      && recebidoCentavos - Math.trunc(Number(valorEstornoCentavos) || 0) >= totalCentavos) {
      return;
    }
  }
  const producoes = await cliente.producaoProfissional.findMany({
    where: {
      statusRepasse: { not: "CANCELADO" },
      OR: conta
        ? condicoesProducoesDaConta(conta, contaReceberId)
        : [{ contaReceberId }],
    },
  });
  const fechadasOuPagas = (producoes || []).filter(
    (producao) => STATUS_REPASSE_FECHADO_OU_PAGO.has(producao.statusRepasse)
      || producao.fechamentoRepasseId,
  );
  if (!fechadasOuPagas.length) return;
  const valorRepasseCentavos = fechadasOuPagas.reduce(
    (total, producao) => total + (paraCentavos(producao.valorRepasseLiquido ?? producao.valorRepasse) ?? 0),
    0,
  );
  const erro = criarErro(
    `Não é possível estornar: o repasse vinculado já está em fechamento ou pago (${deCentavos(valorRepasseCentavos).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}). Desfaça o fechamento de repasse do profissional em Produção/repasse > Fechamentos antes de estornar o pagamento; nada foi alterado.`,
    409,
    "ESTORNO_COM_REPASSE_FECHADO_OU_PAGO",
  );
  erro.producoesFechadasOuPagas = fechadasOuPagas.map((producao) => ({
    id: producao.id,
    profissionalNome: producao.profissionalNome ?? null,
    procedimentoNome: producao.procedimentoNome ?? null,
    statusRepasse: producao.statusRepasse,
    valorCobrado: deCentavos(paraCentavos(producao.valorCobrado) ?? 0),
    valorRepasse: deCentavos(paraCentavos(producao.valorRepasse) ?? 0),
  }));
  throw erro;
}

// Estorno que desquita a conta devolve produções ainda não fechadas
// para PREVISTO (não mexe em EM_FECHAMENTO/PAGO/COMPENSADO).
export async function reverterLiberacaoProducoesDaConta(cliente, contaReceberId) {
  if (!cliente?.producaoProfissional?.updateMany || !contaReceberId) return 0;
  const conta = await buscarContaComVinculos(cliente, contaReceberId);
  const alteracao = await cliente.producaoProfissional.updateMany({
    where: {
      ...(conta
        ? { OR: condicoesProducoesDaConta(conta, contaReceberId) }
        : { contaReceberId }),
      statusRepasse: "LIBERADO",
      fechamentoRepasseId: null,
    },
    data: { statusRepasse: "PREVISTO", liberadoEm: null },
  });
  return alteracao.count || 0;
}
