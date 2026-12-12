import {
  Router,
} from "express";

import prisma from "../lib/prisma.js";

import {
  concluirOAuthMeta,
  conectarMetaComToken,
  testarConexaoMeta,
  criarUrlAutorizacaoMeta,
  desconectarMeta,
  listarContasMeta,
  obterStatusMeta,
  selecionarContaMeta,
  sincronizarMeta,
} from "../services/marketing-meta.service.js";

import {
  obterDashboardGerencial,
  obterDetalheAnuncio,
} from "../services/marketing-dashboard.service.js";

import {
  obterRelatorioInteligenciaMarketing,
} from "../services/marketing-inteligencia.service.js";

const marketingRoutes =
  Router();

function erroResposta(
  response,
  error,
) {
  console.error(
    "Erro Marketing:",
    error?.message ||
    error,
  );

  return response
    .status(400)
    .json({
      erro:
        error?.message ||
        "Erro no módulo Marketing.",
    });
}

marketingRoutes.get(
  "/dashboard",
  async (
    request,
    response,
  ) => {
    try {
      const inicio =
        new Date();

      inicio.setUTCDate(
        inicio.getUTCDate() -
        29,
      );

      inicio.setUTCHours(
        0,
        0,
        0,
        0,
      );

      const [
        meta,
        resumo,
      ] =
        await Promise.all([
          obterStatusMeta(),

          prisma
            .marketingInsight
            .aggregate({
              where: {
                data: {
                  gte:
                    inicio,
                },
              },

              _sum: {
                investimento:
                  true,

                leads:
                  true,

                mensagens:
                  true,
              },
            }),
        ]);

      const investimento =
        Number(
          resumo
            ._sum
            .investimento ||
          0,
        );

      const leads =
        Number(
          resumo
            ._sum
            .leads ||
          0,
        );

      const custoPorLead =
        leads > 0
          ? investimento /
            leads
          : 0;

      return response.json({
        periodo: {
          dias:
            30,
        },

        integracaoMeta: {
          conectado:
            meta.conectado,

          status:
            meta.integracao
              ?.status ||
            "DESCONECTADO",

          contaAnuncios:
            meta.integracao
              ?.nomeConta ||
            null,

          ultimaSincronizacao:
            meta.integracao
              ?.ultimaSincronizacao ||
            null,
        },

        indicadores: {
          investimento,

          leads,

          custoPorLead,

          mensagens:
            Number(
              resumo
                ._sum
                .mensagens ||
              0,
            ),

          agendamentos:
            0,

          pacientesConvertidos:
            0,

          receitaAtribuida:
            0,

          retornoSobreInvestimento:
            0,
        },

        inteligencia: {
          melhorHorario:
            null,

          melhorCriativo:
            null,

          menorCpl:
            custoPorLead > 0
              ? custoPorLead
              : null,

          maiorRetorno:
            null,
        },
      });
    } catch (error) {
      return erroResposta(
        response,
        error,
      );
    }
  },
);

marketingRoutes.get(
  "/meta/status",
  async (
    request,
    response,
  ) => {
    try {
      return response.json(
        await obterStatusMeta(),
      );
    } catch (error) {
      return erroResposta(
        response,
        error,
      );
    }
  },
);

marketingRoutes.get(
  "/meta/oauth-url",
  async (
    request,
    response,
  ) => {
    try {
      const resultado =
        criarUrlAutorizacaoMeta(
          request.usuario.id,
        );

      return response.json(
        resultado,
      );
    } catch (error) {
      return erroResposta(
        response,
        error,
      );
    }
  },
);

marketingRoutes.post(
  "/meta/oauth/concluir",
  async (
    request,
    response,
  ) => {
    try {
      const resultado =
        await concluirOAuthMeta({
          code:
            request.body
              ?.code,

          state:
            request.body
              ?.state,

          usuarioId:
            request.usuario.id,
        });

      return response.json(
        resultado,
      );
    } catch (error) {
      return erroResposta(
        response,
        error,
      );
    }
  },
);

