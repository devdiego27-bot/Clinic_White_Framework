import api from "./api";
import type { ItemFormularioCompra, PedidoCompra, SugestaoReposicao } from "../types/compras";
export const listarPedidosCompra = async () => (await api.get<PedidoCompra[]>("/compras")).data;
export const buscarPedidoCompra = async (id: string) => (await api.get<PedidoCompra>(`/compras/${id}`)).data;
export const sugerirReposicao = async () => (await api.get<SugestaoReposicao[]>("/compras/sugestao-reposicao")).data;
export const criarPedidoCompra = async (dados: { fornecedorId: string; previsaoEntrega?: string; observacao?: string; desconto: string; frete: string; numeroParcelas: number; primeiroVencimento?: string; intervaloParcelasDias: number; itens: ItemFormularioCompra[] }) => (await api.post<PedidoCompra>("/compras", dados)).data;
export const acaoPedidoCompra = async (id: string, acao: "enviar" | "aprovar" | "cancelar") => (await api.post(`/compras/${id}/${acao}`)).data;
export const receberPedidoCompra = async (id: string, itens: unknown[], chaveIdempotencia: string) => (await api.post(`/compras/${id}/receber`, { itens }, { headers: { "Idempotency-Key": chaveIdempotencia } })).data;
export const estornarRecebimentoCompra = async (pedidoId: string, recebimentoId: string, motivo: string) => (await api.post(`/compras/${pedidoId}/recebimentos/${recebimentoId}/estornar`, { motivo })).data;
