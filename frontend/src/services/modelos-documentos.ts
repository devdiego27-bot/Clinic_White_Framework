import api from "./api";
import {
  mesclarPorId,
  temProximaPagina,
} from "../pages/PacienteDetalhes/DocumentosPaciente/documentos-unificados";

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

// Todas as páginas, sem teto silencioso (clínica com mais de 100
// modelos perdia o excedente na emissão — inventário 2.4).
export async function listarTodosModelosDocumentos(
  filtros: FiltrosModelosDocumentos = {},
) {
  const limite = filtros.limite ?? 100;
  let pagina = 1;
  let itens: ModeloDocumento[] = [];
  let total = 0;
  for (;;) {
    const resposta = await listarModelosDocumentos({
      ...filtros,
      pagina,
      limite,
    });
    itens = mesclarPorId(itens, resposta.itens);
    total = resposta.paginacao?.total ?? itens.length;
    if (
      resposta.itens.length === 0 ||
      !temProximaPagina(
        pagina,
        resposta.paginacao?.totalPaginas,
        itens.length,
        total,
      )
    ) {
      break;
    }
    pagina += 1;
  }
  return { itens, total };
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
  // Backend filtra por área/ativo; frontend exibe o que veio, em
  // todas as páginas (sem teto silencioso nem refiltro por área).
  let pagina = 1;
  let itens: TipoDocumentoModelo[] = [];
  for (;;) {
    const resposta = await api.get<{
      itens: TipoDocumentoModelo[];
      paginacao: { total: number; totalPaginas?: number };
    }>("/tipos-documentos", {
      params: { pagina, limite: 100, ativo: true },
    });
    itens = mesclarPorId(itens, resposta.data.itens);
    if (
      resposta.data.itens.length === 0 ||
      !temProximaPagina(
        pagina,
        resposta.data.paginacao?.totalPaginas,
        itens.length,
        resposta.data.paginacao?.total,
      )
    ) {
      break;
    }
    pagina += 1;
  }
  return itens;
}