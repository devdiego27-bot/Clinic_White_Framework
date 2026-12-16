import {
  Router,
} from "express";

import {
  desfazerFechamentoRepasse,
  fecharRepasse,
  liberarProducao,
  listarFechamentosRepasse,
  listarOpcoes,
  listarProducoes,
  simularFechamentoRepasse,
} from "../controllers/producao-profissional.controller.js";

import {
  autenticarUsuario,
  autorizarPerfis,
} from "../middlewares/autenticacao.middleware.js";

const producaoProfissionalRoutes =
  Router();

/*
 * Esta rota e montada antes do middleware global da API.
 * Por isso possui autenticacao e autorizacao proprias.
 */
producaoProfissionalRoutes.use(
  autenticarUsuario,
);

producaoProfissionalRoutes.use(
  autorizarPerfis(
    "ADMIN",
    "FINANCEIRO",
    "PROFISSIONAL",
  ),
);

/*
 * FECHAMENTO_REPASSE_PROFISSIONAL_ROTAS
 */
/*
 * HISTORICO_FECHAMENTO_REPASSE_ROTA
 */
producaoProfissionalRoutes.get(
  "/fechamentos",
  autorizarPerfis(
    "ADMIN",
    "FINANCEIRO",
  ),
  listarFechamentosRepasse,
);

producaoProfissionalRoutes.get(
  "/fechamentos/simular",
  autorizarPerfis(
    "ADMIN",
    "FINANCEIRO",
  ),
  simularFechamentoRepasse,
);

producaoProfissionalRoutes.post(
  "/fechamentos",
  autorizarPerfis(
    "ADMIN",
    "FINANCEIRO",
  ),
  fecharRepasse,
);

producaoProfissionalRoutes.post(
  "/fechamentos/:id/desfazer",
  autorizarPerfis(
    "ADMIN",
    "FINANCEIRO",
  ),
  desfazerFechamentoRepasse,
);

producaoProfissionalRoutes.get(
  "/opcoes",
  listarOpcoes,
);

/*
 * ALTERACAO_REPASSE_SOMENTE_FINANCEIRO
 *
 * PROFISSIONAL pode consultar a propria producao.
 * Somente ADMIN e FINANCEIRO podem alterar o status.
 */
producaoProfissionalRoutes.patch(
  "/:id/liberar",
  autorizarPerfis(
    "ADMIN",
    "FINANCEIRO",
  ),
  liberarProducao,
);

producaoProfissionalRoutes.get(
  "/",
  listarProducoes,
);

export default producaoProfissionalRoutes;