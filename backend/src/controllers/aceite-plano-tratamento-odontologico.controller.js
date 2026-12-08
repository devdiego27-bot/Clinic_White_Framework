import prisma from "../lib/prisma-multiarea.js";

import {
  registrarAceitePlanoTratamentoOdontologico,
} from "../services/aceite-plano-tratamento-odontologico.service.js";

const OPCOES_TRANSACAO = {
  maxWait:
    15000,

  timeout:
    60000,
};

function responderErro(
  error,
  response,
) {
  console.error(
    "Erro ao registrar o aceite do plano odontológico:",
    error,
  );

  const status =
    Number(
      error?.status ||
      error?.statusCode,
    ) ||
    500;

  return response
    .status(
      status,
    )
    .json({
      erro:
        status >=
          500
          ? "Não foi possível registrar o aceite do plano de tratamento."
          : error?.message ||
            "Não foi possível registrar o aceite do plano de tratamento.",

      codigo:
        error?.codigo ||
        "ERRO_ACEITE_PLANO_TRATAMENTO",
    });
}

export async function registrarAceitePlanoTratamento(
  request,
  response,
) {
  try {
    const plano =
      await prisma.$transaction(
        (transaction) =>
          registrarAceitePlanoTratamentoOdontologico({
            pacienteId:
              request.params.pacienteId,

            planoId:
              request.params.planoId,

            dados:
              request.body,

            usuario:
              request.usuario,

            cliente:
              transaction,
          }),
        OPCOES_TRANSACAO,
      );

    return response
      .status(200)
      .json({
        mensagem:
          "Aceite do plano de tratamento registrado com sucesso.",

        plano,
      });
  }
  catch (error) {
    return responderErro(
      error,
      response,
    );
  }
}
