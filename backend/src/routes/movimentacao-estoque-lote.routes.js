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
} from "../controllers/movimentacao-estoque-lote.controller.js";


const router =
  Router();

router.use(
  autenticarUsuario,
);

router.get(
  "/",
  autorizarPerfis(
    "ADMIN", "RECEPCAO", "FINANCEIRO"
  ),
  listar,
);

router.get(
  "/relacoes/:campo/opcoes",
  autorizarPerfis(
    "ADMIN", "RECEPCAO", "FINANCEIRO"
  ),
  opcoesRelacao,
);



router.get(
  "/:id",
  autorizarPerfis(
    "ADMIN", "RECEPCAO", "FINANCEIRO"
  ),
  buscarPorId,
);







export default router;
