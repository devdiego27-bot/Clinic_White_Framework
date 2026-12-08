import {
  Router,
} from "express";

import {
  obterOpcoesRelatorios,
  obterRelatoriosGerenciais,
} from "../controllers/relatorios-gerenciais.controller.js";

import {
  autenticarUsuario,
  autorizarPerfis,
} from "../middlewares/autenticacao.middleware.js";

const relatoriosGerenciaisRoutes =
  Router();

relatoriosGerenciaisRoutes.use(
  autenticarUsuario,
);

relatoriosGerenciaisRoutes.use(
  autorizarPerfis(
    "ADMIN",
    "FINANCEIRO",
  ),
);

relatoriosGerenciaisRoutes.get(
  "/opcoes",
  obterOpcoesRelatorios,
);

relatoriosGerenciaisRoutes.get(
  "/gerenciais",
  obterRelatoriosGerenciais,
);

export default relatoriosGerenciaisRoutes;