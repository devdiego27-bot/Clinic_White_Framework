import api from "./api";

import type {
  DadosFornecedor,
  FiltrosFornecedores,
  Fornecedor,
  RespostaAlteracaoStatusFornecedor,
  RespostaFornecedores,
} from "../types/fornecedores";

function limparFiltros(
  filtros: FiltrosFornecedores,
) {
  return Object.fromEntries(
    Object.entries(
      filtros,
    ).filter(
      (
        [
          ,
          valor,
        ],
      ) =>
        valor !==
          undefined &&
        valor !==
          null &&
        valor !==
          "",
    ),
  );
}

export async function listarFornecedores(
  filtros: FiltrosFornecedores = {},
): Promise<RespostaFornecedores> {
  const resposta =
    await api.get<RespostaFornecedores>(
      "/financeiro/fornecedores",
      {
        params:
          limparFiltros(
            filtros,
          ),
      },
    );

  return resposta.data;
}

export async function criarFornecedor(
  dados: DadosFornecedor,
): Promise<Fornecedor> {
  const resposta =
    await api.post<Fornecedor>(
      "/financeiro/fornecedores",
      dados,
    );

  return resposta.data;
}

export async function atualizarFornecedor(
  id: string,
  dados: DadosFornecedor,
): Promise<Fornecedor> {
  const resposta =
    await api.put<Fornecedor>(
      `/financeiro/fornecedores/${id}`,
      dados,
    );

  return resposta.data;
}

export async function alterarStatusFornecedor(
  id: string,
  ativo: boolean,
): Promise<RespostaAlteracaoStatusFornecedor> {
  const resposta =
    await api.patch<RespostaAlteracaoStatusFornecedor>(
      `/financeiro/fornecedores/${id}/status`,
      {
        ativo,
      },
    );

  return resposta.data;
}

export async function excluirFornecedor(
  id: string,
): Promise<void> {
  await api.delete(
    `/financeiro/fornecedores/${id}`,
  );
}