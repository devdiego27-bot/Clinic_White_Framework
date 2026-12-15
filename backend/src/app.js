import cors from "cors";
import { NOME_SISTEMA_GENERICO } from "./utils/nome-sistema.js";
import express from "express";
import {
  rateLimit,
} from "express-rate-limit";
import helmet from "helmet";
import { registrarErroSeguro } from "./utils/log-seguro.js";
import { sanitizarRespostasErro } from "./utils/erro-seguro.js";
import { serializarRespostasMonetarias } from "./utils/dinheiro.js";

import {
  autenticarUsuario,
} from "./middlewares/autenticacao.middleware.js";

import {
  auditarOperacoesAgenda,
} from "./middlewares/auditoria-agenda.middleware.js";

import {
  auditarOperacoesClinicas,
} from "./middlewares/auditoria-clinica.middleware.js";

import {
  auditarOperacoesPaciente,
} from "./middlewares/auditoria-paciente.middleware.js";

import {
  auditarOperacoesGerais,
} from "./middlewares/auditoria-geral.middleware.js";

import {
  autorizarAcessoIndividualPorModulo,
  autorizarAcessoPorModulo,
} from "./middlewares/permissoes.middleware.js";

import agendaRoutes from "./routes/agenda.routes.js";
import anamneseRoutes from "./routes/anamnese.routes.js";
import auditoriaRoutes from "./routes/auditoria.routes.js";
import authRoutes from "./routes/auth.routes.js";
import configuracaoClinicaRoutes from "./routes/configuracao-clinica.routes.js";
import comprasRoutes from "./routes/compras.routes.js";
import dashboardFinanceiroRoutes from "./routes/dashboard-financeiro.routes.js";
import evolucaoRoutes from "./routes/evolucao.routes.js";
import estoqueAlertasRoutes from "./routes/estoque-alertas.routes.js";
import financeiroGestaoRoutes from "./routes/financeiro-gestao.routes.js";
import financeiroRoutes from "./routes/financeiro.routes.js";
import recibosRoutes from "./routes/recibos.routes.js";
import fotoPacienteRoutes from "./routes/foto-paciente.routes.js";
import orcamentoRoutes from "./routes/orcamento.routes.js";
import profissionaisRoutes from "./routes/profissionais.routes.js";
import pacienteRoutes from "./routes/paciente.routes.js";
import odontologiaRoutes from "./routes/odontologia.routes.js";
import anamneseOdontologicaRoutes from "./routes/anamnese-odontologica.routes.js";
import planoTratamentoOdontologicoRoutes from "./routes/plano-tratamento-odontologico.routes.js";
import prescritorOdontologicoRoutes from "./routes/prescritor-odontologico.routes.js";
import usuariosRoutes from "./routes/usuarios.routes.js";
import whatsappAgendaRoutes from "./routes/whatsapp-agenda.routes.js";
import whatsappRoutes from "./routes/whatsapp.routes.js";
import ortodontiaRoutes from "./routes/ortodontia.routes.js";
import laboratorioProteseRoutes from "./routes/laboratorio-protese.routes.js";
import relatoriosGerenciaisRoutes from "./routes/relatorios-gerenciais.routes.js";
import producaoProfissionalRoutes from "./routes/producao-profissional.routes.js";
import fechamentoFinanceiroProcedimentoRoutes from "./routes/fechamento-financeiro-procedimento.routes.js";
import construtorIaRoutes from "./modules/construtor-ia/routes/construtor-ia.routes.js";

import "./modules/estoque/handlers-movimentacao-estoque.js";

import {
  carregarRotasPublicadas,
} from "./modules/construtor-ia/integracoes/rotas-publicadas.js";

import marketingRoutes from "./routes/marketing.routes.js";
import painelDonoRoutes from "./routes/painel-dono.routes.js";
import tenantContextoRoutes from "./routes/tenant-contexto.routes.js";
import whatsappWebhookRoutes from "./routes/whatsapp-webhook.routes.js";

import { resolverTenant } from "./middlewares/resolver-tenant.middleware.js";
import { exigirModuloTenantPorRota } from "./middlewares/modulo-tenant.middleware.js";

const app =
  express();

app.set(
  "trust proxy",
  "loopback",
);

const rotasPublicadas =
  await carregarRotasPublicadas();

app.disable(
  "x-powered-by",
);

/*
 * SEGURANCA_BACKEND_4L_I_A1
 *
 * Headers HTTP defensivos.
 *
 * O fluxo atual de fotos utiliza endpoint autenticado e Blob,
 * portanto nao existe mais dependencia de /uploads publico.
 *
 * Mantemos o Cross-Origin-Resource-Policy padrao do Helmet.
 */
