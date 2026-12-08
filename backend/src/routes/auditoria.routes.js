import {
  Router,
} from "express";

import {
  buscarAuditoria,
  listarAuditorias,
} from "../controllers/auditoria.controller.js";

import {
  autenticarUsuario,
  autorizarPerfis,
} from "../middlewares/autenticacao.middleware.js";

const auditoriaRoutes =
  Router();

auditoriaRoutes.use(
  autenticarUsuario,
);

auditoriaRoutes.use(
  autorizarPerfis(
    "ADMIN",
  ),
);

auditoriaRoutes.get(
  "/",
  listarAuditorias,
);

auditoriaRoutes.get(
  "/:id",
  buscarAuditoria,
);

export default auditoriaRoutes;