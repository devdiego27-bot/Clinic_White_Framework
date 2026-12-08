import api from "./api";

import type {
  Equipamento,
  RespostaListaEquipamentos,
} from "../types/equipamentos";

export async function listarEquipamentos(
  params = {},
) {
  const resposta =
    await api.get<RespostaListaEquipamentos>(
      "/equipamentos",
      {
        params,
      },
    );

  return resposta.data;
}

export async function buscarEquipamento(
  id: string,
) {
  const resposta =
    await api.get<{
      item:
        Equipamento;
    }>(
      "/equipamentos/" + id,
    );

  return resposta
    .data
    .item;
}

export async function criarEquipamento(
  dados:
    Partial<Equipamento>,
) {
  const resposta =
    await api.post<{
      item:
        Equipamento;
    }>(
      "/equipamentos",
      dados,
    );

  return resposta
    .data
    .item;
}

export async function atualizarEquipamento(
  id: string,
  dados:
    Partial<Equipamento>,
) {
  const resposta =
    await api.put<{
      item:
        Equipamento;
    }>(
      "/equipamentos/" + id,
      dados,
    );

  return resposta
    .data
    .item;
}

export async function excluirEquipamento(
  id: string,
) {
  await api.delete(
    "/equipamentos/" + id,
  );
}
