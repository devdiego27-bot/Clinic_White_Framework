import {
  Router,
} from "express";

import {
  alterarSenhaUsuario,
  atualizarTemaUsuarioAutenticado,
  obterUsuarioAutenticado,
  realizarLogin,
} from "../controllers/auth.controller.js";

import {
  autenticarUsuario,
} from "../middlewares/autenticacao.middleware.js";

const authRoutes =
  Router();

authRoutes.post(
  "/auth/login",
  realizarLogin,
);

authRoutes.get(
  "/auth/me",
  autenticarUsuario,
  obterUsuarioAutenticado,
);

authRoutes.patch(
  "/auth/preferencia-tema",
  autenticarUsuario,
  atualizarTemaUsuarioAutenticado,
);

authRoutes.patch(
  "/auth/alterar-senha",
  autenticarUsuario,
  alterarSenhaUsuario,
);

export default authRoutes;
