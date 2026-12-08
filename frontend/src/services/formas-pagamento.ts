import api from "./api";

import type {
  FormaPagamento,
  FormaPagamentoFormData,
  ListarFormasPagamentoParametros,
  RespostaExclusaoFormaPagamento,
  RespostaFormaPagamento,
  RespostaListaFormasPagamento,
} from "../types/formas-pagamento";

export async function listarFormasPagamento(
  params:
    ListarFormasPagamentoParametros = {},
) {
  const resposta =
    await api.get<RespostaListaFormasPagamento>(
      "/formas-pagamento",
      {
        params,
      },
    );

  return resposta.data;
}

export async function buscarFormaPagamento(
  id: string,
): Promise<FormaPagamento> {
  const resposta =
    await api.get<RespostaFormaPagamento>(
      `/formas-pagamento/${encodeURIComponent(
        id,
      )}`,
    );

  return resposta
    .data
    .item;
}

export async function criarFormaPagamento(
  dados:
    FormaPagamentoFormData,
): Promise<FormaPagamento> {
  const resposta =
    await api.post<RespostaFormaPagamento>(
      "/formas-pagamento",
      dados,
    );

  return resposta
    .data
    .item;
}

export async function atualizarFormaPagamento(
  id: string,
  dados:
    FormaPagamentoFormData,
): Promise<FormaPagamento> {
  const resposta =
    await api.put<RespostaFormaPagamento>(
      `/formas-pagamento/${encodeURIComponent(
        id,
      )}`,
      dados,
    );

  return resposta
    .data
    .item;
}

export async function excluirFormaPagamento(
  id: string,
) {
  const resposta =
    await api.delete<RespostaExclusaoFormaPagamento>(
      `/formas-pagamento/${encodeURIComponent(
        id,
      )}`,
    );

  return resposta.data;
}