// Cobrança única (varredura 5): regras conservadoras para evolução,
// fechamento de procedimento e orçamento manual NÃO gerarem duas
// ContaReceber para o mesmo paciente/procedimento/área.
//
// Ordem de preferência (vínculo explícito sempre vence heurística):
//   1. conta já vinculada (orcamentoId / planoTratamentoOdontologicoId /
//      planoTratamentoOdontologicoItemId / evolucaoClinicaId);
//   2. conta do orçamento aprovado / plano aprovado do procedimento;
//   3. conta manual compatível pela regra conservadora abaixo.
//
// Regra conservadora manual x evolução/fechamento (documentada):
// só reutiliza/adota quando TODOS valem: mesmo paciente, mesma área,
// conta não cancelada, sem nenhum vínculo explícito, valor total
// exatamente igual (centavos), descrição contendo o nome do
// procedimento (sem caixa/acentos), competência dentro da janela
// [-90 dias, +1 dia] da referência, conta ainda sem produção
// vinculada e exatamente UM candidato. Zero ou 2+ candidatos =>
// não junta nada (cobranças legítimas distintas ficam distintas).

import { normalizarTextoComparacao } from "../utils/normalizacao-texto.js";
import {
  deCentavos,
  multiplicarCentavos,
  paraCentavos,
  ratearCentavos,
} from "../utils/dinheiro.js";

export const JANELA_COBRANCA_MANUAL_DIAS = 90;

export function centavosDe(valor) {
  return Math.round(Number(valor ?? 0) * 100);
}

// Remove IDs internos (cuid/uuid/tokens longos) de textos visíveis
// (descrição, observação, referente do recibo), mantendo a
// rastreabilidade nos campos de vínculo/snapshot internos.
export function limparTextoFinanceiroVisivel(texto) {
  if (texto === null || texto === undefined) return texto ?? null;
  let limpo = String(texto);
  // " - evolução <id>", "evolução clínica <id>", "plano odontologico <id>"
  limpo = limpo.replace(
    /\s*[-–—]\s*(evolução|evolucao)(\s+clínica|\s+clinica)?\s+[A-Za-z0-9_-]{16,}/gi,
    "",
  );
  limpo = limpo.replace(
    /((evolução|evolucao)(\s+clínica|\s+clinica)?)\s+[A-Za-z0-9_-]{16,}/gi,
    "$1",
  );
  limpo = limpo.replace(
    /\s+(do|da|de)\s+(plano|orçamento|orcamento|procedimento|item|conta|fechamento)(\s+\w+)?\s+[A-Za-z0-9_-]{16,}/gi,
    (trecho) => trecho.replace(/\s+[A-Za-z0-9_-]{16,}$/, ""),
  );
  // uuid e cuid soltos
  limpo = limpo.replace(
    /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi,
    "",
  );
  limpo = limpo.replace(/\bc[a-z0-9]{23,}\b/g, "");
  limpo = limpo.replace(/\s{2,}/g, " ").replace(/\s+([.,;:])/g, "$1").trim();
  limpo = limpo.replace(/[-–—]\s*$/, "").trim();
  return limpo || null;
}

export function contaTemVinculoExplicito(conta) {
  return Boolean(
    conta?.orcamentoId ||
      conta?.planoTratamentoOdontologicoId ||
      conta?.planoTratamentoOdontologicoItemId ||
      conta?.evolucaoClinicaId,
  );
}

export function origemContaReceber(conta) {
  if (!conta) return { origem: null, vinculos: {} };
  const vinculos = {
    orcamentoId: conta.orcamentoId ?? null,
    planoTratamentoOdontologicoId:
      conta.planoTratamentoOdontologicoId ?? null,
    planoTratamentoOdontologicoItemId:
      conta.planoTratamentoOdontologicoItemId ?? null,
    evolucaoClinicaId: conta.evolucaoClinicaId ?? null,
  };
  const origem = vinculos.evolucaoClinicaId
    ? "EVOLUCAO"
    : vinculos.orcamentoId
      ? "ORCAMENTO"
      : vinculos.planoTratamentoOdontologicoItemId
        ? "FECHAMENTO_PROCEDIMENTO"
        : vinculos.planoTratamentoOdontologicoId
          ? "PLANO_TRATAMENTO"
          : "MANUAL";
  return { origem, vinculos };
}

