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
  { pacienteId, areaSistema, procedimentoNome, valorCentavos, referenciaEm },
) {
  if (!conta || conta.status === "CANCELADA") return false;
  if (conta.pacienteId !== pacienteId) return false;
  if (conta.areaSistema !== areaSistema) return false;
  if (contaTemVinculoExplicito(conta)) return false;
  if (centavosDe(conta.valorTotal) !== valorCentavos) return false;
  const nome = normalizarTextoComparacao(procedimentoNome);
  if (!nome) return false;
  if (!normalizarTextoComparacao(conta.descricao).includes(nome)) return false;
  const referencia = referenciaEm ? new Date(referenciaEm) : new Date();
  const competencia = new Date(conta.dataCompetencia ?? conta.createdAt);
  if (Number.isNaN(competencia.getTime())) return false;
  const diffDias = (referencia - competencia) / 86400000;
  if (diffDias < -1 || diffDias > JANELA_COBRANCA_MANUAL_DIAS) return false;
  return true;
}

// Busca o único candidato manual compatível; ambiguidade => null.
// Exclui contas já vinculadas a outra produção não cancelada.
export async function buscarContaManualCompativel(
  cliente,
  { pacienteId, areaSistema, procedimentoNome, valorCentavos, referenciaEm },
) {
  if (!cliente?.contaReceber?.findMany) return null;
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
      valorCentavos,
      referenciaEm: referencia,
    }),
  );
  if (compativeis.length !== 1) return null;
  const candidata = compativeis[0];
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
    if (producaoVinculada) return null;
  }
  return candidata;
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
