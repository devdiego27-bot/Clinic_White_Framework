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
} from "../controllers/formas-pagamento.controller.js";

const router =
  Router();

router.use(
  autenticarUsuario,
);

router.get(
  "/",
  autorizarPerfis(
    "ADMIN", "FINANCEIRO"
  ),
  listar,
);

router.get(
  "/:id",
  autorizarPerfis(
    "ADMIN", "FINANCEIRO"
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
