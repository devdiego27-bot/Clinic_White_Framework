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
} from "../controllers/categorias-produtos.controller.js";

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
    "ADMIN", "FINANCEIRO"
  ),
  criar,
);

router.put(
  "/:id",
  autorizarPerfis(
    "ADMIN", "FINANCEIRO"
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
