import api from "./api";

import type {
  AtualizarPrescricaoOdontologicaInput,
  CriarPrescricaoOdontologicaInput,
  FiltrosMedicamentosPrescritor,
  FiltrosPrescricoesOdontologicas,
  RespostaAtualizacaoPrescricao,
  RespostaContextoPrescritor,
  RespostaCriacaoPrescricao,
  RespostaExclusaoPrescricao,
  RespostaListaPrescricoes,
  RespostaMedicamentosPrescritor,
  RespostaPrescricao,
} from "../types/prescritor-odontologico";

function rotaOdontologiaPaciente(
  pacienteId: string,
) {
  return (
    `/pacientes/${pacienteId}` +
    "/odontologia"
  );
}

function rotaPrescricoesPaciente(
  pacienteId: string,
) {
  return (
    rotaOdontologiaPaciente(
      pacienteId,
    ) +
    "/prescricoes"
  );
}

export async function obterContextoPrescritorOdontologico(
  pacienteId: string,
) {
  const resposta =
    await api.get<RespostaContextoPrescritor>(
      `${
        rotaOdontologiaPaciente(
          pacienteId,
        )
      }/prescritor/contexto`,
    );

  return resposta
    .data
    .contexto;
}

export async function buscarMedicamentosPrescritorOdontologico(
  pacienteId: string,
  filtros: FiltrosMedicamentosPrescritor = {},
) {
  const resposta =
    await api.get<RespostaMedicamentosPrescritor>(
      `${
        rotaOdontologiaPaciente(
          pacienteId,
        )
      }/prescritor/medicamentos`,
      {
        params:
          filtros,
      },
    );

  return resposta.data;
}

export async function listarPrescricoesOdontologicas(
  pacienteId: string,
  filtros: FiltrosPrescricoesOdontologicas = {},
) {
  const resposta =
    await api.get<RespostaListaPrescricoes>(
      rotaPrescricoesPaciente(
        pacienteId,
      ),
      {
        params:
          filtros,
      },
    );

  return resposta.data;
}

export async function obterPrescricaoOdontologica(
  pacienteId: string,
  prescricaoId: string,
) {
  const resposta =
    await api.get<RespostaPrescricao>(
      `${
        rotaPrescricoesPaciente(
          pacienteId,
        )
      }/${prescricaoId}`,
    );

  return resposta
    .data
    .prescricao;
}

export async function criarRascunhoPrescricaoOdontologica(
  pacienteId: string,
  dados: CriarPrescricaoOdontologicaInput,
) {
  const resposta =
    await api.post<RespostaCriacaoPrescricao>(
      rotaPrescricoesPaciente(
        pacienteId,
      ),
      dados,
    );

  return resposta.data;
}

export async function atualizarRascunhoPrescricaoOdontologica(
  pacienteId: string,
  prescricaoId: string,
  dados: AtualizarPrescricaoOdontologicaInput,
) {
  const resposta =
    await api.patch<RespostaAtualizacaoPrescricao>(
      `${
        rotaPrescricoesPaciente(
          pacienteId,
        )
      }/${prescricaoId}`,
      dados,
    );

  return resposta.data;
}

export async function emitirPrescricaoOdontologica(
  pacienteId: string,
  prescricaoId: string,
) {
  const resposta =
    await api.post<RespostaAtualizacaoPrescricao>(
      `${
        rotaPrescricoesPaciente(
          pacienteId,
        )
      }/${prescricaoId}/emitir`,
    );

  return resposta.data;
}
export async function excluirRascunhoPrescricaoOdontologica(
  pacienteId: string,
  prescricaoId: string,
) {
  const resposta =
    await api.delete<RespostaExclusaoPrescricao>(
      `${
        rotaPrescricoesPaciente(
          pacienteId,
        )
      }/${prescricaoId}`,
    );

  return resposta.data;
}