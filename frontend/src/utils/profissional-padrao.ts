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
