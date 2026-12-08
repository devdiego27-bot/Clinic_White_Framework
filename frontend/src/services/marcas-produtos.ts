import api from "./api";

import type {
  MarcaProduto,
  RespostaListaMarcasProdutos,
} from "../types/marcas-produtos";

export async function listarMarcasProdutos(
  params = {},
) {
  const resposta =
    await api.get<RespostaListaMarcasProdutos>(
      "/marcas-produtos",
      {
        params,
      },
    );

  return resposta.data;
}

export async function buscarMarcaProduto(
  id: string,
) {
  const resposta =
    await api.get<{
      item:
        MarcaProduto;
    }>(
      "/marcas-produtos/" + id,
    );

  return resposta
    .data
    .item;
}

export async function criarMarcaProduto(
  dados:
    Partial<MarcaProduto>,
) {
  const resposta =
    await api.post<{
      item:
        MarcaProduto;
    }>(
      "/marcas-produtos",
      dados,
    );

  return resposta
    .data
    .item;
}

export async function atualizarMarcaProduto(
  id: string,
  dados:
    Partial<MarcaProduto>,
) {
  const resposta =
    await api.put<{
      item:
        MarcaProduto;
    }>(
      "/marcas-produtos/" + id,
      dados,
    );

  return resposta
    .data
    .item;
}

export async function excluirMarcaProduto(
  id: string,
) {
  await api.delete(
    "/marcas-produtos/" + id,
  );
}
