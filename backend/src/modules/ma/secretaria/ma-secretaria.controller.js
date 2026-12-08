import {
  processarSecretaria,
} from "./ma-secretaria.service.js";


export async function interpretarSecretariaMa(
  request,
  response,
) {
  try {
    const resultado =
      await processarSecretaria({
        request,

        mensagem:
          request.body
            ?.mensagem,

        acaoPendenteId:
          request.body
            ?.acaoPendenteId,
      });

    return response.json(
      resultado,
    );

  } catch (error) {
    console.error(
      "[MA_SECRETARIA]",
      error,
    );

    return response
      .status(
        Number(
          error?.statusCode,
        ) ||
        500,
      )
      .json({
        erro:
          "Não foi possível processar a solicitação da Ma.",

        codigo:
          String(
            error?.message ||
            "MA_SECRETARIA_ERRO",
          ),
      });
  }
}
