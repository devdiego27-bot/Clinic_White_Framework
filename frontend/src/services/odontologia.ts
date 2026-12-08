import api from "./api";

import type {
  AtualizarOdontogramaDados,
  AtualizarDenteOdontogramaDados,
  CriarOdontogramaDados,
  CriarProntuarioOdontologicoDados,
  DenteOdontograma,
  FaceDentaria,
  FaceOdontograma,
  HistoricoOdontograma,
  OdontogramaDetalhado,
  OdontogramaResumo,
  ProntuarioOdontologico,
  SalvarFaceOdontogramaDados,
} from "../types/odontologia";

interface RespostaProntuario {
  prontuario:
    | ProntuarioOdontologico
    | null;
}

interface RespostaOdontogramas {
  odontogramas: OdontogramaResumo[];
}

interface RespostaOdontograma {
  odontograma: OdontogramaDetalhado;
}

interface RespostaDente {
  dente: DenteOdontograma;
}

interface RespostaFace {
  face: FaceOdontograma;
}

interface RespostaHistorico {
  historico: HistoricoOdontograma[];
}

function rotaPaciente(
  pacienteId: string,
) {
  return (
    `/pacientes/${pacienteId}` +
    "/odontologia"
  );
}

export async function obterProntuarioOdontologico(
  pacienteId: string,
) {
  const response =
    await api.get<RespostaProntuario>(
      `${rotaPaciente(
        pacienteId,
      )}/prontuario`,
    );

  return response.data.prontuario;
}

export async function criarProntuarioOdontologico(
  pacienteId: string,
  dados: CriarProntuarioOdontologicoDados = {},
) {
  const response =
    await api.post<RespostaProntuario>(
      `${rotaPaciente(
        pacienteId,
      )}/prontuario`,
      dados,
    );

  return response.data.prontuario;
}

export async function listarOdontogramasPaciente(
  pacienteId: string,
) {
  const response =
    await api.get<RespostaOdontogramas>(
      `${rotaPaciente(
        pacienteId,
      )}/odontogramas`,
    );

  return response.data.odontogramas;
}

export async function criarOdontogramaPaciente(
  pacienteId: string,
  dados: CriarOdontogramaDados,
) {
  const response =
    await api.post<RespostaOdontograma>(
      `${rotaPaciente(
        pacienteId,
      )}/odontogramas`,
      dados,
    );

  return response.data.odontograma;
}

export async function buscarOdontogramaPaciente(
  pacienteId: string,
  odontogramaId: string,
) {
  const response =
    await api.get<RespostaOdontograma>(
      `${
        rotaPaciente(
          pacienteId,
        )
      }/odontogramas/${odontogramaId}`,
    );

  return response.data.odontograma;
}

export async function atualizarOdontogramaPaciente(
  pacienteId: string,
  odontogramaId: string,
  dados: AtualizarOdontogramaDados,
) {
  const response =
    await api.patch<RespostaOdontograma>(
      `${
        rotaPaciente(
          pacienteId,
        )
      }/odontogramas/${odontogramaId}`,
      dados,
    );

  return response.data.odontograma;
}

export async function atualizarDentePaciente(
  pacienteId: string,
  odontogramaId: string,
  denteId: string,
  dados: AtualizarDenteOdontogramaDados,
) {
  const response =
    await api.patch<RespostaDente>(
      `${
        rotaPaciente(
          pacienteId,
        )
      }/odontogramas/${odontogramaId}` +
        `/dentes/${denteId}`,
      dados,
    );

  return response.data.dente;
}

export async function salvarFacePaciente(
  pacienteId: string,
  odontogramaId: string,
  denteId: string,
  face: FaceDentaria,
  dados: SalvarFaceOdontogramaDados,
) {
  const response =
    await api.put<RespostaFace>(
      `${
        rotaPaciente(
          pacienteId,
        )
      }/odontogramas/${odontogramaId}` +
        `/dentes/${denteId}/faces/${face}`,
      dados,
    );

  return response.data.face;
}

export async function listarHistoricoOdontograma(
  pacienteId: string,
  odontogramaId: string,
) {
  const response =
    await api.get<RespostaHistorico>(
      `${
        rotaPaciente(
          pacienteId,
        )
      }/odontogramas/${odontogramaId}` +
        "/historico",
    );

  return response.data.historico;
}