import api from "./api";

import type {
  OrigemPaciente,
  RespostaListaOrigensPacientes,
} from "../types/origens-pacientes";

export async function listarOrigensPacientes(
  params = {},
) {
  const resposta =
    await api.get<RespostaListaOrigensPacientes>(
      "/origens-pacientes",
      {
        params,
      },
    );

  return resposta.data;
}

export async function buscarOrigemPaciente(
  id: string,
) {
  const resposta =
    await api.get<{
      item:
        OrigemPaciente;
    }>(
      "/origens-pacientes/" + id,
    );

  return resposta
    .data
    .item;
}

export async function criarOrigemPaciente(
  dados:
    Partial<OrigemPaciente>,
) {
  const resposta =
    await api.post<{
      item:
        OrigemPaciente;
    }>(
      "/origens-pacientes",
      dados,
    );

  return resposta
    .data
    .item;
}

export async function atualizarOrigemPaciente(
  id: string,
  dados:
    Partial<OrigemPaciente>,
) {
  const resposta =
    await api.put<{
      item:
        OrigemPaciente;
    }>(
      "/origens-pacientes/" + id,
      dados,
    );

  return resposta
    .data
    .item;
}

export async function excluirOrigemPaciente(
  id: string,
) {
  await api.delete(
    "/origens-pacientes/" + id,
  );
}
