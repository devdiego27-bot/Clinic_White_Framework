import api from "./api";

import type {
  ListarOrcamentosGeralParametros,
  RespostaListaOrcamentosGeral,
} from "../types/orcamento";

export async function listarOrcamentosGeral(
  params: ListarOrcamentosGeralParametros = {},
) {
  const resposta =
    await api.get<RespostaListaOrcamentosGeral>(
      "/orcamentos/unificados",
      {
        params,
      },
    );

  return resposta.data;
}
