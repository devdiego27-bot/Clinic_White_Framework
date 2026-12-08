import {
  listarCapacidadesMaCompleta,
  processarMaCompleta,
} from "./ma-completa.service.js";

function erroSeguro(
  erro,
  response,
) {
  const status =
    Number(
      erro?.statusCode,
    ) ||
    500;

  return response
    .status(status)
    .json({
      erro:
        status >= 500
          ? "A Ma está temporariamente indisponível."
          : String(
              erro?.message ||
              "Não foi possível concluir a solicitação.",
            ),
    });
}

export async function interpretarMaCompleta(
  request,
  response,
) {
  try {
    const resultado =
      await processarMaCompleta({
        request,
        mensagem:
          request.body?.mensagem,
        acaoPendenteId:
          request.body?.acaoPendenteId ||
          null,
        historico:
          request.body?.historico ||
          [],
      });

    return response.json(
      resultado,
    );
  } catch (erro) {
    return erroSeguro(
      erro,
      response,
    );
  }
}

export function capacidadesMaCompleta(
  request,
  response,
) {
  return response.json({
    capacidades:
      listarCapacidadesMaCompleta(),
  });
}
