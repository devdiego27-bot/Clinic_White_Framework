// Profissional por área (varredura 5; corrigido na varredura 8).
//
// Regra única para seletores e validações (agenda, ortodontia,
// evolução, orçamento via controller, produção): só entra quem está
// ATIVO, tem perfil de atendimento (ADMIN ou PROFISSIONAL) e tem a
// área ativa em `areasPermitidas`. ADMIN não é curinga: sem a área em
// areasPermitidas, não aparece nem pode ser escolhido naquela área
// (era o profissional de uma área vazando para a outra).
//
// Varredura 8 (lista vazia nas duas áreas): três desencontros
// escondiam quem devia aparecer —
// 1) legado com `areasPermitidas` vazio/ausente é "Ambas" (mesmo
//    padrão dos demais cadastros com escopo e do que as telas já
//    assumiam), mas a consulta `has: area` excluía essas linhas;
// 2) profissional SEM LOGIN (`acessoSistema: false`) atende/produz e
//    é selecionável — nenhuma listagem/validação pode filtrar por
//    acesso ao sistema;
// 3) nome com "demo/teste" NÃO exclui da lista (clínica Demo cadastra
//    profissional de teste de verdade): demo só nunca vira padrão.
//
// Profissional padrão (varredura 6): o usuário logado NUNCA é
// presumido (nem clínico, nem demo/OUTRO). Ordem: informado >
// agendamento > responsável do paciente > nenhum (a tela pede a
// escolha; backend não inventa responsável).

import { normalizarAreaSistema } from "./escopo-area.js";

export const PERFIS_ATENDIMENTO = ["ADMIN", "PROFISSIONAL"];
export const PROFISSOES_CLINICAS = ["DENTISTA", "BIOMEDICO", "HARMONIZADOR"];

export function profissionalAtendeArea(profissional, areaSistema) {
  const area = normalizarAreaSistema(areaSistema);
  if (!profissional || profissional.ativo === false) return false;
  if (!PERFIS_ATENDIMENTO.includes(profissional.perfil)) return false;
  if (!area) return true;
  const areas = (profissional.areasPermitidas || [])
    .map((item) => normalizarAreaSistema(item))
    .filter(Boolean);
  // Legado sem escopo gravado = Ambas (nunca some das duas áreas).
  if (areas.length === 0) return true;
  return areas.includes(area);
}

// Where Prisma equivalente à regra acima, para TODOS os seletores
// (profissionais, agenda, orçamento/plano, paciente, relatórios,
// produção): ativo + perfil de atendimento + área OU legado sem
// áreas. Sem filtro de acessoSistema: sem login também seleciona.
export function whereProfissionaisDaArea(areaSistema) {
  const area = normalizarAreaSistema(areaSistema);
  return {
    ativo: true,
    perfil: { in: [...PERFIS_ATENDIMENTO] },
    ...(area
      ? {
          OR: [
            { areasPermitidas: { has: area } },
            { areasPermitidas: { isEmpty: true } },
          ],
        }
      : {}),
  };
}

export const SELECAO_PROFISSIONAL_SELETOR = {
  id: true,
  nome: true,
  email: true,
  perfil: true,
  profissao: true,
  ativo: true,
  acessoSistema: true,
  areasPermitidas: true,
  areaInicial: true,
  // Varredura 9: documento/preview precisa do registro do profissional
  // ESCOLHIDO (CRO/CRBM); sem estes campos a tela mostrava
  // "Não informado" mesmo com o cadastro completo.
  conselhoProfissional: true,
  numeroRegistroProfissional: true,
  ufRegistroProfissional: true,
  especialidadeProfissional: true,
};

// Pode ser o padrão sem escolha explícita? Exige profissão clínica:
// ADMIN/OUTRO/ADMINISTRADOR/RECEPCIONISTA/FINANCEIRO (conta demo ou
// administrativa) nunca vira responsável clínico por padrão.
export function ehProfissionalDemo(profissional) {
  const nome = String(profissional?.nome ?? "").toLowerCase();
  const email = String(profissional?.email ?? "").toLowerCase();
  return /\bdemo\b|demonstra[cç][aã]o|\bteste\b/.test(nome) ||
    /(^|[._-])(demo|teste)([._-]|@)/.test(email);
}

export function profissionalPodeSerPadrao(profissional, areaSistema) {
  if (ehProfissionalDemo(profissional)) return false;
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
  // Aceito por compatibilidade e ignorado: logado nunca é padrão.
  usuarioLogado: _usuarioLogado = null,
} = {}) {
  for (const candidato of [doAgendamento, responsavelPaciente]) {
    if (
      candidato &&
      profissionalAtendeArea(candidato, areaSistema) &&
      profissionalPodeSerPadrao(candidato, areaSistema)
    ) {
      return candidato;
    }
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
  acessoSistema: true,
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
// (agendamento > responsável do paciente; logado nunca).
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

  return escolherProfissionalPadrao({
    areaSistema,
    doAgendamento,
    responsavelPaciente,
  });
}

// Flags para listagens (varredura 7): demo/OUTRO nunca presumido
// como padrão; a tela usa podeSerPadrao/profissionalPadraoId.
export function comFlagsProfissional(profissional, areaSistema) {
  if (!profissional) return profissional;
  return {
    ...profissional,
    ehDemo: ehProfissionalDemo(profissional),
    semLogin: profissional.acessoSistema === false,
    profissaoOutro: !PROFISSOES_CLINICAS.includes(profissional.profissao),
    podeSerPadrao: profissionalPodeSerPadrao(profissional, areaSistema),
  };
}
