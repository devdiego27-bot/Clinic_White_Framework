import prisma from "../lib/prisma.js";

const CONFIGURACAO_ID =
  "principal";

const modosPermitidos =
  new Set([
    "HARMONIZACAO",
    "ODONTOLOGIA",
    "AMBOS",
  ]);

const areasPorModo = {
  HARMONIZACAO: [
    "HARMONIZACAO",
  ],

  ODONTOLOGIA: [
    "ODONTOLOGIA",
  ],

  AMBOS: [
    "HARMONIZACAO",
    "ODONTOLOGIA",
  ],
};

async function obterOuCriarConfiguracao() {
  const configuracaoExistente =
    await prisma
      .configuracaoClinica
      .findUnique({
        where: {
          id:
            CONFIGURACAO_ID,
        },
      });

  if (
    configuracaoExistente
  ) {
    return configuracaoExistente;
  }

  return prisma
    .configuracaoClinica
    .create({
      data: {
        id:
          CONFIGURACAO_ID,

        nomeSistema:
          "Sistema da clínica",

        modoClinica:
          "AMBOS",

        areasHabilitadas: [
          "HARMONIZACAO",
          "ODONTOLOGIA",
        ],
      },
    });
}

function normalizarNomeSistema(
  valor,
) {
  if (
    valor === undefined ||
    valor === null
  ) {
    return undefined;
  }

  const nome =
    String(
      valor,
    ).trim();

  if (
    nome.length <
    2
  ) {
    throw new Error(
      "NOME_SISTEMA_INVALIDO",
    );
  }

  if (
    nome.length >
    80
  ) {
    throw new Error(
      "NOME_SISTEMA_LONGO",
    );
  }

  return nome;
}

export async function buscarConfiguracaoClinica(
  request,
  response,
) {
  try {
    const configuracao =
      await obterOuCriarConfiguracao();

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

export async function atualizarConfiguracaoClinica(
  request,
  response,
) {
  try {
    const modoClinica =
      String(
        request.body
          ?.modoClinica ||
          "",
      )
        .trim()
        .toUpperCase();

    if (
      !modosPermitidos.has(
        modoClinica,
      )
    ) {
      return response
        .status(400)
        .json({
          erro:
            "Modo da clinica invalido.",
        });
    }

    const nomeSistema =
      normalizarNomeSistema(
        request.body
          ?.nomeSistema,
      );

    const dados = {
      modoClinica,

      areasHabilitadas:
        areasPorModo[
          modoClinica
        ],
    };

    if (
      nomeSistema !==
      undefined
    ) {
      dados.nomeSistema =
        nomeSistema;
    }

    const configuracao =
      await prisma
        .configuracaoClinica
        .upsert({
          where: {
            id:
              CONFIGURACAO_ID,
          },

          update:
            dados,

          create: {
            id:
              CONFIGURACAO_ID,

            nomeSistema:
              nomeSistema ||
              "Sistema da clínica",

            ...dados,
          },
        });

    return response.json({
      mensagem:
        "Configuracao da clinica atualizada com sucesso.",

      configuracao,
    });
  }
  catch (error) {
    console.error(
      "Erro ao atualizar configuracao da clinica:",
      error,
    );

    if (
      error.message ===
      "NOME_SISTEMA_INVALIDO"
    ) {
      return response
        .status(400)
        .json({
          erro:
            "O nome do sistema deve possuir pelo menos 2 caracteres.",
        });
    }

    if (
      error.message ===
      "NOME_SISTEMA_LONGO"
    ) {
      return response
        .status(400)
        .json({
          erro:
            "O nome do sistema deve possuir no maximo 80 caracteres.",
        });
    }

    return response
      .status(500)
      .json({
        erro:
          "Nao foi possivel atualizar a configuracao da clinica.",
      });
  }
}