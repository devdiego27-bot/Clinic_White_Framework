import {
  ErroConvenio,
  atualizarConvenio,
  buscarConvenioPorId,
  criarConvenio,
  excluirConvenio,
  listarConvenios,
} from "../services/convenios.service.js";

function responderErroConhecido(
  error,
  response,
) {
  if (
    !(error instanceof ErroConvenio)
  ) {
    return false;
  }

  response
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

  return true;
}

export async function listar(
  request,
  response,
  next,
) {
  try {
    const resultado =
      await listarConvenios({
        pagina:
          request.query.pagina,

        limite:
          request.query.limite,

        busca:
          request.query.busca,
      });

    return response
      .status(200)
      .json(
        resultado,
      );
  } catch (error) {
    if (
      responderErroConhecido(
        error,
        response,
      )
    ) {
      return;
    }

    return next(
      error,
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
      await buscarConvenioPorId(
        request.params.id,
      );

    if (!item) {
      return response
        .status(404)
        .json({
          erro:
            "Convênio não encontrado.",

          codigo:
            "convenio_nao_encontrado",
        });
    }

    return response
      .status(200)
      .json({
        item,
      });
  } catch (error) {
    if (
      responderErroConhecido(
        error,
        response,
      )
    ) {
      return;
    }

    return next(
      error,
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
      await criarConvenio(
        request.body,
      );

    return response
      .status(201)
      .json({
        mensagem:
          "Convênio cadastrado com sucesso.",

        item,
      });
  } catch (error) {
    if (
      responderErroConhecido(
        error,
        response,
      )
    ) {
      return;
    }

    return next(
      error,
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
      await atualizarConvenio(
        request.params.id,
        request.body,
      );

    return response
      .status(200)
      .json({
        mensagem:
          "Convênio atualizado com sucesso.",

        item,
      });
  } catch (error) {
    if (
      responderErroConhecido(
        error,
        response,
      )
    ) {
      return;
    }

    return next(
      error,
    );
  }
}

export async function excluir(
  request,
  response,
  next,
) {
  try {
    await excluirConvenio(
      request.params.id,
    );

    return response
      .status(200)
      .json({
        mensagem:
          "Convênio excluído com sucesso.",
      });
  } catch (error) {
    if (
      responderErroConhecido(
        error,
        response,
      )
    ) {
      return;
    }

    return next(
      error,
    );
  }
}