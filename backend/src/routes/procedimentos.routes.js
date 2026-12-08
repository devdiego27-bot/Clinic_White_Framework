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
} from "../controllers/procedimentos.controller.js";

import {
  listarInsumosProcedimento,
  salvarInsumosProcedimento,
} from "../controllers/procedimento-insumos.controller.js";

const router =
  Router();

router.use(
  autenticarUsuario,
);

router.get(
  "/",
  autorizarPerfis(
    "ADMIN",
    "RECEPCAO",
    "PROFISSIONAL",
    "FINANCEIRO",
  ),
  listar,
);

router.get(
  "/:id/insumos",
  autorizarPerfis("ADMIN"),
  listarInsumosProcedimento,
);

router.put(
  "/:id/insumos",
  autorizarPerfis("ADMIN"),
  salvarInsumosProcedimento,
);

router.get(
  "/:id",
  autorizarPerfis(
    "ADMIN",
    "RECEPCAO",
    "PROFISSIONAL",
    "FINANCEIRO",
  ),
  buscarPorId,
);

/*
 * Cadastro e alteraÃ§Ã£o do procedimento sÃ£o administrativos.
 * O registro passa a conter regras financeiras de repasse.
 */
router.post(
  "/",
  autorizarPerfis(
    "ADMIN",
  ),
  criar,
);

router.put(
  "/:id",
  autorizarPerfis(
    "ADMIN",
  ),
  atualizar,
);

router.delete(
  "/:id",
  autorizarPerfis(
    "ADMIN",
  ),
  excluir,
);

export default router;
