import {
  ErroFormaPagamento,
  atualizarFormaPagamento,
  buscarFormaPagamentoPorId,
  criarFormaPagamento,
  excluirFormaPagamento,
  listarFormasPagamento,
} from "../services/formas-pagamento.service.js";

function responderErroConhecido(
  error,
  response,
  next,
) {
  if (
    error instanceof
    ErroFormaPagamento
  ) {
    return response
      .status(
        error.status,
      )
      .json({
        erro:
          error.message,

        codigo:
          error.codigo,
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
    const resultado =
      await listarFormasPagamento({
        pagina:
          request.query
            .pagina,

        limite:
          request.query
            .limite,

        busca:
          request.query
            .busca,

        tipo:
          request.query
            .tipo,

        ativo:
          request.query
            .ativo,
      });

    return response
      .status(200)
      .json(
        resultado,
      );
  } catch (error) {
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
      await buscarFormaPagamentoPorId(
        request.params
          .id,
      );

    if (
      !item
    ) {
      return response
        .status(404)
        .json({
          erro:
            "A forma de pagamento não foi encontrada.",

          codigo:
            "forma_pagamento_nao_encontrada",
        });
    }

    return response
      .status(200)
      .json({
        item,
      });
  } catch (error) {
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
      await criarFormaPagamento(
        request.body,
      );

    return response
      .status(201)
      .json({
        mensagem:
          "Forma de pagamento cadastrada com sucesso.",

        item,
      });
  } catch (error) {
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
      await atualizarFormaPagamento(
        request.params
          .id,
        request.body,
      );

    return response
      .status(200)
      .json({
        mensagem:
          "Forma de pagamento atualizada com sucesso.",

        item,
      });
  } catch (error) {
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
    await excluirFormaPagamento(
      request.params
        .id,
    );

    return response
      .status(200)
      .json({
        mensagem:
          "Forma de pagamento excluída com sucesso.",
      });
  } catch (error) {
    return responderErroConhecido(
      error,
      response,
      next,
    );
  }
}