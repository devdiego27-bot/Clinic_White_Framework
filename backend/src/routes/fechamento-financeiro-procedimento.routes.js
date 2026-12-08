import {
  Router,
} from "express";

import {
  fechar,
  listar,
} from "../controllers/fechamento-financeiro-procedimento.controller.js";

import {
  autenticarUsuario,
  autorizarPerfis,
} from "../middlewares/autenticacao.middleware.js";

const routes =
  Router();

routes.use(
  autenticarUsuario,
);

routes.use(
  autorizarPerfis(
    "ADMIN",
    "FINANCEIRO",
    "PROFISSIONAL",
  ),
);

routes.get(
  "/:pacienteId",
  listar,
);

routes.post(
  "/:pacienteId/:itemId/fechar",
  fechar,
);

export default routes;