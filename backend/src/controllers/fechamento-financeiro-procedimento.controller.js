import {
  fecharFinanceiroProcedimento,
  listarFechamentosProcedimentos,
} from "../services/fechamento-financeiro-procedimento.service.js";

function responderErro(
  error,
  response,
) {
  console.error(
    error,
  );

  const status =
    error.statusCode ??
    error.status ??
    500;

  return response
    .status(
      status,
    )
    .json({
      erro:
        error.message ||
        "Nao foi possivel processar o fechamento financeiro.",

      codigo:
        error.codigo ??
        null,
    });
}

export async function listar(
  request,
  response,
) {
  try {
    const resultado =
      await listarFechamentosProcedimentos({
        pacienteId:
          request.params.pacienteId,
      });

    return response.json(
      resultado,
    );
  }
  catch (
    error
  ) {
    return responderErro(
      error,
      response,
    );
  }
}

export async function fechar(
  request,
  response,
) {
  try {
    const resultado =
      await fecharFinanceiroProcedimento({
        pacienteId:
          request.params.pacienteId,

        itemId:
          request.params.itemId,

        dados:
          request.body ??
          {},

        usuario:
          request.usuario,
      });

    return response
      .status(201)
      .json(
        resultado,
      );
  }
  catch (
    error
  ) {
    return responderErro(
      error,
      response,
    );
  }
}