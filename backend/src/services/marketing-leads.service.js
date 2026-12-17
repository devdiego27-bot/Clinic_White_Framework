// Leads e funil do Marketing (fase 2).
//
// Regras fechadas com Diego:
// - atribuição de 30 dias, declarada na resposta do funil;
// - etapa do funil só avança por fato registrado (status do lead,
//   agendamento vinculado, comparecimento no agendamento, orçamento
//   do paciente vinculado, pagamento recebido não estornado);
//   sem vínculo é 0/null, nunca estimativa;
// - leads de formulário dependem do escopo leads_retrieval no token
//   salvo; sem ele o estado sai claro, sem inventar lead;
// - nunca cria campanha; investimento só com MARKETING_INVESTIMENTO
//   (quem chama passa as permissões; a rota barra sem MARKETING_LEADS).

import prisma from "../lib/prisma.js";

import {
  ATRIBUICAO_DIAS,
  ERROS_MARKETING,
  ErroMarketing,
  idsAtuaisCatalogo,
  paraCentavos,
  resolverFiltroCatalogo,
  temSnapshotCatalogo,
} from "./marketing-comum.service.js";

import {
  carregarInsightsCatalogo,
  carregarIntegracaoCatalogo,
  chaveDataMarketing,
  fimDiaMarketing,
  inicioDiaMarketing,
  resolverPeriodoMarketing,
} from "./marketing-dashboard.service.js";

import { registrarAuditoria } from "../utils/auditoria.js";

export const STATUS_LEAD_MARKETING = [
  "NOVO",
  "CONTATO",
  "AGENDADO",
  "COMPARECEU",
  "ORCAMENTO",
  "FECHADO",
  "PERDIDO",
];

// Status que provam contato feito (PERDIDO sozinho não prova).
const STATUS_COM_CONTATO = new Set([
  "CONTATO",
  "AGENDADO",
  "COMPARECEU",
  "ORCAMENTO",
  "FECHADO",
]);

const UM_DIA = 24 * 60 * 60 * 1000;

function dataValida(valor) {
  if (!valor) return null;
  const data = new Date(`${String(valor).slice(0, 10)}T00:00:00.000Z`);
  return Number.isNaN(data.getTime()) ? null : data;
}

// Data efetiva de captura: capturadoEm da Meta; sem ele, a entrada
// no sistema (createdAt). É a data que o período e a janela de
// atribuição enxergam.
function capturadoEfetivo(lead) {
  return lead.capturadoEm || lead.createdAt;
}

// Filtro de período sobre a data efetiva, sem perder lead antigo
// sem capturadoEm nem inventar data para quem não tem.
function filtroPeriodoCaptura(inicio, fim) {
  if (!inicio && !fim) return {};
  const faixa = {
    ...(inicio ? { gte: inicioDiaMarketing(inicio) } : {}),
    ...(fim ? { lte: fimDiaMarketing(fim) } : {}),
  };
  return {
    OR: [
      { capturadoEm: faixa },
      { capturadoEm: null, createdAt: faixa },
    ],
  };
}

