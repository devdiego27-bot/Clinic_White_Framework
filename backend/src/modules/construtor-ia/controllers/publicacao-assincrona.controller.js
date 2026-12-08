import {
  consultarExecucaoPublicacao,
  ErroPublicacaoAssincrona,
  iniciarPublicacaoAssincrona,
} from "../services/publicacao-assincrona.service.js";

function responderErro(
  error,
  response,
) {
  return response
    .status(
      error.status,
    )
    .json({
      sucesso:
        false,

      execucao:
        null,

      erro: {
        codigo:
          error.codigo,

        mensagem:
          error.message,

        detalhes:
          error.detalhes,
      },
    });
}

export async function iniciarConclusaoAssincrona(
  request,
  response,
  next,
) {
  try {
    const resultado =
      await iniciarPublicacaoAssincrona(
        request.params
          .preparacaoId,
        {
          confirmacao:
            request.body
              ?.confirmacao,

          usuario:
            request.usuario,

          processoServidorId:
            process.pid,
        },
      );

    response.once(
      "finish",
      () => {
        setTimeout(
          () => {
            process.emit(
              "construtor-ia:encerrar-para-publicacao",
              {
                execucaoId:
                  resultado.execucao
                    .execucaoId,

                preparacaoId:
                  resultado.execucao
                    .preparacaoId,
              },
            );
          },
          750,
        ).unref();
      },
    );

    return response
      .status(202)
      .json(
        resultado,
      );
  } catch (error) {
    if (
      error instanceof
      ErroPublicacaoAssincrona
    ) {
      return responderErro(
        error,
        response,
      );
    }

    return next(
      error,
    );
  }
}

export async function consultarConclusaoAssincrona(
  request,
  response,
  next,
) {
  try {
    const resultado =
      await consultarExecucaoPublicacao(
        request.params
          .execucaoId,
      );

    return response
      .status(200)
      .json(
        resultado,
      );
  } catch (error) {
    if (
      error instanceof
      ErroPublicacaoAssincrona
    ) {
      return responderErro(
        error,
        response,
      );
    }

    return next(
      error,
    );
  }
}