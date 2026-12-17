// Fase 2 do Marketing: catálogo atual/histórico, comparativo,
// série diária, leads e funil. Só funções puras e tipos do
// contrato do backend; dinheiro sempre em centavos na API e
// null vira "—" na tela, nunca zero inventado.

export type CatalogoFiltro = "atual" | "historico" | "todos";

export interface CatalogoInfo {
  filtro?: CatalogoFiltro | string | null;
  snapshotEm?: string | null;
  totais?: {
    atual?: number | null;
    historico?: number | null;
  } | null;
}

export interface KpiComparativo {
  atual?: number | null;
  anterior?: number | null;
  variacaoPercentual?: number | null;
}

export interface Comparativo {
  periodoAnterior?: {
    inicio?: string | null;
    fim?: string | null;
  } | null;
  kpis?: Record<string, KpiComparativo | null | undefined> | null;
}

export interface SerieDiariaBruta {
  data: string;
  investimentoCentavos?: number | null;
  // Formato anterior do gerencial, aceito na transição.
  investimento?: number | null;
  leads?: number | null;
  conversas?: number | null;
  mensagens?: number | null;
  cliques?: number | null;
}

export interface SerieDiariaPonto {
  data: string;
  investimento: number | null;
  leads: number;
  conversas: number;
  cliques: number;
}

export interface LeadMarketing {
  id: string;
  nome?: string | null;
  telefone?: string | null;
  email?: string | null;
  status?: string | null;
  origem?: string | null;
  capturadoEm?: string | null;
  campanhaMetaId?: string | null;
  campanhaNome?: string | null;
  conjuntoNome?: string | null;
  anuncioNome?: string | null;
  pacienteId?: string | null;
  pacienteNome?: string | null;
  agendamentoId?: string | null;
  agendamentoStatus?: string | null;
  agendamentoData?: string | null;
}

export interface RespostaLeads {
  leads?: LeadMarketing[] | null;
  total?: number | null;
  leadsFormulario?: {
    disponivel?: boolean | null;
    motivo?: string | null;
  } | null;
}

export interface EtapaFunil {
  chave: string;
  rotulo: string;
  quantidade?: number | null;
  conversaoPercentual?: number | null;
  custoCentavos?: number | null;
}

export interface RespostaFunil {
  etapas?: EtapaFunil[] | null;
  investimentoCentavos?: number | null;
  receitaRecebidaCentavos?: number | null;
  atribuicaoDias?: number | null;
}

export const OPCOES_CATALOGO: Array<{
  valor: CatalogoFiltro;
  rotulo: string;
}> = [
  { valor: "atual", rotulo: "Atual" },
  { valor: "historico", rotulo: "Histórico" },
  { valor: "todos", rotulo: "Todos" },
];

export function rotuloCatalogo(
  valor?: string | null,
): string {
  return (
    OPCOES_CATALOGO.find((opcao) => opcao.valor === valor)
      ?.rotulo || "—"
  );
}

// Status do lead (modelo MarketingLead nasce "NOVO").
export const STATUS_LEAD: Array<{
  valor: string;
  rotulo: string;
}> = [
  { valor: "NOVO", rotulo: "Novo" },
  { valor: "CONTATO", rotulo: "Contato" },
  { valor: "AGENDADO", rotulo: "Agendado" },
  { valor: "COMPARECEU", rotulo: "Compareceu" },
  { valor: "ORCAMENTO", rotulo: "Orçamento" },
  { valor: "FECHADO", rotulo: "Fechado" },
  { valor: "PERDIDO", rotulo: "Perdido" },
];

export function rotuloStatusLead(
  valor?: string | null,
): string {
  if (!valor) return "—";
  return (
    STATUS_LEAD.find((status) => status.valor === valor)
      ?.rotulo || codigoLegivel(valor)
  );
}

export function centavosParaReais(
  centavos?: number | null,
): number | null {
  if (centavos === null || centavos === undefined) {
    return null;
  }
  const numero = Number(centavos);
  return Number.isFinite(numero) ? numero / 100 : null;
}

export function formatarCentavos(
  centavos?: number | null,
): string {
  const reais = centavosParaReais(centavos);
  if (reais === null) return "—";
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: 2,
  }).format(reais);
}