export function contaManualCompativel(
  conta,
  { pacienteId, areaSistema, procedimentoNome, procedimentoNomes, valorCentavos, referenciaEm },
) {
  if (!conta || conta.status === "CANCELADA") return false;
  if (conta.pacienteId !== pacienteId) return false;
  if (conta.areaSistema !== areaSistema) return false;
  if (contaTemVinculoExplicito(conta)) return false;
  if (centavosDe(conta.valorTotal) !== valorCentavos) return false;
  const nomes = (procedimentoNomes?.length ? procedimentoNomes : [procedimentoNome])
    .map(normalizarTextoComparacao)
    .filter(Boolean);
  if (!nomes.length) return false;
  const descricao = normalizarTextoComparacao(conta.descricao);
  if (!nomes.some((nome) => descricao.includes(nome))) return false;
  const referencia = referenciaEm ? new Date(referenciaEm) : new Date();
  const competencia = new Date(conta.dataCompetencia ?? conta.createdAt);
  if (Number.isNaN(competencia.getTime())) return false;
  const diffDias = (referencia - competencia) / 86400000;
  if (diffDias < -1 || diffDias > JANELA_COBRANCA_MANUAL_DIAS) return false;
  return true;
}

// Todas as candidatas manuais compatíveis (para distinguir "nenhuma"
// de "ambiguidade", que deve bloquear em vez de duplicar).
export async function buscarContasManuaisCompativeis(
  cliente,
  { pacienteId, areaSistema, procedimentoNome, procedimentoNomes, valorCentavos, referenciaEm },
) {
  if (!cliente?.contaReceber?.findMany) return [];
  const referencia = referenciaEm ? new Date(referenciaEm) : new Date();
  const inicioJanela = new Date(
    referencia.getTime() - JANELA_COBRANCA_MANUAL_DIAS * 86400000,
  );
  const fimJanela = new Date(referencia.getTime() + 86400000);
  const contas = await cliente.contaReceber
    .findMany({
      where: {
        pacienteId,
        areaSistema,
        status: { not: "CANCELADA" },
        orcamentoId: null,
        planoTratamentoOdontologicoId: null,
        planoTratamentoOdontologicoItemId: null,
        evolucaoClinicaId: null,
        dataCompetencia: { gte: inicioJanela, lte: fimJanela },
      },
      include: { parcelas: { orderBy: { numero: "asc" } }, pagamentos: true },
      orderBy: { dataCompetencia: "desc" },
    })
    .catch(() => []);
  const compativeis = (contas || []).filter((conta) =>
    contaManualCompativel(conta, {
      pacienteId,
      areaSistema,
      procedimentoNome,
      procedimentoNomes,
      valorCentavos,
      referenciaEm: referencia,
    }),
  );
  const livres = [];
  for (const candidata of compativeis) {
    if (cliente.producaoProfissional?.findFirst) {
      const producaoVinculada = await cliente.producaoProfissional
        .findFirst({
          where: {
            contaReceberId: candidata.id,
            statusRepasse: { not: "CANCELADO" },
          },
          select: { id: true },
        })
        .catch(() => null);
      if (producaoVinculada) continue;
    }
    livres.push(candidata);
  }
  return livres;
}

// Busca o único candidato manual compatível; ambiguidade => null.
// Exclui contas já vinculadas a outra produção não cancelada.
export async function buscarContaManualCompativel(cliente, criterios) {
  const livres = await buscarContasManuaisCompativeis(cliente, criterios);
  return livres.length === 1 ? livres[0] : null;
}

// Área única de um conjunto de produções; null se vazio, erro se mista.
export function areaUnicaProducoes(producoes) {
  const areas = [
    ...new Set((producoes || []).map((p) => p.areaSistema).filter(Boolean)),
  ];
  if (areas.length === 0) return null;
  if (areas.length > 1) {
    const erro = new Error(
      "As produções pertencem a áreas diferentes (Odontologia e Harmonização) e não podem entrar no mesmo fechamento de repasse. Feche cada área separadamente.",
    );
    erro.statusCode = 422;
    erro.codigo = "FECHAMENTO_REPASSE_AREAS_MISTURADAS";
    throw erro;
  }
  return areas[0];
}

export const ROTULO_AREA = {
  HARMONIZACAO: "Harmonização",
  ODONTOLOGIA: "Odontologia",
};

