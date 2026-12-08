import {
  Router,
} from "express";

import {
  alterarStatusUsuario,
  atualizarUsuario,
  buscarUsuario,
  criarUsuario,
  listarUsuarios,
  redefinirSenhaUsuario,
} from "../controllers/usuarios.controller.js";

import {
  autenticarUsuario,
  autorizarPerfis,
} from "../middlewares/autenticacao.middleware.js";

const usuariosRoutes =
  Router();

/*
 * Todas as rotas deste arquivo exigem:
 * 1. usuário autenticado;
 * 2. perfil de administrador.
 *
 * Este roteador deve ser montado exclusivamente em:
 * /api/usuarios
 */
usuariosRoutes.use(
  autenticarUsuario,
);

usuariosRoutes.use(
  autorizarPerfis(
    "ADMIN",
  ),
);

usuariosRoutes.get(
  "/",
  listarUsuarios,
);

usuariosRoutes.post(
  "/",
  criarUsuario,
);

usuariosRoutes.get(
  "/:id",
  buscarUsuario,
);

usuariosRoutes.put(
  "/:id",
  atualizarUsuario,
);

usuariosRoutes.patch(
  "/:id/status",
  alterarStatusUsuario,
);

usuariosRoutes.patch(
  "/:id/redefinir-senha",
  redefinirSenhaUsuario,
);

export default usuariosRoutes;