async function mapasOrigem(leads) {
  const campanhaIds = [...new Set(leads.map((l) => l.campanhaMetaId).filter(Boolean))];
  const conjuntoIds = [...new Set(leads.map((l) => l.conjuntoMetaId).filter(Boolean))];
  const anuncioIds = [...new Set(leads.map((l) => l.anuncioMetaId).filter(Boolean))];
  const pacienteIds = [...new Set(leads.map((l) => l.pacienteId).filter(Boolean))];
  const agendamentoIds = [
    ...new Set(leads.map((l) => l.agendamentoId).filter(Boolean)),
  ];

  const [campanhas, conjuntos, anuncios, pacientes, agendamentos] =
    await Promise.all([
      campanhaIds.length
        ? prisma.marketingCampanha.findMany({
            where: { metaId: { in: campanhaIds } },
            select: { metaId: true, nome: true },
          })
        : [],
      conjuntoIds.length
        ? prisma.marketingConjuntoAnuncio.findMany({
            where: { metaId: { in: conjuntoIds } },
            select: { metaId: true, nome: true },
          })
        : [],
      anuncioIds.length
        ? prisma.marketingAnuncio.findMany({
            where: { metaId: { in: anuncioIds } },
            select: { metaId: true, nome: true },
          })
        : [],
      pacienteIds.length
        ? prisma.paciente.findMany({
            where: { id: { in: pacienteIds } },
            select: { id: true, nome: true },
          })
        : [],
      agendamentoIds.length
        ? prisma.agendamento.findMany({
            where: { id: { in: agendamentoIds } },
            select: { id: true, status: true, inicio: true, pacienteId: true, atendidoEm: true },
          })
        : [],
    ]);

  return {
    campanhas: new Map(campanhas.map((item) => [item.metaId, item])),
    conjuntos: new Map(conjuntos.map((item) => [item.metaId, item])),
    anuncios: new Map(anuncios.map((item) => [item.metaId, item])),
    pacientes: new Map(pacientes.map((item) => [item.id, item])),
    agendamentos: new Map(agendamentos.map((item) => [item.id, item])),
  };
}

function serializarLead(lead, mapas) {
  const agendamento = lead.agendamentoId
    ? mapas.agendamentos.get(lead.agendamentoId)
    : null;
  return {
    id: lead.id,
    nome: lead.nome || null,
    telefone: lead.telefone || null,
    email: lead.email || null,
    status: lead.status,
    origem: lead.origem,
    capturadoEm: capturadoEfetivo(lead)
      ? new Date(capturadoEfetivo(lead)).toISOString()
      : null,
    campanhaMetaId: lead.campanhaMetaId || null,
    campanhaNome: lead.campanhaMetaId
      ? mapas.campanhas.get(lead.campanhaMetaId)?.nome || null
      : null,
    conjuntoNome: lead.conjuntoMetaId
      ? mapas.conjuntos.get(lead.conjuntoMetaId)?.nome || null
      : null,
    anuncioNome: lead.anuncioMetaId
      ? mapas.anuncios.get(lead.anuncioMetaId)?.nome || null
      : null,
    pacienteId: lead.pacienteId || null,
    pacienteNome: lead.pacienteId
      ? mapas.pacientes.get(lead.pacienteId)?.nome || null
      : null,
    agendamentoId: lead.agendamentoId || null,
    agendamentoStatus: agendamento?.status || null,
    agendamentoData: agendamento?.inicio
      ? new Date(agendamento.inicio).toISOString()
      : null,
  };
}

const SELECAO_LEAD = {
  id: true,
  nome: true,
  telefone: true,
  email: true,
  status: true,
  origem: true,
  capturadoEm: true,
  convertidoEm: true,
  createdAt: true,
  campanhaMetaId: true,
  conjuntoMetaId: true,
  anuncioMetaId: true,
  pacienteId: true,
  agendamentoId: true,
};

// Leads de formulário só vêm com leads_retrieval no token salvo.
// Sem o escopo (caso atual da Marcella), estado claro em pt-BR.
export function estadoLeadsFormulario(integracao) {
  const scopes = Array.isArray(integracao?.scopes) ? integracao.scopes : [];
  if (scopes.includes("leads_retrieval")) {
    return { disponivel: true, motivo: null };
  }
  return {
    disponivel: false,
    motivo:
      "Leads de formulário indisponíveis: o token salvo não tem a permissão leads_retrieval da Meta.",
  };
}