// Selo de variação: só número com sinal e % (ex.: +12,4%).
export function formatarVariacao(
  valor?: number | null,
): string {
  if (valor === null || valor === undefined) return "—";
  const numero = Number(valor);
  if (!Number.isFinite(numero)) return "—";
  const sinal = numero > 0 ? "+" : "";
  const texto = new Intl.NumberFormat("pt-BR", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(numero);
  return `${sinal}${texto}%`;
}

export function normalizarSerieDiaria(
  serie?: SerieDiariaBruta[] | null,
): SerieDiariaPonto[] {
  return (serie || []).map((item) => ({
    data: item.data,
    investimento:
      item.investimentoCentavos !== undefined
        ? centavosParaReais(item.investimentoCentavos)
        : item.investimento === null ||
            item.investimento === undefined
          ? null
          : Number(item.investimento),
    leads: Number(item.leads || 0),
    conversas: Number(item.conversas ?? item.mensagens ?? 0),
    cliques: Number(item.cliques || 0),
  }));
}

// Variação do KPI no comparativo novo, com o campo antigo
// (dashboard.comparacao) como reserva na transição.
export function variacaoKpi(
  comparativo: Comparativo | null | undefined,
  chaves: string[],
  reserva?: number | null,
): number | null {
  for (const chave of chaves) {
    const kpi = comparativo?.kpis?.[chave];
    if (kpi && kpi.variacaoPercentual !== undefined) {
      return kpi.variacaoPercentual;
    }
  }
  return reserva ?? null;
}

export type DirecaoOrdenacao = "asc" | "desc";

// Ordena sem mutar; null/ausente sempre por último, nas duas
// direções, para valor mascarado não fingir ser o menor.
export function ordenarPorCampo<T extends Record<string, unknown>>(
  itens: T[],
  campo: string,
  direcao: DirecaoOrdenacao,
): T[] {
  const fator = direcao === "asc" ? 1 : -1;
  return [...itens].sort((a, b) => {
    const valorA = a[campo];
    const valorB = b[campo];
    const vazioA = valorA === null || valorA === undefined || valorA === "";
    const vazioB = valorB === null || valorB === undefined || valorB === "";
    if (vazioA && vazioB) return 0;
    if (vazioA) return 1;
    if (vazioB) return -1;
    if (typeof valorA === "number" && typeof valorB === "number") {
      return (valorA - valorB) * fator;
    }
    return (
      String(valorA).localeCompare(String(valorB), "pt-BR") * fator
    );
  });
}

// Telefone do lead -> wa.me manual. Sem DDI, assume Brasil (55)
// só com DDD+número (10/11 dígitos); curto demais não vira link.
export function telefoneWhatsApp(
  telefone?: string | null,
): string | null {
  const digitos = String(telefone || "").replace(/\D/g, "");
  if (digitos.length === 10 || digitos.length === 11) {
    return `55${digitos}`;
  }
  if (
    (digitos.length === 12 || digitos.length === 13) &&
    digitos.startsWith("55")
  ) {
    return digitos;
  }
  return null;
}

export function linkWhatsApp(
  telefone?: string | null,
): string | null {
  const numero = telefoneWhatsApp(telefone);
  return numero ? `https://wa.me/${numero}` : null;
}

function isoLocal(data: Date): string {
  const ano = data.getFullYear();
  const mes = String(data.getMonth() + 1).padStart(2, "0");
  const dia = String(data.getDate()).padStart(2, "0");
  return `${ano}-${mes}-${dia}`;
}

// Período da tela (dias ou personalizado) -> inicio/fim que
// leads e funil recebem.
export function periodoParaDatas(
  periodo: string,
  inicio: string,
  fim: string,
  hoje: Date = new Date(),
): { inicio: string; fim: string } {
  if (periodo === "PERSONALIZADO") {
    return {
      inicio: inicio || isoLocal(hoje),
      fim: fim || isoLocal(hoje),
    };
  }
  const dias = Math.max(1, Number(periodo) || 30);
  const dataFim = new Date(
    hoje.getFullYear(),
    hoje.getMonth(),
    hoje.getDate(),
  );
  const dataInicio = new Date(dataFim);
  dataInicio.setDate(dataInicio.getDate() - (dias - 1));
  return { inicio: isoLocal(dataInicio), fim: isoLocal(dataFim) };
}

export interface PacienteOpcaoMarketing {
  id: string;
  nome?: string | null;
  telefone?: string | null;
}

// GET /pacientes devolve lista ou { pacientes } conforme a tela.
export function extrairPacientes(
  dados: unknown,
): PacienteOpcaoMarketing[] {
  if (Array.isArray(dados)) {
    return dados as PacienteOpcaoMarketing[];
  }
  const lista = (dados as { pacientes?: unknown } | null)
    ?.pacientes;
  return Array.isArray(lista)
    ? (lista as PacienteOpcaoMarketing[])
    : [];
}

// Rótulos pt-BR dos códigos da Meta. Valor interno intacto
// (filtro continua enviando OUTCOME_*); só a exibição traduz.
// Desconhecido vira nome legível, nunca código cru.
export function codigoLegivel(valor?: string | null): string {
  if (!valor) return "—";
  const limpo = String(valor).trim().replace(/^(OUTCOME_|OBJECTIVE_)/i, "").replace(/[_-]+/g, " ").toLowerCase();
  return limpo ? limpo.charAt(0).toUpperCase() + limpo.slice(1) : "—";
}
const OBJETIVOS_META: Record<string,string> = {
  OUTCOME_TRAFFIC:"Tráfego", OUTCOME_ENGAGEMENT:"Engajamento", OUTCOME_LEADS:"Leads",
  OUTCOME_SALES:"Vendas", OUTCOME_AWARENESS:"Reconhecimento", OUTCOME_APP_PROMOTION:"Promoção do app",
  OUTCOME_MESSAGES:"Mensagens", OUTCOME_CONVERSIONS:"Conversões", OUTCOME_REACH:"Alcance",
  OUTCOME_VIDEO_VIEWS:"Visualizações de vídeo", OUTCOME_STORE_VISITS:"Visitas à loja",
  OUTCOME_EVENT_RESPONSES:"Respostas a evento", OUTCOME_PAGE_LIKES:"Curtidas na página",
  OUTCOME_POST_ENGAGEMENT:"Engajamento na publicação", OUTCOME_PROFILE_VISITS:"Visitas ao perfil",
  LINK_CLICKS:"Cliques no link", CONVERSIONS:"Conversões", LEAD_GENERATION:"Geração de leads",
  MESSAGES:"Mensagens", BRAND_AWARENESS:"Reconhecimento da marca", REACH:"Alcance",
  VIDEO_VIEWS:"Visualizações de vídeo", APP_INSTALLS:"Instalações do app", ENGAGEMENT:"Engajamento",
  TRAFFIC:"Tráfego", SALES:"Vendas", LEADS:"Leads", AWARENESS:"Reconhecimento",
  CATALOG_SALES:"Vendas do catálogo", STORE_TRAFFIC:"Tráfego para a loja",
};
export function rotuloObjetivoMeta(valor?: string | null): string {
  if (!valor) return "—";
  return OBJETIVOS_META[String(valor).toUpperCase()] || codigoLegivel(valor);
}
const OTIMIZACAO_META: Record<string,string> = {
  LINK_CLICKS:"Cliques no link", LANDING_PAGE_VIEWS:"Visualizações da página de destino",
  IMPRESSIONS:"Impressões", REACH:"Alcance", LEAD_GENERATION:"Geração de leads",
  QUALITY_LEAD:"Leads de qualidade", CONVERSATIONS:"Conversas", REPLIES:"Respostas",
  OFFSITE_CONVERSIONS:"Conversões no site", VALUE:"Valor", APP_INSTALLS:"Instalações do app",
  VIDEO_VIEWS:"Visualizações de vídeo", POST_ENGAGEMENT:"Engajamento na publicação",
  PAGE_LIKES:"Curtidas na página", PROFILE_VISITS:"Visitas ao perfil",
  THRUPLAY:"Reproduções completas", AD_RECALL_LIFT:"Lembrança do anúncio",
};
export function rotuloOtimizacaoMeta(valor?: string | null): string {
  if (!valor) return "—";
  return OTIMIZACAO_META[String(valor).toUpperCase()] || codigoLegivel(valor);
}
const STATUS_META: Record<string,string> = {
  ACTIVE:"Ativo", PAUSED:"Pausado", ARCHIVED:"Arquivado", DELETED:"Excluído",
  CAMPAIGN_PAUSED:"Campanha pausada", ADSET_PAUSED:"Conjunto pausado",
  IN_PROCESS:"Em processamento", WITH_ISSUES:"Com problemas", DISAPPROVED:"Reprovado",
  PENDING_REVIEW:"Em análise", PREAPPROVED:"Pré-aprovado", PENDING_BILLING_INFO:"Aguardando pagamento",
  CAMPAIGN_GROUP_PAUSED:"Grupo de campanhas pausado", COMPLETED:"Concluído",
};
export function rotuloStatusMeta(valor?: string | null): string {
  if (!valor) return "—";
  return STATUS_META[String(valor).toUpperCase()] || codigoLegivel(valor);
}
export function rotuloPrioridade(valor?: string | null): string {
  const m:Record<string,string>={ALTA:"Alta",MEDIA:"Média",BAIXA:"Baixa"};
  return valor ? (m[String(valor).toUpperCase()] || codigoLegivel(valor)) : "—";
}
export function rotuloAcaoInteligencia(valor?: string | null): string {
  const m:Record<string,string>={ESCALAR:"Escalar",OTIMIZAR:"Otimizar",REVISAR:"Revisar",MANTER:"Manter",PAUSAR:"Pausar"};
  return valor ? (m[String(valor).toUpperCase()] || codigoLegivel(valor)) : "—";
}
export function rotuloSaude(valor?: string | null): string {
  const m:Record<string,string>={SAUDAVEL:"Saudável",ATENCAO:"Atenção",CRITICO:"Crítico"};
  return valor ? (m[String(valor).toUpperCase()] || codigoLegivel(valor)) : "—";
}
