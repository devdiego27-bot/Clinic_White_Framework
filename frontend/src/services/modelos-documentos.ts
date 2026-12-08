import api from "./api";

import type {
  DadosModeloDocumento,
  FiltrosModelosDocumentos,
  ModeloDocumento,
  ModeloDocumentoVersao,
  RespostaModelosDocumentos,
  TipoDocumentoModelo,
} from "../types/modelos-documentos";

function limparParametros(
  parametros: Record<string, unknown>,
) {
  return Object.fromEntries(
    Object.entries(parametros).filter(
      ([, valor]) =>
        valor !== undefined &&
        valor !== null &&
        valor !== "",
    ),
  );
}

export async function listarModelosDocumentos(
  filtros: FiltrosModelosDocumentos = {},
) {
  const resposta =
    await api.get<RespostaModelosDocumentos>(
      "/modelos-documentos",
      {
        params: limparParametros(
          filtros as Record<string, unknown>,
        ),
      },
    );

  return resposta.data;
}

export async function buscarModeloDocumento(
  id: string,
) {
  const resposta =
    await api.get<{
      modelo: ModeloDocumento & {
        versoes?: ModeloDocumentoVersao[];
      };
    }>(
      `/modelos-documentos/${id}`,
    );

  return resposta.data.modelo;
}

export async function criarModeloDocumento(
  dados: DadosModeloDocumento,
) {
  const resposta =
    await api.post<{
      modelo: ModeloDocumento;
    }>(
      "/modelos-documentos",
      dados,
    );

  return resposta.data.modelo;
}

export async function atualizarModeloDocumento(
  id: string,
  dados: DadosModeloDocumento,
) {
  const resposta =
    await api.put<{
      modelo: ModeloDocumento;
    }>(
      `/modelos-documentos/${id}`,
      dados,
    );

  return resposta.data.modelo;
}

export async function alterarStatusModeloDocumento(
  id: string,
  ativo: boolean,
) {
  const resposta =
    await api.patch<{
      modelo: ModeloDocumento;
    }>(
      `/modelos-documentos/${id}/status`,
      {
        ativo,
      },
    );

  return resposta.data.modelo;
}

export async function excluirModeloDocumento(
  id: string,
) {
  await api.delete(
    `/modelos-documentos/${id}`,
  );
}

export async function listarVersoesModeloDocumento(
  id: string,
) {
  const resposta =
    await api.get<{
      itens: ModeloDocumentoVersao[];
    }>(
      `/modelos-documentos/${id}/versoes`,
    );

  return resposta.data.itens;
}

export async function listarTiposDocumentosParaModelo() {
  const resposta =
    await api.get<{
      itens: TipoDocumentoModelo[];

      paginacao: {
        total: number;
      };
    }>(
      "/tipos-documentos",
      {
        params: {
          pagina: 1,
          limite: 100,
          ativo: true,
        },
      },
    );

  return resposta.data.itens.filter(
    (tipo) => tipo.ativo,
  );
}