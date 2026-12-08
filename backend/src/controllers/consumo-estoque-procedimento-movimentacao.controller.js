import {
  ErroCrudGenerico,
  atualizarConsumoEstoqueProcedimentoMovimentacao,
  buscarConsumoEstoqueProcedimentoMovimentacaoPorId,
  criarConsumoEstoqueProcedimentoMovimentacao,
  excluirConsumoEstoqueProcedimentoMovimentacao,
  listarConsumoEstoqueProcedimentoMovimentacao,
  listarOpcoesRelacao,
} from "../services/consumo-estoque-procedimento-movimentacao.service.js";

function responderErroConhecido(
  error,
  response,
  next,
) {
  if (
    error instanceof
    ErroCrudGenerico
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
      await listarConsumoEstoqueProcedimentoMovimentacao({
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
      await buscarConsumoEstoqueProcedimentoMovimentacaoPorId(
        request.params.id,
      );

    if (
      !item
    ) {
      return response
        .status(404)
        .json({
          erro:
            "O registro solicitado não foi encontrado.",

          codigo:
            "registro_nao_encontrado",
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
      await criarConsumoEstoqueProcedimentoMovimentacao(
        request.body,
      );

    return response
      .status(201)
      .json({
        mensagem:
          "Movimentações dos Consumos por Procedimento cadastrado com sucesso.",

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
      await atualizarConsumoEstoqueProcedimentoMovimentacao(
        request.params.id,
        request.body,
      );

    return response
      .status(200)
      .json({
        mensagem:
          "Movimentações dos Consumos por Procedimento atualizado com sucesso.",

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
    await excluirConsumoEstoqueProcedimentoMovimentacao(
      request.params.id,
    );

    return response
      .status(200)
      .json({
        mensagem:
          "Registro excluído com sucesso.",
      });
  } catch (error) {
    return responderErroConhecido(
      error,
      response,
      next,
    );
  }
}

export async function opcoesRelacao(request, response, next) {
  try {
    const itens = await listarOpcoesRelacao(
      request.params.campo,
      request.query.busca,
      request.query.limite,
    );
    return response.status(200).json({ itens });
  } catch (error) {
    return responderErroConhecido(error, response, next);
  }
}
