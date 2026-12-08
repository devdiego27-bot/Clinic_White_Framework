import api from "./api";

import type {
  DadosAtualizarConfiguracaoClinica,
  RespostaAtualizarConfiguracaoClinica,
  RespostaConfiguracaoClinica,
} from "../types/configuracao-clinica";

export async function buscarConfiguracaoClinica() {
  const response =
    await api.get<RespostaConfiguracaoClinica>(
      "/configuracao-clinica",
    );

  return response.data
    .configuracao;
}

export async function atualizarConfiguracaoClinica(
  dados:
    DadosAtualizarConfiguracaoClinica,
) {
  const response =
    await api.put<RespostaAtualizarConfiguracaoClinica>(
      "/configuracao-clinica",
      dados,
    );

  return response.data;
}