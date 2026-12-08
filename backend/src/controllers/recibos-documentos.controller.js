import {
  Prisma,
} from "@prisma/client";

import {
  listarProfissionaisRecibo,
  prepararDocumentoRecibo,
} from "../services/recibos-documentos.service.js";

function responderErro(
  error,
  response,
) {
  if (
    error instanceof
      Prisma.PrismaClientKnownRequestError &&
    error.code ===
      "P2002"
  ) {
    return response
      .status(409)
      .json({
        erro:
          "O recibo já possui um documento vinculado.",

        codigo:
          "DOCUMENTO_RECIBO_DUPLICADO",
      });
  }

  const status =
    Number(
      error?.statusCode,
    ) ||
    500;

  if (
    status >= 500
  ) {
    console.error(
      "Erro nos documentos de recibos:",
      error,
    );
  }

  return response
    .status(
      status,
    )
    .json({
      erro:
        status >= 500
          ? "Não foi possível concluir a operação documental do recibo."
          : error.message,

      ...(error?.codigo
        ? {
            codigo:
              error.codigo,
          }
        : {}),
    });
}

function areaAtiva(
  request,
) {
  const area =
    String(
      request.areaAtiva ||
        request.usuario
          ?.areaAtiva ||
        "",
    )
      .trim()
      .toUpperCase();

  if (
    area !==
      "HARMONIZACAO" &&
    area !==
      "ODONTOLOGIA"
  ) {
    const erro =
      new Error(
        "Área clínica inválida ou não informada.",
      );

    erro.statusCode =
      400;

    throw erro;
  }

  return area;
}

export async function listarProfissionaisParaRecibo(
  request,
  response,
) {
  try {
    const profissionais =
      await listarProfissionaisRecibo(
        areaAtiva(
          request,
        ),
      );

    return response.json({
      profissionais,
    });
  } catch (
    error
  ) {
    return responderErro(
      error,
      response,
    );
  }
}

export async function prepararDocumentoDoRecibo(
  request,
  response,
) {
  try {
    const reciboId =
      String(
        request.params
          .id ||
        "",
      ).trim();

    const profissionalId =
      String(
        request.body
          ?.profissionalId ||
        "",
      ).trim();

    if (
      !reciboId
    ) {
      return response
        .status(422)
        .json({
          erro:
            "Recibo não informado.",
        });
    }

    if (
      !profissionalId
    ) {
      return response
        .status(422)
        .json({
          erro:
            "Selecione o profissional responsável pelo recibo.",
        });
    }

    if (
      request.usuario
        ?.perfil ===
        "PROFISSIONAL" &&
      request.usuario
        ?.id !==
        profissionalId
    ) {
      return response
        .status(403)
        .json({
          erro:
            "O profissional só pode preparar o recibo em seu próprio nome.",
        });
    }

    const resultado =
      await prepararDocumentoRecibo({
        reciboId,

        profissionalId,

        area:
          areaAtiva(
            request,
          ),

        nomeClinica:
          request.contextoClinica
            ?.nomeSistema,
      });

    return response
      .status(
        resultado.criado
          ? 201
          : 200,
      )
      .json({
        mensagem:
          resultado.criado
            ? "Documento do recibo preparado com sucesso."
            : "O documento do recibo já estava preparado.",

        recibo:
          resultado.recibo,

        documento:
          resultado.documento,

        criado:
          resultado.criado,
      });
  } catch (
    error
  ) {
    return responderErro(
      error,
      response,
    );
  }
}
