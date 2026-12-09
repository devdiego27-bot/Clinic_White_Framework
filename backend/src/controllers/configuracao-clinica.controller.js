import prisma from "../lib/prisma.js";

import {
  obterOuCriarConfiguracao,
} from "../lib/configuracao-clinica.js";

// Leitura da configuração da clínica (modelo + nome do sistema).
// A GRAVAÇÃO não vive mais aqui: só o painel do dono define o modelo
// (PUT /api/configuracao-clinica responde 403 — ver routes). As leituras
// internas (login, contexto do tenant, seletor de ambiente) continuam
// lendo o banco da clínica normalmente.

export async function buscarConfiguracaoClinica(
  request,
  response,
) {
  try {
    const configuracao =
      await obterOuCriarConfiguracao(
        prisma,
      );

    return response.json({
      configuracao,
    });
  }
  catch (error) {
    console.error(
      "Erro ao buscar configuracao da clinica:",
      error,
    );

    return response
      .status(500)
      .json({
        erro:
          "Nao foi possivel carregar a configuracao da clinica.",
      });
  }
}
