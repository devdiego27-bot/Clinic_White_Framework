import {
  dadosRepasseProducaoPrevista,
} from "./repasse-procedimento.js";
import {
  avaliarRecebimentoConta,
  avisoReutilizacaoConta,
  buscarContasManuaisCompativeis,
  saldoContaCentavos,
  valorEfetivoConsumoCentavos,
  valorEfetivoItemCentavos,
} from "./cobranca-unica.service.js";
import { totalOrcamentoCentavos } from "./orcamento-unificado.service.js";
import {
  liberarProducoesDaContaQuitada,
  resolverContaDaProducao,
} from "./gestao-repasse-profissional.service.js";
import { preverEstornoEstoqueDoProcedimento } from "./consumo-procedimento.service.js";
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

  // Varredura 11: com desconto (cobrado < tabela) a base é sempre
  // o cobrado, nunca a tabela (conta 450 => repasse sobre 450).
  const temDesconto = (paraCentavos(valorCobrado) ?? 0)
    < (paraCentavos(valorTabela) ?? 0);
  const baseEfetiva = temDesconto ? "VALOR_COBRADO" : baseCalculo;
  const valorBase =
    baseEfetiva ===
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

    baseCalculo: baseEfetiva,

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

// ---------------------------------------------------------------------
// Varredura 11 — vínculo evolução <-> item de orçamento/plano.
//
// Causa-raiz do cancelamento que não bloqueava em produção: a
// varredura 10 só bloqueava quando a conta era "própria" da
// evolução; conta compartilhada do orçamento/plano (o caminho real:
// orçamento aprovado gera a conta, a evolução se vincula a ela)
// era isenta do bloqueio E da reversão. O teste local codificou a
// isenção como comportamento esperado, então a prova passou e a
// produção cancelou com R$ 150,00 recebidos sem reverter nada.
// Regra agora: QUALQUER recebimento em conta vinculada bloqueia.
// ---------------------------------------------------------------------

export function normalizarVinculoCobranca(entrada, evolucao = null) {
  const bruto = entrada && typeof entrada === "object" ? entrada : {};
  const texto = (valor) => {
    const limpo = String(valor ?? "").trim();
    return limpo || null;
  };
  const vinculo = {
    tipo: texto(bruto.tipo)?.toUpperCase() || null,
    orcamentoId: texto(bruto.orcamentoId),
    orcamentoItemId: texto(bruto.orcamentoItemId),
    planoId: texto(bruto.planoId ?? bruto.planoTratamentoOdontologicoId),
    planoItemId: texto(
      bruto.planoItemId ?? bruto.planoTratamentoOdontologicoItemId,
    ),
  };
  // Vínculo já gravado na evolução (rascunho salvo vinculado).
  if (!vinculo.orcamentoItemId && evolucao?.orcamentoItemId) {
    vinculo.orcamentoItemId = evolucao.orcamentoItemId;
  }
  if (!vinculo.planoItemId && evolucao?.planoTratamentoOdontologicoItemId) {
    vinculo.planoItemId = evolucao.planoTratamentoOdontologicoItemId;
  }
  if (vinculo.orcamentoItemId || vinculo.orcamentoId) {
    vinculo.tipo = "ORCAMENTO_ITEM";
  } else if (vinculo.planoItemId || vinculo.planoId) {
    vinculo.tipo = "PLANO_ITEM";
  } else {
    return null;
  }
  return vinculo;
}

function itemCorrespondeProcedimento(item, evolucao, procedimento) {
  if (!item) return false;
  if (item.procedimentoId && evolucao.procedimentoId) {
    return item.procedimentoId === evolucao.procedimentoId;
  }
  const nomeItem = String(
    item.procedimento || item.procedimentoNome || "",
  ).trim().toLowerCase();
  const nomeProcedimento = String(procedimento?.nome || "").trim().toLowerCase();
  return Boolean(nomeItem && nomeProcedimento && nomeItem === nomeProcedimento);
}

function totalOrcamentoSeguroCentavos(orcamento) {
  try {
    return totalOrcamentoCentavos({
      itens: orcamento.itens || [],
      desconto: orcamento.desconto,
      acrescimo: orcamento.acrescimo,
    });
  } catch {
    // Legado com desconto maior que o total: a conta existente é a
    // verdade do cobrado; sem conta, usa o subtotal sem clamp novo.
    if (orcamento.contaReceber?.valorTotal !== undefined) {
      return paraCentavos(orcamento.contaReceber.valorTotal) ?? 0;
    }
    return 0;
  }
}

export function totalPlanoSeguroCentavos(plano) {
  // Varredura 15: mesmo total canônico da lista/detalhe/conta
  // (subtotal dos itens - desconto geral + acréscimo geral).
  // Cortesia 500-500 = 0 (antes valorTotal 0 caía no calculado
  // sobre item já líquido do fechamento e a fatia saía -500).
  // Legado com desconto duplo (calculado negativo) resgata o
  // total gravado do detalhe, nunca fatia negativa.
  const subtotal = (plano.itens || [])
    .filter((item) => item.status !== "CANCELADO")
    .reduce((total, item) => total + (paraCentavos(item.valorTotal) ?? 0), 0);
  const calculado = subtotal
    - (paraCentavos(plano.desconto) ?? 0)
    + (paraCentavos(plano.acrescimo) ?? 0);
  if (calculado >= 0) return calculado;
  return Math.max(0, paraCentavos(plano.valorTotal) ?? 0);
}

async function consumoAnteriorItens(cliente, { evolucao, areaSistema }) {
  let producoes = [];
  if (cliente.producaoProfissional?.findMany) {
    producoes = await cliente.producaoProfissional.findMany({
      where: {
        pacienteId: evolucao.pacienteId,
        areaSistema,
        statusRepasse: { not: "CANCELADO" },
      },
      select: {
        id: true, origem: true, origemRegistroId: true,
        procedimentoId: true, dadosSnapshot: true, statusRepasse: true,
      },
    }).catch(() => []);
  }
  let evolucoes = [];
  if (cliente.evolucaoClinica?.findMany) {
    evolucoes = await cliente.evolucaoClinica.findMany({
      where: {
        pacienteId: evolucao.pacienteId,
        areaSistema,
        status: { in: ["FINALIZADA", "ASSINADA"] },
      },
      select: {
        id: true, procedimentoId: true, quantidadeRealizada: true,
        orcamentoItemId: true, planoTratamentoOdontologicoItemId: true,
      },
    }).catch(() => []);
  }
  return { producoes: producoes || [], evolucoes: evolucoes || [] };
}

function quantidadeConsumidaItem(candidato, consumo, evolucaoAtualId) {
  const { producoes, evolucoes } = consumo;
  const porEvolucao = new Map();
  for (const producao of producoes) {
    const snap = producao.dadosSnapshot || {};
    const ehItem = candidato.tipo === "ORCAMENTO_ITEM"
      ? snap.orcamentoItemId === candidato.orcamentoItemId
        || (!snap.orcamentoItemId
          && snap.orcamentoId === candidato.orcamentoId
          && producao.procedimentoId === candidato.procedimentoId)
      : snap.planoItemId === candidato.planoItemId
        || snap.planoTratamentoOdontologicoItemId === candidato.planoItemId;
    if (!ehItem) continue;
    const evolucaoId = snap.evolucaoId || producao.origemRegistroId;
    if (evolucaoId === evolucaoAtualId) continue;
    porEvolucao.set(
      evolucaoId,
      Math.max(porEvolucao.get(evolucaoId) || 0, Number(snap.quantidade) || 1),
    );
  }
  for (const evolucao of evolucoes) {
    if (evolucao.id === evolucaoAtualId || porEvolucao.has(evolucao.id)) continue;
    const ehItem = candidato.tipo === "ORCAMENTO_ITEM"
      ? evolucao.orcamentoItemId === candidato.orcamentoItemId
      : evolucao.planoTratamentoOdontologicoItemId === candidato.planoItemId;
    if (ehItem) {
      porEvolucao.set(evolucao.id, Number(evolucao.quantidadeRealizada) || 1);
    }
  }
  let consumido = [...porEvolucao.values()].reduce((a, b) => a + b, 0);
  if (candidato.tipo === "PLANO_ITEM" && candidato.item?.status === "CONCLUIDO") {
    consumido = Math.max(consumido, candidato.quantidadeItem);
  }
  return consumido;
}

