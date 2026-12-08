import {
  contextoSeguroMa,
} from "../modules/ma/core/ma-context.service.js";

import {
  obterPoliticaMa,
  validarPoliticaMa,
} from "../modules/ma/core/ma-policy.service.js";

import {
  listarAcoesMa,
} from "../modules/ma/actions/action-registry.js";

import {
  moduloPermitidoMa,
} from "../modules/ma/core/ma-permissions.service.js";

import {
  prepararAcaoMa,
} from "../modules/ma/actions/action-validator.js";

function tratar(
  erro,
  response,
) {
  const status =
    Number(
      erro?.statusCode,
    ) ||
    (
      String(
        erro?.message ||
        "",
      ).startsWith("MA_")
        ? 400
        : 500
    );

  return response
    .status(status)
    .json({
      erro:
        status >= 500
          ? "A Ma está temporariamente indisponível."
          : "Solicitação não autorizada.",

      codigo:
        String(
          erro?.message ||
          "MA_ERRO",
        ),
    });
}

export function statusMa(
  request,
  response,
) {
  try {
    const contexto =
      contextoSeguroMa(
        request,
      );

    const politica =
      validarPoliticaMa();

    return response.json({
      status:
        "online",

      nome:
        "Ma",

      ambiente:
        process.env.APP_ENV ||
        "desconhecido",

      provider: {
        tipo:
          "local",

        nome:
          "ollama",

        modelo:
          process.env.OLLAMA_MODEL ||
          "qwen2.5:1.5b-instruct",
      },

      recursos: {
        actions:
          politica.actionsEnabled,

        voice:
          politica.voiceEnabled,
      },

      seguranca: {
        contextoBackend:
          true,

        providerLocal:
          politica.providerLocal,

        provedoresExternos:
          politica
            .externalProvidersEnabled,

        bancoDireto:
          false,

        sql:
          false,

        shell:
          false,
      },

      contexto: {
        perfil:
          contexto.perfil,

        area:
          contexto.area,
      },
    });
  } catch (erro) {
    return tratar(
      erro,
      response,
    );
  }
}

export function acoesMa(
  request,
  response,
) {
  try {
    const contexto =
      contextoSeguroMa(
        request,
      );

    const politica =
      validarPoliticaMa();

    const acoes =
      listarAcoesMa()
        .filter(
          (acao) =>
            acao.nivel !==
              "PROIBIDO" &&
            moduloPermitidoMa(
              contexto,
              acao.modulo,
            ),
        )
        .map(
          (acao) => ({
            ...acao,

            disponivelParaExecucao:
              politica
                .actionsEnabled,
          }),
        );

    return response.json({
      acoes,
    });
  } catch (erro) {
    return tratar(
      erro,
      response,
    );
  }
}

export function prepararMa(
  request,
  response,
) {
  try {
    const contexto =
      contextoSeguroMa(
        request,
      );

    const politica =
      validarPoliticaMa();

    const plano =
      prepararAcaoMa({
        body:
          request.body,

        contexto,

        actionsEnabled:
          politica
            .actionsEnabled,
      });

    return response.json({
      plano,

      seguranca: {
        executou:
          false,

        bancoAlterado:
          false,
      },
    });
  } catch (erro) {
    return tratar(
      erro,
      response,
    );
  }
}

export function politicaMa(
  request,
  response,
) {
  try {
    contextoSeguroMa(
      request,
    );

    return response.json(
      obterPoliticaMa(),
    );
  } catch (erro) {
    return tratar(
      erro,
      response,
    );
  }
}
