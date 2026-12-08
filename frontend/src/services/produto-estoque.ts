import api from "./api";

import type {
  ProdutoEstoque,
  RespostaListaProdutoEstoque,
} from "../types/produto-estoque";

export async function listarProdutoEstoque(
  params = {},
) {
  const resposta =
    await api.get<RespostaListaProdutoEstoque>(
      "/produto-estoque",
      {
        params,
      },
    );

  return resposta.data;
}

export async function buscarProdutoEstoque(
  id: string,
) {
  const resposta =
    await api.get<{
      item:
        ProdutoEstoque;
    }>(
      "/produto-estoque/" + id,
    );

  return resposta
    .data
    .item;
}

export async function criarProdutoEstoque(
  dados:
    Partial<ProdutoEstoque>,
) {
  const resposta =
    await api.post<{
      item:
        ProdutoEstoque;
    }>(
      "/produto-estoque",
      dados,
    );

  return resposta
    .data
    .item;
}

export async function atualizarProdutoEstoque(
  id: string,
  dados:
    Partial<ProdutoEstoque>,
) {
  const resposta =
    await api.put<{
      item:
        ProdutoEstoque;
    }>(
      "/produto-estoque/" + id,
      dados,
    );

  return resposta
    .data
    .item;
}

export async function excluirProdutoEstoque(
  id: string,
) {
  await api.delete(
    "/produto-estoque/" + id,
  );
}