app.use(
  helmet(),
);

/*
 * Erro técnico nunca chega à clínica (varredura 6): qualquer
 * resposta JSON de erro com mensagem de Prisma/SQL/stack/runtime
 * vira mensagem genérica na saída, inclusive dos controllers que
 * devolvem error.message direto. Mensagem de negócio passa intacta.
 */
app.use(sanitizarRespostasErro);

// Centavos exatos na saída (varredura 11): valor monetário nunca
// sai em JSON com float binário exposto (111.11000061035156).
app.use(serializarRespostasMonetarias);

/*
 * Origens CORS.
 *
 * Producao:
 *   CORS_ORIGINS precisa ser configurado explicitamente.
 *
 * Desenvolvimento:
 *   se CORS_ORIGINS estiver vazio, utiliza somente as
 *   origens locais conhecidas.
 *
 * Formato:
 *   CORS_ORIGINS=https://app.exemplo.com,https://www.exemplo.com
 */
const origensCorsDesenvolvimento = [
  "http://localhost:5173",
  "http://127.0.0.1:5173",
  "http://localhost:5174",
  "http://127.0.0.1:5174",
];

const origensCorsConfiguradas =
  String(
    process.env.CORS_ORIGINS ||
      "",
  )
    .split(",")
    .map(
      (
        origem,
      ) =>
        origem.trim(),
    )
    .filter(Boolean);

const ambienteProducao =
  String(
    process.env.APP_ENV ||
      "",
  )
    .trim()
    .toLowerCase() ===
  "production";

const origensCorsPermitidas =
  origensCorsConfiguradas.length >
  0
    ? origensCorsConfiguradas
    : ambienteProducao
      ? []
      : origensCorsDesenvolvimento;

const conjuntoOrigensCorsPermitidas =
  new Set(
    origensCorsPermitidas,
  );

function validarOrigemCors(
  origem,
  callback,
) {
  /*
   * Requisicoes sem Origin incluem chamadas servidor-servidor,
   * ferramentas locais e health checks.
   */
  if (!origem) {
    return callback(
      null,
      true,
    );
  }

  return callback(
    null,
    conjuntoOrigensCorsPermitidas
      .has(
        origem,
      ),
  );
}

/*
 * Protecao contra tentativas excessivas de autenticacao.
 *
 * Somente requisicoes que falham permanecem contabilizadas.
 * Um login valido nao consome a cota depois de concluido.
 */
const limitadorLogin =
  rateLimit({
    windowMs:
      15 * 60 * 1000,

    limit:
      20,

    standardHeaders:
      "draft-8",

    legacyHeaders:
      false,

    skipSuccessfulRequests:
      true,

    message: {
      erro:
        "Muitas tentativas de acesso. Aguarde alguns minutos e tente novamente.",
    },
  });

app.use(
  cors({
    origin:
      validarOrigemCors,

    methods: [
      "GET",
      "POST",
      "PUT",
      "PATCH",
      "DELETE",
      "OPTIONS",
    ],

    allowedHeaders: [
      "Content-Type",
      "Authorization",
      "X-Clinica-Area",
      "Idempotency-Key",
    ],

    optionsSuccessStatus:
      204,
  }),
);

/*
 * Webhook do WhatsApp Business (Cloud API da Meta).
 *
 * Montado ANTES do express.json() global, com express.raw(): a
 * verificação da assinatura X-Hub-Signature-256 precisa do corpo cru.
 * Não passa pelo resolver de tenant nem por JWT — o tenant é resolvido
 * pelo phone_number_id do callback. A Meta chama:
 *   GET  /webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=...&hub.challenge=...
 *   POST /webhooks/whatsapp (callbacks de status e mensagens recebidas)
 */
app.use(
  "/webhooks/whatsapp",
  express.raw({ type: "*/*", limit: "1mb" }),
  whatsappWebhookRoutes,
);

app.use(
  express.json({
    limit:
      "15mb",
  }),
);

app.use(
  express.urlencoded({
    extended:
      true,

    limit:
      "15mb",
  }),
);

app.get(
  "/",
  (
    request,
    response,
  ) => {
    return response.json({
      sistema:
        NOME_SISTEMA_GENERICO,

      mensagem:
        "API funcionando corretamente.",
    });
  },
);

app.get(
  "/api/health",
  (
    request,
    response,
  ) => {
    return response
      .status(200)
      .json({
        status:
          "online",

        sistema:
          NOME_SISTEMA_GENERICO,

        ambiente:
          String(process.env.APP_ENV || "development"),

        versao:
          "1.0.0",

        data:
          new Date()
            .toISOString(),
      });
  },
);