// ---------------------------------------------------------------------
// Varredura 6 — duplicidade visível, aviso de reutilização e adoção
// multi-item. O selo "Cobrança única" só pode aparecer quando não há
// outra conta ativa do mesmo paciente/área com o mesmo valor e
// descrição equivalente (ou vínculo com o mesmo orçamento/plano) na
// janela de 90 dias; havendo, a API expõe possivelDuplicada + aviso
// para a tela trocar o selo por alerta (nunca selo + duplicada).
// ---------------------------------------------------------------------

export function normalizarDescricaoCobranca(texto) {
  return normalizarTextoComparacao(limparTextoFinanceiroVisivel(texto) || "")
    .replace(/^procedimento\s+/, "")
    .replace(/\s*[-–—]\s*(evolucao clinica|orcamento aprovado|plano de tratamento.*)$/, "")
    .trim();
}

function descricoesEquivalentes(a, b) {
  const da = normalizarDescricaoCobranca(a);
  const db = normalizarDescricaoCobranca(b);
  if (!da || !db) return false;
  if (da === db) return true;
  const [curta, longa] = da.length <= db.length ? [da, db] : [db, da];
  return curta.length >= 4 && longa.includes(curta);
}

// Duas contas ativas parecem a mesma cobrança? Mesmo paciente/área,
// mesmo valor (centavos), competência a até 90 dias e (descrição
// equivalente OU mesmo orçamento/plano vinculado).
export function contasParecemDuplicadas(a, b) {
  if (!a || !b || a.id === b.id) return false;
  if (a.status === "CANCELADA" || b.status === "CANCELADA") return false;
  if (a.pacienteId !== b.pacienteId) return false;
  if ((a.areaSistema || null) !== (b.areaSistema || null)) return false;
  if (centavosDe(a.valorTotal) !== centavosDe(b.valorTotal)) return false;
  const dataA = new Date(a.dataCompetencia ?? a.createdAt).getTime();
  const dataB = new Date(b.dataCompetencia ?? b.createdAt).getTime();
  if (Number.isFinite(dataA) && Number.isFinite(dataB)) {
    if (Math.abs(dataA - dataB) > JANELA_COBRANCA_MANUAL_DIAS * 86400000) return false;
  }
  if (a.orcamentoId && a.orcamentoId === b.orcamentoId) return true;
  if (
    a.planoTratamentoOdontologicoId &&
    a.planoTratamentoOdontologicoId === b.planoTratamentoOdontologicoId
  ) return true;
  // Evolução x orçamento do mesmo procedimento: descrições costumam
  // ser "Procedimento X" x título do orçamento (pode ser outro texto).
  // Vínculos distintos (evolução numa, orçamento noutra) com mesmo
  // valor/paciente/área/janela já é suspeita forte de duplicidade.
  const vinculoA = a.evolucaoClinicaId ? "EVOLUCAO" : a.orcamentoId ? "ORCAMENTO" : null;
  const vinculoB = b.evolucaoClinicaId ? "EVOLUCAO" : b.orcamentoId ? "ORCAMENTO" : null;
  if (vinculoA && vinculoB && vinculoA !== vinculoB) return true;
  return descricoesEquivalentes(a.descricao, b.descricao);
}

// Mapa id -> [ids das possíveis duplicadas] para uma lista de contas.
export function mapearPossiveisDuplicadas(contas) {
  const lista = (contas || []).filter((conta) => conta && conta.status !== "CANCELADA");
  const mapa = new Map();
  for (let i = 0; i < lista.length; i += 1) {
    for (let j = i + 1; j < lista.length; j += 1) {
      if (!contasParecemDuplicadas(lista[i], lista[j])) continue;
      if (!mapa.has(lista[i].id)) mapa.set(lista[i].id, []);
      if (!mapa.has(lista[j].id)) mapa.set(lista[j].id, []);
      mapa.get(lista[i].id).push(lista[j].id);
      mapa.get(lista[j].id).push(lista[i].id);
    }
  }
  return mapa;
}

export const AVISO_POSSIVEL_DUPLICADA =
  "Possível cobrança duplicada: já existe outra conta ativa do mesmo paciente, área e valor. Confira antes de cobrar/pagar as duas; cancele a duplicada se for a mesma cobrança.";

