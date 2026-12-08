import api from "./api";

import type {
  FecharProcedimentoPayload,
  RespostaFechamentoProcedimento,
  RespostaListaFechamentosProcedimentos,
} from "../types/fechamento-financeiro-procedimento";

export async function listarFechamentosProcedimentos(
  pacienteId: string,
) {
  const resposta =
    await api.get<RespostaListaFechamentosProcedimentos>(
      "/fechamento-procedimento/" +
        pacienteId,
    );

  return resposta.data;
}

export async function fecharProcedimentoFinanceiramente(
  pacienteId: string,
  itemId: string,
  dados: FecharProcedimentoPayload,
) {
  const resposta =
    await api.post<RespostaFechamentoProcedimento>(
      "/fechamento-procedimento/" +
        pacienteId +
        "/" +
        itemId +
        "/fechar",
      dados,
    );

  return resposta.data;
}