function montarCandidato({
  tipo, origem, item, itens, totalCentavos, contaReceber,
  statusOrigem, quantidadeEvolucao, consumo, evolucao,
}) {
  const quantidadeItem = Number(item.quantidade) || 1;
  const fatiaCentavos = valorEfetivoItemCentavos({
    itens,
    itemId: item.id,
    totalCentavos,
  }) ?? 0;
  const candidato = {
    tipo,
    orcamentoId: tipo === "ORCAMENTO_ITEM" ? origem.id : null,
    orcamentoItemId: tipo === "ORCAMENTO_ITEM" ? item.id : null,
    planoId: tipo === "PLANO_ITEM" ? origem.id : null,
    planoItemId: tipo === "PLANO_ITEM" ? item.id : null,
    item,
    itens,
    origem,
    procedimentoId: item.procedimentoId || evolucao.procedimentoId || null,
    procedimentoNome: item.procedimento || item.procedimentoNome || null,
    statusOrigem,
    contaReceber: contaReceber && contaReceber.status !== "CANCELADA"
      ? contaReceber
      : null,
    quantidadeItem,
    fatiaItemCentavos: fatiaCentavos,
    valorEfetivoCentavos: valorEfetivoConsumoCentavos({
      fatiaItemCentavos: fatiaCentavos,
      quantidadeItem,
      quantidadeConsumida: quantidadeEvolucao,
    }),
  };
  candidato.quantidadeConsumida = quantidadeConsumidaItem(
    candidato, consumo, evolucao.id,
  );
  candidato.quantidadeRestante = Math.max(
    0, quantidadeItem - candidato.quantidadeConsumida,
  );
  return candidato;
}

export function vinculoCobrancaPublico(candidato) {
  if (!candidato) return null;
  return {
    tipo: candidato.tipo,
    orcamentoId: candidato.orcamentoId ?? null,
    orcamentoItemId: candidato.orcamentoItemId ?? null,
    planoId: candidato.planoId ?? null,
    planoItemId: candidato.planoItemId ?? null,
    procedimentoNome: candidato.procedimentoNome ?? null,
    statusOrigem: candidato.statusOrigem ?? null,
    contaReceberId: candidato.contaReceber?.id ?? null,
    quantidadeItem: candidato.quantidadeItem ?? null,
    quantidadeConsumida: candidato.quantidadeConsumida ?? null,
    quantidadeRestante: candidato.quantidadeRestante ?? null,
    valorEfetivo: deCentavos(candidato.valorEfetivoCentavos ?? 0),
    valorEfetivoCentavos: candidato.valorEfetivoCentavos ?? 0,
  };
}

// Itens abertos de orçamento/plano do mesmo paciente/área/
// procedimento que esta evolução poderia consumir. Orçamento
// RASCUNHO/ENVIADO e plano em elaboração também contam: finalizar
// avulso geraria a segunda cobrança quando aprovar.
export async function buscarCandidatosVinculoEvolucao(cliente, {
  evolucao, procedimento, areaSistema = AREA_HARMONIZACAO, quantidade = 1,
}) {
  const consumo = await consumoAnteriorItens(cliente, { evolucao, areaSistema });
  const candidatos = [];

  if (cliente.orcamento?.findMany) {
    const orcamentos = await cliente.orcamento.findMany({
      where: {
        pacienteId: evolucao.pacienteId,
        areaSistema,
        status: { in: ["RASCUNHO", "ENVIADO", "APROVADO", "CONCLUIDO"] },
      },
      include: {
        itens: true,
        contaReceber: { include: { parcelas: true, pagamentos: true } },
      },
      orderBy: [{ aprovadoEm: "desc" }, { createdAt: "desc" }],
    }).catch(() => []);
    for (const orcamento of orcamentos || []) {
      if (orcamento.pacienteId && orcamento.pacienteId !== evolucao.pacienteId) continue;
      if (orcamento.areaSistema && orcamento.areaSistema !== areaSistema) continue;
      if (["RECUSADO", "CANCELADO"].includes(orcamento.status)) continue;
      for (const item of orcamento.itens || []) {
        if (!itemCorrespondeProcedimento(item, evolucao, procedimento)) continue;
        candidatos.push(montarCandidato({
          tipo: "ORCAMENTO_ITEM",
          origem: orcamento,
          item,
          itens: orcamento.itens,
          totalCentavos: orcamento.contaReceber
            && orcamento.contaReceber.status !== "CANCELADA"
            ? (paraCentavos(orcamento.contaReceber.valorTotal)
              ?? totalOrcamentoSeguroCentavos(orcamento))
            : totalOrcamentoSeguroCentavos(orcamento),
          contaReceber: orcamento.contaReceber,
          statusOrigem: orcamento.status,
          quantidadeEvolucao: quantidade,
          consumo,
          evolucao,
        }));
      }
    }
  }

  if (areaSistema === AREA_ODONTOLOGIA
    && cliente.planoTratamentoOdontologico?.findMany) {
    const planos = await cliente.planoTratamentoOdontologico.findMany({
      where: {
        areaSistema: AREA_ODONTOLOGIA,
        status: { in: ["RASCUNHO", "EM_ANALISE", "APROVADO", "EM_EXECUCAO"] },
        prontuario: { pacienteId: evolucao.pacienteId },
      },
      include: {
        itens: { include: { contaReceber: { include: { parcelas: true, pagamentos: true } } } },
        contaReceberUnificada: { include: { parcelas: true, pagamentos: true } },
        prontuario: { select: { pacienteId: true } },
      },
      orderBy: [{ createdAt: "desc" }],
    }).catch(() => []);
    for (const plano of planos || []) {
      if (plano.prontuario?.pacienteId
        && plano.prontuario.pacienteId !== evolucao.pacienteId) continue;
      if (["RECUSADO", "CANCELADO", "CONCLUIDO"].includes(plano.status)) continue;
      for (const item of plano.itens || []) {
        if (item.status === "CANCELADO") continue;
        if (!itemCorrespondeProcedimento(item, evolucao, procedimento)) continue;
        const conta = item.contaReceber || plano.contaReceberUnificada || null;
        candidatos.push(montarCandidato({
          tipo: "PLANO_ITEM",
          origem: plano,
          item,
          itens: plano.itens,
          totalCentavos: conta && conta.status !== "CANCELADA"
            && plano.contaReceberUnificada?.id === conta.id
            ? (paraCentavos(conta.valorTotal) ?? totalPlanoSeguroCentavos(plano))
            : totalPlanoSeguroCentavos(plano),
          contaReceber: conta,
          statusOrigem: plano.status,
          quantidadeEvolucao: quantidade,
          consumo,
          evolucao,
        }));
      }
    }
  }
  return candidatos;
}

function erroVinculo(mensagem, codigo = "VINCULO_COBRANCA_INVALIDO", status = 422) {
  return criarErroProducao(mensagem, status, codigo);
}

