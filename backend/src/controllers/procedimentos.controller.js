import {
  ErroCrudGenerico,
  atualizarProcedimento,
  buscarProcedimentoPorId,
  criarProcedimento,
  excluirProcedimento,
  listarProcedimentos,
} from "../services/procedimentos.service.js";

function responderErroConhecido(
  error,
  response,
  next,
) {
  if (
    error instanceof
      ErroCrudGenerico ||
    Number.isInteger(
      error?.status ||
      error?.statusCode,
    )
  ) {
    return response
      .status(
        error.status ||
        error.statusCode ||
        400,
      )
      .json({
        erro:
          error.message,

        codigo:
          error.codigo ||
          "ERRO_PROCEDIMENTO",

        detalhes:
          error.detalhes,
      });
  }

  return next(
    error,
  );
}

export async function listar(
  request,
  response,
  next,
) {
  try {
    const {
      pagina,
      limite,
      busca,
      ...filtros
    } =
      request.query;

    const resultado =
      await listarProcedimentos({
        pagina,
        limite,
        busca,
        filtros,
      });

    return response
      .status(200)
      .json(
        resultado,
      );
  }
  catch (error) {
    return responderErroConhecido(
      error,
      response,
      next,
    );
  }
}

export async function buscarPorId(
  request,
  response,
  next,
) {
  try {
    const item =
      await buscarProcedimentoPorId(
        request.params.id,
      );

    if (!item) {
      return response
        .status(404)
        .json({
          erro:
            "O registro solicitado nÃ£o foi encontrado.",

          codigo:
            "registro_nao_encontrado",
        });
    }

    return response
      .status(200)
      .json({
        item,
      });
  }
  catch (error) {
    return responderErroConhecido(
      error,
      response,
      next,
    );
  }
}

export async function criar(
  request,
  response,
  next,
) {
  try {
    const item =
      await criarProcedimento(
        request.body,
      );

    return response
      .status(201)
      .json({
        mensagem:
          "Procedimento cadastrado com sucesso.",

        item,
      });
  }
  catch (error) {
    return responderErroConhecido(
      error,
      response,
      next,
    );
  }
}

export async function atualizar(
  request,
  response,
  next,
) {
  try {
    const item =
      await atualizarProcedimento(
        request.params.id,
        request.body,
      );

    if (!item) {
      return response
        .status(404)
        .json({
          erro:
            "O procedimento solicitado nÃ£o foi encontrado.",

          codigo:
            "registro_nao_encontrado",
        });
    }

    return response
      .status(200)
      .json({
        mensagem:
          "Procedimento atualizado com sucesso.",

        item,
      });
  }
  catch (error) {
    return responderErroConhecido(
      error,
      response,
      next,
    );
  }
}

export async function excluir(
  request,
  response,
  next,
) {
  try {
    await excluirProcedimento(
      request.params.id,
    );

    return response
      .status(200)
      .json({
        mensagem:
          "Registro excluÃ­do com sucesso.",
      });
  }
  catch (error) {
    return responderErroConhecido(
      error,
      response,
      next,
    );
  }
}