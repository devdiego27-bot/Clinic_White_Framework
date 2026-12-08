import api from "./api";

import type {
  SalaAtendimento,
  RespostaListaSalasAtendimento,
} from "../types/salas-atendimento";

export async function listarSalasAtendimento(
  params = {},
) {
  const resposta =
    await api.get<RespostaListaSalasAtendimento>(
      "/salas-atendimento",
      {
        params,
      },
    );

  return resposta.data;
}

export async function buscarSalaAtendimento(
  id: string,
) {
  const resposta =
    await api.get<{
      item:
        SalaAtendimento;
    }>(
      "/salas-atendimento/" + id,
    );

  return resposta
    .data
    .item;
}

export async function criarSalaAtendimento(
  dados:
    Partial<SalaAtendimento>,
) {
  const resposta =
    await api.post<{
      item:
        SalaAtendimento;
    }>(
      "/salas-atendimento",
      dados,
    );

  return resposta
    .data
    .item;
}

export async function atualizarSalaAtendimento(
  id: string,
  dados:
    Partial<SalaAtendimento>,
) {
  const resposta =
    await api.put<{
      item:
        SalaAtendimento;
    }>(
      "/salas-atendimento/" + id,
      dados,
    );

  return resposta
    .data
    .item;
}

export async function excluirSalaAtendimento(
  id: string,
) {
  await api.delete(
    "/salas-atendimento/" + id,
  );
}
