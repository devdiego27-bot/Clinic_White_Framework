import {
  Router,
} from "express";

import {
  atualizarConfiguracaoClinica,
  buscarConfiguracaoClinica,
} from "../controllers/configuracao-clinica.controller.js";

import {
  autenticarUsuario,
  autorizarPerfis,
} from "../middlewares/autenticacao.middleware.js";

const configuracaoClinicaRoutes =
  Router();

configuracaoClinicaRoutes.use(
  autenticarUsuario,
  autorizarPerfis(
    "ADMIN",
  ),
);

configuracaoClinicaRoutes.get(
  "/",
  buscarConfiguracaoClinica,
);

configuracaoClinicaRoutes.put(
  "/",
  atualizarConfiguracaoClinica,
);

export default configuracaoClinicaRoutes;