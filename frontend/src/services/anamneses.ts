import api from "./api";

import type {
  Anamnese,
  AnamneseFormData,
} from "../types/anamnese";

import type {
  CertificadoWindows,
  MetodoAssinaturaWindows,
} from "./documentos-pacientes";

function prepararDadosAnamnese(
  formulario: AnamneseFormData,
) {
  return {
    ...formulario,

    dataPreenchimento:
      formulario.dataPreenchimento
        ? `${formulario.dataPreenchimento}T12:00:00`
        : undefined,
  };
}

export async function listarAnamnesesPaciente(
  pacienteId: string,
) {
  const resposta =
    await api.get<Anamnese[]>(
      `/pacientes/${pacienteId}/anamneses`,
    );

  return resposta.data;
}

export async function buscarAnamnesePorId(
  anamneseId: string,
) {
  const resposta =
    await api.get<Anamnese>(
      `/anamneses/${anamneseId}`,
    );

  return resposta.data;
}

export async function criarAnamnesePaciente(
  pacienteId: string,
  formulario: AnamneseFormData,
) {
  const resposta =
    await api.post<Anamnese>(
      `/pacientes/${pacienteId}/anamneses`,
      prepararDadosAnamnese(
        formulario,
      ),
    );

  return resposta.data;
}

export async function atualizarAnamnesePaciente(
  anamneseId: string,
  formulario: AnamneseFormData,
) {
  const resposta =
    await api.put<Anamnese>(
      `/anamneses/${anamneseId}`,
      prepararDadosAnamnese(
        formulario,
      ),
    );

  return resposta.data;
}

export async function excluirRascunhoAnamnese(
  anamneseId: string,
) {
  await api.delete(
    `/anamneses/${anamneseId}`,
  );
}

export async function finalizarAnamnesePaciente(
  anamneseId: string,
) {
  const resposta =
    await api.post<Anamnese>(
      `/anamneses/${anamneseId}/finalizar`,
    );

  return resposta.data;
}

export async function cancelarAnamnesePaciente(
  anamneseId: string,
  motivo: string,
) {
  const resposta =
    await api.post<Anamnese>(
      `/anamneses/${anamneseId}/cancelar`,
      {
        motivo,
      },
    );

  return resposta.data;
}

/* INTEGRACAO_ASSINATURA_ANAMNESE_SERVICO */
export async function registrarAssinaturaAnamneseWindows(
  anamneseId:
    string,

  pdfOriginal:
    Blob,

  pdfAssinado:
    Blob,

  metodo:
    MetodoAssinaturaWindows,

  certificado:
    Partial<CertificadoWindows> & {
      padrao?:
        string;

      provedor?:
        string;
    },
) {
  const formulario =
    new FormData();

  formulario.append(
    "pdfOriginal",
    pdfOriginal,
    "anamnese-original.pdf",
  );

  formulario.append(
    "pdfAssinado",
    pdfAssinado,
    "anamnese-assinada.pdf",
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

  const resposta =
    await api.postForm<{
      mensagem:
        string;

      nomeArquivo:
        string;

      anamnese:
        Anamnese;
    }>(
      `/anamneses/${anamneseId}/assinatura-local`,
      formulario,
    );

  return resposta.data;
}

export async function baixarPdfAssinadoAnamnese(
  anamneseId:
    string,
) {
  const resposta =
    await api.get<Blob>(
      `/anamneses/${anamneseId}/pdf-assinado-local`,
      {
        responseType:
          "blob",
      },
    );

  return resposta.data;
}
