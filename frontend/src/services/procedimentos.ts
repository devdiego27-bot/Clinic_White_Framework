import api from "./api";

import type {
  Procedimento,
  RespostaListaProcedimentos,
} from "../types/procedimentos";

export async function listarProcedimentos(
  params = {},
) {
  const resposta =
    await api.get<RespostaListaProcedimentos>(
      "/procedimentos",
      {
        params,
      },
    );

  return resposta.data;
}

export async function buscarProcedimento(
  id: string,
) {
  const resposta =
    await api.get<{
      item:
        Procedimento;
    }>(
      "/procedimentos/" + id,
    );

  return resposta
    .data
    .item;
}

export async function criarProcedimento(
  dados:
    Partial<Procedimento>,
) {
  const resposta =
    await api.post<{
      item:
        Procedimento;
    }>(
      "/procedimentos",
      dados,
    );

  return resposta
    .data
    .item;
}

export async function atualizarProcedimento(
  id: string,
  dados:
    Partial<Procedimento>,
) {
  const resposta =
    await api.put<{
      item:
        Procedimento;
    }>(
      "/procedimentos/" + id,
      dados,
    );

  return resposta
    .data
    .item;
}

export async function excluirProcedimento(
  id: string,
) {
  await api.delete(
    "/procedimentos/" + id,
  );
}
