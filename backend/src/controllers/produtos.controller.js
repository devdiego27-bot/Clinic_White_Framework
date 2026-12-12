import {
  ErroCrudGenerico,
  atualizarProduto,
  buscarProdutoPorId,
  criarProduto,
  excluirProduto,
  listarProdutos,
} from "../services/produtos.service.js";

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
      await listarProdutos({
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
      await buscarProdutoPorId(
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
      await criarProduto(
        request.body,
        {
          areaSistema:
            request.areaAtiva,

          usuario:
            request.usuario,
        },
      );

    return response
      .status(201)
      .json({
        mensagem:
          "Produtos e materiais cadastrado com sucesso.",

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
      await atualizarProduto(
        request.params.id,
        request.body,
      );

    return response
      .status(200)
      .json({
        mensagem:
          "Produtos e materiais atualizado com sucesso.",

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
    await excluirProduto(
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
