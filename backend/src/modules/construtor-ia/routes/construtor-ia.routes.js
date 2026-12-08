import { gerarEspecificacaoPorPromptController } from "../controllers/gerador-especificacao-ia.controller.js";
import { listarHistoricoPublicacoesController } from "../controllers/historico-publicacoes.controller.js";
import {
  Router,
} from "express";

import {
  autenticarUsuario,
  autorizarPerfis,
} from "../../../middlewares/autenticacao.middleware.js";

import {
  concluirPublicacao,
  consultarArquivoPreview,
  consultarStatusConstrutorIa,
  desfazerPreparacao,
  gerarPreviewEspecificacao,
  planejarPublicacao,
  prepararPublicacao,
  testarAcessoAdministrativo,
  validarEspecificacao,
} from "../controllers/status.controller.js";

import {
  consultarConclusaoAssincrona,
  iniciarConclusaoAssincrona,
} from "../controllers/publicacao-assincrona.controller.js";

import {
  consultarPreparacoesPendentes,
} from "../controllers/preparacoes-pendentes.controller.js";

import {
  bloquearDesfazerPublicacaoMigrada,
} from "../middlewares/seguranca-publicacao.middleware.js";

const construtorIaRoutes =
  Router();
construtorIaRoutes.get("/publicacoes/historico", listarHistoricoPublicacoesController);


construtorIaRoutes.get(
  "/status",
  consultarStatusConstrutorIa,
);

construtorIaRoutes.use(
  autenticarUsuario,
  autorizarPerfis(
    "ADMIN",
  ),
);

construtorIaRoutes.get(
  "/preparacoes/pendentes",
  consultarPreparacoesPendentes,
);

construtorIaRoutes.get(
  "/teste-admin",
  testarAcessoAdministrativo,
);

construtorIaRoutes.post(
  "/gerar-especificacao-ia",
  gerarEspecificacaoPorPromptController,
);

construtorIaRoutes.post(
  "/validar-especificacao",
  validarEspecificacao,
);

construtorIaRoutes.post(
  "/gerar-preview",
  gerarPreviewEspecificacao,
);

construtorIaRoutes.get(
  "/previews/:previewId/arquivo",
  consultarArquivoPreview,
);

construtorIaRoutes.post(
  "/previews/:previewId/planejar-publicacao",
  planejarPublicacao,
);

construtorIaRoutes.post(
  "/previews/:previewId/preparar-publicacao",
  prepararPublicacao,
);

/*
 * Fluxo antigo mantido temporariamente
 * para compatibilidade.
 */
construtorIaRoutes.post(
  "/preparacoes/:preparacaoId/concluir",
  concluirPublicacao,
);

/*
 * Novo fluxo automático com worker,
 * encerramento do Prisma e reinício do backend.
 */
construtorIaRoutes.post(
  "/preparacoes/:preparacaoId/concluir-assincrono",
  iniciarConclusaoAssincrona,
);

construtorIaRoutes.get(
  "/publicacoes/execucoes/:execucaoId",
  consultarConclusaoAssincrona,
);

construtorIaRoutes.post(
  "/preparacoes/:preparacaoId/desfazer",
  bloquearDesfazerPublicacaoMigrada,
  desfazerPreparacao,
);

export default construtorIaRoutes;

