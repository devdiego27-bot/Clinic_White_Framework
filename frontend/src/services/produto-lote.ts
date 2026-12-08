import api from "./api";

import type {
  ProdutoLote,
  RespostaListaProdutoLote,
} from "../types/produto-lote";

export async function listarProdutoLote(
  params = {},
) {
  const resposta =
    await api.get<RespostaListaProdutoLote>(
      "/produto-lote",
      {
        params,
      },
    );

  return resposta.data;
}

export async function buscarProdutoLote(
  id: string,
) {
  const resposta =
    await api.get<{
      item:
        ProdutoLote;
    }>(
      "/produto-lote/" + id,
    );

  return resposta
    .data
    .item;
}

export async function criarProdutoLote(
  dados:
    Partial<ProdutoLote>,
) {
  const resposta =
    await api.post<{
      item:
        ProdutoLote;
    }>(
      "/produto-lote",
      dados,
    );

  return resposta
    .data
    .item;
}

export async function atualizarProdutoLote(
  id: string,
  dados:
    Partial<ProdutoLote>,
) {
  const resposta =
    await api.put<{
      item:
        ProdutoLote;
    }>(
      "/produto-lote/" + id,
      dados,
    );

  return resposta
    .data
    .item;
}

export async function excluirProdutoLote(
  id: string,
) {
  await api.delete(
    "/produto-lote/" + id,
  );
}
