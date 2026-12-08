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
} from "../controllers/convenios.controller.js";

const router =
  Router();

router.use(
  autenticarUsuario,
);

router.get(
  "/",
  autorizarPerfis(
    "ADMIN", "RECEPCAO"
  ),
  listar,
);

router.get(
  "/:id",
  autorizarPerfis(
    "ADMIN", "RECEPCAO"
  ),
  buscarPorId,
);

router.post(
  "/",
  autorizarPerfis(
    "ADMIN"
  ),
  criar,
);

router.put(
  "/:id",
  autorizarPerfis(
    "ADMIN"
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
