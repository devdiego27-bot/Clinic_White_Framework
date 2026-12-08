import type {
  AnamneseOdontologica,
  CancelarAnamneseOdontologicaDados,
  DadosAnamneseOdontologica,
  ReabrirAnamneseOdontologicaDados,
  RespostaAnamneseOdontologica,
  RespostaListaVersoesAnamneseOdontologica,
  RespostaListaAnamnesesOdontologicas,
} from "../types/anamnese-odontologica";

import api from "./api";

import type {
  CertificadoWindows,
  MetodoAssinaturaWindows,
} from "./documentos-pacientes";

function obterRotaAnamneses(
  pacienteId: string,
) {
  return (
    `/pacientes/${pacienteId}` +
    "/odontologia/anamneses"
  );
}

export async function listarAnamnesesOdontologicasPaciente(
  pacienteId: string,
) {
  const response =
    await api.get<RespostaListaAnamnesesOdontologicas>(
      obterRotaAnamneses(
        pacienteId,
      ),
    );

  return response.data.itens;
}

export async function criarAnamneseOdontologicaPaciente(
  pacienteId: string,
  dados: DadosAnamneseOdontologica,
) {
  const response =
    await api.post<RespostaAnamneseOdontologica>(
      obterRotaAnamneses(
        pacienteId,
      ),
      dados,
    );

  return response.data.item;
}

export async function buscarAnamneseOdontologicaPaciente(
  pacienteId: string,
  anamneseId: string,
) {
  const response =
    await api.get<RespostaAnamneseOdontologica>(
      `${obterRotaAnamneses(
        pacienteId,
      )}/${anamneseId}`,
    );

  return response.data.item;
}

export async function atualizarAnamneseOdontologicaPaciente(
  pacienteId: string,
  anamneseId: string,
  dados: DadosAnamneseOdontologica,
) {
  const response =
    await api.patch<RespostaAnamneseOdontologica>(
      `${obterRotaAnamneses(
        pacienteId,
      )}/${anamneseId}`,
      dados,
    );

  return response.data.item;
}

export async function finalizarAnamneseOdontologicaPaciente(
  pacienteId: string,
  anamneseId: string,
) {
  const response =
    await api.post<RespostaAnamneseOdontologica>(
      `${obterRotaAnamneses(
        pacienteId,
      )}/${anamneseId}/finalizar`,
    );

  return response.data.item;
}

export async function listarVersoesAnamneseOdontologicaPaciente(
  pacienteId: string,
  anamneseId: string,
) {
  const response =
    await api.get<RespostaListaVersoesAnamneseOdontologica>(
      `${obterRotaAnamneses(
        pacienteId,
      )}/${anamneseId}/versoes`,
    );

  return response.data.itens;
}

export async function reabrirAnamneseOdontologicaPaciente(
  pacienteId: string,
  anamneseId: string,
  dados: ReabrirAnamneseOdontologicaDados,
) {
  const response =
    await api.post<RespostaAnamneseOdontologica>(
      `${obterRotaAnamneses(
        pacienteId,
      )}/${anamneseId}/reabrir`,
      dados,
    );

  return response.data.item;
}

export async function cancelarAnamneseOdontologicaPaciente(
  pacienteId: string,
  anamneseId: string,
  dados: CancelarAnamneseOdontologicaDados,
) {
  const response =
    await api.post<RespostaAnamneseOdontologica>(
      `${obterRotaAnamneses(
        pacienteId,
      )}/${anamneseId}/cancelar`,
      dados,
    );

  return response.data.item;
}

export async function excluirAnamneseOdontologicaPaciente(
  pacienteId: string,
  anamneseId: string,
) {
  await api.delete<void>(
    `${obterRotaAnamneses(
      pacienteId,
    )}/${anamneseId}`,
  );
}

export async function registrarAssinaturaAnamneseOdontologicaWindows(
  pacienteId: string,
  anamneseId: string,
  pdfOriginal: Blob,
  pdfAssinado: Blob,
  metodo: MetodoAssinaturaWindows,
  certificado:
    Partial<CertificadoWindows> & {
      padrao?: string;
      provedor?: string;
    },
) {
  const formulario =
    new FormData();

  formulario.append(
    "pdfOriginal",
    pdfOriginal,
    "anamnese-odontologica-original.pdf",
  );

  formulario.append(
    "pdfAssinado",
    pdfAssinado,
    "anamnese-odontologica-assinada.pdf",
  );

  formulario.append(
    "metodo",
    metodo,
  );

  formulario.append(
    "certificadoJson",
    JSON.stringify(
      certificado,
    ),
  );

  const response =
    await api.postForm<{
      mensagem: string;
      nomeArquivo: string;
      anamnese: AnamneseOdontologica;
    }>(
      `${obterRotaAnamneses(
        pacienteId,
      )}/${anamneseId}/assinatura-local`,
      formulario,
    );

  return response.data;
}

export async function baixarPdfAssinadoAnamneseOdontologica(
  pacienteId: string,
  anamneseId: string,
) {
  const response =
    await api.get<Blob>(
      `${obterRotaAnamneses(
        pacienteId,
      )}/${anamneseId}/pdf-assinado-local`,
      {
        responseType:
          "blob",
      },
    );

  return response.data;
}
