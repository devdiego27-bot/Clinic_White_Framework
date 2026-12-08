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
  opcoesRelacao,
} from "../controllers/consumo-estoque-procedimento-movimentacao.controller.js";


const router =
  Router();

router.use(
  autenticarUsuario,
);

router.get(
  "/",
  autorizarPerfis(
    "ADMIN"
  ),
  listar,
);

router.get(
  "/relacoes/:campo/opcoes",
  autorizarPerfis(
    "ADMIN"
  ),
  opcoesRelacao,
);



router.get(
  "/:id",
  autorizarPerfis(
    "ADMIN"
  ),
  buscarPorId,
);







export default router;
