import api from "./api";

import type {
  EvolucaoClinica,
  EvolucaoFormData,
} from "../types/evolucao";
import type {
  CertificadoWindows,
  MetodoAssinaturaWindows,
} from "./documentos-pacientes";

/*
 * EVOLUCAO_CLINICA_V2_SERVICO
 */

function prepararFormulario(
  formulario: EvolucaoFormData,
) {
  return {
    ...formulario,

    data:
      formulario.data
        ? `${formulario.data}T12:00:00`
        : undefined,

    titulo:
      formulario.titulo.trim() ||
      null,

    descricao:
      formulario.descricao.trim(),

    procedimentoId:
      formulario.tipo === "PROCEDIMENTO" ? formulario.procedimentoId || null : null,

    quantidadeRealizada:
      formulario.tipo === "PROCEDIMENTO" ? formulario.quantidadeRealizada || "1.000" : null,

    produtosUtilizados:
      formulario.produtosUtilizados.trim() ||
      null,

    fotos:
      formulario.fotos.trim() ||
      null,

    observacoes:
      formulario.observacoes.trim() ||
      null,

    proximoRetorno:
      formulario.proximoRetorno
        ? `${formulario.proximoRetorno}T12:00:00`
        : null,
  };
}

export async function listarEvolucoesPaciente(
  pacienteId: string,
) {
  const resposta =
    await api.get<EvolucaoClinica[]>(
      `/pacientes/${pacienteId}/evolucoes`,
    );

  return resposta.data;
}

export async function criarEvolucaoPaciente(
  pacienteId: string,
  formulario: EvolucaoFormData,
) {
  const resposta =
    await api.post<EvolucaoClinica>(
      `/pacientes/${pacienteId}/evolucoes`,
      prepararFormulario(
        formulario,
      ),
    );

  return resposta.data;
}

export async function atualizarEvolucaoPaciente(
  evolucaoId: string,
  formulario: EvolucaoFormData,
) {
  const resposta =
    await api.put<EvolucaoClinica>(
      `/evolucoes/${evolucaoId}`,
      prepararFormulario(
        formulario,
      ),
    );

  return resposta.data;
}

export async function excluirRascunhoEvolucao(
  evolucaoId: string,
) {
  await api.delete(
    `/evolucoes/${evolucaoId}`,
  );
}

export async function finalizarEvolucaoPaciente(
  evolucaoId: string,
) {
  const resposta =
    await api.post<EvolucaoClinica>(
      `/evolucoes/${evolucaoId}/finalizar`,
      {},
    );

  return resposta.data;
}

export async function cancelarEvolucaoPaciente(
  evolucaoId: string,
  motivo: string,
) {
  const resposta =
    await api.post<EvolucaoClinica>(
      `/evolucoes/${evolucaoId}/cancelar`,
      {
        motivo,
      },
    );

  return resposta.data;
}

/* ASSINATURA_LOCAL_EVOLUCAO_SERVICO */
export async function registrarAssinaturaEvolucaoWindows(
  evolucaoId: string,

  pdfOriginal: Blob,

  pdfAssinado: Blob,

  metodo: MetodoAssinaturaWindows,

  certificado: Partial<CertificadoWindows> & {
    padrao?: string;
    provedor?: string;
  },
) {
  const formulario =
    new FormData();

  formulario.append(
    "pdfOriginal",
    pdfOriginal,
    "evolucao-original.pdf",
  );

  formulario.append(
    "pdfAssinado",
    pdfAssinado,
    "evolucao-assinada.pdf",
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
      mensagem: string;
      nomeArquivo: string;
      evolucao: EvolucaoClinica;
    }>(
      `/evolucoes/${evolucaoId}/assinatura-local`,
      formulario,
    );

  return resposta.data;
}

export async function baixarPdfAssinadoEvolucao(
  evolucaoId: string,
) {
  const resposta =
    await api.get<Blob>(
      `/evolucoes/${evolucaoId}/pdf-assinado-local`,
      {
        responseType:
          "blob",
      },
    );

  return resposta.data;
}
/* ASSINATURA_LOCAL_EVOLUCAO_SERVICO_FIM */
