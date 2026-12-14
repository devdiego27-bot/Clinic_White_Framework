import api from "./api";

import type {
  NovoReciboManual,
  ReciboPagamento,
  RespostaRecibosPaciente,
} from "../types/recibos";

function normalizarReferenteA(
  valor: string | null | undefined,
) {
  return String(
    valor || "",
  )
    .trim()
    .replace(
      /^referente\s+a\s*:?\s*/i,
      "",
    )
    .replace(
      /\s+\.$/,
      ".",
    )
    .trim();
}

export async function listarRecibosPaciente(
  pacienteId: string,
) {
  const resposta =
    await api.get<RespostaRecibosPaciente>(
      `/recibos/pacientes/${encodeURIComponent(
        pacienteId,
      )}`,
    );

  return resposta.data;
}

export async function buscarRecibo(
  id: string,
) {
  const resposta =
    await api.get<{
      recibo:
        ReciboPagamento;
    }>(
      `/recibos/${encodeURIComponent(
        id,
      )}`,
    );

  return resposta.data.recibo;
}

export async function criarReciboManual(
  dados:
    NovoReciboManual,
) {
  const resposta =
    await api.post<{
      recibo:
        ReciboPagamento;
      jaExistia?: boolean;
      idempotente?: boolean;
    }>(
      "/recibos/manual",
      {
        ...dados,
        referenteA:
          normalizarReferenteA(
            dados.referenteA,
          ),
      },
    );

  return {
    ...resposta.data.recibo,
    jaExistia: Boolean(resposta.data.jaExistia),
  };
}

export async function criarReciboPorPagamento(
  pagamentoId: string,
  dados?: {
    referenteA?: string;
    observacoes?: string;
  },
) {
  const resposta =
    await api.post<{
      recibo:
        ReciboPagamento;
    }>(
      `/recibos/pagamentos/${encodeURIComponent(
        pagamentoId,
      )}`,
      dados
        ? {
            ...dados,
            ...(dados.referenteA !== undefined
              ? {
                  referenteA:
                    normalizarReferenteA(
                      dados.referenteA,
                    ),
                }
              : {}),
          }
        : {},
    );

  return resposta.data.recibo;
}

export async function emitirRecibo(
  id: string,
) {
  const resposta =
    await api.patch<{
      recibo:
        ReciboPagamento;
      jaEmitido?: boolean;
    }>(
      `/recibos/${encodeURIComponent(
        id,
      )}/emitir`,
    );

  return resposta.data;
}

export async function cancelarRecibo(
  id: string,
  motivo: string,
) {
  const resposta =
    await api.patch<{
      recibo:
        ReciboPagamento;
    }>(
      `/recibos/${encodeURIComponent(
        id,
      )}/cancelar`,
      {
        motivo,
      },
    );

  return resposta.data.recibo;
}