export function avisoReutilizacaoConta(origemReutilizada) {
  const rotulos = {
    EVOLUCAO: "da evolução clínica",
    ORCAMENTO: "do orçamento aprovado",
    PLANO_TRATAMENTO: "do plano de tratamento aprovado",
    ITEM_PLANO: "do fechamento deste procedimento",
    FECHAMENTO_PROCEDIMENTO: "do fechamento do procedimento",
    MANUAL: "manual já lançada para este paciente",
  };
  const rotulo = rotulos[origemReutilizada] || "já existente para este paciente";
  return `Cobrança única: a conta ${rotulo} foi reutilizada/vinculada — nenhuma conta nova foi gerada. O pagamento e o repasse valem por essa conta.`;
}

// Avaliação pura da adoção de conta prévia por orçamento (item único
// ou multi-item): candidatas são contas ligadas por produção dos
// procedimentos dos itens (ou manual compatível já filtrada).
// - exatamente 1 candidata adotável (mesmo total, sem orçamento de
//   outro) => adotar;
// - candidata(s) que provam cobrança prévia mas não adotáveis (total
//   diferente, várias contas, já vinculada a outro orçamento) =>
//   conflito: aprovar criaria duplicada, então bloqueia (409) salvo
//   confirmação explícita de cobrança distinta.
export function avaliarAdocaoContaOrcamento(candidatas, { valorTotalCentavos, orcamentoId = null } = {}) {
  const lista = (candidatas || []).filter(
    (conta) => conta && conta.status !== "CANCELADA",
  );
  if (!lista.length) return { adotavel: null, conflito: null };
  const adotaveis = lista.filter(
    (conta) =>
      centavosDe(conta.valorTotal) === valorTotalCentavos &&
      (!conta.orcamentoId || conta.orcamentoId === orcamentoId),
  );
  if (lista.length === 1 && adotaveis.length === 1) {
    return { adotavel: adotaveis[0], conflito: null };
  }
  return { adotavel: null, conflito: lista };
}

// ---------------------------------------------------------------------
// Varredura 11 — regra única do dinheiro.
//
// Quem gera conta/produção e quando nasce/morre:
// - Orçamento aprovado / plano aprovado: a aprovação gera (ou adota)
//   UMA conta do total já com desconto. Item consumido por evolução
//   vinculada NÃO gera segunda conta nem segunda produção: a
//   produção da evolução nasce vinculada a essa conta, com
//   valorCobrado = fatia do item no total com desconto.
// - Item de plano concluído: produção nasce na conclusão, vinculada
//   à conta do fechamento do item ou à conta do plano aprovado.
// - Evolução avulsa (sem orçamento/plano aberto do procedimento, ou
//   com confirmarCobrancaDistinta): gera a conta própria dela.
// - Conta manual compatível única: reutilizada, sem duplicar.
// - Cancelar evolução/item: com QUALQUER recebimento na conta
//   vinculada (própria, orçamento, plano ou manual) bloqueia 409
//   orientando estornar no Financeiro; sem recebimento, cancela a
//   produção e só a conta gerada pela própria evolução/item — a
//   conta do orçamento/plano sobrevive (o item volta a consumível).
// ---------------------------------------------------------------------

// Recebimento real de uma conta, em centavos exatos. Pagamento ativo
// e valorPago da parcela representam o MESMO dinheiro (não somar os
// dois): vale o maior dos dois lados, e status PAGA/PARCIAL com
// valor zerado/inconsistente também conta como recebimento —
// cancelar nunca apaga dinheiro em silêncio.
export function avaliarRecebimentoConta(conta) {
  if (!conta) {
    return {
      temRecebimento: false,
      recebidoCentavos: 0,
      recebido: 0,
      pagamentosAtivos: 0,
      parcelasComRecebimento: 0,
    };
  }
  const pagamentosAtivos = (Array.isArray(conta.pagamentos) ? conta.pagamentos : [])
    .filter((pagamento) => !pagamento.estornado);
  const recebidoPagamentos = pagamentosAtivos.reduce(
    (total, pagamento) => total + Math.max(0, paraCentavos(pagamento.valor) ?? 0),
    0,
  );
  const parcelas = Array.isArray(conta.parcelas) ? conta.parcelas : [];
  const parcelasComRecebimento = parcelas.filter(
    (parcela) => parcela.status !== "CANCELADA"
      && (["PAGA", "PARCIAL"].includes(parcela.status)
        || (paraCentavos(parcela.valorPago) ?? 0) > 0),
  );
  const recebidoParcelas = parcelas
    .filter((parcela) => parcela.status !== "CANCELADA")
    .reduce(
      (total, parcela) => total + Math.max(0, paraCentavos(parcela.valorPago) ?? 0),
      0,
    );
  const recebidoCentavos = Math.max(recebidoPagamentos, recebidoParcelas);
  const statusIndicaRecebimento = ["PAGA", "PARCIAL"].includes(conta.status)
    || parcelasComRecebimento.length > 0;
  return {
    temRecebimento: recebidoCentavos > 0 || statusIndicaRecebimento,
    recebidoCentavos,
    recebido: deCentavos(recebidoCentavos),
    pagamentosAtivos: pagamentosAtivos.length,
    parcelasComRecebimento: parcelasComRecebimento.length,
  };
}