async function resolverVinculoExplicito(cliente, {
  vinculo, evolucao, procedimento, areaSistema, quantidade,
}) {
  const consumo = await consumoAnteriorItens(cliente, { evolucao, areaSistema });
  if (vinculo.tipo === "ORCAMENTO_ITEM") {
    let item = null;
    let orcamento = null;
    if (vinculo.orcamentoItemId && cliente.orcamentoItem?.findFirst) {
      item = await cliente.orcamentoItem.findFirst({
        where: { id: vinculo.orcamentoItemId },
        include: {
          orcamento: {
            include: {
              itens: true,
              contaReceber: { include: { parcelas: true, pagamentos: true } },
            },
          },
        },
      }).catch(() => null);
      orcamento = item?.orcamento || null;
    } else if (vinculo.orcamentoId && cliente.orcamento?.findFirst) {
      orcamento = await cliente.orcamento.findFirst({
        where: { id: vinculo.orcamentoId },
        include: {
          itens: true,
          contaReceber: { include: { parcelas: true, pagamentos: true } },
        },
      }).catch(() => null);
      const compativeis = (orcamento?.itens || []).filter(
        (atual) => itemCorrespondeProcedimento(atual, evolucao, procedimento),
      );
      if (compativeis.length !== 1) {
        throw erroVinculo(
          "Informe orcamentoItemId: o orçamento não tem exatamente um item deste procedimento.",
        );
      }
      [item] = compativeis;
    }
    if (!item || !orcamento) {
      throw erroVinculo("Item de orçamento vinculado não encontrado.", "VINCULO_COBRANCA_NAO_ENCONTRADO", 404);
    }
    if (orcamento.pacienteId !== evolucao.pacienteId
      || orcamento.areaSistema !== areaSistema) {
      throw erroVinculo("O item de orçamento vinculado é de outro paciente ou de outra área.");
    }
    if (["RECUSADO", "CANCELADO"].includes(orcamento.status)) {
      throw erroVinculo("O orçamento vinculado está recusado/cancelado e não pode ser consumido.", "VINCULO_COBRANCA_ENCERRADO", 409);
    }
    if (!itemCorrespondeProcedimento(item, evolucao, procedimento)) {
      throw erroVinculo("O item de orçamento vinculado é de outro procedimento.");
    }
    return montarCandidato({
      tipo: "ORCAMENTO_ITEM",
      origem: orcamento,
      item,
      itens: orcamento.itens,
      totalCentavos: orcamento.contaReceber
        && orcamento.contaReceber.status !== "CANCELADA"
        ? (paraCentavos(orcamento.contaReceber.valorTotal)
          ?? totalOrcamentoSeguroCentavos(orcamento))
        : totalOrcamentoSeguroCentavos(orcamento),
      contaReceber: orcamento.contaReceber,
      statusOrigem: orcamento.status,
      quantidadeEvolucao: quantidade,
      consumo,
      evolucao,
    });
  }

  let item = null;
  let plano = null;
  if (vinculo.planoItemId && cliente.planoTratamentoOdontologicoItem?.findFirst) {
    item = await cliente.planoTratamentoOdontologicoItem.findFirst({
      where: { id: vinculo.planoItemId },
      include: {
        contaReceber: { include: { parcelas: true, pagamentos: true } },
        plano: {
          include: {
            itens: true,
            contaReceberUnificada: { include: { parcelas: true, pagamentos: true } },
            prontuario: { select: { pacienteId: true } },
          },
        },
      },
    }).catch(() => null);
    plano = item?.plano || null;
  } else if (vinculo.planoId && cliente.planoTratamentoOdontologico?.findFirst) {
    plano = await cliente.planoTratamentoOdontologico.findFirst({
      where: { id: vinculo.planoId },
      include: {
        itens: { include: { contaReceber: { include: { parcelas: true, pagamentos: true } } } },
        contaReceberUnificada: { include: { parcelas: true, pagamentos: true } },
        prontuario: { select: { pacienteId: true } },
      },
    }).catch(() => null);
    const compativeis = (plano?.itens || []).filter(
      (atual) => atual.status !== "CANCELADO"
        && itemCorrespondeProcedimento(atual, evolucao, procedimento),
    );
    if (compativeis.length !== 1) {
      throw erroVinculo(
        "Informe planoItemId: o plano não tem exatamente um item aberto deste procedimento.",
      );
    }
    [item] = compativeis;
  }
  if (!item || !plano) {
    throw erroVinculo("Item de plano vinculado não encontrado.", "VINCULO_COBRANCA_NAO_ENCONTRADO", 404);
  }
  if (plano.prontuario?.pacienteId !== evolucao.pacienteId
    || (plano.areaSistema && plano.areaSistema !== areaSistema)) {
    throw erroVinculo("O item de plano vinculado é de outro paciente ou de outra área.");
  }
  if (["RECUSADO", "CANCELADO"].includes(plano.status) || item.status === "CANCELADO") {
    throw erroVinculo("O plano/item vinculado está cancelado e não pode ser consumido.", "VINCULO_COBRANCA_ENCERRADO", 409);
  }
  if (!itemCorrespondeProcedimento(item, evolucao, procedimento)) {
    throw erroVinculo("O item de plano vinculado é de outro procedimento.");
  }
  const conta = item.contaReceber || plano.contaReceberUnificada || null;
  return montarCandidato({
    tipo: "PLANO_ITEM",
    origem: plano,
    item,
    itens: plano.itens,
    totalCentavos: conta && conta.status !== "CANCELADA"
      && plano.contaReceberUnificada?.id === conta.id
      ? (paraCentavos(conta.valorTotal) ?? totalPlanoSeguroCentavos(plano))
      : totalPlanoSeguroCentavos(plano),
    contaReceber: conta,
    statusOrigem: plano.status,
    quantidadeEvolucao: quantidade,
    consumo,
    evolucao,
  });
}

function erroConflitoVinculo(candidatos) {
  const erro = criarErroProducao(
    "Este procedimento já está orçado/planejado em aberto para o paciente. Finalizar a evolução avulsa geraria cobrança duplicada: vincule a evolução ao item (vinculoCobranca com orcamentoItemId ou planoItemId) ou confirme explicitamente que é uma cobrança distinta (confirmarCobrancaDistinta=true).",
    409,
    "COBRANCA_POSSIVEL_DUPLICADA",
  );
  erro.vinculosDisponiveis = candidatos.map(vinculoCobrancaPublico);
  erro.contasExistentes = candidatos
    .filter((candidato) => candidato.contaReceber)
    .map((candidato) => ({
      id: candidato.contaReceber.id,
      descricao: candidato.contaReceber.descricao,
      valorTotal: deCentavos(paraCentavos(candidato.contaReceber.valorTotal) ?? 0),
      status: candidato.contaReceber.status,
      origem: candidato.tipo === "ORCAMENTO_ITEM" ? "ORCAMENTO" : "PLANO_TRATAMENTO",
    }));
  erro.instrucaoVinculo = {
    campo: "vinculoCobranca",
    opcoes: ["{ orcamentoItemId }", "{ planoItemId }"],
    confirmarCobrancaDistinta: "confirmarCobrancaDistinta=true finaliza avulsa, sem consumir o item",
  };
  return erro;
}