/*
 * Contexto público do tenant (tema e módulos por domínio).
 * Sem autenticação e sem tocar no banco da clínica; o frontend chama
 * antes do login para aplicar a identidade visual da clínica.
 * Montado ANTES do resolverTenant para não exigir tenant resolvido.
 */
app.use("/api/tenant", tenantContextoRoutes);

/*
 * Painel do Diego (super-admin do framework).
 * Autenticação própria (UsuarioPainel) e dados no REGISTRO; não passa pelo
 * resolverTenant porque não pertence a nenhuma clínica.
 */
app.use("/painel-dono", painelDonoRoutes);

/*
 * Resolução do tenant por domínio (framework multi-clínica, Fase 2).
 *
 * A partir daqui, toda rota /api resolve a clínica pelo Host e entrega o
 * PrismaClient do banco dela (req.tenant / req.prisma). Sem REGISTRO
 * configurado, segue em modo single-tenant (compatível com o deploy atual).
 * Rotas de módulo desligado para a clínica retornam 403 antes da
 * autenticação da clínica.
 */
app.use("/api", resolverTenant, exigirModuloTenantPorRota);

/*
 * Status e recursos do Construtor IA.
 */
app.use(
  "/api/construtor-ia",
  construtorIaRoutes,
);

/*
 * Autenticação.
 */
app.use(
  "/api/auth/login",
  limitadorLogin,
);

app.use(
  "/api",
  authRoutes,
);

/*
 * PERMISSOES_INDIVIDUAIS_BACKEND_4L_H_B2_C
 *
 * Daqui para baixo, toda rota da API recebe primeiro
 * o usuario autenticado e a verificacao dos modulos
 * permitidos do PROFISSIONAL.
 *
 * Os routers continuam mantendo suas proprias regras
 * de perfil, area e operacao.
 */
app.use(
  "/api",
  autenticarUsuario,
  autorizarAcessoIndividualPorModulo,
);

/*
 * Auditoria ampliada: financeiro, estoque e cadastros (registra no
 * finish da resposta, sem duplicar pacientes/clínica/agenda).
 */
app.use(
  auditarOperacoesGerais,
);

/*
 * Configuracao administrativa da clinica.
 */
app.use(
  "/api/configuracao-clinica",
  configuracaoClinicaRoutes,
);

/*
 * Administração de usuários.
 */
app.use(
  "/api/usuarios",
  usuariosRoutes,
);

/*
 * Consulta da auditoria.
 */
app.use(
  "/api/auditorias",
  auditoriaRoutes,
);

app.use(
  "/api/estoque",
  estoqueAlertasRoutes,
);

app.use(
  "/api/compras",
  comprasRoutes,
);

/*
 * Gestão financeira administrativa.
 */
app.use(
  "/api/financeiro",
  financeiroGestaoRoutes,
);

/*
 * Módulos publicados pelo Construtor IA.
 *
 * Cada router publicado possui sua própria autenticação
 * e suas próprias regras de acesso.
 */
/*
 * Relatorios gerenciais.
 *
 * As rotas possuem autenticacao propria e acesso
 * restrito aos perfis ADMIN e FINANCEIRO.
 */
app.use(
  "/api/relatorios",
  relatoriosGerenciaisRoutes,
);

/*
 * Producao e repasse profissional.
 *
 * Este roteador possui autenticacao e autorizacao proprias.
 * ADMIN e FINANCEIRO podem consultar todos os profissionais.
 * PROFISSIONAL consulta somente a propria producao.
 */
app.use(
  "/api/producao-profissional",
  producaoProfissionalRoutes,
);

/*
 * Fechamento financeiro por procedimento odontologico.
 */
app.use(
  "/api/fechamento-procedimento",
  fechamentoFinanceiroProcedimentoRoutes,
);

for (
  const modulo of
  rotasPublicadas
) {
  app.use(
    modulo.rota,
    modulo.router,
  );
}

/*
 * Todas as rotas abaixo exigem autenticação
 * e autorização pelo perfil.
 */
app.use(
  "/api",
  autenticarUsuario,
  autorizarAcessoPorModulo,
);

/*
 * Auditoria do cadastro básico de pacientes.
 */
app.use(
  "/api/pacientes",
  auditarOperacoesPaciente,
);

app.use(
  "/api/pacientes",
  pacienteRoutes,
);

/*
 * Marketing Intelligence.
 *
 * Nesta primeira etapa o modulo e exclusivo do ADMIN.
 * A autenticacao e a autorizacao global ja foram executadas acima.
 */