export function contaCancelada(conta) {
  return String(conta?.status || "").toUpperCase().startsWith("CANCELAD");
}

// Saldo ABERTO exato da conta (total - recebido), nunca negativo
// nem float: conta 450 com 150 recebido => saldo 300,00. Conta
// CANCELADA tem saldo aberto 0 (varredura 17): exibia R$ 450 como
// se ainda fosse devido. Valor total/recebido históricos não
// mudam — só o saldo aberto. Fonte única de todos os
// serializadores (receber, orçamento, produção, paciente).
export function saldoContaCentavos(conta) {
  if (!conta || contaCancelada(conta)) return 0;
  const total = paraCentavos(conta?.valorTotal) ?? 0;
  const { recebidoCentavos } = avaliarRecebimentoConta(conta);
  return Math.max(0, total - recebidoCentavos);
}

// Saldo aberto da parcela: cancelada = 0, mesma regra da conta.
export function saldoParcelaCentavos(parcela) {
  if (!parcela || contaCancelada(parcela)) return 0;
  const valor = paraCentavos(parcela.valor) ?? 0;
  const pago = paraCentavos(parcela.valorPago) ?? 0;
  return Math.max(0, valor - pago);
}

// Fatia de um item no total efetivamente cobrado (com desconto/
// acréscimo global rateado proporcionalmente ao valor do item, em
// centavos que somam exatamente o total). Orçamento/plano de item
// único 500 - 50 = 450: a fatia é 450, nunca os 500 de tabela.
// itens: [{ id, valorTotal? | quantidade+valorUnitario, desconto?, acrescimo? }]
export function valorEfetivoItemCentavos({ itens = [], itemId, totalCentavos }) {
  const lista = (itens || []).filter(
    (item) => item && item.status !== "CANCELADO",
  );
  const indice = lista.findIndex((item) => item.id === itemId);
  if (indice < 0) return null;
  const pesos = lista.map((item) => {
    const gravado = paraCentavos(item.valorTotal);
    if (gravado !== null && item.quantidade === undefined) return Math.max(0, gravado);
    if (gravado !== null && item.valorUnitario === undefined) return Math.max(0, gravado);
    const bruto = multiplicarCentavos(item.quantidade ?? 1, item.valorUnitario ?? 0) ?? 0;
    return Math.max(
      0,
      bruto - (paraCentavos(item.desconto) ?? 0) + (paraCentavos(item.acrescimo) ?? 0),
    );
  });
  const total = Math.trunc(Number(totalCentavos) || 0);
  if (lista.length === 1) return total;
  return ratearCentavos(total, pesos)[indice] ?? 0;
}

// Valor efetivo por quantidade consumida do item: item de
// quantidade 2 com fatia 300 consumido 1 vez => 150 por evolução.
export function valorEfetivoConsumoCentavos({
  fatiaItemCentavos,
  quantidadeItem = 1,
  quantidadeConsumida = 1,
}) {
  const qtdItem = Number(quantidadeItem) > 0 ? Number(quantidadeItem) : 1;
  const qtdConsumida = Number(quantidadeConsumida) > 0
    ? Number(quantidadeConsumida)
    : 1;
  if (qtdConsumida >= qtdItem) return Math.trunc(Number(fatiaItemCentavos) || 0);
  return multiplicarCentavos(
    qtdConsumida / qtdItem,
    deCentavos(fatiaItemCentavos),
  ) ?? 0;
}
