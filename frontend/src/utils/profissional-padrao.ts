// Profissional pré-selecionado (editável) nos formulários: somente o
// usuário logado quando ele é profissional clínico da área. Nunca
// inventa padrão: profissional demo, profissão "OUTRO", recepção/
// financeiro ou "único cadastrado" NÃO viram padrão — nesses casos o
// campo fica vazio exigindo escolha, ou o chamador usa o responsável
// do paciente/agendamento (validado contra esta mesma regra).
export interface ProfissionalPadraoCandidato {
  id: string;
  nome?: string | null;
  profissao?: string | null;
  perfil?: string | null;
  areasPermitidas?: string[] | null;
  areaSistema?: string | null;
}

export function profissionalPodeSerPadrao(
  profissional: ProfissionalPadraoCandidato | null | undefined,
  areaAtiva?: string | null,
): boolean {
  if (!profissional?.id) return false;
  const profissao = String(profissional.profissao ?? "").toUpperCase();
  if (profissao === "OUTRO" || profissao === "RECEPCIONISTA" || profissao === "FINANCEIRO" || profissao === "ADMINISTRADOR") return false;
  const nome = String(profissional.nome ?? "").toLowerCase();
  if (/\bdemo\b|demonstra[cç][aã]o|\bteste\b/.test(nome)) return false;
  if (profissional.perfil && !["PROFISSIONAL", "ADMIN"].includes(String(profissional.perfil).toUpperCase())) return false;
  if (areaAtiva) {
    const areas = profissional.areasPermitidas?.filter(Boolean) ?? [];
    if (areas.length > 0 && !areas.includes(areaAtiva) && !areas.includes("AMBAS")) return false;
    const area = String(profissional.areaSistema ?? "").toUpperCase();
    if (area && area !== areaAtiva && area !== "AMBAS") return false;
    // Harmonizador não é padrão em Odontologia (e dentista não é
    // padrão em Harmonização sem área permitida explícita acima).
    if (areaAtiva === "ODONTOLOGIA" && profissao === "HARMONIZADOR" && areas.length === 0) return false;
  }
  return true;
}

export function obterProfissionalPadraoId(
  profissionais: ReadonlyArray<ProfissionalPadraoCandidato>,
  usuarioLogadoId: string | null | undefined,
  areaAtiva?: string | null,
  responsavelId?: string | null,
): string {
  // Responsável do paciente/agendamento tem prioridade sobre o logado.
  for (const candidatoId of [responsavelId, usuarioLogadoId]) {
    if (!candidatoId) continue;
    const candidato = profissionais.find((p) => p.id === candidatoId);
    if (candidato && profissionalPodeSerPadrao(candidato, areaAtiva)) return candidato.id;
  }
  return "";
}