export async function listarLeadsMarketing({
  inicio,
  fim,
  status,
  busca,
  campanhaMetaId,
} = {}) {
  const inicioData = dataValida(inicio);
  const fimData = dataValida(fim);
  const statusFiltro = String(status || "").trim().toUpperCase();
  const termo = String(busca || "").trim();

  const where = {
    integracaoId: "principal",
    ...filtroPeriodoCaptura(inicioData, fimData),
    ...(statusFiltro ? { status: statusFiltro } : {}),
    ...(campanhaMetaId ? { campanhaMetaId: String(campanhaMetaId) } : {}),
    ...(termo
      ? {
          AND: [
            {
              OR: [
                { nome: { contains: termo, mode: "insensitive" } },
                { telefone: { contains: termo } },
                { email: { contains: termo, mode: "insensitive" } },
              ],
            },
          ],
        }
      : {}),
  };

  const [leads, integracao] = await Promise.all([
    prisma.marketingLead.findMany({
      where,
      orderBy: [
        { capturadoEm: { sort: "desc", nulls: "last" } },
        { createdAt: "desc" },
      ],
      select: SELECAO_LEAD,
    }),
    carregarIntegracaoCatalogo(),
  ]);

  const mapas = await mapasOrigem(leads);

  return {
    leads: leads.map((lead) => serializarLead(lead, mapas)),
    total: leads.length,
    leadsFormulario: estadoLeadsFormulario(integracao),
  };
}

function erroValidacao(mensagem, acao) {
  return new ErroMarketing({
    codigo: "DADOS_LEAD_INVALIDOS",
    mensagem,
    acao,
    status: 400,
  });
}

// Atualiza status/vínculos do lead. Paciente e agendamento precisam
// existir nesta clínica (banco próprio) e ser coerentes entre si:
// agendamento de outro paciente não vincula. Auditoria sem nome,
// telefone ou e-mail do lead — só status e se há vínculo.
export async function atualizarLeadMarketing({ id, corpo = {}, request }) {
  const lead = await prisma.marketingLead.findUnique({
    where: { id: String(id) },
    select: SELECAO_LEAD,
  });
  if (!lead) {
    throw ERROS_MARKETING.naoEncontrado("Lead não encontrado.");
  }

  const dados = {};

  if (corpo.status !== undefined) {
    const status = String(corpo.status || "").trim().toUpperCase();
    if (!STATUS_LEAD_MARKETING.includes(status)) {
      throw erroValidacao(
        "Status de lead inválido.",
        `Use um destes status: ${STATUS_LEAD_MARKETING.join(", ")}.`,
      );
    }
    dados.status = status;
    // Contato feito é fato: marca convertidoEm na primeira vez que
    // o status prova contato; voltar para NOVO não apaga o fato.
    if (STATUS_COM_CONTATO.has(status) && !lead.convertidoEm) {
      dados.convertidoEm = new Date();
    }
  }

  let pacienteFinal =
    corpo.pacienteId !== undefined ? corpo.pacienteId || null : lead.pacienteId;
  let agendamentoFinal =
    corpo.agendamentoId !== undefined
      ? corpo.agendamentoId || null
      : lead.agendamentoId;

  let agendamento = null;
  if (agendamentoFinal) {
    agendamento = await prisma.agendamento.findUnique({
      where: { id: String(agendamentoFinal) },
      select: { id: true, pacienteId: true },
    });
    if (!agendamento) {
      throw erroValidacao(
        "Agendamento não encontrado nesta clínica.",
        "Escolha um agendamento existente da clínica ou limpe o vínculo.",
      );
    }
    // Vincular agendamento sem paciente: o paciente é o do
    // agendamento (fato registrado, não chute).
    if (!pacienteFinal) pacienteFinal = agendamento.pacienteId;
    if (pacienteFinal !== agendamento.pacienteId) {
      throw erroValidacao(
        "O agendamento pertence a outro paciente.",
        "Vincule o paciente dono do agendamento ou escolha outro agendamento.",
      );
    }
  }

  if (pacienteFinal) {
    const paciente = await prisma.paciente.findUnique({
      where: { id: String(pacienteFinal) },
      select: { id: true },
    });
    if (!paciente) {
      throw erroValidacao(
        "Paciente não encontrado nesta clínica.",
        "Escolha um paciente existente da clínica ou limpe o vínculo.",
      );
    }
  }

  if (corpo.pacienteId !== undefined || pacienteFinal !== lead.pacienteId) {
    dados.pacienteId = pacienteFinal;
  }
  if (corpo.agendamentoId !== undefined) {
    dados.agendamentoId = agendamentoFinal;
  }

  const atualizado = await prisma.marketingLead.update({
    where: { id: lead.id },
    data: dados,
    select: SELECAO_LEAD,
  });

  await registrarAuditoria({
    request,
    acao: "EDITAR",
    modulo: "MARKETING",
    entidade: "lead",
    entidadeId: lead.id,
    descricao: "Atualizou lead de marketing",
    dadosAnteriores: {
      status: lead.status,
      pacienteVinculado: Boolean(lead.pacienteId),
      agendamentoVinculado: Boolean(lead.agendamentoId),
    },
    dadosNovos: {
      status: atualizado.status,
      pacienteVinculado: Boolean(atualizado.pacienteId),
      agendamentoVinculado: Boolean(atualizado.agendamentoId),
    },
  });

  const mapas = await mapasOrigem([atualizado]);
  return serializarLead(atualizado, mapas);
}

