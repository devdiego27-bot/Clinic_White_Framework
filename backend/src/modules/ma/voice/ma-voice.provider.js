const BASE_URL =
  String(
    process.env.MA_VOICE_BASE_URL ||
    "",
  )
    .trim()
    .replace(
      /\/+$/,
      "",
    );

const TOKEN =
  String(
    process.env.MA_VOICE_INTERNAL_TOKEN ||
    "",
  ).trim();

const TIMEOUT_MS =
  Number(
    process.env.MA_VOICE_TIMEOUT_MS ||
    900000,
  );

const MAX_BYTES =
  Number(
    process.env.MA_VOICE_MAX_BYTES ||
    41943040,
  );

const HOSTS_PERMITIDOS =
  new Set([
    "127.0.0.1",
    "localhost",
    "::1",
  ]);


function criarErro(
  codigo,
  statusCode = 500,
) {
  const erro =
    new Error(codigo);

  erro.statusCode =
    statusCode;

  return erro;
}


function validarConfiguracao() {
  if (!BASE_URL) {
    throw criarErro(
      "MA_VOICE_URL_AUSENTE",
      503,
    );
  }

  let url;

  try {
    url =
      new URL(BASE_URL);
  } catch {
    throw criarErro(
      "MA_VOICE_URL_INVALIDA",
      503,
    );
  }

  if (
    url.protocol !== "http:" ||
    !HOSTS_PERMITIDOS.has(
      url.hostname,
    )
  ) {
    throw criarErro(
      "MA_VOICE_PROVIDER_NAO_LOCAL",
      503,
    );
  }

  if (!TOKEN) {
    throw criarErro(
      "MA_VOICE_TOKEN_AUSENTE",
      503,
    );
  }
}


export async function consultarStatusVoice() {
  validarConfiguracao();

  const controller =
    new AbortController();

  const timer =
    setTimeout(
      () =>
        controller.abort(),
      10000,
    );

  try {
    const resposta =
      await fetch(
        `${BASE_URL}/health`,
        {
          method:
            "GET",

          signal:
            controller.signal,
        },
      );

    if (!resposta.ok) {
      throw criarErro(
        `MA_VOICE_HEALTH_${resposta.status}`,
        503,
      );
    }

    const dados =
      await resposta.json();

    if (
      dados?.provider !==
        "local" ||
      dados?.engine !==
        "faster-whisper"
    ) {
      throw criarErro(
        "MA_VOICE_PROVIDER_INESPERADO",
        503,
      );
    }

    return dados;

  } catch (erro) {

    if (
      erro?.name ===
      "AbortError"
    ) {
      throw criarErro(
        "MA_VOICE_HEALTH_TIMEOUT",
        504,
      );
    }

    throw erro;

  } finally {
    clearTimeout(timer);
  }
}


export async function transcreverAudio({
  audio,
  contentType,
}) {
  validarConfiguracao();

  if (
    !Buffer.isBuffer(audio) ||
    audio.length === 0
  ) {
    throw criarErro(
      "MA_VOICE_AUDIO_INVALIDO",
      400,
    );
  }

  if (
    audio.length >
    MAX_BYTES
  ) {
    throw criarErro(
      "MA_VOICE_AUDIO_MUITO_GRANDE",
      413,
    );
  }

  const tipo =
    String(
      contentType ||
      "application/octet-stream",
    )
      .split(";")[0]
      .trim()
      .toLowerCase();

  const tiposPermitidos =
    new Set([
      "audio/webm",
      "video/webm",
      "audio/wav",
      "audio/x-wav",
      "audio/mpeg",
      "audio/mp3",
      "audio/mp4",
      "audio/aac",
      "audio/ogg",
      "application/octet-stream",
    ]);

  if (
    !tiposPermitidos.has(
      tipo,
    )
  ) {
    throw criarErro(
      "MA_VOICE_TIPO_NAO_PERMITIDO",
      415,
    );
  }

  const controller =
    new AbortController();

  const timer =
    setTimeout(
      () =>
        controller.abort(),
      TIMEOUT_MS,
    );

  try {
    const resposta =
      await fetch(
        `${BASE_URL}/transcribe`,
        {
          method:
            "POST",

          signal:
            controller.signal,

          headers: {
            "Content-Type":
              tipo,

            "X-Ma-Internal-Token":
              TOKEN,
          },

          body:
            audio,
        },
      );

    if (!resposta.ok) {
      throw criarErro(
        `MA_VOICE_HTTP_${resposta.status}`,
        resposta.status >= 500
          ? 503
          : resposta.status,
      );
    }

    const dados =
      await resposta.json();

    return {
      provider:
        "local",

      engine:
        "faster-whisper",

      model:
        String(
          dados?.model ||
          "",
        ),

      idioma:
        String(
          dados?.idioma ||
          "pt",
        ),

      duracaoSegundos:
        Number(
          dados?.duracaoSegundos ||
          0,
        ),

      texto:
        String(
          dados?.texto ||
          "",
        )
          .trim()
          .slice(
            0,
            100000,
          ),

      segmentos:
        Array.isArray(
          dados?.segmentos,
        )
          ? dados.segmentos
              .slice(
                0,
                5000,
              )
          : [],

      audioDescartado:
        dados?.audioDescartado ===
        true,
    };

  } catch (erro) {

    if (
      erro?.name ===
      "AbortError"
    ) {
      throw criarErro(
        "MA_VOICE_TIMEOUT",
        504,
      );
    }

    throw erro;

  } finally {
    clearTimeout(timer);
  }
}
