// Profissional pré-selecionado (editável) nos formulários — regra
// varredura 6, mais estrita que a 5: o usuário LOGADO nunca é
// presumido (nem clínico), e demo/OUTRO/recepção/financeiro/admin
// também não. O único padrão automático é o responsável do
// paciente ou o profissional do agendamento, validado como clínico
// da área ativa; sem isso o campo nasce vazio exigindo escolha.
export interface ProfissionalPadraoCandidato {
  id: string;
  nome?: string | null;
  profissao?: string | null;
  perfil?: string | null;
  areasPermitidas?: string[] | null;
  areaSistema?: string | null;
}

const PROFISSOES_CLINICAS = ["DENTISTA", "BIOMEDICO", "HARMONIZADOR"];

export function profissionalPodeSerPadrao(
  profissional: ProfissionalPadraoCandidato | null | undefined,
  areaAtiva?: string | null,
): boolean {
  if (!profissional?.id) return false;
  const profissao = String(profissional.profissao ?? "").toUpperCase();
  if (profissao && !PROFISSOES_CLINICAS.includes(profissao)) return false;
  const nome = String(profissional.nome ?? "").toLowerCase();
  if (/\bdemo\b|demonstra[cç][aã]o|\bteste\b/.test(nome)) return false;
  if (
    profissional.perfil &&
    !["PROFISSIONAL", "ADMIN"].includes(
      String(profissional.perfil).toUpperCase(),
    )
  ) {
    return false;
  }
  if (areaAtiva) {
    const areas = profissional.areasPermitidas?.filter(Boolean) ?? [];
    if (areas.length > 0 && !areas.includes(areaAtiva) && !areas.includes("AMBAS")) {
      return false;
    }
    const area = String(profissional.areaSistema ?? "").toUpperCase();
    if (area && area !== areaAtiva && area !== "AMBAS") return false;
    if (areas.length === 0 && !area) {
      if (areaAtiva === "ODONTOLOGIA" && profissao === "HARMONIZADOR") return false;
      if (areaAtiva === "HARMONIZACAO" && profissao === "DENTISTA") return false;
    }
  }
  return true;
}

export function obterProfissionalPadraoId(
  profissionais: ReadonlyArray<ProfissionalPadraoCandidato>,
  // Compatibilidade dos chamadores: o logado NÃO é padrão
  // (varredura 6) — parâmetro ignorado de propósito.
  _usuarioLogadoId: string | null | undefined,
  areaAtiva?: string | null,
  responsavelId?: string | null,
): string {
  if (!responsavelId) return "";
  const candidato = profissionais.find((p) => p.id === responsavelId);
  return candidato && profissionalPodeSerPadrao(candidato, areaAtiva)
    ? candidato.id
    : "";
}

// Visibilidade em seletor da área ativa (varredura 8, regra final da
// integração): quem o backend devolveu e cuja área confere é visível/
// selecionável — inclusive profissional "TESTE"/demo/"Outro" ou de
// profissão OUTRO (a clínica Demo cadastra profissional de teste de
// verdade; escondê-lo recriava a lista vazia). Demo/teste/OUTRO só
// nunca viram padrão AUTOMÁTICO (profissionalPodeSerPadrao acima
// continua barrando). Profissional só da outra área não aparece,
// mesmo quando areasPermitidas vem vazia e só a profissão denuncia a
// área (DENTISTA na Harmonização, HARMONIZADOR na Odontologia).
// BIOMEDICO pode atuar nas duas: sem área declarada, continua visível.
export function profissionalVisivelNaArea(
  profissional: ProfissionalPadraoCandidato | null | undefined,
  areaAtiva?: string | null,
): boolean {
  if (!profissional?.id) return false;
  const nome = String(profissional.nome ?? "").trim();
  if (!nome) return false;
  const profissao = String(profissional.profissao ?? "").toUpperCase();
  if (areaAtiva) {
    const areas = profissional.areasPermitidas?.filter(Boolean) ?? [];
    if (areas.length > 0 && !areas.includes(areaAtiva) && !areas.includes("AMBAS")) {
      return false;
    }
    const area = String(profissional.areaSistema ?? "").toUpperCase();
    if (area && area !== areaAtiva && area !== "AMBAS" && area !== "AMBOS") {
      return false;
    }
    if (areas.length === 0 && !area) {
      if (areaAtiva === "ODONTOLOGIA" && profissao === "HARMONIZADOR") return false;
      if (areaAtiva === "HARMONIZACAO" && profissao === "DENTISTA") return false;
    }
  }
  return true;
}

// Nome de profissional para exibição (receituário/contexto): quem foi
// ESCOLHIDO (ou resolvido pelo backend como responsável) aparece pelo
// nome real, inclusive TESTE/demo/OUTRO — esconder o nome de quem a
// pessoa acabou de selecionar recriava a sensação de lista vazia.
// Quem nunca pode ser presumido é o padrão automático: isso é papel
// de profissionalPodeSerPadrao/obterProfissionalPadraoId, não da
// exibição. Sem profissional nenhum, o neutro pede a escolha.
export function nomeProfissionalExibicao(
  profissional:
    | { nome?: string | null; profissao?: string | null }
    | null
    | undefined,
  neutro = "Selecione o profissional responsável",
): string {
  const nome = String(profissional?.nome ?? "").trim();
  return nome || neutro;
}
