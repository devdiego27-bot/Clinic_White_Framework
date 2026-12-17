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
  obterConfiguracaoMarketing,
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

import {
  ERROS_MARKETING,
  exigirAcessoDadosMarketing,
  exigirAcessoMarketing,
  exigirPermissaoMarketing,
  mascararDadosMarketing,
  normalizarErroMarketing,
} from "../services/marketing-comum.service.js";

const marketingRoutes =
  Router();

// Configuração (conectar, testar, desconectar, sincronizar manual,
// OAuth e seleção de conta): só MARKETING_CONFIGURACAO ou ADMIN.
// Legado MARKETING não concede configuração.
const somenteConfiguracao =
  exigirPermissaoMarketing("configuracao");

function erroResposta(
  response,
  error,
) {
  const erro =
    normalizarErroMarketing(error);

  console.error(
    "Erro Marketing:",
    erro.codigo,
  );

  return response
    .status(erro.status)
    .json(erro.paraResposta());
}

marketingRoutes.get(
  "/dashboard",
  exigirAcessoDadosMarketing,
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

      return response.json(
        mascararDadosMarketing(
          {
            periodo: {
          dias:
            30,
        },

        integracaoMeta: {
          conectado:
            meta.conectado,

          status:
            meta.estado,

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
          },
          request.permissoesMarketing,
        ),
      );
    } catch (error) {
      return erroResposta(
        response,
        error,
      );
    }
  },
);

// Painel de configuração: estado da conexão (inclusive token ilegível,
// sem sincronizar), histórico das últimas sincronizações, permissões
// do usuário e janela de atribuição.
marketingRoutes.get(
  "/meta/configuracao",
  somenteConfiguracao,
  async (
    request,
    response,
  ) => {
    try {
      return response.json(
        await obterConfiguracaoMarketing(
          request.usuario,
        ),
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
  "/meta/status",
  exigirAcessoMarketing,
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
  somenteConfiguracao,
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
  somenteConfiguracao,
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
  somenteConfiguracao,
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
  somenteConfiguracao,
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
  somenteConfiguracao,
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
  somenteConfiguracao,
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
  somenteConfiguracao,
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
  somenteConfiguracao,
  async (
    request,
    response,
  ) => {
    try {
      return response.json(
        await desconectarMeta(),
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
  "/gerencial",
  exigirAcessoDadosMarketing,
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
        mascararDadosMarketing(
          resultado,
          request.permissoesMarketing,
        ),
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
  exigirAcessoDadosMarketing,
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
        mascararDadosMarketing(
          resultado,
          request.permissoesMarketing,
        ),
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
  "/inteligencia",
  exigirAcessoDadosMarketing,
  async (
    request,
    response,
  ) => {
    try {
      if (
        !request.permissoesMarketing
          .investimento ||
        !request.permissoesMarketing
          .leads
      ) {
        throw ERROS_MARKETING.semPermissao(
          !request.permissoesMarketing
            .investimento
            ? "MARKETING_INVESTIMENTO"
            : "MARKETING_LEADS",
        );
      }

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
