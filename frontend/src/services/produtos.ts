import api from "./api";

import type {
  DadosProduto,
  FiltrosProdutos,
  Produto,
  RespostaListaProdutos,
} from "../types/produtos";

function limparParametros(
  parametros:
    FiltrosProdutos,
) {
  return Object.fromEntries(
    Object.entries(
      parametros,
    ).filter(
      (
        [
          ,
          valor,
        ],
      ) =>
        valor !==
          undefined &&
        valor !==
          null &&
        valor !==
          "",
    ),
  );
}

export async function listarProdutos(
  parametros:
    FiltrosProdutos =
      {},
): Promise<RespostaListaProdutos> {
  const resposta =
    await api.get<RespostaListaProdutos>(
      "/produtos",
      {
        params:
          limparParametros(
            parametros,
          ),
      },
    );

  return resposta.data;
}

export async function buscarProduto(
  id:
    string,
): Promise<Produto> {
  const resposta =
    await api.get<{
      item:
        Produto;
    }>(
      `/produtos/${id}`,
    );

  return resposta
    .data
    .item;
}

export async function criarProduto(
  dados:
    DadosProduto,
): Promise<Produto> {
  const resposta =
    await api.post<{
      item:
        Produto;
    }>(
      "/produtos",
      dados,
    );

  return resposta
    .data
    .item;
}

export async function atualizarProduto(
  id:
    string,

  dados:
    DadosProduto,
): Promise<Produto> {
  const resposta =
    await api.put<{
      item:
        Produto;
    }>(
      `/produtos/${id}`,
      dados,
    );

  return resposta
    .data
    .item;
}

export async function excluirProduto(
  id:
    string,
): Promise<void> {
  await api.delete(
    `/produtos/${id}`,
  );
}