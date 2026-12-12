const AREA_ODONTOLOGIA =
  "ODONTOLOGIA";

const ORIGEM_ODONTOLOGIA =
  "ODONTOLOGIA_PLANO_ITEM";

const AREA_HARMONIZACAO = "HARMONIZACAO";
const ORIGEM_HARMONIZACAO = "HARMONIZACAO_EVOLUCAO";

function arredondarMoeda(
  valor,
) {
  const numero =
    Number(
      valor ??
      0,
    );

  return Math.round(
    (
      numero +
      Number.EPSILON
    ) *
    100,
  ) /
    100;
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
      "O procedimento possui uma configuracao percentual de repasse invalida.",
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
      "O procedimento possui uma configuracao de valor fixo de repasse invalida.",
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

  if (
    tipo ===
    "PERCENTUAL"
  ) {
    valorRepasse =
      arredondarMoeda(
        valorBase *
        (
          percentual /
          100
        ),
      );
  }

  if (
    tipo ===
    "VALOR_FIXO"
  ) {
    valorRepasse =
      arredondarMoeda(
        valorFixo *
        quantidade,
      );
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
// receber na aprovação. A evolução realizada dentro desse orçamento
// NÃO pode gerar uma segunda conta (cobrança duplicada): a produção é
// vinculada à conta existente. Só gera conta nova quando não há
// orçamento aprovado com conta para o procedimento, ou quando as
// sessões/quantidade do item já foram todas consumidas por evoluções.
async function buscarOrcamentoAprovadoVinculavel(cliente, { evolucao, procedimento }) {
  if (!cliente.orcamento?.findMany) return null;
  const orcamentos = await cliente.orcamento.findMany({
    where: {
      pacienteId: evolucao.pacienteId,
      areaSistema: AREA_HARMONIZACAO,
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
        areaSistema: AREA_HARMONIZACAO,
        origem: ORIGEM_HARMONIZACAO,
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

export async function registrarFinanceiroEProducaoHarmonizacao({
  cliente,
  evolucao,
  profissional,
}) {
  if (!cliente) {
    throw criarErroProducao(
      "Cliente de banco nao informado para registrar financeiro e producao.",
      500,
      "CLIENTE_PRISMA_PRODUCAO_NAO_INFORMADO",
    );
  }

  const existente = await cliente.producaoProfissional.findUnique({
    where: {
      origem_origemRegistroId: {
        origem: ORIGEM_HARMONIZACAO,
        origemRegistroId: evolucao.id,
      },
    },
    include: { contaReceber: true },
  });

  if (existente) {
    return {
      ...existente,
      orcamentoVinculadoId: existente.dadosSnapshot?.orcamentoId || null,
      contaReutilizada: Boolean(existente.dadosSnapshot?.orcamentoId),
      idempotente: true,
    };
  }

  const procedimento = await cliente.procedimento.findFirst({
    where: {
      id: evolucao.procedimentoId,
      areaSistema: AREA_HARMONIZACAO,
      ativo: true,
      deletedAt: null,
    },
  });

  if (!procedimento) {
    throw criarErroProducao(
      "Procedimento ativo da Harmonizacao nao encontrado.",
      422,
      "PROCEDIMENTO_HARMONIZACAO_INVALIDO",
    );
  }

  const usuarioProfissional = await cliente.usuario.findFirst({
    where: {
      id: profissional.id,
      ativo: true,
      areasPermitidas: { has: AREA_HARMONIZACAO },
    },
    select: { id: true, nome: true },
  });

  if (!usuarioProfissional) {
    throw criarErroProducao(
      "O profissional autenticado nao possui acesso ativo a Harmonizacao.",
      422,
      "PROFISSIONAL_HARMONIZACAO_INVALIDO",
    );
  }

  validarConfiguracaoRepasse(procedimento);
  const quantidade = Number(evolucao.quantidadeRealizada ?? 1) || 1;
  const valorTabela = arredondarMoeda(Number(procedimento.valorPadrao) * quantidade);
  const vinculo = await buscarOrcamentoAprovadoVinculavel(cliente, { evolucao, procedimento });
  // Dentro do orçamento aprovado, o valor cobrado é o combinado nele
  // (valor unitário do item), não o valor de tabela atual.
  const valorCobrado = vinculo
    ? arredondarMoeda(Number(vinculo.item.valorUnitario) * quantidade)
    : valorTabela;
  const repasse = calcularRepasse({ procedimento, quantidade, valorTabela, valorCobrado });
  const agora = new Date();

  const contaReceber = vinculo
    ? vinculo.contaReceber
    : await cliente.contaReceber.create({
    data: {
      areaSistema: AREA_HARMONIZACAO,
      pacienteId: evolucao.pacienteId,
      descricao: `Procedimento ${procedimento.nome} - evolucao ${evolucao.id}`,
      dataCompetencia: agora,
      valorTotal: valorCobrado,
      numeroParcelas: 1,
      status: "PENDENTE",
      observacoes: `Gerada automaticamente pela evolucao clinica ${evolucao.id}.`,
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
      areaSistema: AREA_HARMONIZACAO,
      pacienteId: evolucao.pacienteId,
      pacienteNome: evolucao.paciente.nome,
      profissionalId: usuarioProfissional.id,
      profissionalNome: usuarioProfissional.nome,
      procedimentoId: procedimento.id,
      procedimentoNome: procedimento.nome,
      origem: ORIGEM_HARMONIZACAO,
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
        origem: ORIGEM_HARMONIZACAO,
        evolucaoId: evolucao.id,
        quantidade,
        valorTabela,
        valorCobrado,
        orcamentoId: vinculo?.orcamento.id || null,
        contaReceberId: contaReceber.id,
        contaReutilizada: Boolean(vinculo),
      },
    },
    include: { contaReceber: true },
  });
  return {
    ...producao,
    orcamentoVinculadoId: vinculo?.orcamento.id || null,
    contaReutilizada: Boolean(vinculo),
    idempotente: false,
  };
}

export async function cancelarFinanceiroEProducaoHarmonizacao({
  cliente,
  evolucaoId,
  motivo,
}) {
  const producao = await cliente.producaoProfissional.findUnique({
    where: {
      origem_origemRegistroId: {
        origem: ORIGEM_HARMONIZACAO,
        origemRegistroId: evolucaoId,
      },
    },
    include: { contaReceber: { include: { pagamentos: true } } },
  });

  if (!producao || producao.statusRepasse === "CANCELADO") return producao;
  if (producao.statusRepasse !== "PREVISTO") {
    throw criarErroProducao(
      "A producao ja participa do fluxo de repasse e nao pode ser cancelada pela evolucao.",
      409,
      "PRODUCAO_HARMONIZACAO_NAO_CANCELAVEL",
    );
  }
  // Conta compartilhada do orçamento aprovado não é cancelada pela
  // evolução (ela pertence ao orçamento, não a esta evolução).
  const contaDoOrcamento = Boolean(
    producao.contaReceber?.orcamentoId
    || producao.dadosSnapshot?.orcamentoId,
  );
  if (!contaDoOrcamento && producao.contaReceber?.pagamentos?.length) {
    throw criarErroProducao(
      "A conta da evolucao possui pagamentos e deve ser estornada pelo Financeiro.",
      409,
      "FINANCEIRO_HARMONIZACAO_NAO_CANCELAVEL",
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

export async function registrarProducaoOdontologiaPlanoItem({
  cliente,
  pacienteId,
  planoId,
  itemId,
}) {
  if (!cliente) {
    throw criarErroProducao(
      "Cliente de banco nao informado para registrar a producao.",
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
      "O item odontologico nao foi encontrado para gerar a producao.",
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

            perfil:
              "PROFISSIONAL",

            ativo:
              true,

            areasPermitidas: {
              has:
                AREA_ODONTOLOGIA,
            },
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
        "O profissional definido para este procedimento nao possui acesso ativo a Odontologia.",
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
      profissional.perfil !==
        "PROFISSIONAL"
    ) {
      throw criarErroProducao(
        "Defina um profissional responsavel no procedimento antes de conclui-lo.",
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
      "Paciente nao encontrado para registrar a producao.",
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

  if (existente) {
    return existente;
  }

  validarConfiguracaoRepasse(
    item.procedimento,
  );

  const quantidade =
    Number(
      item.quantidade,
    );

  const valorTabelaUnitario =
    item.procedimento
      ?.valorPadrao !==
      undefined &&
    item.procedimento
      ?.valorPadrao !==
      null
      ? Number(
          item.procedimento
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
        item.procedimento,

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
          item.procedimentoId,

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
