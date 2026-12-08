import {
  atualizarAnamneseOdontologica,
  cancelarAnamneseOdontologica,
  criarAnamneseOdontologica,
  excluirAnamneseOdontologica,
  finalizarAnamneseOdontologica,
  listarAnamnesesOdontologicas,
  listarVersoesAnamneseOdontologica,
  obterAnamneseOdontologica,
  reabrirAnamneseOdontologica,
} from "../services/anamnese-odontologica.service.js";

function responderErro(error, response, next) {
  const status = Number(
    error?.statusCode ||
    error?.status,
  );

  if (
    Number.isInteger(status) &&
    status >= 400 &&
    status <= 599
  ) {
    return response
      .status(status)
      .json({
        erro:
          error.message,

        codigo:
          error.codigo ||
          "ERRO_ANAMNESE_ODONTOLOGICA",

        detalhes:
          error.detalhes ||
          undefined,
      });
  }

  return next(error);
}

export async function listar(
  request,
  response,
  next,
) {
  try {
    const itens =
      await listarAnamnesesOdontologicas({
        pacienteId:
          request.params.pacienteId,
      });

    return response
      .status(200)
      .json({
        itens,
      });
  } catch (error) {
    return responderErro(
      error,
      response,
      next,
    );
  }
}

export async function obterPorId(
  request,
  response,
  next,
) {
  try {
    const item =
      await obterAnamneseOdontologica({
        id:
          request.params.id,
      });

    return response
      .status(200)
      .json({
        item,
      });
  } catch (error) {
    return responderErro(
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
      await criarAnamneseOdontologica({
        pacienteId:
          request.params.pacienteId,

        dados:
          request.body,

        usuario:
          request.usuario,
      });

    return response
      .status(201)
      .json({
        mensagem:
          "Anamnese odontológica criada com sucesso.",

        item,
      });
  } catch (error) {
    return responderErro(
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
      await atualizarAnamneseOdontologica({
        id:
          request.params.id,

        dados:
          request.body,

        usuario:
          request.usuario,
      });

    return response
      .status(200)
      .json({
        mensagem:
          "Anamnese odontológica atualizada com sucesso.",

        item,
      });
  } catch (error) {
    return responderErro(
      error,
      response,
      next,
    );
  }
}

export async function finalizar(
  request,
  response,
  next,
) {
  try {
    const item =
      await finalizarAnamneseOdontologica({
        id:
          request.params.id,

        usuario:
          request.usuario,
      });

    return response
      .status(200)
      .json({
        mensagem:
          "Anamnese odontológica finalizada com sucesso.",

        item,
      });
  } catch (error) {
    return responderErro(
      error,
      response,
      next,
    );
  }
}

export async function listarVersoes(
  request,
  response,
  next,
) {
  try {
    const itens =
      await listarVersoesAnamneseOdontologica({
        id:
          request.params.id,
      });

    return response
      .status(200)
      .json({
        itens,
      });
  } catch (error) {
    return responderErro(
      error,
      response,
      next,
    );
  }
}

export async function reabrir(
  request,
  response,
  next,
) {
  try {
    const item =
      await reabrirAnamneseOdontologica({
        id:
          request.params.id,

        motivo:
          request.body?.motivo,

        usuario:
          request.usuario,
      });

    return response
      .status(200)
      .json({
        mensagem:
          "Anamnese odontol?gica reaberta para corre??o.",

        item,
      });
  } catch (error) {
    return responderErro(
      error,
      response,
      next,
    );
  }
}

export async function cancelar(
  request,
  response,
  next,
) {
  try {
    const item =
      await cancelarAnamneseOdontologica({
        id:
          request.params.id,

        motivo:
          request.body?.motivo,

        usuario:
          request.usuario,
      });

    return response
      .status(200)
      .json({
        mensagem:
          "Anamnese odontológica cancelada com sucesso.",

        item,
      });
  } catch (error) {
    return responderErro(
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
    await excluirAnamneseOdontologica({
      id:
        request.params.id,
    });

    return response
      .status(204)
      .send();
  } catch (error) {
    return responderErro(
      error,
      response,
      next,
    );
  }
}