app.use(
  "/api/marketing",
  marketingRoutes,
);

/*
 * Auditoria dos módulos clínicos.
 */
app.use(
  "/api",
  auditarOperacoesClinicas,
);

/*
 * Prontuario odontologico e odontogramas.
 */
app.use(
  "/api",
  odontologiaRoutes,
);

app.use(
  "/api",
  anamneseOdontologicaRoutes,
);

app.use(
  "/api",
  planoTratamentoOdontologicoRoutes,
);

app.use(
  "/api",
  prescritorOdontologicoRoutes,
);

app.use(
  "/api",
  anamneseRoutes,
);

app.use(
  "/api",
  evolucaoRoutes,
);

app.use(
  "/api",
  fotoPacienteRoutes,
);

/*
 * Orçamentos e financeiro do paciente.
 */
app.use(
  "/api",
  orcamentoRoutes,
);

app.use(
  "/api",
  profissionaisRoutes,
);

app.use(
  "/api",
  financeiroRoutes,
);

app.use(
  "/api/recibos",
  recibosRoutes,
);

app.use(
  "/api",
  dashboardFinanceiroRoutes,
);

/*
 * Auditoria da Agenda.
 */
app.use(
  "/api",
  auditarOperacoesAgenda,
);

app.use(
  "/api",
  agendaRoutes,
);

/*
 * Comunicação da Agenda pelo WhatsApp.
 */
app.use(
  "/api",
  whatsappAgendaRoutes,
);

/*
 * Módulo WhatsApp: modelos, histórico e confirmações.
 * Bloqueado pelo middleware de módulo quando a clínica desliga "whatsapp".
 */
app.use(
  "/api/whatsapp",
  whatsappRoutes,
);

/*
 * Módulo Acompanhamento Ortodôntico: tratamentos, manutenções, trocas de
 * alinhador e retornos. Bloqueado pelo middleware de módulo quando a
 * clínica desliga "ortodontia" e pela área ODONTOLOGIA nas rotas.
 */
app.use(
  "/api/ortodontia",
  ortodontiaRoutes,
);

/*
 * Módulo Laboratório de Prótese: pedidos de trabalhos protéticos,
 * prazos, custo do laboratório e histórico de status. Bloqueado pelo
 * middleware de módulo quando a clínica desliga "laboratorio-protese"
 * e pela área ODONTOLOGIA nas rotas.
 */
app.use(
  "/api/laboratorio-protese",
  laboratorioProteseRoutes,
);

app.use(
  (
    request,
    response,
  ) => {
    return response
      .status(404)
      .json({
        erro:
          "Rota não encontrada.",

        metodo:
          request.method,

        rota:
          request.originalUrl,
      });
  },
);

export function responderErroGlobal(
  error,
  request,
  response,
  next,
) {
    if (
      error.code ===
      "LIMIT_FILE_SIZE"
    ) {
      return response
        .status(400)
        .json({
          erro:
            "A imagem deve possuir no máximo 10 MB.",
        });
    }

    if (
      error.message?.includes(
        "Formato inválido",
      )
    ) {
      return response
        .status(400)
        .json({
          erro:
            error.message,
        });
    }

    const statusOperacional =
      Number(
        error.statusCode ??
        error.status,
      );

    if (
      Number.isInteger(
        statusOperacional,
      ) &&
      statusOperacional >= 400 &&
      statusOperacional < 500
    ) {
      const codigoSeguro =
        typeof error.codigo === "string" &&
        /^[a-z0-9_.-]{1,100}$/i.test(
          error.codigo,
        )
          ? error.codigo
          : undefined;

      return response
        .status(
          statusOperacional,
        )
        .json({
          erro:
            error.message ||
            "Não foi possível concluir a operação.",

          ...(codigoSeguro
            ? {
                codigo:
                  codigoSeguro,
              }
            : {}),

          // Conflito de agenda: as sugestões de horários livres
          // precisam chegar ao modal (varredura 3). Outros erros
          // continuam sem detalhes para não vazar dado interno.
          ...((codigoSeguro === "CONFLITO_AGENDA" ||
            codigoSeguro === "CONFLITO_BLOQUEIO_AGENDA") &&
          error.detalhes &&
          typeof error.detalhes === "object"
            ? {
                detalhes:
                  error.detalhes,
              }
            : {}),
        });
    }

    registrarErroSeguro("Erro não tratado:", error);

    return response
      .status(500)
      .json({
        erro:
          "Erro interno do servidor.",
      });
}

app.use(
  responderErroGlobal,
);

export default app;
