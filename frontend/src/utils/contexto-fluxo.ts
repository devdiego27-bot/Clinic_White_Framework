// Contexto que acompanha o paciente entre as telas dos módulos
// (paciente → agenda → evolução → orçamento → conta → receber).
// Viaja na URL (query params), sempre pré-preenchido e editável na
// tela de destino — nenhuma tela única de atendimento.

export interface ContextoFluxo {
  pacienteId?: string;
  pacienteNome?: string;
  procedimentoId?: string;
  procedimentoNome?: string;
  valor?: string;
  data?: string;
  profissionalId?: string;
  agendamentoId?: string;
  orcamentoId?: string;
  contaId?: string;
}

const CHAVES: Array<keyof ContextoFluxo> = [
  "pacienteId",
  "pacienteNome",
  "procedimentoId",
  "procedimentoNome",
  "valor",
  "data",
  "profissionalId",
  "agendamentoId",
  "orcamentoId",
  "contaId",
];

export function lerContextoFluxo(
  parametros: URLSearchParams,
): ContextoFluxo {
  const contexto: ContextoFluxo = {};
  for (const chave of CHAVES) {
    const valor = parametros.get(chave);
    if (valor) contexto[chave] = valor;
  }
  return contexto;
}

export function montarUrlFluxo(
  caminho: string,
  contexto: ContextoFluxo & { aba?: string; novo?: boolean },
): string {
  const parametros = new URLSearchParams();
  if (contexto.aba) parametros.set("aba", contexto.aba);
  if (contexto.novo) parametros.set("novo", "1");
  for (const chave of CHAVES) {
    const valor = contexto[chave];
    if (valor) parametros.set(chave, String(valor));
  }
  const consulta = parametros.toString();
  return consulta ? `${caminho}?${consulta}` : caminho;
}

export function urlAgendaPaciente(contexto: ContextoFluxo) {
  return montarUrlFluxo("/agenda", { ...contexto, novo: true });
}

export function urlEvolucaoPaciente(
  pacienteId: string,
  contexto: ContextoFluxo = {},
) {
  // Aba da ficha: harmonização usa "prontuario"; odontologia aceita
  // "evolucao" e "prontuario" (mapeados na tela do paciente).
  return montarUrlFluxo(`/pacientes/${pacienteId}`, {
    ...contexto,
    pacienteId,
    aba: "prontuario",
    novo: true,
  });
}

export function urlOrcamentoPaciente(
  pacienteId: string,
  contexto: ContextoFluxo = {},
) {
  return montarUrlFluxo(`/pacientes/${pacienteId}`, {
    ...contexto,
    pacienteId,
    aba: "orcamentos",
    novo: true,
  });
}

export function urlFinanceiroPaciente(
  pacienteId: string,
  contexto: ContextoFluxo = {},
) {
  return montarUrlFluxo(`/pacientes/${pacienteId}`, {
    ...contexto,
    pacienteId,
    aba: "financeiro",
  });
}

export function urlReceberGestao(contexto: ContextoFluxo = {}) {
  return montarUrlFluxo("/financeiro", { ...contexto, aba: "receber" });
}
