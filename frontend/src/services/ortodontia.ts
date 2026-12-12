// Cliente da API do módulo Acompanhamento Ortodôntico
// (backend: /api/ortodontia, só no ambiente de Odontologia).

import api from "./api";

import type {
  AgendamentoRetornoOrtodontia,
  AgendarRetornoOrtodontiaDados,
  AtualizarManutencaoOrtodontiaDados,
  AtualizarTratamentoOrtodontiaDados,
  CriarManutencaoOrtodontiaDados,
  CriarTratamentoOrtodontiaDados,
  CriarTrocaAlinhadorDados,
  FiltrosTratamentosOrtodontia,
  ManutencaoOrtodontia,
  TratamentoOrtodontico,
  TratamentoOrtodonticoDetalhado,
  TrocaAlinhador,
} from "../types/ortodontia";

export async function listarTratamentos(
  filtros: FiltrosTratamentosOrtodontia = {},
): Promise<TratamentoOrtodontico[]> {
  const response = await api.get<{
    tratamentos: TratamentoOrtodontico[];
  }>("/ortodontia", { params: filtros });

  return response.data.tratamentos;
}

export async function obterTratamento(
  id: string,
): Promise<TratamentoOrtodonticoDetalhado> {
  const response = await api.get<{
    tratamento: TratamentoOrtodonticoDetalhado;
  }>(`/ortodontia/${id}`);

  return response.data.tratamento;
}

export async function criarTratamento(
  dados: CriarTratamentoOrtodontiaDados,
): Promise<TratamentoOrtodontico> {
  const response = await api.post<{
    tratamento: TratamentoOrtodontico;
  }>("/ortodontia", dados);

  return response.data.tratamento;
}

export async function atualizarTratamento(
  id: string,
  dados: AtualizarTratamentoOrtodontiaDados,
): Promise<TratamentoOrtodontico> {
  const response = await api.patch<{
    tratamento: TratamentoOrtodontico;
  }>(`/ortodontia/${id}`, dados);

  return response.data.tratamento;
}

export async function excluirTratamento(id: string): Promise<void> {
  await api.delete(`/ortodontia/${id}`);
}

export async function criarManutencao(
  id: string,
  dados: CriarManutencaoOrtodontiaDados,
): Promise<ManutencaoOrtodontia> {
  const response = await api.post<{
    manutencao: ManutencaoOrtodontia;
  }>(`/ortodontia/${id}/manutencoes`, dados);

  return response.data.manutencao;
}

export async function atualizarManutencao(
  id: string,
  manutencaoId: string,
  dados: AtualizarManutencaoOrtodontiaDados,
): Promise<ManutencaoOrtodontia> {
  const response = await api.patch<{
    manutencao: ManutencaoOrtodontia;
  }>(`/ortodontia/${id}/manutencoes/${manutencaoId}`, dados);

  return response.data.manutencao;
}

export async function excluirManutencao(
  id: string,
  manutencaoId: string,
): Promise<void> {
  await api.delete(`/ortodontia/${id}/manutencoes/${manutencaoId}`);
}

export async function criarTrocaAlinhador(
  id: string,
  dados: CriarTrocaAlinhadorDados,
): Promise<TrocaAlinhador> {
  const response = await api.post<{
    troca: TrocaAlinhador;
  }>(`/ortodontia/${id}/alinhadores`, dados);

  return response.data.troca;
}

export async function excluirTrocaAlinhador(
  id: string,
  trocaId: string,
): Promise<void> {
  await api.delete(`/ortodontia/${id}/alinhadores/${trocaId}`);
}

export async function agendarRetorno(
  id: string,
  dados: AgendarRetornoOrtodontiaDados,
): Promise<{
  agendamento: AgendamentoRetornoOrtodontia;
  manutencao: ManutencaoOrtodontia;
  proximoRetorno: string;
}> {
  const response = await api.post<{
    agendamento: AgendamentoRetornoOrtodontia;
    manutencao: ManutencaoOrtodontia;
    proximoRetorno: string;
  }>(`/ortodontia/${id}/retorno`, dados);

  return response.data;
}