// Funil por fato registrado, janela de atribuição de 30 dias a
// partir da captura do lead. Investimento e receita só saem com
// MARKETING_INVESTIMENTO; sem ela, null (quantidades continuam,
// quem chama já exigiu MARKETING_LEADS).
export async function obterFunilMarketing({
  inicio,
  fim,
  dias,
  catalogo,
  permissoes,
} = {}) {
  const periodo = resolverPeriodoMarketing({ dias, inicio, fim });
  const integracao = await carregarIntegracaoCatalogo();
  const filtroCatalogo = resolverFiltroCatalogo(integracao, catalogo);
  const snapshotExiste = temSnapshotCatalogo(integracao);
  const campanhasAtuais = idsAtuaisCatalogo(integracao).campanhas;

  const leadsBrutos = await prisma.marketingLead.findMany({
    where: {
      integracaoId: "principal",
      ...filtroPeriodoCaptura(periodo.inicio, periodo.fim),
    },
    select: SELECAO_LEAD,
  });

  // Catálogo no funil: lead de campanha fora do snapshot é
  // histórico; lead sem campanha da Meta não é histórico provado
  // (entra em atual/todos, fora do histórico).
  const leads = leadsBrutos.filter((lead) => {
    if (filtroCatalogo === "todos") return true;
    if (!snapshotExiste) return filtroCatalogo === "atual";
    if (!lead.campanhaMetaId) return filtroCatalogo === "atual";
    const atual = campanhasAtuais.has(String(lead.campanhaMetaId));
    return filtroCatalogo === "atual" ? atual : !atual;
  });

  const mapas = await mapasOrigem(leads);
  const pacienteIds = [...new Set(leads.map((l) => l.pacienteId).filter(Boolean))];

  const [orcamentos, pagamentos] = await Promise.all([
    pacienteIds.length
      ? prisma.orcamento.findMany({
          where: {
            pacienteId: { in: pacienteIds },
            status: { not: "CANCELADO" },
          },
          select: { id: true, pacienteId: true, createdAt: true },
        })
      : [],
    pacienteIds.length
      ? prisma.pagamentoReceber.findMany({
          where: {
            estornado: false,
            valor: { gt: 0 },
            contaReceber: {
              pacienteId: { in: pacienteIds },
              status: { not: "CANCELADA" },
            },
          },
          select: {
            id: true,
            valor: true,
            dataPagamento: true,
            contaReceber: { select: { pacienteId: true } },
          },
        })
      : [],
  ]);

  const orcamentosPorPaciente = new Map();
  for (const orcamento of orcamentos) {
    const lista = orcamentosPorPaciente.get(orcamento.pacienteId) || [];
    lista.push(orcamento);
    orcamentosPorPaciente.set(orcamento.pacienteId, lista);
  }
  const pagamentosPorPaciente = new Map();
  for (const pagamento of pagamentos) {
    const pacienteId = pagamento.contaReceber.pacienteId;
    const lista = pagamentosPorPaciente.get(pacienteId) || [];
    lista.push(pagamento);
    pagamentosPorPaciente.set(pacienteId, lista);
  }

  const janelaMs = ATRIBUICAO_DIAS * UM_DIA;
  const dentroDaJanela = (lead, data) => {
    if (!data) return false;
    const captura = new Date(capturadoEfetivo(lead)).getTime();
    const quando = new Date(data).getTime();
    return quando >= captura && quando <= captura + janelaMs;
  };

  let contato = 0;
  let agendamentoQtd = 0;
  let compareceu = 0;
  let orcamentoQtd = 0;
  let fechado = 0;
  let receitaCentavos = 0;
  const pagamentosContados = new Set();

  for (const lead of leads) {
    if (STATUS_COM_CONTATO.has(lead.status) || lead.convertidoEm) contato += 1;

    const agendamento = lead.agendamentoId
      ? mapas.agendamentos.get(lead.agendamentoId)
      : null;
    if (agendamento) {
      agendamentoQtd += 1;
      // Enum real: compareceu = ATENDIDO (ou EM_ATENDIMENTO /
      // atendidoEm registrado). FALTOU/CANCELADO não compareceu.
      if (
        agendamento.status === "ATENDIDO" ||
        agendamento.status === "EM_ATENDIMENTO" ||
        agendamento.atendidoEm
      ) {
        compareceu += 1;
      }
    }

    if (lead.pacienteId) {
      const temOrcamento = (orcamentosPorPaciente.get(lead.pacienteId) || []).some(
        (orcamento) => dentroDaJanela(lead, orcamento.createdAt),
      );
      if (temOrcamento) orcamentoQtd += 1;

      const pagamentosDoLead = (
        pagamentosPorPaciente.get(lead.pacienteId) || []
      ).filter((pagamento) => dentroDaJanela(lead, pagamento.dataPagamento));
      if (pagamentosDoLead.length) {
        fechado += 1;
        for (const pagamento of pagamentosDoLead) {
          // Mesmo pagamento atribuído a dois leads do mesmo
          // paciente entra uma vez só na receita.
          if (pagamentosContados.has(pagamento.id)) continue;
          pagamentosContados.add(pagamento.id);
          receitaCentavos += paraCentavos(pagamento.valor) || 0;
        }
      }
    }
  }

  const podeVerInvestimento = Boolean(permissoes?.investimento);
  let investimentoCentavos = null;
  if (podeVerInvestimento) {
    const insights = await carregarInsightsCatalogo({
      integracao,
      filtro: filtroCatalogo,
      inicio: periodo.inicio,
      fim: periodo.fim,
    });
    investimentoCentavos = paraCentavos(
      insights.reduce((total, insight) => total + Number(insight.investimento || 0), 0),
    );
  }

  const quantidades = [
    ["LEAD", "Lead", leads.length],
    ["CONTATO", "Contato", contato],
    ["AGENDAMENTO", "Agendamento", agendamentoQtd],
    ["COMPARECEU", "Compareceu", compareceu],
    ["ORCAMENTO", "Orçamento", orcamentoQtd],
    ["FECHADO", "Fechado", fechado],
  ];

  const etapas = quantidades.map(([chave, rotulo, quantidade], indice) => {
    const anterior = indice === 0 ? null : quantidades[indice - 1][2];
    return {
      chave,
      rotulo,
      quantidade,
      conversaoPercentual:
        anterior == null || anterior === 0
          ? null
          : Math.round((quantidade / anterior) * 10000) / 100,
      custoCentavos:
        investimentoCentavos == null || quantidade === 0
          ? null
          : Math.round(investimentoCentavos / quantidade),
    };
  });

  return {
    periodo: {
      inicio: chaveDataMarketing(periodo.inicio),
      fim: chaveDataMarketing(periodo.fim),
      dias: periodo.dias,
    },
    catalogo: {
      filtro: filtroCatalogo,
      snapshotEm: integracao?.snapshotCatalogoMetaEm
        ? new Date(integracao.snapshotCatalogoMetaEm).toISOString()
        : null,
    },
    etapas,
    investimentoCentavos,
    receitaRecebidaCentavos: podeVerInvestimento ? receitaCentavos : null,
    atribuicaoDias: ATRIBUICAO_DIAS,
  };
}
