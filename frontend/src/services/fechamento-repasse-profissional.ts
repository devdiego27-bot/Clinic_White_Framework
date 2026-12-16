import api from "./api";

import type {
  DadosCriacaoFechamentoRepasse,
  FiltrosHistoricoFechamentoRepasse,
  ParametrosSimulacaoFechamentoRepasse,
  RespostaCriacaoFechamentoRepasse,
  RespostaHistoricoFechamentoRepasse,
  SimulacaoFechamentoRepasseProfissional,
} from "../types/fechamento-repasse-profissional";

function montarParametrosHistorico(
  filtros:
    FiltrosHistoricoFechamentoRepasse,
) {
  const parametros:
    Record<
      string,
      string | number
    > = {};

  if (
    filtros.pagina
  ) {
    parametros.pagina =
      filtros.pagina;
  }

  if (
    filtros.limite
  ) {
    parametros.limite =
      filtros.limite;
  }

  if (
    filtros.profissionalId
  ) {
    parametros.profissionalId =
      filtros.profissionalId;
  }

  if (
    filtros.status
  ) {
    parametros.status =
      filtros.status;
  }

  if (
    filtros.dataInicio
  ) {
    parametros.dataInicio =
      filtros.dataInicio;
  }

  if (
    filtros.dataFim
  ) {
    parametros.dataFim =
      filtros.dataFim;
  }

  return parametros;
}

/*
 * FECHAMENTO_REPASSE_FRONTEND_API
 */

export async function simularFechamentoRepasse(
  parametros:
    ParametrosSimulacaoFechamentoRepasse,
) {
  const resposta =
    await api.get<SimulacaoFechamentoRepasseProfissional>(
      "/producao-profissional/fechamentos/simular",
      {
        params: {
          profissionalId:
            parametros.profissionalId,

          dataInicio:
            parametros.dataInicio,

          dataFim:
            parametros.dataFim,
        },
      },
    );

  return resposta.data;
}

export async function criarFechamentoRepasse(
  dados:
    DadosCriacaoFechamentoRepasse,
) {
  const resposta =
    await api.post<RespostaCriacaoFechamentoRepasse>(
      "/producao-profissional/fechamentos",
      {
        profissionalId:
          dados.profissionalId,

        dataInicio:
          dados.dataInicio,

        dataFim:
          dados.dataFim,

        vencimento:
          dados.vencimento ||
          null,

        observacoes:
          dados.observacoes
            ?.trim() ||
          null,
      },
    );

  return resposta.data;
}

export async function listarHistoricoFechamentosRepasse(
  filtros:
    FiltrosHistoricoFechamentoRepasse = {},
) {
  const resposta =
    await api.get<RespostaHistoricoFechamentoRepasse>(
      "/producao-profissional/fechamentos",
      {
        params:
          montarParametrosHistorico(
            filtros,
          ),
      },
    );

  return resposta.data;
}
export interface RespostaDesfazerFechamentoRepasse {
  mensagem: string;
  idempotente?: boolean;
  fechamento?: {
    id: string;
    numero: number;
    status: string;
    [campo: string]: unknown;
  };
  [campo: string]: unknown;
}

// Desfazer fechamento (varredura 16): rota do backend
// POST /producao-profissional/fechamentos/:id/desfazer
// (ADMIN/FINANCEIRO). Fechamento pago bloqueia no backend com
// mensagem orientando estornar o pagamento antes.
export async function desfazerFechamentoRepasse(
  fechamentoId: string,
  motivo?: string,
) {
  const resposta =
    await api.post<RespostaDesfazerFechamentoRepasse>(
      `/producao-profissional/fechamentos/${encodeURIComponent(fechamentoId)}/desfazer`,
      motivo ? { motivo } : {},
    );

  return resposta.data;
}