// Produção/financeiro da evolução nas DUAS áreas: uma única conta e
// uma única produção por cobrança (regra única no topo de
// cobranca-unica.service.js). Vínculo explícito consome o item;
// candidato aberto sem vínculo é conflito confirmável (409), salvo
// o caso inequívoco já aprovado com conta (vincula sozinho e avisa).
export async function registrarFinanceiroEProducaoEvolucao({
  cliente,
  evolucao,
  profissional,
  areaSistema = AREA_HARMONIZACAO,
  vinculoCobranca = null,
  confirmarCobrancaDistinta = false,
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
    let atual = existente;
    // Legado reaproveitado sem contaReceberId: a conta do
    // orçamento/plano/evolução existe e passa a ser a conta da
    // produção (varredura 14 — nunca "Sem conta vinculada").
    if (!atual.contaReceberId && !["CANCELADO", "CORTESIA"].includes(atual.statusRepasse)) {
      const contaResolvida = await resolverContaDaProducao(cliente, atual)
        .catch(() => null);
      if (contaResolvida && cliente.producaoProfissional.update) {
        atual = await cliente.producaoProfissional.update({
          where: { id: atual.id },
          data: { contaReceberId: contaResolvida.id },
          include: { contaReceber: true },
        });
      }
    }
    if (existente.statusRepasse === "PREVISTO" && evolucao.procedimentoId) {
      const procedimentoAtual = await cliente.procedimento.findFirst({
        where: { id: evolucao.procedimentoId, areaSistema },
      }).catch(() => null);
      const dados = dadosRepasseProducaoPrevista(atual, procedimentoAtual);
      if (dados && cliente.producaoProfissional.update) {
        atual = await cliente.producaoProfissional.update({
          where: { id: existente.id },
          data: {
            ...dados,
            ...(atual.contaReceberId
              ? { contaReceberId: atual.contaReceberId }
              : {}),
          },
          include: { contaReceber: true },
        });
      }
    }
    // Conta reaproveitada já quitada antes do vínculo: repasse
    // previsto libera agora, sem esperar pagamento que não virá.
    if (atual.statusRepasse === "PREVISTO"
      && atual.contaReceber?.status === "PAGA"
      && atual.contaReceberId) {
      const liberadas = await liberarProducoesDaContaQuitada(
        cliente,
        atual.contaReceberId,
      ).catch(() => 0);
      if (liberadas > 0) {
        atual = { ...atual, statusRepasse: "LIBERADO", liberadoEm: new Date() };
      }
    }
    const snap = atual.dadosSnapshot || {};
    return {
      ...atual,
      cortesia: snap.cortesia === true
        || ((paraCentavos(atual.valorCobrado) ?? 0) === 0 && !atual.contaReceberId),
      orcamentoVinculadoId: snap.orcamentoId || null,
      planoVinculadoId: snap.planoId || null,
      vinculoCobranca: snap.vinculoTipo
        ? {
          tipo: snap.vinculoTipo,
          orcamentoId: snap.orcamentoId || null,
          orcamentoItemId: snap.orcamentoItemId || null,
          planoId: snap.planoId || null,
          planoItemId: snap.planoItemId || null,
          contaReceberId: atual.contaReceberId || null,
          valorEfetivo: deCentavos(paraCentavos(atual.valorCobrado) ?? 0),
        }
        : null,
      contaReutilizada: Boolean(
        snap.orcamentoId || snap.planoId || snap.contaManualReutilizada,
      ),
      origemContaReutilizada: snap.orcamentoId
        ? "ORCAMENTO"
        : snap.planoId
          ? "PLANO_TRATAMENTO"
          : snap.contaManualReutilizada
            ? "MANUAL"
            : null,
      avisoCobrancaUnica: snap.orcamentoId
        ? avisoReutilizacaoConta("ORCAMENTO")
        : snap.planoId
          ? avisoReutilizacaoConta("PLANO_TRATAMENTO")
          : snap.contaManualReutilizada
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
  const valorTabela = deCentavos(
    multiplicarCentavos(quantidade, procedimento.valorPadrao) ?? 0,
  );

  const vinculoExplicito = normalizarVinculoCobranca(vinculoCobranca, evolucao);
  let vinculo = null;
  if (vinculoExplicito) {
    vinculo = await resolverVinculoExplicito(cliente, {
      vinculo: vinculoExplicito,
      evolucao,
      procedimento,
      areaSistema,
      quantidade,
    });
    const itemPlanoConcluido = vinculo.tipo === "PLANO_ITEM"
      && vinculo.item?.status === "CONCLUIDO";
    if (!itemPlanoConcluido && vinculo.quantidadeRestante < quantidade) {
      const erro = criarErroProducao(
        "O item vinculado já foi totalmente consumido por evoluções/conclusão anteriores. Finalize sem vínculo confirmando cobrança distinta, ou escolha outro item.",
        409,
        "ITEM_VINCULADO_JA_CONSUMIDO",
      );
      erro.vinculosDisponiveis = [vinculoCobrancaPublico(vinculo)];
      throw erro;
    }
    if (itemPlanoConcluido) {
      // Item já concluído já tem produção (e conta) próprias: a
      // evolução vinculada é o registro clínico do mesmo ato, sem
      // segunda produção/conta.
      const producaoItem = await cliente.producaoProfissional.findUnique({
        where: {
          origem_origemRegistroId: {
            origem: ORIGEM_ODONTOLOGIA,
            origemRegistroId: vinculo.planoItemId,
          },
        },
        include: { contaReceber: true },
      }).catch(() => null);
      if (producaoItem && producaoItem.statusRepasse !== "CANCELADO") {
        await gravarVinculoNaEvolucao(cliente, evolucao.id, vinculo);
        return {
          ...producaoItem,
          orcamentoVinculadoId: null,
          planoVinculadoId: vinculo.planoId,
          vinculoCobranca: vinculoCobrancaPublico(vinculo),
          contaReutilizada: true,
          origemContaReutilizada: "PLANO_TRATAMENTO",
          avisoCobrancaUnica: avisoReutilizacaoConta("PLANO_TRATAMENTO"),
          producaoExistente: true,
          idempotente: true,
        };
      }
    }
  } else if (confirmarCobrancaDistinta !== true) {
    const candidatos = (await buscarCandidatosVinculoEvolucao(cliente, {
      evolucao, procedimento, areaSistema, quantidade,
    })).filter((candidato) => candidato.quantidadeRestante >= quantidade);
    if (candidatos.length === 1
      && (candidatos[0].contaReceber || candidatos[0].valorEfetivoCentavos === 0)
      && ["APROVADO", "CONCLUIDO", "EM_EXECUCAO"].includes(candidatos[0].statusOrigem)) {
      // Inequívoco e já cobrado na aprovação (ou cortesia aprovada
      // sem conta, varredura 15): consome o item sem gerar segunda
      // conta — nem conta de R$ 0,00 — avisando.
      [vinculo] = candidatos;
    } else if (candidatos.length > 0) {
      throw erroConflitoVinculo(candidatos);
    }
  }

  const valorCobrado = vinculo
    ? deCentavos(vinculo.valorEfetivoCentavos)
    : valorTabela;
  const repasseCalculado = calcularRepasse({
    procedimento, quantidade, valorTabela, valorCobrado,
  });
  const agora = new Date();
  // Varredura 15 (MÉDIA evolução cortesia): valor cobrado zero
  // sem conta reaproveitada é cortesia — NUNCA cria conta de
  // R$ 0,00 (que exibia PAGA) em nenhuma origem/área, e repasse
  // não nasce previsto sem cobrança (mesma regra da aprovação
  // cortesia que reverte produção/repasse).
  const cortesia = (paraCentavos(valorCobrado) ?? 0) === 0
    && !vinculo?.contaReceber;
  const repasse = cortesia
    ? { ...repasseCalculado, valorBase: 0, valorRepasse: 0 }
    : repasseCalculado;

  const contasManuais = vinculo || cortesia
    ? []
    : await buscarContasManuaisCompativeis(cliente, {
      pacienteId: evolucao.pacienteId,
      areaSistema,
      procedimentoNome: procedimento.nome,
      valorCentavos: paraCentavos(valorCobrado) ?? 0,
      referenciaEm: agora,
    });
  if (contasManuais.length > 1 && confirmarCobrancaDistinta !== true) {
    const erro = criarErroProducao(
      "Já existem mais de uma conta manual deste paciente com o mesmo procedimento e valor. Finalizar a evolução geraria outra cobrança duplicada: cancele/ajuste as contas duplicadas no financeiro do paciente e tente novamente.",
      409,
      "COBRANCA_POSSIVEL_DUPLICADA",
    );
    erro.contasExistentes = contasManuais.map((conta) => ({
      id: conta.id,
      descricao: conta.descricao,
      valorTotal: deCentavos(paraCentavos(conta.valorTotal) ?? 0),
      status: conta.status,
      origem: "MANUAL",
    }));
    throw erro;
  }
  const contaManual = contasManuais.length === 1 ? contasManuais[0] : null;
  const contaGeradaPelaEvolucao = !cortesia && !vinculo?.contaReceber && !contaManual;
  const contaReceber = cortesia
    ? null
    : vinculo?.contaReceber
    ? vinculo.contaReceber
    : contaManual
      ? contaManual
      : await cliente.contaReceber.create({
        data: {
          areaSistema,
          pacienteId: evolucao.pacienteId,
          evolucaoClinicaId: evolucao.id,
          // Conta nascida do consumo de item ainda sem conta da
          // aprovação: já nasce vinculada à origem, para a
          // aprovação adotar esta mesma conta (nunca a segunda).
          ...(vinculo?.tipo === "ORCAMENTO_ITEM"
            ? { orcamentoId: vinculo.orcamentoId }
            : {}),
          ...(vinculo?.tipo === "PLANO_ITEM"
            ? { planoTratamentoOdontologicoItemId: vinculo.planoItemId }
            : {}),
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

  if (vinculo) await gravarVinculoNaEvolucao(cliente, evolucao.id, vinculo);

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
      contaReceberId: contaReceber?.id ?? null,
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
      // Varredura 18: cortesia concluída é CORTESIA (terminal, sem
      // conta/sem repasse), nunca CANCELADO — cancelado é só o
      // cancelamento real do ato/conta.
      statusRepasse: cortesia ? "CORTESIA" : "PREVISTO",
      produzidoEm: agora,
      canceladoEm: null,
      observacoes: cortesia
        ? "Cortesia (valor zero): nenhuma conta a receber foi gerada e não há repasse."
        : null,
      dadosSnapshot: {
        origem: origemEvolucao,
        cortesia,
        evolucaoId: evolucao.id,
        quantidade,
        valorTabela,
        valorCobrado,
        vinculoTipo: vinculo?.tipo || null,
        orcamentoId: vinculo?.orcamentoId || null,
        orcamentoItemId: vinculo?.orcamentoItemId || null,
        planoId: vinculo?.planoId || null,
        planoItemId: vinculo?.planoItemId || null,
        contaReceberId: contaReceber?.id ?? null,
        contaReutilizada: Boolean(vinculo?.contaReceber || contaManual),
        contaManualReutilizada: Boolean(contaManual),
        contaGeradaPelaEvolucao,
        confirmarCobrancaDistinta: confirmarCobrancaDistinta === true,
      },
    },
    include: { contaReceber: true },
  });
  let producaoFinal = producao;
  if (contaReceber?.status === "PAGA") {
    const liberadas = await liberarProducoesDaContaQuitada(
      cliente,
      contaReceber.id,
    ).catch(() => 0);
    if (liberadas > 0) {
      producaoFinal = {
        ...producao,
        statusRepasse: "LIBERADO",
        liberadoEm: new Date(),
      };
    }
  }
  return {
    ...producaoFinal,
    cortesia,
    contaReceberId: contaReceber?.id ?? null,
    orcamentoVinculadoId: vinculo?.orcamentoId || null,
    planoVinculadoId: vinculo?.planoId || null,
    vinculoCobranca: vinculoCobrancaPublico(vinculo),
    contaReutilizada: Boolean(vinculo?.contaReceber || contaManual),
    origemContaReutilizada: vinculo?.contaReceber
      ? (vinculo.tipo === "ORCAMENTO_ITEM" ? "ORCAMENTO" : "PLANO_TRATAMENTO")
      : contaManual
        ? "MANUAL"
        : null,
    avisoCobrancaUnica: cortesia
      ? "Cortesia (valor zero): nenhuma conta a receber foi gerada."
      : vinculo?.contaReceber
      ? avisoReutilizacaoConta(
        vinculo.tipo === "ORCAMENTO_ITEM" ? "ORCAMENTO" : "PLANO_TRATAMENTO",
      )
      : contaManual
        ? avisoReutilizacaoConta("MANUAL")
        : null,
    idempotente: false,
  };
}

async function gravarVinculoNaEvolucao(cliente, evolucaoId, vinculo) {
  if (!cliente.evolucaoClinica?.update || !vinculo) return;
  await cliente.evolucaoClinica.update({
    where: { id: evolucaoId },
    data: {
      orcamentoItemId: vinculo.orcamentoItemId || null,
      planoTratamentoOdontologicoItemId: vinculo.planoItemId || null,
    },
  });
}

export async function registrarFinanceiroEProducaoHarmonizacao(entrada) {
  return registrarFinanceiroEProducaoEvolucao({
    ...entrada,
    areaSistema: AREA_HARMONIZACAO,
  });
}

// Contas relacionadas a uma evolução: a da produção, a gerada por
// ela, a do orçamento/plano/item vinculado e a de orçamento/plano
// aberto do mesmo procedimento/paciente (legado duplicado). Cada
// uma marcada se seria cancelada (só a gerada pela evolução) ou
// preservada (orçamento/plano/manual).
async function buscarContasRelacionadasEvolucao(cliente, {
  evolucaoId, evolucao = null, producao = null, areaSistema,
}) {
  const contas = new Map();
  const adicionar = (conta, origem, seraCancelada) => {
    if (!conta?.id) return;
    const atual = contas.get(conta.id);
    if (atual) {
      atual.seraCancelada = atual.seraCancelada || seraCancelada;
      if (origem !== "RELACIONADA") atual.origem = origem;
      // Versão com parcelas/pagamentos vence a versão rasa.
      if ((conta.parcelas || conta.pagamentos)
        && !(atual.conta.parcelas || atual.conta.pagamentos)) {
        atual.conta = conta;
      }
      return;
    }
    contas.set(conta.id, { conta, origem, seraCancelada });
  };
  const include = { parcelas: true, pagamentos: true };
  const buscarConta = async (where) => {
    if (!cliente.contaReceber?.findFirst) return null;
    return cliente.contaReceber.findFirst({ where, include }).catch(() => null);
  };

  const snap = producao?.dadosSnapshot || {};
  if (producao?.contaReceber) {
    const gerada = snap.contaGeradaPelaEvolucao === true
      || (!snap.contaManualReutilizada
        && snap.contaGeradaPelaEvolucao !== false
        && !snap.orcamentoId && !snap.planoId && !snap.planoItemId
        && !producao.contaReceber.orcamentoId
        && !producao.contaReceber.planoTratamentoOdontologicoId
        && !producao.contaReceber.planoTratamentoOdontologicoItemId);
    adicionar(
      producao.contaReceber,
      snap.orcamentoId
        ? "ORCAMENTO"
        : snap.planoId
          ? "PLANO_TRATAMENTO"
          : snap.contaManualReutilizada
            ? "MANUAL"
            : "EVOLUCAO",
      gerada,
    );
  }
  adicionar(
    await buscarConta({ evolucaoClinicaId: evolucaoId }),
    "EVOLUCAO",
    !snap.contaManualReutilizada,
  );
  if (snap.orcamentoId) {
    adicionar(await buscarConta({ orcamentoId: snap.orcamentoId }), "ORCAMENTO", false);
  }
  if (snap.planoId) {
    adicionar(
      await buscarConta({ planoTratamentoOdontologicoId: snap.planoId }),
      "PLANO_TRATAMENTO",
      false,
    );
  }
  if (snap.planoItemId) {
    adicionar(
      await buscarConta({ planoTratamentoOdontologicoItemId: snap.planoItemId }),
      "PLANO_TRATAMENTO",
      snap.contaGeradaPelaEvolucao === true,
    );
  }
  // Vínculo gravado na evolução (item -> conta da origem).
  if (evolucao?.orcamentoItemId && cliente.orcamentoItem?.findFirst) {
    const item = await cliente.orcamentoItem.findFirst({
      where: { id: evolucao.orcamentoItemId },
      include: { orcamento: { include: { contaReceber: { include } } } },
    }).catch(() => null);
    adicionar(item?.orcamento?.contaReceber, "ORCAMENTO", false);
  }
  if (evolucao?.planoTratamentoOdontologicoItemId
    && cliente.planoTratamentoOdontologicoItem?.findFirst) {
    const item = await cliente.planoTratamentoOdontologicoItem.findFirst({
      where: { id: evolucao.planoTratamentoOdontologicoItemId },
      include: {
        contaReceber: { include },
        plano: { include: { contaReceberUnificada: { include } } },
      },
    }).catch(() => null);
    adicionar(item?.contaReceber, "PLANO_TRATAMENTO", false);
    adicionar(item?.plano?.contaReceberUnificada, "PLANO_TRATAMENTO", false);
  }
  // Legado: orçamento/plano aberto do mesmo procedimento/paciente
  // com conta — se houve recebimento lá, cancelar a evolução não
  // pode fingir que o dinheiro não existe.
  if (evolucao?.procedimentoId && evolucao?.pacienteId) {
    const procedimento = cliente.procedimento?.findFirst
      ? await cliente.procedimento.findFirst({
        where: { id: evolucao.procedimentoId, areaSistema },
        select: { id: true, nome: true },
      }).catch(() => null)
      : null;
    const candidatos = await buscarCandidatosVinculoEvolucao(cliente, {
      evolucao,
      procedimento: procedimento || { id: evolucao.procedimentoId, nome: "" },
      areaSistema,
      quantidade: Number(evolucao.quantidadeRealizada) || 1,
    }).catch(() => []);
    for (const candidato of candidatos) {
      adicionar(
        candidato.contaReceber,
        candidato.tipo === "ORCAMENTO_ITEM" ? "ORCAMENTO" : "PLANO_TRATAMENTO",
        false,
      );
    }
  }
  return [...contas.values()];
}

function resumirContaCancelamento({ conta, origem, seraCancelada }) {
  const recebimento = avaliarRecebimentoConta(conta);
  const totalCentavos = paraCentavos(conta.valorTotal) ?? 0;
  return {
    id: conta.id,
    descricao: conta.descricao ?? null,
    origem,
    status: conta.status ?? null,
    valorTotal: deCentavos(totalCentavos),
    valorTotalCentavos: totalCentavos,
    recebido: recebimento.recebido,
    recebidoCentavos: recebimento.recebidoCentavos,
    saldo: deCentavos(saldoContaCentavos(conta)),
    saldoCentavos: saldoContaCentavos(conta),
    seraCancelada: Boolean(seraCancelada) && conta.status !== "CANCELADA",
    parcelas: (conta.parcelas || []).map((parcela) => {
      const valorCentavos = paraCentavos(parcela.valor) ?? 0;
      const pagoCentavos = paraCentavos(parcela.valorPago) ?? 0;
      return {
        numero: parcela.numero ?? null,
        valor: deCentavos(valorCentavos),
        valorPago: deCentavos(pagoCentavos),
        saldo: deCentavos(
          String(parcela.status || "").toUpperCase().startsWith("CANCELAD")
            || String(conta.status || "").toUpperCase().startsWith("CANCELAD")
            ? 0
            : Math.max(0, valorCentavos - pagoCentavos),
        ),
        status: parcela.status ?? null,
      };
    }),
  };
}

// Prévia real do cancelamento para o diálogo (nada genérico):
// estoque a devolver, conta(s), produção, repasse e recebido.
export async function preverCancelamentoEvolucao({
  cliente, evolucao, areaSistema = AREA_HARMONIZACAO,
}) {
  const producao = await cliente.producaoProfissional.findUnique({
    where: {
      origem_origemRegistroId: {
        origem: origemEvolucaoArea(areaSistema),
        origemRegistroId: evolucao.id,
      },
    },
    include: { contaReceber: { include: { parcelas: true, pagamentos: true } } },
  }).catch(() => null);
  const relacionadas = await buscarContasRelacionadasEvolucao(cliente, {
    evolucaoId: evolucao.id, evolucao, producao, areaSistema,
  });
  const contas = relacionadas.map(resumirContaCancelamento);
  const recebidoCentavos = contas.reduce(
    (total, conta) => total + conta.recebidoCentavos, 0,
  );
  const bloqueadoPorRecebimento = relacionadas.some(
    ({ conta }) => avaliarRecebimentoConta(conta).temRecebimento,
  );
  const estoque = await preverEstornoEstoqueDoProcedimento({
    cliente,
    areaSistema,
    origemTipo: `${areaSistema}_EVOLUCAO`,
    origemRegistroId: evolucao.id,
  }).catch(() => ({ itens: [], pendencias: [], jaEstornado: false }));
  const snap = producao?.dadosSnapshot || {};
  return {
    evolucaoId: evolucao.id,
    areaSistema,
    podeCancelar: !bloqueadoPorRecebimento
      && (!producao || ["PREVISTO", "CANCELADO", "CORTESIA"].includes(producao.statusRepasse)),
    bloqueadoPorRecebimento,
    motivoBloqueio: bloqueadoPorRecebimento
      ? "Já existe valor recebido na conta vinculada a esta evolução. Estorne o pagamento no Financeiro e depois cancele a evolução."
      : producao && !["PREVISTO", "CANCELADO", "CORTESIA"].includes(producao.statusRepasse)
        ? "A produção já participa do fluxo de repasse e não pode ser cancelada pela evolução."
        : null,
    recebido: {
      valor: deCentavos(recebidoCentavos),
      valorCentavos: recebidoCentavos,
    },
    contas,
    producao: producao
      ? {
        id: producao.id,
        statusRepasse: producao.statusRepasse,
        valorCobrado: deCentavos(paraCentavos(producao.valorCobrado) ?? 0),
        valorTabela: deCentavos(paraCentavos(producao.valorTabela) ?? 0),
        seraCancelada: ["PREVISTO", "CORTESIA"].includes(producao.statusRepasse),
      }
      : null,
    repasse: producao
      ? {
        valor: deCentavos(paraCentavos(producao.valorRepasse) ?? 0),
        valorLiquido: deCentavos(paraCentavos(producao.valorRepasseLiquido) ?? 0),
        percentual: producao.percentualRepasseAplicado ?? null,
        tipo: producao.tipoRepasseAplicado ?? null,
        status: producao.statusRepasse,
        seraCancelado: ["PREVISTO", "CORTESIA"].includes(producao.statusRepasse),
      }
      : null,
    estoque,
    vinculoCobranca: snap.vinculoTipo
      ? {
        tipo: snap.vinculoTipo,
        orcamentoId: snap.orcamentoId || null,
        orcamentoItemId: snap.orcamentoItemId || null,
        planoId: snap.planoId || null,
        planoItemId: snap.planoItemId || null,
      }
      : normalizarVinculoCobranca(null, evolucao),
  };
}

export async function cancelarFinanceiroEProducaoEvolucao({
  cliente,
  evolucaoId,
  evolucao = null,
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

  const relacionadas = await buscarContasRelacionadasEvolucao(cliente, {
    evolucaoId, evolucao, producao, areaSistema,
  });
  // QUALQUER recebimento em conta vinculada bloqueia (varredura
  // 11) — própria, orçamento, plano ou manual, nas duas áreas.
  const comRecebimento = relacionadas.filter(
    ({ conta }) => avaliarRecebimentoConta(conta).temRecebimento,
  );
  if (comRecebimento.length) {
    const recebidoCentavos = comRecebimento.reduce(
      (total, { conta }) => total + avaliarRecebimentoConta(conta).recebidoCentavos,
      0,
    );
    const erro = criarErroProducao(
      `A conta vinculada a esta evolução já possui ${deCentavos(recebidoCentavos).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })} recebido e não pode ser cancelada junto. Estorne o pagamento no Financeiro e depois cancele a evolução.`,
      409,
      "FINANCEIRO_EVOLUCAO_NAO_CANCELAVEL",
    );
    erro.contasComRecebimento = comRecebimento.map(resumirContaCancelamento);
    erro.detalhesCancelamento = {
      bloqueadoPorRecebimento: true,
      recebido: {
        valor: deCentavos(recebidoCentavos),
        valorCentavos: recebidoCentavos,
      },
      contas: relacionadas.map(resumirContaCancelamento),
    };
    throw erro;
  }

  if (producao && !["PREVISTO", "CANCELADO", "CORTESIA"].includes(producao.statusRepasse)) {
    throw criarErroProducao(
      "A produção já participa do fluxo de repasse e não pode ser cancelada pela evolução.",
      409,
      "PRODUCAO_EVOLUCAO_NAO_CANCELAVEL",
    );
  }

  const agora = new Date();
  const contasCanceladas = [];
  const contasPreservadas = [];
  for (const relacionada of relacionadas) {
    const { conta, seraCancelada } = relacionada;
    if (seraCancelada && conta.status !== "CANCELADA") {
      if (cliente.parcelaReceber?.updateMany) {
        await cliente.parcelaReceber.updateMany({
          where: { contaReceberId: conta.id },
          data: { status: "CANCELADA", observacoes: motivo },
        });
      }
      await cliente.contaReceber.update({
        where: { id: conta.id },
        data: { status: "CANCELADA", observacoes: motivo },
      });
      contasCanceladas.push(conta.id);
    } else if (conta.status !== "CANCELADA") {
      contasPreservadas.push(conta.id);
    }
  }

  const cancelamentoFinanceiro = {
    contasCanceladas,
    contasPreservadas,
    recebido: 0,
    recebidoCentavos: 0,
    jaCancelado: producao?.statusRepasse === "CANCELADO",
  };
  if (!producao) {
    return {
      id: null,
      statusRepasse: "CANCELADO",
      cancelamentoFinanceiro,
    };
  }
  if (producao.statusRepasse === "CANCELADO") {
    // Idempotente: segundo cancelamento não reverte de novo.
    return { ...producao, cancelamentoFinanceiro };
  }
  const atualizada = await cliente.producaoProfissional.update({
    where: { id: producao.id },
    data: {
      statusRepasse: "CANCELADO",
      canceladoEm: agora,
      observacoes: motivo,
    },
  });
  return { ...atualizada, cancelamentoFinanceiro };
}

export async function cancelarFinanceiroEProducaoHarmonizacao(entrada) {
  return cancelarFinanceiroEProducaoEvolucao({
    ...entrada,
    areaSistema: AREA_HARMONIZACAO,
  });
}

// Cancelamento da conclusão de item do plano (mesma regra):
// recebimento em conta do item/plano/produção bloqueia 409; sem
// recebimento cancela produção e a conta do item, preservando a
// conta compartilhada do plano aprovado.
export async function cancelarFinanceiroEProducaoItemPlano({
  cliente, itemId, planoId = null, motivo,
}) {
  const producao = await cliente.producaoProfissional.findUnique({
    where: {
      origem_origemRegistroId: {
        origem: ORIGEM_ODONTOLOGIA,
        origemRegistroId: itemId,
      },
    },
    include: { contaReceber: { include: { parcelas: true, pagamentos: true } } },
  }).catch(() => null);
  const include = { parcelas: true, pagamentos: true };
  const contas = new Map();
  const adicionar = (conta, origem, seraCancelada) => {
    if (!conta?.id) return;
    const atual = contas.get(conta.id);
    if (atual) {
      atual.seraCancelada = atual.seraCancelada || seraCancelada;
      return;
    }
    contas.set(conta.id, { conta, origem, seraCancelada });
  };
  if (producao?.contaReceber) {
    const ehContaPlano = Boolean(
      producao.contaReceber.planoTratamentoOdontologicoId,
    );
    adicionar(
      producao.contaReceber,
      ehContaPlano ? "PLANO_TRATAMENTO" : "FECHAMENTO_PROCEDIMENTO",
      !ehContaPlano,
    );
  }
  if (cliente.contaReceber?.findFirst) {
    adicionar(
      await cliente.contaReceber.findFirst({
        where: { planoTratamentoOdontologicoItemId: itemId },
        include,
      }).catch(() => null),
      "FECHAMENTO_PROCEDIMENTO",
      true,
    );
    if (planoId) {
      adicionar(
        await cliente.contaReceber.findFirst({
          where: { planoTratamentoOdontologicoId: planoId },
          include,
        }).catch(() => null),
        "PLANO_TRATAMENTO",
        false,
      );
    }
  }
  const relacionadas = [...contas.values()];
  const comRecebimento = relacionadas.filter(
    ({ conta }) => avaliarRecebimentoConta(conta).temRecebimento,
  );
  if (comRecebimento.length) {
    const recebidoCentavos = comRecebimento.reduce(
      (total, { conta }) => total + avaliarRecebimentoConta(conta).recebidoCentavos,
      0,
    );
    const erro = criarErroProducao(
      `A conta vinculada a este procedimento já possui ${deCentavos(recebidoCentavos).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })} recebido e não pode ser cancelada junto. Estorne o pagamento no Financeiro e depois cancele a conclusão.`,
      409,
      "FINANCEIRO_ITEM_PLANO_NAO_CANCELAVEL",
    );
    erro.contasComRecebimento = comRecebimento.map(resumirContaCancelamento);
    throw erro;
  }
  if (producao && !["PREVISTO", "CANCELADO", "CORTESIA"].includes(producao.statusRepasse)) {
    throw criarErroProducao(
      "A produção já participa do fluxo de repasse e não pode ser cancelada pelo item do plano.",
      409,
      "PRODUCAO_ITEM_PLANO_NAO_CANCELAVEL",
    );
  }
  const contasCanceladas = [];
  const contasPreservadas = [];
  for (const { conta, seraCancelada } of relacionadas) {
    if (seraCancelada && conta.status !== "CANCELADA") {
      if (cliente.parcelaReceber?.updateMany) {
        await cliente.parcelaReceber.updateMany({
          where: { contaReceberId: conta.id },
          data: { status: "CANCELADA", observacoes: motivo },
        });
      }
      await cliente.contaReceber.update({
        where: { id: conta.id },
        data: { status: "CANCELADA", observacoes: motivo },
      });
      contasCanceladas.push(conta.id);
    } else if (conta.status !== "CANCELADA") {
      contasPreservadas.push(conta.id);
    }
  }
  let producaoAtualizada = producao;
  const jaCancelado = producao?.statusRepasse === "CANCELADO";
  // Cancelamento real da conclusão: PREVISTO e CORTESIA viram
  // CANCELADO (distinto da cortesia concluída, varredura 18).
  if (producao && ["PREVISTO", "CORTESIA"].includes(producao.statusRepasse)) {
    producaoAtualizada = await cliente.producaoProfissional.update({
      where: { id: producao.id },
      data: {
        statusRepasse: "CANCELADO",
        canceladoEm: new Date(),
        observacoes: motivo,
      },
    });
  }
  return {
    producao: producaoAtualizada,
    contasCanceladas,
    contasPreservadas,
    jaCancelado,
  };
}

// Valor efetivo do item do plano para fechamento/produção: fatia
// do total do plano (com desconto) ou da conta do plano aprovado.
export async function valorEfetivoItemPlanoCentavos(cliente, {
  planoId, itemId, contaPlano = null,
}) {
  if (!cliente.planoTratamentoOdontologico?.findFirst) return null;
  const plano = await cliente.planoTratamentoOdontologico.findFirst({
    where: { id: planoId },
    include: { itens: true },
  }).catch(() => null);
  if (!plano?.itens?.length) return null;
  const totalCentavos = contaPlano && contaPlano.status !== "CANCELADA"
    ? (paraCentavos(contaPlano.valorTotal) ?? totalPlanoSeguroCentavos(plano))
    : totalPlanoSeguroCentavos(plano);
  return valorEfetivoItemCentavos({
    itens: plano.itens,
    itemId,
    totalCentavos,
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
              id: true,
              valorTotal: true,
              status: true,
              planoTratamentoOdontologicoId: true,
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

              desconto: true,
              acrescimo: true,
              valorTotal: true,
              itens: {
                select: {
                  id: true, status: true, quantidade: true,
                  valorUnitario: true, desconto: true,
                  acrescimo: true, valorTotal: true,
                },
              },
              contaReceberUnificada: {
                select: { id: true, valorTotal: true, status: true },
              },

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

  // Varredura 11: produção sobre a fatia do item no total do plano
  // com desconto (conta do plano 450 => produção 450), nunca sobre
  // o valorTotal bruto do item (500).
  const contaPlano = item.plano?.contaReceberUnificada || null;
  const fatiaCentavos = item.plano?.itens?.length
    ? valorEfetivoItemCentavos({
      itens: item.plano.itens,
      itemId: item.id,
      totalCentavos: contaPlano && contaPlano.status !== "CANCELADA"
        ? (paraCentavos(contaPlano.valorTotal)
          ?? totalPlanoSeguroCentavos(item.plano))
        : totalPlanoSeguroCentavos(item.plano),
    })
    : null;
  const valorCobradoEfetivo = fatiaCentavos !== null
    ? deCentavos(fatiaCentavos)
    : arredondarMoeda(Number(item.valorTotal));

  if (existente) {
    const dados = dadosRepasseProducaoPrevista(
      existente, procedimentoCadastro, { valorCobrado: valorCobradoEfetivo },
    );
    // Conta do item/plano aprovada depois da conclusão vincula à
    // produção mesmo quando o repasse previsto não muda (antes o
    // vínculo só era gravado junto com a mudança de repasse e a
    // produção ficava "Sem conta vinculada" — varredura 14).
    const contaVinculavelId = ["CANCELADO", "CORTESIA"].includes(existente.statusRepasse)
      ? existente.contaReceberId ?? null
      : existente.contaReceberId
        ?? item.contaReceber?.id
        ?? (contaPlano?.status !== "CANCELADA" ? contaPlano?.id : null)
        ?? null;
    const precisaVincular = !existente.contaReceberId && contaVinculavelId;
    let atualizada = existente;
    if ((dados || precisaVincular) && cliente.producaoProfissional.update) {
      atualizada = await cliente.producaoProfissional.update({
        where: { id: existente.id },
        data: {
          ...(dados || {}),
          procedimentoId: existente.procedimentoId ?? procedimentoCadastro?.id ?? null,
          contaReceberId: contaVinculavelId,
        },
      });
    }
    const statusContaVinculada = item.contaReceber?.id === contaVinculavelId
      ? item.contaReceber?.status
      : contaPlano?.id === contaVinculavelId
        ? contaPlano?.status
        : null;
    if (atualizada.statusRepasse === "PREVISTO"
      && statusContaVinculada === "PAGA" && contaVinculavelId) {
      const liberadas = await liberarProducoesDaContaQuitada(
        cliente,
        contaVinculavelId,
      ).catch(() => 0);
      if (liberadas > 0) {
        atualizada = {
          ...atualizada,
          statusRepasse: "LIBERADO",
          liberadoEm: new Date(),
        };
      }
    }
    return {
      ...atualizada,
      cortesia: atualizada.statusRepasse === "CORTESIA",
    };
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

  const valorCobrado = valorCobradoEfetivo;
  // Varredura 15: item de plano cortesia (fatia zero, sem conta
  // ativa) não cria conta nem repasse previsto fantasma.
  const cortesiaPlanoItem = (paraCentavos(valorCobrado) ?? 0) === 0
    && !(item.contaReceber && item.contaReceber.status !== "CANCELADA")
    && !(contaPlano && contaPlano.status !== "CANCELADA");
  const repasseCalculado =
    calcularRepasse({
      procedimento:
        procedimentoCadastro,

      quantidade,

      valorTabela,

      valorCobrado,
    });
  const repasse = cortesiaPlanoItem
    ? { ...repasseCalculado, valorBase: 0, valorRepasse: 0 }
    : repasseCalculado;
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

  const valorRepasseLiquido = cortesiaPlanoItem
    ? 0
    : arredondarMoeda(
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

        // Cortesia não aponta para conta (nem cancelada): sem
        // conta a receber é parte da definição (varredura 18).
        contaReceberId: cortesiaPlanoItem
          ? null
          : item.contaReceber
            ?.id ??
            contaPlano?.id ??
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
          cortesiaPlanoItem ? "CORTESIA" : "PREVISTO",

        produzidoEm:
          item.concluidoEm ??
          new Date(),

        canceladoEm: null,

        observacoes:
          cortesiaPlanoItem
            ? "Cortesia (valor zero): nenhuma conta a receber foi gerada e não há repasse."
            : null,

        dadosSnapshot: {
          origem:
            ORIGEM_ODONTOLOGIA,

          planoId:
            item.plano.id,

          itemId:
            item.id,

          cortesia:
            cortesiaPlanoItem,

          contaReceberId: cortesiaPlanoItem
            ? null
            : item.contaReceber
              ?.id ??
              contaPlano?.id ??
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

  let producaoFinal = producao;
  const contaNovaId = item.contaReceber?.id ?? contaPlano?.id ?? null;
  const statusContaNova = item.contaReceber?.id === contaNovaId
    ? item.contaReceber?.status
    : contaPlano?.status;
  if (contaNovaId && statusContaNova === "PAGA") {
    const liberadas = await liberarProducoesDaContaQuitada(
      cliente,
      contaNovaId,
    ).catch(() => 0);
    if (liberadas > 0) {
      producaoFinal = {
        ...producao,
        statusRepasse: "LIBERADO",
        liberadoEm: new Date(),
      };
    }
  }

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

  return {
    ...producaoFinal,
    cortesia: cortesiaPlanoItem,
  };
}
