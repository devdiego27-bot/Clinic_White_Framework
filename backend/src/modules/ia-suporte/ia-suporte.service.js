import {
  selecionarConhecimento,
} from "./base-conhecimento.js";

import {
  montarPromptSistema,
} from "./prompt.js";

import {
  perguntarOllama,
} from "./ollama.provider.js";

import {
  avaliarEscopoMensagem,
  respostaForaDoEscopo,
} from "./escopo.js";

const MAX_MENSAGEM =
  2000;

const AREAS_VALIDAS =
  new Set([
    "ODONTOLOGIA",
    "HARMONIZACAO",
  ]);

export async function responderIaSuporte({
  mensagem,
  contexto = {},
  historico = [],
} = {}) {
  const pergunta =
    String(
      mensagem || "",
    ).trim();

  if (
    !pergunta
  ) {
    throw new Error(
      "IA_SUPORTE_MENSAGEM_OBRIGATORIA",
    );
  }

  if (
    pergunta.length >
    MAX_MENSAGEM
  ) {
    throw new Error(
      "IA_SUPORTE_MENSAGEM_MUITO_LONGA",
    );
  }

  const area =
    String(
      contexto.area || "",
    )
      .trim()
      .toUpperCase();

  if (
    area &&
    !AREAS_VALIDAS.has(
      area,
    )
  ) {
    throw new Error(
      "IA_SUPORTE_AREA_INVALIDA",
    );
  }

  const perfil =
    String(
      contexto.perfil || "",
    )
      .trim()
      .toUpperCase()
      .slice(
        0,
        80,
      );

  const rota =
    String(
      contexto.rota || "/",
    )
      .trim()
      .slice(
        0,
        300,
      );

  const modulosPermitidos =
    Array.isArray(
      contexto.modulosPermitidos,
    )
      ? contexto
          .modulosPermitidos
          .map(
            (item) =>
              String(item)
                .trim()
                .toUpperCase(),
          )
          .filter(Boolean)
          .slice(
            0,
            100,
          )
      : [];

  // Nome da clínica (vem do middleware de autenticação, via controller);
  // vazio = genérico neutro nas respostas e no prompt.
  const nomeClinica =
    String(
      contexto.nomeClinica || "",
    )
      .trim()
      .slice(
        0,
        120,
      );

  const avaliacaoEscopo =
    avaliarEscopoMensagem({
      mensagem:
        pergunta,

      historico,
    });

  if (
    avaliacaoEscopo.foraDoEscopo
  ) {
    return {
      resposta:
        respostaForaDoEscopo({
          saudacao:
            Boolean(
              avaliacaoEscopo.saudacao,
            ),

          nomeClinica,
        }),

      provider:
        "local",

      modelo:
        null,

      duracaoMs:
        0,

      contexto: {
        area,
        perfil,
        rota,
      },

      fontes:
        [],

      escopo: {
        restritoAoMarcellaERP:
          true,

        foraDoEscopo:
          true,

        motivo:
          avaliacaoEscopo.motivo,
      },
    };
  }

  const conhecimento =
    selecionarConhecimento({
      mensagem:
        pergunta,

      rota,

      area,
    });

  const promptSistema =
    montarPromptSistema({
      area,
      perfil,
      rota,
      modulosPermitidos,
      conhecimento,
      nomeClinica,
    });

  const resultado =
    await perguntarOllama({
      promptSistema,

      mensagem:
        pergunta,

      historico,
    });

  return {
    resposta:
      resultado.resposta,

    provider:
      resultado.provider,

    modelo:
      resultado.modelo,

    duracaoMs:
      resultado.duracaoMs,

    contexto: {
      area,
      perfil,
      rota,
    },

    fontes:
      conhecimento.map(
        (item) => ({
          id:
            item.id,

          titulo:
            item.titulo,
        }),
      ),
  };
}
