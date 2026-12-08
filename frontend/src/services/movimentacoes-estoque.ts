import api from "./api";

import type {
  MovimentacaoEstoque,
  RespostaListaMovimentacaoEstoque,
} from "../types/movimentacoes-estoque";

export async function listarMovimentacaoEstoque(
  params = {},
) {
  const resposta =
    await api.get<RespostaListaMovimentacaoEstoque>(
      "/movimentacoes-estoque",
      {
        params,
      },
    );

  return resposta.data;
}

export async function buscarMovimentacaoEstoque(
  id: string,
) {
  const resposta =
    await api.get<{
      item:
        MovimentacaoEstoque;
    }>(
      "/movimentacoes-estoque/" + id,
    );

  return resposta
    .data
    .item;
}

export async function criarMovimentacaoEstoque(
  dados:
    Partial<MovimentacaoEstoque>,
) {
  const resposta =
    await api.post<{
      item:
        MovimentacaoEstoque;
    }>(
      "/movimentacoes-estoque",
      dados,
    );

  return resposta
    .data
    .item;
}

export async function atualizarMovimentacaoEstoque(
  id: string,
  dados:
    Partial<MovimentacaoEstoque>,
) {
  const resposta =
    await api.put<{
      item:
        MovimentacaoEstoque;
    }>(
      "/movimentacoes-estoque/" + id,
      dados,
    );

  return resposta
    .data
    .item;
}

export async function excluirMovimentacaoEstoque(
  id: string,
) {
  await api.delete(
    "/movimentacoes-estoque/" + id,
  );
}
