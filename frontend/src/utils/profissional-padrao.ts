// Profissional pré-selecionado (editável) nos formulários de Agenda,
// Laboratório de Prótese e Ortodontia: o usuário logado, quando ele
// consta na lista de profissionais da clínica. Se o logado não é
// profissional (ex.: recepção) mas existe um único profissional
// cadastrado, esse único é o padrão. Nos demais casos, fica em branco
// para a pessoa escolher — nunca inventa um profissional.
export function obterProfissionalPadraoId(
  profissionais: ReadonlyArray<{ id: string }>,
  usuarioLogadoId: string | null | undefined,
): string {
  if (
    usuarioLogadoId &&
    profissionais.some(
      (profissional) => profissional.id === usuarioLogadoId,
    )
  ) {
    return usuarioLogadoId;
  }

  if (profissionais.length === 1) {
    return profissionais[0].id;
  }

  return "";
}
