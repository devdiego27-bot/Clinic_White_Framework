import api from "./api";

import type {
  NovoReciboManual,
  ReciboPagamento,
  RespostaRecibosPaciente,
} from "../types/recibos";

import { deduplicarPorIdENumero } from "./area-e-forma-pagamento";

// Resposta idempotente defensiva (varredura 7): o POST pode devolver
// o recibo já existente com qualquer flag/aviso — normaliza tudo
// para jaExistia + aviso, sem a tela precisar conhecer o formato.
interface RespostaReciboIdempotente {
  recibo: ReciboPagamento;
  jaExistia?: boolean;
  reciboExistente?: boolean;
  idempotente?: boolean;
  aviso?: string | null;
  mensagem?: string | null;
}

function normalizarRespostaRecibo(
  dados: RespostaReciboIdempotente,
): ReciboPagamento {
  const recibo = dados.recibo;
  const jaExistia = Boolean(
    dados.jaExistia ||
      dados.reciboExistente ||
      dados.idempotente ||
      recibo?.jaExistia ||
      recibo?.reciboExistente,
  );
  const aviso =
    (typeof dados.aviso === "string" && dados.aviso.trim()
      ? dados.aviso.trim()
      : null) ??
    (typeof recibo?.aviso === "string" && recibo.aviso.trim()
      ? recibo.aviso.trim()
      : null) ??
    (jaExistia &&
    typeof dados.mensagem === "string" &&
    dados.mensagem.trim()
      ? dados.mensagem.trim()
      : null);
  return { ...recibo, jaExistia, aviso };
}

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

  // Lista sem duplicar id/número: contador e valor ativo coerentes
  // mesmo se a API devolver o mesmo recibo duas vezes.
  return {
    ...resposta.data,
    recibos: deduplicarPorIdENumero(resposta.data.recibos ?? []),
  };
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
    await api.post<RespostaReciboIdempotente>(
      "/recibos/manual",
      {
        ...dados,
        referenteA:
          normalizarReferenteA(
            dados.referenteA,
          ),
      },
    );

  return normalizarRespostaRecibo(resposta.data);
}

export async function criarReciboPorPagamento(
  pagamentoId: string,
  dados?: {
    referenteA?: string;
    observacoes?: string;
  },
) {
  const resposta =
    await api.post<RespostaReciboIdempotente>(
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

  return normalizarRespostaRecibo(resposta.data);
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

// Vínculo posterior do recibo avulso (varredura 8): PATCH no recibo
// existente — nunca cria outro. O backend traz a forma paga da
// parcela/pagamento e recusa 409 se a parcela já tem recibo ativo.
export async function vincularReciboAParcela(
  reciboId: string,
  vinculo: {
    parcelaId: string;
    contaReceberId?: string | null;
    pagamentoReceberId?: string | null;
  },
) {
  const resposta = await api.patch<RespostaReciboIdempotente>(
    `/recibos/${encodeURIComponent(reciboId)}`,
    {
      parcelaId: vinculo.parcelaId,
      ...(vinculo.contaReceberId
        ? { contaReceberId: vinculo.contaReceberId }
        : {}),
      ...(vinculo.pagamentoReceberId
        ? { pagamentoReceberId: vinculo.pagamentoReceberId }
        : {}),
    },
  );
  return normalizarRespostaRecibo(resposta.data);
}