marketingRoutes.get(
  "/meta/contas",
  async (
    request,
    response,
  ) => {
    try {
      const contas =
        await listarContasMeta();

      return response.json({
        contas,
      });
    } catch (error) {
      return erroResposta(
        response,
        error,
      );
    }
  },
);

marketingRoutes.put(
  "/meta/conta",
  async (
    request,
    response,
  ) => {
    try {
      const integracao =
        await selecionarContaMeta(
          request.body
            ?.adAccountId,
        );

      return response.json({
        integracao,
      });
    } catch (error) {
      return erroResposta(
        response,
        error,
      );
    }
  },
);

marketingRoutes.post(
  "/meta/conectar-token",
  async (
    request,
    response,
  ) => {
    try {
      const resultado =
        await conectarMetaComToken({
          adAccountId:
            request.body
              ?.adAccountId,

          token:
            request.body
              ?.token,
        });

      return response.json(
        resultado,
      );
    } catch (error) {
      return erroResposta(
        response,
        error,
      );
    }
  },
);

// Teste de conexão do checklist: valida formato e consulta a Meta
// sem salvar o token.
marketingRoutes.post(
  "/meta/testar-conexao",
  async (
    request,
    response,
  ) => {
    try {
      const resultado =
        await testarConexaoMeta({
          adAccountId:
            request.body
              ?.adAccountId,

          token:
            request.body
              ?.token,
        });

      return response.json(
        resultado,
      );
    } catch (error) {
      return erroResposta(
        response,
        error,
      );
    }
  },
);

marketingRoutes.post(
  "/meta/sincronizar",
  async (
    request,
    response,
  ) => {
    try {
      return response.json(
        await sincronizarMeta(),
      );
    } catch (error) {
      return erroResposta(
        response,
        error,
      );
    }
  },
);

marketingRoutes.post(
  "/meta/desconectar",
  async (
    request,
    response,
  ) => {
    try {
      await desconectarMeta();

      return response.json({
        sucesso:
          true,
      });
    } catch (error) {
      return erroResposta(
        response,
        error,
      );
    }
  },
);


marketingRoutes.get(
  "/gerencial",
  async (
    request,
    response,
  ) => {
    try {
      const resultado =
        await obterDashboardGerencial({
          dias:
            request.query
              ?.dias,

          inicio:
            request.query
              ?.inicio,

          fim:
            request.query
              ?.fim,

          campanhaId:
            request.query
              ?.campanhaId,

          conjuntoId:
            request.query
              ?.conjuntoId,

          anuncioId:
            request.query
              ?.anuncioId,

          status:
            request.query
              ?.status,

          objetivo:
            request.query
              ?.objetivo,
        });

      return response.json(
        resultado,
      );
    } catch (error) {
      return erroResposta(
        response,
        error,
      );
    }
  },
);

marketingRoutes.get(
  "/gerencial/anuncios/:metaId",
  async (
    request,
    response,
  ) => {
    try {
      const resultado =
        await obterDetalheAnuncio({
          metaId:
            request.params
              .metaId,

          dias:
            request.query
              ?.dias,

          inicio:
            request.query
              ?.inicio,

          fim:
            request.query
              ?.fim,
        });

      return response.json(
        resultado,
      );
    } catch (error) {
      const status =
        Number(
          error?.status ||
          400,
        );

      return response
        .status(status)
        .json({
          erro:
            error?.message ||
            "Erro ao carregar anuncio.",
        });
    }
  },
);

marketingRoutes.get(
  "/inteligencia",
  async (
    request,
    response,
  ) => {
    try {
      const resultado =
        await obterRelatorioInteligenciaMarketing({
          campanhaId:
            request.query
              ?.campanhaId,

          conjuntoId:
            request.query
              ?.conjuntoId,

          anuncioId:
            request.query
              ?.anuncioId,

          status:
            request.query
              ?.status,

          objetivo:
            request.query
              ?.objetivo,
        });

      return response.json(
        resultado,
      );
    } catch (error) {
      return erroResposta(
        response,
        error,
      );
    }
  },
);

export default marketingRoutes;
