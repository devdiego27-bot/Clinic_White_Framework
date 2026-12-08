import {
  contextoSeguroMa,
} from "../core/ma-context.service.js";

import {
  validarPoliticaMa,
} from "../core/ma-policy.service.js";

import {
  consultarStatusVoice,
  transcreverAudio,
} from "./ma-voice.provider.js";


function criarErro(
  codigo,
  statusCode,
) {
  const erro =
    new Error(codigo);

  erro.statusCode =
    statusCode;

  return erro;
}


function validarPerfil(
  contexto,
) {
  if (
    ![
      "ADMIN",
      "PROFISSIONAL",
    ].includes(
      contexto.perfil,
    )
  ) {
    throw criarErro(
      "MA_VOICE_PERFIL_NAO_PERMITIDO",
      403,
    );
  }
}


function responderErro(
  erro,
  response,
) {
  const status =
    Number(
      erro?.statusCode,
    ) ||
    500;

  console.error(
    "[MA_VOICE]",
    erro?.message ||
    erro,
  );

  const mensagens = {
    400:
      "O áudio enviado é inválido.",

    401:
      "Usuário não autenticado.",

    403:
      "Você não possui permissão para usar a gravação da Ma.",

    413:
      "O áudio excede o limite permitido.",

    415:
      "Este formato de áudio não é suportado.",

    429:
      "A Ma está processando outra gravação.",

    504:
      "A transcrição demorou mais que o esperado.",
  };

  return response
    .status(status)
    .json({
      erro:
        mensagens[status] ||
        "Não foi possível processar o áudio.",

      codigo:
        String(
          erro?.message ||
          "MA_VOICE_ERRO",
        ),
    });
}


function validarVoiceAtivo() {
  const politica =
    validarPoliticaMa();

  if (
    !politica.voiceEnabled
  ) {
    throw criarErro(
      "MA_VOICE_DESABILITADO",
      503,
    );
  }
}


export async function statusMaVoice(
  request,
  response,
) {
  try {
    const contexto =
      contextoSeguroMa(
        request,
      );

    validarPerfil(
      contexto,
    );

    validarVoiceAtivo();

    const resultado =
      await consultarStatusVoice();

    return response.json({
      status:
        resultado.status,

      provider:
        "local",

      engine:
        resultado.engine,

      model:
        resultado.model,

      seguranca: {
        autenticado:
          true,

        providerLocal:
          true,

        audioPersistente:
          false,

        bancoAlterado:
          false,

        prontuarioAlterado:
          false,
      },
    });

  } catch (erro) {
    return responderErro(
      erro,
      response,
    );
  }
}


export async function transcreverMaVoice(
  request,
  response,
) {
  try {
    const contexto =
      contextoSeguroMa(
        request,
      );

    validarPerfil(
      contexto,
    );

    validarVoiceAtivo();

    if (
      !Buffer.isBuffer(
        request.body,
      ) ||
      request.body.length === 0
    ) {
      throw criarErro(
        "MA_VOICE_AUDIO_INVALIDO",
        400,
      );
    }

    const resultado =
      await transcreverAudio({
        audio:
          request.body,

        contentType:
          request.headers[
            "content-type"
          ],
      });

    /*
     * Nesta fase o resultado apenas retorna
     * ao usuario autenticado.
     *
     * NAO existe acesso direto ao banco.
     * NAO existe INSERT/UPDATE.
     * NAO existe salvamento de prontuario.
     */
    return response.json({
      transcricao: {
        texto:
          resultado.texto,

        segmentos:
          resultado.segmentos,

        idioma:
          resultado.idioma,

        duracaoSegundos:
          resultado
            .duracaoSegundos,
      },

      processamento: {
        provider:
          "local",

        engine:
          resultado.engine,

        model:
          resultado.model,

        audioDescartado:
          resultado
            .audioDescartado,
      },

      seguranca: {
        bancoAlterado:
          false,

        prontuarioAlterado:
          false,

        exigeRevisao:
          true,
      },
    });

  } catch (erro) {
    return responderErro(
      erro,
      response,
    );
  }
}
