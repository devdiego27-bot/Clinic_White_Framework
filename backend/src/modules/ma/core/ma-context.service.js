function texto(valor, limite = 200) {
  return String(
    valor ?? "",
  )
    .trim()
    .slice(0, limite);
}

export function contextoSeguroMa(
  request,
) {
  const usuario =
    request.usuario;

  if (!usuario?.id) {
    const erro =
      new Error(
        "MA_NAO_AUTENTICADO",
      );

    erro.statusCode = 401;

    throw erro;
  }

  /*
   * Perfil, area e permissoes nunca
   * sao recebidos do frontend.
   */
  return Object.freeze({
    usuarioId:
      texto(usuario.id),

    perfil:
      texto(
        usuario.perfil,
        80,
      ).toUpperCase(),

    area:
      texto(
        request.areaAtiva ||
        usuario.areaAtiva,
        80,
      ).toUpperCase(),

    modulosPermitidos:
      Object.freeze(
        Array.isArray(
          usuario.modulosPermitidos,
        )
          ? usuario.modulosPermitidos
              .map(
                (m) =>
                  texto(
                    m,
                    100,
                  ).toUpperCase(),
              )
              .filter(Boolean)
          : [],
      ),
  });
}
