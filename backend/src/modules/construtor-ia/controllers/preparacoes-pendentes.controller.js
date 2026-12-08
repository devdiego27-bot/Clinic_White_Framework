import {
  listarPreparacoesPendentes,
} from "../services/preparacoes-pendentes.service.js";

export async function consultarPreparacoesPendentes(
  request,
  response,
  next,
) {
  try {
    const resultado =
      await listarPreparacoesPendentes();

    return response
      .status(200)
      .json(
        resultado,
      );
  } catch (error) {
    return next(
      error,
    );
  }
}
