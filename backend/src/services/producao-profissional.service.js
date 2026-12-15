import {
  dadosRepasseProducaoPrevista,
} from "./repasse-procedimento.js";
import { avisoReutilizacaoConta, buscarContasManuaisCompativeis } from "./cobranca-unica.service.js";
import {
  arredondarCentavos,
  deCentavos,
  multiplicarCentavos,
  paraCentavos,
  percentualCentavos,
} from "../utils/dinheiro.js";

const AREA_ODONTOLOGIA =
  "ODONTOLOGIA";

const ORIGEM_ODONTOLOGIA =
  "ODONTOLOGIA_PLANO_ITEM";

const AREA_HARMONIZACAO = "HARMONIZACAO";
const ORIGEM_HARMONIZACAO = "HARMONIZACAO_EVOLUCAO";
const ORIGEM_ODONTOLOGIA_EVOLUCAO = "ODONTOLOGIA_EVOLUCAO";
export function origemEvolucaoArea(areaSistema) {
  return areaSistema === AREA_ODONTOLOGIA
    ? ORIGEM_ODONTOLOGIA_EVOLUCAO
    : ORIGEM_HARMONIZACAO;
}

function arredondarMoeda(valor) {
  return arredondarCentavos(valor ?? 0);
}

function criarErroProducao(
  mensagem,
  status = 422,
  codigo =
    "ERRO_PRODUCAO_PROFISSIONAL",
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

function validarConfiguracaoRepasse(
  procedimento,
) {
  const tipo =
    procedimento
      ?.tipoRepasseProfissional ??
    "NENHUM";

  if (
    tipo ===
      "PERCENTUAL" &&
    (
      procedimento
        ?.percentualRepasseProfissional ===
        null ||
      procedimento
        ?.percentualRepasseProfissional ===
        undefined ||
      Number(
        procedimento
          .percentualRepasseProfissional,
      ) <= 0 ||
      Number(
        procedimento
          .percentualRepasseProfissional,
      ) > 100
    )
  ) {
    throw criarErroProducao(
      "O procedimento possui uma configuração percentual de repasse inválida.",
      422,
      "CONFIGURACAO_PERCENTUAL_REPASSE_INVALIDA",
    );
  }

  if (
    tipo ===
      "VALOR_FIXO" &&
    (
      procedimento
        ?.valorFixoRepasseProfissional ===
        null ||
      procedimento
        ?.valorFixoRepasseProfissional ===
        undefined ||
      Number(
        procedimento
          .valorFixoRepasseProfissional,
      ) <= 0
    )
  ) {
    throw criarErroProducao(
      "O procedimento possui uma configuração de valor fixo de repasse inválida.",
      422,
      "CONFIGURACAO_VALOR_FIXO_REPASSE_INVALIDA",
    );
  }
}

function calcularRepasse({
  procedimento,
  quantidade,
  valorTabela,
  valorCobrado,
}) {
  const tipo =
    procedimento
      ?.tipoRepasseProfissional ??
    "NENHUM";

  const baseCalculo =
    procedimento
      ?.baseCalculoRepasseProfissional ??
    "VALOR_COBRADO";

  const percentual =
    procedimento
      ?.percentualRepasseProfissional ===
        null ||
    procedimento
      ?.percentualRepasseProfissional ===
        undefined
      ? null
      : Number(
          procedimento
            .percentualRepasseProfissional,
        );

  const valorFixo =
    procedimento
      ?.valorFixoRepasseProfissional ===
        null ||
    procedimento
      ?.valorFixoRepasseProfissional ===
        undefined
      ? null
      : Number(
          procedimento
            .valorFixoRepasseProfissional,
        );

  const valorBase =
    baseCalculo ===
      "VALOR_TABELA"
      ? valorTabela
      : valorCobrado;

  let valorRepasse =
    0;

  // Centavos exatos (varredura 10), sem float no percentual/fixo.
  if (tipo === "PERCENTUAL") {
    valorRepasse = deCentavos(
      percentualCentavos(paraCentavos(valorBase) ?? 0, percentual) ?? 0,
    );
  }
  if (tipo === "VALOR_FIXO") {
    valorRepasse = deCentavos(multiplicarCentavos(quantidade, valorFixo) ?? 0);
  }

  return {
    tipo,

    percentual,

    valorFixo,

    baseCalculo,

    valorBase:
      arredondarMoeda(
        valorBase,
      ),

    valorRepasse:
      arredondarMoeda(
        valorRepasse,
      ),
  };
}

// Orçamento aprovado do paciente/procedimento que já gerou a conta a
// receber na aprovação. A evolucao realizada dentro desse orçamento
// NÃO pode gerar uma segunda conta (cobrança duplicada): a producao é
// vinculada à conta existente. Só gera conta nova quando não há
// orçamento aprovado com conta para o procedimento, ou quando as
// sessões/quantidade do item já foram todas consumidas por evoluções.
async function buscarOrcamentoAprovadoVinculavel(cliente, { evolucao, procedimento, areaSistema = AREA_HARMONIZACAO }) {
  if (!cliente.orcamento?.findMany) return null;
  const orcamentos = await cliente.orcamento.findMany({
    where: {
      pacienteId: evolucao.pacienteId,
      areaSistema,
      status: { in: ["APROVADO", "CONCLUIDO"] },
    },
    include: { itens: true, contaReceber: true },
    orderBy: [{ aprovadoEm: "desc" }, { createdAt: "desc" }],
  }).catch(() => []);
  const candidatos = (orcamentos || []).filter((orcamento) =>
    orcamento.contaReceber
    && orcamento.contaReceber.status !== "CANCELADA"
    && (orcamento.itens || []).some((item) =>
      item.procedimentoId === evolucao.procedimentoId
      || (!item.procedimentoId
        && String(item.procedimento || "").trim().toLowerCase()
          === String(procedimento.nome || "").trim().toLowerCase())));
  if (!candidatos.length) return null;

  // Quantidade já consumida por evoluções vinculadas a cada orçamento.
  let producoesAnteriores = [];
  if (cliente.producaoProfissional?.findMany) {
    producoesAnteriores = await cliente.producaoProfissional.findMany({
      where: {
        pacienteId: evolucao.pacienteId,
        areaSistema,
        origem: origemEvolucaoArea(areaSistema),
        statusRepasse: { not: "CANCELADO" },
      },
      select: { procedimentoId: true, dadosSnapshot: true },
    }).catch(() => []);
  }
  for (const orcamento of candidatos) {
    const item = orcamento.itens.find((atual) =>
      atual.procedimentoId === evolucao.procedimentoId
      || (!atual.procedimentoId
        && String(atual.procedimento || "").trim().toLowerCase()
          === String(procedimento.nome || "").trim().toLowerCase()));
    const quantidadeItem = Number(item?.quantidade) || 1;
    const consumido = (producoesAnteriores || []).filter((producao) =>
      producao.dadosSnapshot?.orcamentoId === orcamento.id
      && producao.procedimentoId === evolucao.procedimentoId)
      .reduce((total, producao) =>
        total + (Number(producao.dadosSnapshot?.quantidade) || 1), 0);
    if (consumido < quantidadeItem) {
      return { orcamento, item, contaReceber: orcamento.contaReceber };
    }
  }
  return null;
}

// Produção/financeiro da evolução nas DUAS áreas (varredura 7):
// Odonto isolada também gera produção/repasse uma única vez,
// reutilizando conta de orçamento aprovado/manual da própria área;
// nunca conta/produção da outra área.
export async function registrarFinanceiroEProducaoEvolucao({
  cliente,
  evolucao,
  profissional,
  areaSistema = AREA_HARMONIZACAO,
}) {
  const origemEvolucao = origemEvolucaoArea(areaSistema);
  if (!cliente) {
    throw criarErroProducao(
      "Cliente de banco não informado para registrar financeiro e produção.",
      500,
      "CLIENTE_PRISMA_PRODUCAO_NAO_INFORMADO",
    );
  }

  const existente = await cliente.producaoProfissional.findUnique({
    where: {
      origem_origemRegistroId: {
        origem: origemEvolucao,
        origemRegistroId: evolucao.id,
      },
    },
    include: { contaReceber: true },
  });

  if (existente) {
    // Produção prevista acompanha a regra atual do procedimento:
    // repasse configurado depois da evolucao não fica "Sem repasse".
    let atual = existente;
    if (existente.statusRepasse === "PREVISTO" && evolucao.procedimentoId) {
      const procedimentoAtual = await cliente.procedimento.findFirst({
        where: { id: evolucao.procedimentoId, areaSistema },
      }).catch(() => null);
      const dados = dadosRepasseProducaoPrevista(existente, procedimentoAtual);
      if (dados && cliente.producaoProfissional.update) {
        atual = await cliente.producaoProfissional.update({
          where: { id: existente.id },
          data: dados,
          include: { contaReceber: true },
        });
      }
    }
    return {
      ...atual,
      orcamentoVinculadoId: atual.dadosSnapshot?.orcamentoId || null,
      contaReutilizada: Boolean(
        atual.dadosSnapshot?.orcamentoId || atual.dadosSnapshot?.contaManualReutilizada,
      ),
      origemContaReutilizada: atual.dadosSnapshot?.orcamentoId
        ? "ORCAMENTO"
        : atual.dadosSnapshot?.contaManualReutilizada
          ? "MANUAL"
          : null,
      avisoCobrancaUnica: atual.dadosSnapshot?.orcamentoId
        ? avisoReutilizacaoConta("ORCAMENTO")
        : atual.dadosSnapshot?.contaManualReutilizada
          ? avisoReutilizacaoConta("MANUAL")
          : null,
      idempotente: true,
    };
  }

  const procedimento = await cliente.procedimento.findFirst({
    where: {
      id: evolucao.procedimentoId,
      areaSistema,
      ativo: true,
      deletedAt: null,
    },
  });

  if (!procedimento) {
    throw criarErroProducao(
      `Procedimento ativo da ${areaSistema === AREA_ODONTOLOGIA ? "Odontologia" : "Harmonização"} não encontrado.`,
      422,
      "PROCEDIMENTO_EVOLUCAO_INVALIDO",
    );
  }

  const usuarioProfissional = await cliente.usuario.findFirst({
    where: {
      id: profissional.id,
      ativo: true,
      // Legado sem áreas = Ambas; sem login também produz.
      OR: [
        { areasPermitidas: { has: areaSistema } },
        { areasPermitidas: { isEmpty: true } },
      ],
    },
    select: { id: true, nome: true },
  });

  if (!usuarioProfissional) {
    throw criarErroProducao(
      `O profissional autenticado não possui acesso ativo a ${areaSistema === AREA_ODONTOLOGIA ? "Odontologia" : "Harmonização"}.`,
      422,
      "PROFISSIONAL_EVOLUCAO_INVALIDO",
    );
  }

  validarConfiguracaoRepasse(procedimento);
  const quantidade = Number(evolucao.quantidadeRealizada ?? 1) || 1;
  const valorTabela = deCentavos(multiplicarCentavos(quantidade, procedimento.valorPadrao) ?? 0);
  const vinculo = await buscarOrcamentoAprovadoVinculavel(cliente, { evolucao, procedimento, areaSistema });
  // Dentro do orçamento aprovado, o valor cobrado é o combinado nele
  // (valor unitário do item), não o valor de tabela atual.
  const valorCobrado = vinculo
    ? deCentavos(multiplicarCentavos(quantidade, vinculo.item.valorUnitario) ?? 0)
    : valorTabela;
  const repasse = calcularRepasse({ procedimento, quantidade, valorTabela, valorCobrado });
  const agora = new Date();

  // Sem orçamento aprovado, conta manual já lançada para o mesmo
  // paciente/procedimento/valor (regra conservadora) é reutilizada:
  // uma única cobrança visível, sem duplicar evolução x manual.
  const contasManuais = vinculo
    ? []
    : await buscarContasManuaisCompativeis(cliente, {
        pacienteId: evolucao.pacienteId,
        areaSistema,
        procedimentoNome: procedimento.nome,
        valorCentavos: Math.round(valorCobrado * 100),
        referenciaEm: agora,
      });
  if (contasManuais.length > 1) {
    const erro = criarErroProducao(
      "Já existem mais de uma conta manual deste paciente com o mesmo procedimento e valor. Finalizar a evolução geraria outra cobrança duplicada: cancele/ajuste as contas duplicadas no financeiro do paciente e tente novamente.",
      409,
      "COBRANCA_POSSIVEL_DUPLICADA",
    );
    erro.contasExistentes = contasManuais.map((conta) => ({
      id: conta.id, descricao: conta.descricao, valorTotal: Number(conta.valorTotal), status: conta.status, origem: "MANUAL",
    }));
    throw erro;
  }
  const contaManual = contasManuais[0] || null;
  const contaReceber = vinculo
    ? vinculo.contaReceber
    : contaManual
      ? contaManual
      : await cliente.contaReceber.create({
    data: {
      areaSistema,
      pacienteId: evolucao.pacienteId,
      // Vínculo explícito evolução -> conta (único no schema):
      // retry/concorrência não cria segunda cobrança da evolução.
      evolucaoClinicaId: evolucao.id,
      descricao: `Procedimento ${procedimento.nome}`,
      dataCompetencia: agora,
      valorTotal: valorCobrado,
      numeroParcelas: 1,
      status: "PENDENTE",
      observacoes: "Gerada automaticamente pela evolução clínica.",
      parcelas: {
        create: {
          numero: 1,
          vencimento: agora,
          valor: valorCobrado,
          status: "PENDENTE",
        },
        },
      },
    });

  const producao = await cliente.producaoProfissional.create({
    data: {
      areaSistema,
      pacienteId: evolucao.pacienteId,
      pacienteNome: evolucao.paciente.nome,
      profissionalId: usuarioProfissional.id,
      profissionalNome: usuarioProfissional.nome,
      procedimentoId: procedimento.id,
      procedimentoNome: procedimento.nome,
      origem: origemEvolucao,
      origemRegistroId: evolucao.id,
      contaReceberId: contaReceber.id,
      valorTabela,
      valorCobrado,
      tipoRepasseAplicado: repasse.tipo,
      percentualRepasseAplicado: repasse.percentual,
      valorFixoRepasseAplicado: repasse.valorFixo,
      baseCalculoRepasseAplicada: repasse.baseCalculo,
      valorBaseRepasse: repasse.valorBase,
      valorRepasse: repasse.valorRepasse,
      valorCustosProfissionais: 0,
      valorRepasseLiquido: repasse.valorRepasse,
      statusRepasse: "PREVISTO",
      produzidoEm: agora,
      dadosSnapshot: {
        origem: origemEvolucao,
        evolucaoId: evolucao.id,
        quantidade,
        valorTabela,
        valorCobrado,
        orcamentoId: vinculo?.orcamento.id || null,
        contaReceberId: contaReceber.id,
        contaReutilizada: Boolean(vinculo || contaManual),
        contaManualReutilizada: Boolean(contaManual),
      },
    },
    include: { contaReceber: true },
  });
  return {
    ...producao,
    orcamentoVinculadoId: vinculo?.orcamento.id || null,
    contaReutilizada: Boolean(vinculo || contaManual),
    origemContaReutilizada: vinculo ? "ORCAMENTO" : contaManual ? "MANUAL" : null,
    avisoCobrancaUnica: vinculo
      ? avisoReutilizacaoConta("ORCAMENTO")
      : contaManual
        ? avisoReutilizacaoConta("MANUAL")
        : null,
    idempotente: false,
  };
}


export async function registrarFinanceiroEProducaoHarmonizacao(entrada) {
  return registrarFinanceiroEProducaoEvolucao({
    ...entrada,
    areaSistema: AREA_HARMONIZACAO,
  });
}

export async function cancelarFinanceiroEProducaoEvolucao({
  cliente,
  evolucaoId,
  motivo,
  areaSistema = AREA_HARMONIZACAO,
}) {
  const producao = await cliente.producaoProfissional.findUnique({
    where: {
      origem_origemRegistroId: {
        origem: origemEvolucaoArea(areaSistema),
        origemRegistroId: evolucaoId,
      },
    },
    include: { contaReceber: { include: { pagamentos: true, parcelas: true } } },
  });

  if (!producao || producao.statusRepasse === "CANCELADO") return producao;
  if (producao.statusRepasse !== "PREVISTO") {
    throw criarErroProducao(
      "A produção já participa do fluxo de repasse e não pode ser cancelada pela evolução.",
      409,
      "PRODUCAO_EVOLUCAO_NAO_CANCELAVEL",
    );
  }
  // Conta compartilhada do orçamento aprovado não é cancelada pela
  // evolucao (ela pertence ao orçamento, não a esta evolucao).
  const contaDoOrcamento = Boolean(
    producao.contaReceber?.orcamentoId
    || producao.dadosSnapshot?.orcamentoId
    || producao.dadosSnapshot?.contaManualReutilizada,
  );
  // Decisão (varredura 10): conta própria da evolução com dinheiro
  // recebido (pagamento não estornado ou parcela paga/parcial)
  // BLOQUEIA o cancelamento — nunca apagar dinheiro recebido em
  // silêncio. O caminho é estornar o pagamento no Financeiro e só
  // então cancelar a evolução. Conta compartilhada (orçamento/
  // manual) não é tocada: ela não pertence a esta evolução.
  const pagamentosAtivos = (Array.isArray(producao.contaReceber?.pagamentos)
    ? producao.contaReceber.pagamentos : [])
    .filter((pagamento) => !pagamento.estornado);
  const parcelaComRecebimento = (Array.isArray(producao.contaReceber?.parcelas)
    ? producao.contaReceber.parcelas : [])
    .some((parcela) =>
      ["PAGA", "PARCIAL"].includes(parcela.status)
      || Number(parcela.valorPago || 0) > 0);
  if (!contaDoOrcamento && (pagamentosAtivos.length || parcelaComRecebimento)) {
    throw criarErroProducao(
      "A conta da evolução já possui valor recebido e não pode ser cancelada junto. Estorne o pagamento no Financeiro e depois cancele a evolução.",
      409,
      "FINANCEIRO_EVOLUCAO_NAO_CANCELAVEL",
    );
  }

  const agora = new Date();
  if (producao.contaReceberId && !contaDoOrcamento) {
    await cliente.parcelaReceber.updateMany({
      where: { contaReceberId: producao.contaReceberId },
      data: { status: "CANCELADA", observacoes: motivo },
    });
    await cliente.contaReceber.update({
      where: { id: producao.contaReceberId },
      data: { status: "CANCELADA", observacoes: motivo },
    });
  }

  return cliente.producaoProfissional.update({
    where: { id: producao.id },
    data: {
      statusRepasse: "CANCELADO",
      canceladoEm: agora,
      observacoes: motivo,
    },
  });
}


export async function cancelarFinanceiroEProducaoHarmonizacao(entrada) {
  return cancelarFinanceiroEProducaoEvolucao({
    ...entrada,
    areaSistema: AREA_HARMONIZACAO,
  });
}

export async function registrarProducaoOdontologiaPlanoItem({
  cliente,
  pacienteId,
  planoId,
  itemId,
}) {
  if (!cliente) {
    throw criarErroProducao(
      "Cliente de banco não informado para registrar a produção.",
      500,
      "CLIENTE_PRISMA_PRODUCAO_NAO_INFORMADO",
    );
  }

  const item =
    await cliente
      .planoTratamentoOdontologicoItem
      .findFirst({
        where: {
          id:
            itemId,

          planoId,

          areaSistema:
            AREA_ODONTOLOGIA,

          plano: {
            areaSistema:
              AREA_ODONTOLOGIA,

            prontuario: {
              pacienteId,

              areaSistema:
                AREA_ODONTOLOGIA,
            },
          },
        },

        select: {
          id:
            true,

          status:
            true,

          concluidoEm:
            true,

          procedimentoId:
            true,

          procedimentoNome:
            true,

          profissionalResponsavelId:
            true,

          profissionalResponsavelNome:
            true,

          /* CONTA_INDIVIDUAL_INTEGRADA_PRODUCAO */
          contaReceber: {
            select: {
              id:
                true,
            },
          },

          quantidade:
            true,

          valorUnitario:
            true,

          desconto:
            true,

          acrescimo:
            true,

          valorTotal:
            true,

          denteNumero:
            true,

          faceDentaria:
            true,

          procedimento: {
            select: {
              id:
                true,

              nome:
                true,

              valorPadrao:
                true,

              tipoRepasseProfissional:
                true,

              percentualRepasseProfissional:
                true,

              valorFixoRepasseProfissional:
                true,

              baseCalculoRepasseProfissional:
                true,
            },
          },

          plano: {
            select: {
              id:
                true,

              profissionalResponsavelId:
                true,

              profissionalResponsavel: {
                select: {
                  id:
                    true,

                  nome:
                    true,

                  perfil:
                    true,

                  ativo:
                    true,
                },
              },

              prontuario: {
                select: {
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
          },
        },
      });

  if (!item) {
    throw criarErroProducao(
      "O item odontológico não foi encontrado para gerar a produção.",
      404,
      "ITEM_PRODUCAO_ODONTOLOGIA_NAO_ENCONTRADO",
    );
  }

  if (
    item.status !==
    "CONCLUIDO"
  ) {
    return null;
  }

  let profissional =
    null;

  if (
    item
      .profissionalResponsavelId
  ) {
    profissional =
      await cliente
        .usuario
        .findFirst({
          where: {
            id:
              item
                .profissionalResponsavelId,

            // Quem produz nem sempre é PROFISSIONAL: ADMIN (dona da
            // clínica) também produz e recebe repasse.
            perfil: {
              in: ["PROFISSIONAL", "ADMIN"],
            },

            ativo:
              true,

            OR: [
              { areasPermitidas: { has: AREA_ODONTOLOGIA } },
              { areasPermitidas: { isEmpty: true } },
            ],
          },

          select: {
            id:
              true,

            nome:
              true,

            perfil:
              true,

            ativo:
              true,
          },
        });

    if (!profissional) {
      throw criarErroProducao(
        "O profissional definido para este procedimento não possui acesso ativo a Odontologia.",
        422,
        "PROFISSIONAL_ITEM_PRODUCAO_INVALIDO",
      );
    }
  }
  else {
    profissional =
      item.plano
        .profissionalResponsavel;

    if (
      !profissional ||
      !profissional.ativo ||
      !["PROFISSIONAL", "ADMIN"].includes(profissional.perfil)
    ) {
      throw criarErroProducao(
        "Defina um profissional responsável no procedimento antes de concluí-lo.",
        422,
        "PROFISSIONAL_PRODUCAO_NAO_INFORMADO",
      );
    }
  }
  const paciente =
    item.plano
      .prontuario
      .paciente;

  if (!paciente) {
    throw criarErroProducao(
      "Paciente não encontrado para registrar a produção.",
      422,
      "PACIENTE_PRODUCAO_NAO_ENCONTRADO",
    );
  }

  const existente =
    await cliente
      .producaoProfissional
      .findUnique({
        where: {
          origem_origemRegistroId: {
            origem:
              ORIGEM_ODONTOLOGIA,

            origemRegistroId:
              item.id,
          },
        },
      });

  // Item lançado sem vínculo com o cadastro: resolve o procedimento
  // pelo nome na área para a regra de repasse não nascer "Sem repasse".
  let procedimentoCadastro = item.procedimento;
  if (!procedimentoCadastro && item.procedimentoNome) {
    procedimentoCadastro = await cliente.procedimento.findFirst({
      where: {
        nome: item.procedimentoNome,
        areaSistema: AREA_ODONTOLOGIA,
        ativo: true,
        deletedAt: null,
      },
      select: {
        id: true, nome: true, valorPadrao: true,
        tipoRepasseProfissional: true,
        percentualRepasseProfissional: true,
        valorFixoRepasseProfissional: true,
        baseCalculoRepasseProfissional: true,
      },
    }).catch(() => null);
  }

  if (existente) {
    const dados = dadosRepasseProducaoPrevista(existente, procedimentoCadastro);
    if (dados && cliente.producaoProfissional.update) {
      return cliente.producaoProfissional.update({
        where: { id: existente.id },
        data: {
          ...dados,
          procedimentoId: existente.procedimentoId ?? procedimentoCadastro?.id ?? null,
          contaReceberId: existente.contaReceberId ?? item.contaReceber?.id ?? null,
        },
      });
    }
    return existente;
  }

  validarConfiguracaoRepasse(
    procedimentoCadastro,
  );

  const quantidade =
    Number(
      item.quantidade,
    );

  const valorTabelaUnitario =
    procedimentoCadastro
      ?.valorPadrao !==
      undefined &&
    procedimentoCadastro
      ?.valorPadrao !==
      null
      ? Number(
          procedimentoCadastro
            .valorPadrao,
        )
      : Number(
          item.valorUnitario,
        );

  const valorTabela =
    arredondarMoeda(
      valorTabelaUnitario *
      quantidade,
    );

  const valorCobrado =
    arredondarMoeda(
      Number(
        item.valorTotal,
      ),
    );

  const repasse =
    calcularRepasse({
      procedimento:
        procedimentoCadastro,

      quantidade,

      valorTabela,

      valorCobrado,
    });
  /* CUSTOS_PROFISSIONAIS_PREVIOS_INTEGRADOS */
  const custosProfissionais =
    await cliente
      .custoProfissionalProcedimento
      .findMany({
        where: {
          itemPlanoId:
            item.id,

          status: {
            not:
              "CANCELADO",
          },
        },

        select: {
          id:
            true,

          valor:
            true,
        },
      });

  const valorCustosProfissionais =
    arredondarMoeda(
      custosProfissionais.reduce(
        (
          total,
          custo,
        ) =>
          total +
          Number(
            custo.valor,
          ),
        0,
      ),
    );

  const valorRepasseLiquido =
    arredondarMoeda(
      repasse.valorRepasse -
      valorCustosProfissionais,
    );

  const producao =
    await cliente
      .producaoProfissional
      .create({
      data: {
        areaSistema:
          AREA_ODONTOLOGIA,

        pacienteId:
          paciente.id,

        pacienteNome:
          paciente.nome,

        profissionalId:
          profissional.id,

        profissionalNome:
          profissional.nome,

        procedimentoId:
          item.procedimentoId ?? procedimentoCadastro?.id ?? null,

        procedimentoNome:
          item.procedimentoNome,

        origem:
          ORIGEM_ODONTOLOGIA,

        origemRegistroId:
          item.id,

        contaReceberId:
          item.contaReceber
            ?.id ??
          null,

        valorTabela,

        valorCobrado,

        tipoRepasseAplicado:
          repasse.tipo,

        percentualRepasseAplicado:
          repasse.percentual,

        valorFixoRepasseAplicado:
          repasse.valorFixo,

        baseCalculoRepasseAplicada:
          repasse.baseCalculo,

        valorBaseRepasse:
          repasse.valorBase,

        valorRepasse:
          repasse.valorRepasse,


        valorCustosProfissionais,

        valorRepasseLiquido,

        statusRepasse:
          "PREVISTO",

        produzidoEm:
          item.concluidoEm ??
          new Date(),

        dadosSnapshot: {
          origem:
            ORIGEM_ODONTOLOGIA,

          planoId:
            item.plano.id,

          itemId:
            item.id,

          contaReceberId:
            item.contaReceber
              ?.id ??
            null,

          pacienteId:
            paciente.id,

          pacienteNome:
            paciente.nome,

          profissionalId:
            profissional.id,

          profissionalNome:
            profissional.nome,

          procedimentoId:
            item.procedimentoId,

          procedimentoNome:
            item.procedimentoNome,

          quantidade,

          valorUnitario:
            Number(
              item.valorUnitario,
            ),

          valorTabelaUnitario,

          valorTabela,

          descontoItem:
            Number(
              item.desconto,
            ),

          acrescimoItem:
            Number(
              item.acrescimo,
            ),

          valorCobrado,

          denteNumero:
            item.denteNumero,

          faceDentaria:
            item.faceDentaria,

          tipoRepasse:
            repasse.tipo,

          percentualRepasse:
            repasse.percentual,

          valorFixoRepasse:
            repasse.valorFixo,

          baseCalculoRepasse:
            repasse.baseCalculo,

          valorBaseRepasse:
            repasse.valorBase,

          valorRepasse:
            repasse.valorRepasse,
        },
      },
    });

  if (custosProfissionais.length > 0) {
    await cliente
      .custoProfissionalProcedimento
      .updateMany({
        where: {
          id: {
            in:
              custosProfissionais.map(
                (custo) =>
                  custo.id,
              ),
          },
        },

        data: {
          producaoId:
            producao.id,
        },
      });
  }

  return producao;
}
