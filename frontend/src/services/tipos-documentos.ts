import api from "./api";

import type {
  TipoDocumento,
  RespostaListaTiposDocumentos,
} from "../types/tipos-documentos";

export async function listarTiposDocumentos(
  params = {},
) {
  const resposta =
    await api.get<RespostaListaTiposDocumentos>(
      "/tipos-documentos",
      {
        params,
      },
    );

  return resposta.data;
}

export async function buscarTipoDocumento(
  id: string,
) {
  const resposta =
    await api.get<{
      item:
        TipoDocumento;
    }>(
      "/tipos-documentos/" + id,
    );

  return resposta
    .data
    .item;
}

export async function criarTipoDocumento(
  dados:
    Partial<TipoDocumento>,
) {
  const resposta =
    await api.post<{
      item:
        TipoDocumento;
    }>(
      "/tipos-documentos",
      dados,
    );

  return resposta
    .data
    .item;
}

export async function atualizarTipoDocumento(
  id: string,
  dados:
    Partial<TipoDocumento>,
) {
  const resposta =
    await api.put<{
      item:
        TipoDocumento;
    }>(
      "/tipos-documentos/" + id,
      dados,
    );

  return resposta
    .data
    .item;
}

export async function excluirTipoDocumento(
  id: string,
) {
  await api.delete(
    "/tipos-documentos/" + id,
  );
}
