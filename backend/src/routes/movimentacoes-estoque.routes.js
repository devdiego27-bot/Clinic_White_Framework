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
} from "../controllers/movimentacoes-estoque.controller.js";
import { executarAcao } from "../controllers/movimentacoes-estoque.actions.controller.js";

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

router.post(
  "/acoes/registrar-entrada",
  autorizarPerfis("ADMIN", "RECEPCAO"),
  executarAcao("registrarEntrada"),
);

router.post(
  "/acoes/registrar-saida",
  autorizarPerfis("ADMIN", "RECEPCAO"),
  executarAcao("registrarSaida"),
);

router.post(
  "/acoes/ajustar-inventario",
  autorizarPerfis("ADMIN"),
  executarAcao("ajustarInventario"),
);

router.post(
  "/acoes/estornar-movimentacao",
  autorizarPerfis("ADMIN"),
  executarAcao("estornarMovimentacao"),
);

router.get(
  "/:id",
  autorizarPerfis(
    "ADMIN", "RECEPCAO", "FINANCEIRO"
  ),
  buscarPorId,
);







export default router;
