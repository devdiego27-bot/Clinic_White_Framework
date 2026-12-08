import {
  Router,
} from "express";

import {
  autenticarUsuario,
  autorizarPerfis,
} from "../middlewares/autenticacao.middleware.js";

import {
  atualizar,
  buscarPorId,
  criar,
  excluir,
  listar,
} from "../controllers/produtos.controller.js";

const router =
  Router();

router.use(
  autenticarUsuario,
);

router.get(
  "/",
  autorizarPerfis(
    "ADMIN", "RECEPCAO", "PROFISSIONAL", "FINANCEIRO"
  ),
  listar,
);

router.get(
  "/:id",
  autorizarPerfis(
    "ADMIN", "RECEPCAO", "PROFISSIONAL", "FINANCEIRO"
  ),
  buscarPorId,
);

router.post(
  "/",
  autorizarPerfis(
    "ADMIN", "PROFISSIONAL"
  ),
  criar,
);

router.put(
  "/:id",
  autorizarPerfis(
    "ADMIN", "PROFISSIONAL"
  ),
  atualizar,
);

router.delete(
  "/:id",
  autorizarPerfis(
    "ADMIN"
  ),
  excluir,
);

export default router;
