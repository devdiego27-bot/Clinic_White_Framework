import api from "./api";

import type {
  EvolucaoClinica,
  EvolucaoFormData,
} from "../types/evolucao";
import { payloadVinculoEvolucao } from "../utils/evolucao-vinculo-cancelamento";
import type {
  CertificadoWindows,
  MetodoAssinaturaWindows,
} from "./documentos-pacientes";

/*
 * EVOLUCAO_CLINICA_V2_SERVICO
 */

export interface AjusteBaixaEvolucao {
  produtoId: string;
  quantidade: number;
}

function prepararFormulario(
  formulario: EvolucaoFormData,
  opcoes: { finalizar?: boolean; ajustesBaixa?: AjusteBaixaEvolucao[] } = {},
) {
  const { pontosAplicacao, vinculoItemChave, confirmarEvolucaoAvulsa, ...resto } =
    formulario;
  return {
    ...resto,
    // Vínculo explícito (varredura 11), contrato do backend:
    // vinculoCobranca { orcamentoItemId | planoItemId } e
    // confirmarCobrancaDistinta só após confirmação explícita.
    // Aliases soltos mantidos por compatibilidade.
    ...(formulario.tipo === "PROCEDIMENTO"
      ? (() => {
          const vinculo = payloadVinculoEvolucao(vinculoItemChave || "");
          const vinculoCobranca = vinculo.orcamentoItemId
            ? { orcamentoItemId: vinculo.orcamentoItemId }
            : vinculo.planoTratamentoItemId
              ? { planoItemId: vinculo.planoTratamentoItemId }
              : null;
          return vinculoCobranca
            ? { vinculoCobranca, ...vinculo }
            : {};
        })()
      : {}),
    ...(confirmarEvolucaoAvulsa
      ? { confirmarCobrancaDistinta: true, confirmarEvolucaoAvulsa: true }
      : {}),

    // Data de calendário AAAA-MM-DD (sem -1 dia, contrato do backend).
    data: formulario.data || undefined,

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

    proximoRetorno: formulario.proximoRetorno || null,

    pontosAplicacao: (pontosAplicacao ?? []).map((ponto, indice) => ({
      numero: indice + 1,
      regiao: ponto.regiao.trim() || null,
      produtoId: ponto.produtoId || null,
      produtoNome: ponto.produtoNome.trim() || null,
      quantidade: Number(String(ponto.quantidade).replace(",", ".")) || 0,
      unidade: ponto.unidade || "U",
      vista: ponto.vista,
      posicaoX: ponto.posicaoX,
      posicaoY: ponto.posicaoY,
      marca: ponto.marca.trim() || null,
      lote: ponto.lote.trim() || null,
      observacao: ponto.observacao.trim() || null,
      cor: ponto.cor || "#B38B49",
    })),

    ...(opcoes.finalizar ? { finalizar: true } : {}),
    ...(opcoes.ajustesBaixa?.length
      ? { ajustesBaixa: opcoes.ajustesBaixa }
      : {}),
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
  opcoes: { finalizar?: boolean; ajustesBaixa?: AjusteBaixaEvolucao[] } = {},
) {
  const resposta =
    await api.post<EvolucaoClinica>(
      `/pacientes/${pacienteId}/evolucoes`,
      prepararFormulario(formulario, opcoes),
    );

  return resposta.data;
}

export async function atualizarEvolucaoPaciente(
  evolucaoId: string,
  formulario: EvolucaoFormData,
  opcoes: { finalizar?: boolean; ajustesBaixa?: AjusteBaixaEvolucao[] } = {},
) {
  const resposta =
    await api.put<EvolucaoClinica>(
      `/evolucoes/${evolucaoId}`,
      prepararFormulario(formulario, opcoes),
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
  ajustesBaixa: AjusteBaixaEvolucao[] = [],
) {
  const resposta =
    await api.post<EvolucaoClinica>(
      `/evolucoes/${evolucaoId}/finalizar`,
      ajustesBaixa.length ? { ajustesBaixa } : {},
    );

  return resposta.data;
}

export async function buscarPreviaCancelamentoEvolucao(
  evolucaoId: string,
) {
  const resposta = await api.get(
    `/evolucoes/${evolucaoId}/cancelamento-preview`,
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
