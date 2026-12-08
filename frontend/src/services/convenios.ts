import api from "./api";

import type {
  Convenio,
  ConvenioFormData,
  ListarConveniosParametros,
  RespostaConvenio,
  RespostaExclusaoConvenio,
  RespostaListaConvenios,
} from "../types/convenios";

export async function listarConvenios(
  params:
    ListarConveniosParametros = {},
) {
  const resposta =
    await api.get<RespostaListaConvenios>(
      "/convenios",
      {
        params,
      },
    );

  return resposta.data;
}

export async function buscarConvenio(
  id: string,
): Promise<Convenio> {
  const resposta =
    await api.get<RespostaConvenio>(
      `/convenios/${encodeURIComponent(
        id,
      )}`,
    );

  return resposta
    .data
    .item;
}

export async function criarConvenio(
  dados: ConvenioFormData,
): Promise<Convenio> {
  const resposta =
    await api.post<RespostaConvenio>(
      "/convenios",
      dados,
    );

  return resposta
    .data
    .item;
}

export async function atualizarConvenio(
  id: string,
  dados: ConvenioFormData,
): Promise<Convenio> {
  const resposta =
    await api.put<RespostaConvenio>(
      `/convenios/${encodeURIComponent(
        id,
      )}`,
      dados,
    );

  return resposta
    .data
    .item;
}

export async function excluirConvenio(
  id: string,
) {
  const resposta =
    await api.delete<RespostaExclusaoConvenio>(
      `/convenios/${encodeURIComponent(
        id,
      )}`,
    );

  return resposta.data;
}