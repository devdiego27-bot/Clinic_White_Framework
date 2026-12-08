const PADRAO = {
  RECEPCAO:
    new Set([
      "AGENDA",
      "PACIENTES",
      "PROCEDIMENTOS",
    ]),

  PROFISSIONAL:
    new Set([
      "AGENDA",
      "PACIENTES",
      "PROCEDIMENTOS",
    ]),

  FINANCEIRO:
    new Set([
      "FINANCEIRO",
    ]),
};

export function moduloPermitidoMa(
  contexto,
  modulo,
) {
  if (!modulo) {
    return true;
  }

  if (
    contexto.perfil ===
    "ADMIN"
  ) {
    return true;
  }

  const individuais =
    new Set(
      contexto.modulosPermitidos ||
      [],
    );

  if (
    individuais.size > 0
  ) {
    return individuais.has(
      modulo,
    );
  }

  return Boolean(
    PADRAO[
      contexto.perfil
    ]?.has(modulo),
  );
}
