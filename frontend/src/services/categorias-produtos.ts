import api from "./api";

import type {
  CategoriaProduto,
  RespostaListaCategoriasProdutos,
} from "../types/categorias-produtos";

export async function listarCategoriasProdutos(
  params = {},
) {
  const resposta =
    await api.get<RespostaListaCategoriasProdutos>(
      "/categorias-produtos",
      {
        params,
      },
    );

  return resposta.data;
}

export async function buscarCategoriaProduto(
  id: string,
) {
  const resposta =
    await api.get<{
      item:
        CategoriaProduto;
    }>(
      "/categorias-produtos/" + id,
    );

  return resposta
    .data
    .item;
}

export async function criarCategoriaProduto(
  dados:
    Partial<CategoriaProduto>,
) {
  const resposta =
    await api.post<{
      item:
        CategoriaProduto;
    }>(
      "/categorias-produtos",
      dados,
    );

  return resposta
    .data
    .item;
}

export async function atualizarCategoriaProduto(
  id: string,
  dados:
    Partial<CategoriaProduto>,
) {
  const resposta =
    await api.put<{
      item:
        CategoriaProduto;
    }>(
      "/categorias-produtos/" + id,
      dados,
    );

  return resposta
    .data
    .item;
}

export async function excluirCategoriaProduto(
  id: string,
) {
  await api.delete(
    "/categorias-produtos/" + id,
  );
}
