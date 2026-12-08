import prisma from "../lib/prisma-multiarea.js";

import {
  atualizarDenteOdontograma,
  atualizarOdontogramaOdontologico,
  atualizarProntuarioOdontologico,
  buscarOdontogramaOdontologico,
  criarOdontogramaOdontologico,
  criarOuObterProntuarioOdontologico,
  listarHistoricoOdontograma,
  listarOdontogramasPaciente,
  obterProntuarioOdontologico,
  salvarFaceOdontograma,
} from "../services/odontologia.service.js";

const OPCOES_TRANSACAO_ODONTOLOGIA =
  Object.freeze({
    maxWait:
      15000,

    timeout:
      60000,
  });

function executarTransacaoOdontologica(
  callback,
) {
  return prisma
    .$transaction(
      callback,
      OPCOES_TRANSACAO_ODONTOLOGIA,
    );
}

function tratarErro(
  error,
  response,
) {
  console.error(
    "Erro no módulo odontológico:",
    error,
  );

  if (
    error?.code ===
    "P2002"
  ) {
    return response
      .status(409)
      .json({
        erro:
          "Já existe um registro odontológico com essas informações.",

        codigo:
          "REGISTRO_ODONTOLOGICO_DUPLICADO",
      });
  }

  if (
    error?.code ===
    "P2025"
  ) {
    return response
      .status(404)
      .json({
        erro:
          "Registro odontológico não encontrado.",

        codigo:
          "REGISTRO_ODONTOLOGICO_NAO_ENCONTRADO",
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
        status >= 500
          ? "Não foi possível concluir a operação odontológica."
          : error?.message ||
            "Não foi possível concluir a operação odontológica.",

      codigo:
        error?.codigo ||
        "ERRO_ODONTOLOGIA",
    });
}

export async function buscarProntuario(
  request,
  response,
) {
  try {
    const prontuario =
      await obterProntuarioOdontologico({
        pacienteId:
          request.params
            .pacienteId,
      });

    return response.json({
      prontuario,
    });
  }
  catch (
    error
  ) {
    return tratarErro(
      error,
      response,
    );
  }
}

export async function criarProntuario(
  request,
  response,
) {
  try {
    const prontuario =
      await executarTransacaoOdontologica(
          (
            transaction,
          ) =>
            criarOuObterProntuarioOdontologico({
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
        prontuario,
      });
  }
  catch (
    error
  ) {
    return tratarErro(
      error,
      response,
    );
  }
}

export async function atualizarProntuario(
  request,
  response,
) {
  try {
    const prontuario =
      await executarTransacaoOdontologica(
          (
            transaction,
          ) =>
            atualizarProntuarioOdontologico({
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

    return response.json({
      prontuario,
    });
  }
  catch (
    error
  ) {
    return tratarErro(
      error,
      response,
    );
  }
}

export async function listarOdontogramas(
  request,
  response,
) {
  try {
    const odontogramas =
      await listarOdontogramasPaciente({
        pacienteId:
          request.params
            .pacienteId,
      });

    return response.json({
      odontogramas,
    });
  }
  catch (
    error
  ) {
    return tratarErro(
      error,
      response,
    );
  }
}

export async function criarOdontograma(
  request,
  response,
) {
  try {
    const odontograma =
      await executarTransacaoOdontologica(
          (
            transaction,
          ) =>
            criarOdontogramaOdontologico({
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
        odontograma,
      });
  }
  catch (
    error
  ) {
    return tratarErro(
      error,
      response,
    );
  }
}

export async function buscarOdontograma(
  request,
  response,
) {
  try {
    const odontograma =
      await buscarOdontogramaOdontologico({
        pacienteId:
          request.params
            .pacienteId,

        odontogramaId:
          request.params
            .odontogramaId,
      });

    return response.json({
      odontograma,
    });
  }
  catch (
    error
  ) {
    return tratarErro(
      error,
      response,
    );
  }
}

export async function atualizarOdontograma(
  request,
  response,
) {
  try {
    const odontograma =
      await executarTransacaoOdontologica(
          (
            transaction,
          ) =>
            atualizarOdontogramaOdontologico({
              pacienteId:
                request.params
                  .pacienteId,

              odontogramaId:
                request.params
                  .odontogramaId,

              dados:
                request.body,

              usuario:
                request.usuario,

              cliente:
                transaction,
            }),
        );

    return response.json({
      odontograma,
    });
  }
  catch (
    error
  ) {
    return tratarErro(
      error,
      response,
    );
  }
}

export async function atualizarDente(
  request,
  response,
) {
  try {
    const dente =
      await executarTransacaoOdontologica(
          (
            transaction,
          ) =>
            atualizarDenteOdontograma({
              pacienteId:
                request.params
                  .pacienteId,

              odontogramaId:
                request.params
                  .odontogramaId,

              denteId:
                request.params
                  .denteId,

              dados:
                request.body,

              usuario:
                request.usuario,

              cliente:
                transaction,
            }),
        );

    return response.json({
      dente,
    });
  }
  catch (
    error
  ) {
    return tratarErro(
      error,
      response,
    );
  }
}

export async function salvarFace(
  request,
  response,
) {
  try {
    const face =
      await executarTransacaoOdontologica(
          (
            transaction,
          ) =>
            salvarFaceOdontograma({
              pacienteId:
                request.params
                  .pacienteId,

              odontogramaId:
                request.params
                  .odontogramaId,

              denteId:
                request.params
                  .denteId,

              face:
                request.params
                  .face,

              dados:
                request.body,

              usuario:
                request.usuario,

              cliente:
                transaction,
            }),
        );

    return response.json({
      face,
    });
  }
  catch (
    error
  ) {
    return tratarErro(
      error,
      response,
    );
  }
}

export async function listarHistorico(
  request,
  response,
) {
  try {
    const historico =
      await listarHistoricoOdontograma({
        pacienteId:
          request.params
            .pacienteId,

        odontogramaId:
          request.params
            .odontogramaId,

        limite:
          request.query
            .limite,
      });

    return response.json({
      historico,
    });
  }
  catch (
    error
  ) {
    return tratarErro(
      error,
      response,
    );
  }
}