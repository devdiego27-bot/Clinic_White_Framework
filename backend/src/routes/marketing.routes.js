import {
  Router,
} from "express";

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
  obterResumoDashboardMarketing,
} from "../services/marketing-dashboard.service.js";

import {
  atualizarLeadMarketing,
  listarLeadsMarketing,
  obterFunilMarketing,
} from "../services/marketing-leads.service.js";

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

// Leads e funil (fase 2): só MARKETING_LEADS ou ADMIN (legado
// MARKETING inclui leads). Sem a permissão, 403 — não mascara.
const somenteLeads =
  exigirPermissaoMarketing("leads");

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
      const [
        meta,
        resumo,
      ] =
        await Promise.all([
          obterStatusMeta(),

          obterResumoDashboardMarketing({
            dias:
              request.query
                ?.dias,

            inicio:
              request.query
                ?.inicio,

            fim:
              request.query
                ?.fim,

            catalogo:
              request.query
                ?.catalogo,
          }),
        ]);

      return response.json(
        mascararDadosMarketing(
          {
            ...resumo,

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

          catalogo:
            request.query
              ?.catalogo,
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


// Leads (fase 2): lista com origem e vínculos; sem investimento
// aqui. leadsFormulario avisa quando o token salvo não tem
// leads_retrieval (leads de formulário podem não vir).
marketingRoutes.get(
  "/leads",
  somenteLeads,
  async (
    request,
    response,
  ) => {
    try {
      return response.json(
        await listarLeadsMarketing({
          inicio:
            request.query
              ?.inicio,

          fim:
            request.query
              ?.fim,

          status:
            request.query
              ?.status,

          busca:
            request.query
              ?.busca,

          campanhaMetaId:
            request.query
              ?.campanhaMetaId,
        }),
      );
    } catch (error) {
      return erroResposta(
        response,
        error,
      );
    }
  },
);

marketingRoutes.patch(
  "/leads/:id",
  somenteLeads,
  async (
    request,
    response,
  ) => {
    try {
      return response.json(
        await atualizarLeadMarketing({
          id:
            request.params.id,

          corpo:
            request.body || {},

          request,
        }),
      );
    } catch (error) {
      return erroResposta(
        response,
        error,
      );
    }
  },
);

// Funil (fase 2): etapas por fato registrado, atribuição de 30
// dias. Investimento/receita só com MARKETING_INVESTIMENTO.
marketingRoutes.get(
  "/funil",
  somenteLeads,
  async (
    request,
    response,
  ) => {
    try {
      return response.json(
        await obterFunilMarketing({
          inicio:
            request.query
              ?.inicio,

          fim:
            request.query
              ?.fim,

          dias:
            request.query
              ?.dias,

          catalogo:
            request.query
              ?.catalogo,

          permissoes:
            request.permissoesMarketing,
        }),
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
