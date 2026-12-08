import {
  responderIaSuporte,
} from "../modules/ia-suporte/ia-suporte.service.js";

const MAX_HISTORICO = 6;

function normalizarHistorico(valor) {
  if (!Array.isArray(valor)) {
    return [];
  }

  return valor
    .slice(-MAX_HISTORICO)
    .filter(
      (item) =>
        item &&
        ["user", "assistant"].includes(item.role) &&
        typeof item.content === "string",
    )
    .map((item) => ({
      role: item.role,
      content: item.content
        .trim()
        .slice(0, 2000),
    }))
    .filter(
      (item) =>
        item.content.length > 0,
    );
}

function normalizarRota(body) {
  return (
    String(
      body?.rota ??
      body?.contexto?.rota ??
      "/",
    )
      .trim()
      .slice(0, 300) || "/"
  );
}

function obterStatusErro(erro) {
  const codigo =
    String(
      erro?.message || "",
    );

  if (
    [
      "IA_SUPORTE_MENSAGEM_OBRIGATORIA",
      "IA_SUPORTE_MENSAGEM_MUITO_LONGA",
      "IA_SUPORTE_AREA_INVALIDA",
    ].includes(codigo)
  ) {
    return 400;
  }

  if (codigo === "OLLAMA_TIMEOUT") {
    return 504;
  }

  if (codigo.startsWith("OLLAMA_")) {
    return 503;
  }

  return 500;
}

function obterMensagemPublica(status) {
  if (status === 400) {
    return "A mensagem enviada para a assistente é inválida.";
  }

  if (status === 504) {
    return "A assistente demorou mais que o esperado para responder. Tente novamente.";
  }

  if (status === 503) {
    return "A assistente está temporariamente indisponível. Tente novamente em instantes.";
  }

  return "Não foi possível obter uma resposta da assistente.";
}

export async function statusIaSuporte(
  request,
  response,
) {
  return response.json({
    status: "online",

    provider: "ollama",

    modelo:
      process.env.OLLAMA_MODEL ||
      "qwen2.5:1.5b-instruct",

    area:
      request.areaAtiva ||
      request.usuario?.areaAtiva ||
      null,
  });
}

export async function conversarIaSuporte(
  request,
  response,
) {
  try {
    const usuario =
      request.usuario;

    if (!usuario) {
      return response
        .status(401)
        .json({
          erro: "Usuário não autenticado.",
        });
    }

    const mensagem =
      String(
        request.body?.mensagem || "",
      ).trim();

    /*
     * SEGURANCA:
     *
     * perfil, area e modulosPermitidos
     * NAO sao aceitos do frontend.
     *
     * O contexto vem exclusivamente
     * do middleware do MarcellaERP.
     */
    const contextoSeguro = {
      area:
        request.areaAtiva ||
        usuario.areaAtiva ||
        "",

      perfil:
        usuario.perfil ||
        "",

      modulosPermitidos:
        Array.isArray(
          usuario.modulosPermitidos,
        )
          ? usuario.modulosPermitidos
          : [],

      rota:
        normalizarRota(
          request.body,
        ),

      nomeClinica:
        request.contextoClinica?.nomeSistema || "",
    };

    const resultado =
      await responderIaSuporte({
        mensagem,

        contexto:
          contextoSeguro,

        historico:
          normalizarHistorico(
            request.body?.historico,
          ),
      });

    return response.json({
      ...resultado,

      seguranca: {
        contextoValidadoPeloBackend:
          true,
      },
    });
  } catch (erro) {
    const status =
      obterStatusErro(erro);

    console.error(
      "[IA_SUPORTE]",
      erro?.message || erro,
    );

    return response
      .status(status)
      .json({
        erro:
          obterMensagemPublica(
            status,
          ),
      });
  }
}
