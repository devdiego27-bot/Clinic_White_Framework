import {
  listarHistoricoPublicacoes,
} from "../services/historico-publicacoes.service.js";

export async function listarHistoricoPublicacoesController(
  req,
  res,
  next,
) {
  try {
    const resultado =
      await listarHistoricoPublicacoes();

    return res.status(200).json({
      sucesso: true,
      ...resultado,
    });
  } catch (error) {
    return next(error);
  }
}
