import prisma from "../lib/prisma-multiarea.js";

import {
  cancelarConclusaoItemPlanoTratamentoOdontologico,
  adicionarItemPlanoTratamentoOdontologico,
  atualizarItemPlanoTratamentoOdontologico,
  atualizarPlanoTratamentoOdontologico,
  buscarPlanoTratamentoOdontologico,
  concluirPlanoTratamentoOdontologico,
  criarPlanoTratamentoOdontologico,
  listarOpcoesPlanoTratamentoOdontologico,
  listarPlanosTratamentoOdontologico,
  removerItemPlanoTratamentoOdontologico,
} from "../services/plano-tratamento-odontologico.service.js";

const OPCOES_TRANSACAO = {
  maxWait:
    15000,

  timeout:
    60000,
};

function executarTransacao(
  callback,
) {
  return prisma.$transaction(
    callback,
    OPCOES_TRANSACAO,
  );
}

function tratarErro(
  error,
  response,
) {
  console.error(
    "Erro no plano de tratamento odontológico:",
    error,
  );

  if (
    error?.code ===
    "P2025"
  ) {
    return response
      .status(404)
      .json({
        erro:
          "Registro do plano de tratamento não encontrado.",

        codigo:
          "REGISTRO_PLANO_NAO_ENCONTRADO",
      });
  }

  if (
    error?.code ===
    "P2003"
  ) {
    return response
      .status(422)
      .json({
        erro:
          "Uma das referências informadas não é válida.",

        codigo:
          "REFERENCIA_PLANO_INVALIDA",
      });
  }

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
          ? "Não foi possível concluir a operação do plano de tratamento."
          : error?.message ||
            "Não foi possível concluir a operação do plano de tratamento.",

      codigo:
        error?.codigo ||
        "ERRO_PLANO_TRATAMENTO_ODONTOLOGICO",
    });
}

export async function listarPlanosTratamento(
  request,
  response,
) {
  try {
    const planos =
      await listarPlanosTratamentoOdontologico({
        pacienteId:
          request.params
            .pacienteId,

        status:
          request.query
            .status,
      });

    return response.json({
      planos,
    });
  }
  catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}

export async function obterOpcoesPlanoTratamento(
  request,
  response,
) {
  try {
    const opcoes =
      await listarOpcoesPlanoTratamentoOdontologico({
        pacienteId:
          request.params
            .pacienteId,
      });

    return response.json({
      opcoes,
    });
  }
  catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}

export async function criarPlanoTratamento(
  request,
  response,
) {
  try {
    const plano =
      await executarTransacao(
        (
          transaction,
        ) =>
          criarPlanoTratamentoOdontologico({
            pacienteId:
              request.params
                .pacienteId,

            dados:
              request.body,

            usuario:
              request.usuario,

            cliente:
              transaction,
          }),
      );

    return response
      .status(201)
      .json({
        plano,
      });
  }
  catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}

export async function buscarPlanoTratamento(
  request,
  response,
) {
  try {
    const plano =
      await buscarPlanoTratamentoOdontologico({
        pacienteId:
          request.params
            .pacienteId,

        planoId:
          request.params
            .planoId,
      });

    return response.json({
      plano,
    });
  }
  catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}

export async function atualizarPlanoTratamento(
  request,
  response,
) {
  try {
    const plano =
      await executarTransacao(
        (
          transaction,
        ) =>
          atualizarPlanoTratamentoOdontologico({
            pacienteId:
              request.params
                .pacienteId,

            planoId:
              request.params
                .planoId,

            dados:
              request.body,

            usuario:
              request.usuario,

            cliente:
              transaction,
          }),
      );

    return response.json({
      plano,
    });
  }
  catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}

export async function adicionarItemPlanoTratamento(
  request,
  response,
) {
  try {
    const resultado =
      await executarTransacao(
        (
          transaction,
        ) =>
          adicionarItemPlanoTratamentoOdontologico({
            pacienteId:
              request.params
                .pacienteId,

            planoId:
              request.params
                .planoId,

            dados:
              request.body,

            cliente:
              transaction,
          }),
      );

    return response
      .status(201)
      .json(
        resultado,
      );
  }
  catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}

export async function atualizarItemPlanoTratamento(
  request,
  response,
) {
  try {
    const resultado =
      await executarTransacao(
        (
          transaction,
        ) =>
          atualizarItemPlanoTratamentoOdontologico({
            pacienteId:
              request.params
                .pacienteId,

            planoId:
              request.params
                .planoId,

            itemId:
              request.params
                .itemId,

            dados:
              request.body,

            usuario:
              request.usuario,

            cliente:
              transaction,
          }),
      );

    return response.json(
      resultado,
    );
  }
  catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}

export async function concluirPlanoTratamento(
  request,
  response,
) {
  try {
    const plano =
      await executarTransacao(
        (
          transaction,
        ) =>
          concluirPlanoTratamentoOdontologico({
            pacienteId:
              request.params
                .pacienteId,

            planoId:
              request.params
                .planoId,

            profissionalResponsavelId:
              request.body
                ?.profissionalResponsavelId ??
              null,

            usuario:
              request.usuario,

            cliente:
              transaction,
          }),
      );

    return response.json({
      plano,
    });
  }
  catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}

export async function cancelarConclusaoItemPlanoTratamento(request, response) {
  try {
    const item = await executarTransacao((transaction) =>
      cancelarConclusaoItemPlanoTratamentoOdontologico({
        pacienteId: request.params.pacienteId,
        planoId: request.params.planoId,
        itemId: request.params.itemId,
        motivo: request.body?.motivo,
        usuario: request.usuario,
        cliente: transaction,
      }),
    );
    return response.json({ item });
  } catch (error) {
    return tratarErro(error, response);
  }
}
export async function removerItemPlanoTratamento(
  request,
  response,
) {
  try {
    const resultado =
      await executarTransacao(
        (
          transaction,
        ) =>
          removerItemPlanoTratamentoOdontologico({
            pacienteId:
              request.params
                .pacienteId,

            planoId:
              request.params
                .planoId,

            itemId:
              request.params
                .itemId,

            cliente:
              transaction,
          }),
      );

    return response.json(
      resultado,
    );
  }
  catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}
