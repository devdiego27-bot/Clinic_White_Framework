const JANELA_MS =
  60_000;

const MAX_POR_USUARIO =
  3;

/*
 * VPS possui 2 CPUs.
 * Whisper processa apenas uma transcricao
 * por vez para proteger o ERP.
 */
const MAX_CONCORRENCIA =
  1;

const acessos =
  new Map();

let ativos =
  0;


function usuarioId(
  request,
) {
  return String(
    request.usuario?.id ||
    "desconhecido",
  );
}


function limpar(
  agora,
) {
  for (
    const [
      id,
      registro,
    ] of acessos.entries()
  ) {
    if (
      agora -
      registro.inicio >
      JANELA_MS * 2
    ) {
      acessos.delete(id);
    }
  }
}


export function protegerMaVoice(
  request,
  response,
  next,
) {
  const agora =
    Date.now();

  const id =
    usuarioId(
      request,
    );

  limpar(agora);

  let registro =
    acessos.get(id);

  if (
    !registro ||
    agora -
      registro.inicio >=
      JANELA_MS
  ) {
    registro = {
      inicio:
        agora,

      quantidade:
        0,
    };

    acessos.set(
      id,
      registro,
    );
  }

  if (
    registro.quantidade >=
    MAX_POR_USUARIO
  ) {
    return response
      .status(429)
      .json({
        erro:
          "Aguarde alguns segundos antes de enviar outro áudio.",

        codigo:
          "MA_VOICE_LIMITE_USUARIO",
      });
  }

  if (
    ativos >=
    MAX_CONCORRENCIA
  ) {
    return response
      .status(429)
      .json({
        erro:
          "A Ma está processando outra gravação. Aguarde alguns instantes.",

        codigo:
          "MA_VOICE_OCUPADA",
      });
  }

  registro.quantidade += 1;
  ativos += 1;

  let liberado =
    false;

  const liberar = () => {
    if (liberado) {
      return;
    }

    liberado =
      true;

    ativos =
      Math.max(
        0,
        ativos - 1,
      );
  };

  response.once(
    "finish",
    liberar,
  );

  response.once(
    "close",
    liberar,
  );

  next();
}
