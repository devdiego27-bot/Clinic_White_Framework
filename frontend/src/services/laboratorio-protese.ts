// Cliente da API do módulo Laboratório de Prótese
// (backend: /api/laboratorio-protese, só no ambiente de Odontologia).

import api from "./api";

import type {
  AtualizarPedidoProteseDados,
  ContadoresPedidosProtese,
  CriarPedidoProteseDados,
  FiltrosPedidosProtese,
  PedidoProtese,
  PedidoProteseDetalhado,
} from "../types/laboratorio-protese";

export async function listarPedidosProtese(
  filtros: FiltrosPedidosProtese = {},
): Promise<{ pedidos: PedidoProtese[]; contadores: ContadoresPedidosProtese }> {
  const response = await api.get<{
    pedidos: PedidoProtese[];
    contadores: ContadoresPedidosProtese;
  }>("/laboratorio-protese", { params: filtros });

  return response.data;
}

export async function listarLaboratoriosProtese(): Promise<string[]> {
  const response = await api.get<{ laboratorios: string[] }>(
    "/laboratorio-protese/laboratorios",
  );

  return response.data.laboratorios;
}

export async function obterPedidoProtese(
  id: string,
): Promise<PedidoProteseDetalhado> {
  const response = await api.get<{ pedido: PedidoProteseDetalhado }>(
    `/laboratorio-protese/${id}`,
  );

  return response.data.pedido;
}

export async function criarPedidoProtese(
  dados: CriarPedidoProteseDados,
): Promise<PedidoProtese> {
  const response = await api.post<{ pedido: PedidoProtese }>(
    "/laboratorio-protese",
    dados,
  );

  return response.data.pedido;
}

export async function atualizarPedidoProtese(
  id: string,
  dados: AtualizarPedidoProteseDados,
): Promise<PedidoProtese> {
  const response = await api.patch<{ pedido: PedidoProtese }>(
    `/laboratorio-protese/${id}`,
    dados,
  );

  return response.data.pedido;
}

export async function excluirPedidoProtese(id: string): Promise<void> {
  await api.delete(`/laboratorio-protese/${id}`);
}
