import api from "./api";

import type {
  UnidadeMedida,
  RespostaListaUnidadesMedida,
} from "../types/unidades-medida";

export async function listarUnidadesMedida(
  params = {},
) {
  const resposta =
    await api.get<RespostaListaUnidadesMedida>(
      "/unidades-medida",
      {
        params,
      },
    );

  return resposta.data;
}

export async function buscarUnidadeMedida(
  id: string,
) {
  const resposta =
    await api.get<{
      item:
        UnidadeMedida;
    }>(
      "/unidades-medida/" + id,
    );

  return resposta
    .data
    .item;
}

export async function criarUnidadeMedida(
  dados:
    Partial<UnidadeMedida>,
) {
  const resposta =
    await api.post<{
      item:
        UnidadeMedida;
    }>(
      "/unidades-medida",
      dados,
    );

  return resposta
    .data
    .item;
}

export async function atualizarUnidadeMedida(
  id: string,
  dados:
    Partial<UnidadeMedida>,
) {
  const resposta =
    await api.put<{
      item:
        UnidadeMedida;
    }>(
      "/unidades-medida/" + id,
      dados,
    );

  return resposta
    .data
    .item;
}

export async function excluirUnidadeMedida(
  id: string,
) {
  await api.delete(
    "/unidades-medida/" + id,
  );
}
