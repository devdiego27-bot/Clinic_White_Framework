// Profissional por área (varredura 5).
//
// Regra única para seletores e validações (agenda, ortodontia,
// evolução, orçamento via controller, produção): só entra quem está
// ATIVO, tem perfil de atendimento (ADMIN ou PROFISSIONAL) e tem a
// área ativa em `areasPermitidas`. ADMIN não é curinga: sem a área em
// areasPermitidas, não aparece nem pode ser escolhido naquela área
// (era o profissional de uma área vazando para a outra).
//
// Profissional padrão: nunca o usuário logado "demo"/OUTRO quando há
// responsável do paciente ou profissional do agendamento. Ordem:
// informado > agendamento > responsável do paciente > logado que
// realmente atende na área (profissão clínica) > nenhum (a tela pede
// a escolha; backend não inventa responsável).

import { normalizarAreaSistema } from "./escopo-area.js";

export const PERFIS_ATENDIMENTO = ["ADMIN", "PROFISSIONAL"];
export const PROFISSOES_CLINICAS = ["DENTISTA", "BIOMEDICO", "HARMONIZADOR"];

export function profissionalAtendeArea(profissional, areaSistema) {
  const area = normalizarAreaSistema(areaSistema);
  if (!profissional || profissional.ativo === false) return false;
  if (!PERFIS_ATENDIMENTO.includes(profissional.perfil)) return false;
  if (!area) return true;
  return (profissional.areasPermitidas || []).includes(area);
}

// Pode ser o padrão sem escolha explícita? Exige profissão clínica:
// ADMIN/OUTRO/ADMINISTRADOR/RECEPCIONISTA/FINANCEIRO (conta demo ou
// administrativa) nunca vira responsável clínico por padrão.
export function profissionalPodeSerPadrao(profissional, areaSistema) {
  return (
    profissionalAtendeArea(profissional, areaSistema) &&
    PROFISSOES_CLINICAS.includes(profissional.profissao)
  );
}

export function filtrarProfissionaisDaArea(profissionais, areaSistema) {
  return (profissionais || []).filter((profissional) =>
    profissionalAtendeArea(profissional, areaSistema),
  );
}

// Escolhe o padrão entre candidatos já carregados (objetos usuário).
// Retorna o objeto ou null.
export function escolherProfissionalPadrao({
  areaSistema,
  doAgendamento = null,
  responsavelPaciente = null,
  usuarioLogado = null,
} = {}) {
  for (const candidato of [doAgendamento, responsavelPaciente]) {
    if (candidato && profissionalAtendeArea(candidato, areaSistema)) {
      return candidato;
    }
  }
  if (usuarioLogado && profissionalPodeSerPadrao(usuarioLogado, areaSistema)) {
    return usuarioLogado;
  }
  return null;
}

const SELECAO_PROFISSIONAL = {
  id: true,
  nome: true,
  email: true,
  perfil: true,
  profissao: true,
  ativo: true,
  areasPermitidas: true,
};

export function criarErroProfissional(mensagem, codigo = "PROFISSIONAL_INVALIDO_PARA_AREA") {
  const erro = new Error(mensagem);
  erro.status = 422;
  erro.statusCode = 422;
  erro.codigo = codigo;
  return erro;
}

// Valida um profissional informado para a área. Lança 422 se não
// existe, está inativo, não é de atendimento ou não tem a área.
export async function validarProfissionalDaArea(cliente, profissionalId, areaSistema) {
  const id = String(profissionalId ?? "").trim();
  if (!id) return null;
  const profissional = await cliente.usuario.findFirst({
    where: { id, ativo: true },
    select: SELECAO_PROFISSIONAL,
  });
  if (!profissional) {
    throw criarErroProfissional("Profissional não encontrado ou inativo.");
  }
  if (!profissionalAtendeArea(profissional, areaSistema)) {
    throw criarErroProfissional(
      "O profissional selecionado não atende nesta área. Escolha um profissional da área ativa.",
    );
  }
  return profissional;
}

// Resolve o profissional efetivo: informado (validado) ou padrão
// (agendamento > responsável do paciente > logado clínico da área).
// `pacienteId`/`agendamentoId` são opcionais; sem nenhum candidato
// válido devolve null (quem chama decide se exige a escolha).
export async function resolverProfissionalEfetivo(cliente, {
  profissionalIdInformado = null,
  areaSistema,
  pacienteId = null,
  agendamentoId = null,
  usuarioLogado = null,
} = {}) {
  const informado = String(profissionalIdInformado ?? "").trim();
  if (informado) {
    return validarProfissionalDaArea(cliente, informado, areaSistema);
  }

  let doAgendamento = null;
  if (agendamentoId && cliente.agendamento?.findFirst) {
    const agendamento = await cliente.agendamento.findFirst({
      where: { id: agendamentoId },
      select: { profissional: { select: SELECAO_PROFISSIONAL } },
    }).catch(() => null);
    doAgendamento = agendamento?.profissional || null;
  }

  let responsavelPaciente = null;
  if (pacienteId && cliente.paciente?.findFirst) {
    const paciente = await cliente.paciente.findFirst({
      where: { id: pacienteId },
      select: { responsavelAtendimento: { select: SELECAO_PROFISSIONAL } },
    }).catch(() => null);
    responsavelPaciente = paciente?.responsavelAtendimento || null;
  }

  // O logado pode vir só com id/perfil no token: completa do banco
  // para conferir areasPermitidas/profissão antes de virar padrão.
  let logadoCompleto = usuarioLogado;
  if (
    usuarioLogado?.id &&
    (!usuarioLogado.areasPermitidas || !usuarioLogado.profissao)
  ) {
    logadoCompleto = await cliente.usuario.findFirst({
      where: { id: usuarioLogado.id, ativo: true },
      select: SELECAO_PROFISSIONAL,
    }).catch(() => usuarioLogado);
  }

  return escolherProfissionalPadrao({
    areaSistema,
    doAgendamento,
    responsavelPaciente,
    usuarioLogado: logadoCompleto,
  });
}
