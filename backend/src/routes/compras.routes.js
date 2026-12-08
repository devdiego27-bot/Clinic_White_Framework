import { Router } from "express";
import { autorizarPerfis } from "../middlewares/autenticacao.middleware.js";
import { aprovar, atualizar, buscar, cancelar, criar, enviar, estornarRecebimento, listar, receber, sugestao } from "../controllers/compras.controller.js";

const router = Router();
router.get("/sugestao-reposicao", autorizarPerfis("ADMIN", "RECEPCAO", "FINANCEIRO"), sugestao);
router.get("/", autorizarPerfis("ADMIN", "RECEPCAO", "FINANCEIRO"), listar);
router.get("/:id", autorizarPerfis("ADMIN", "RECEPCAO", "FINANCEIRO"), buscar);
router.post("/", autorizarPerfis("ADMIN", "RECEPCAO"), criar);
router.put("/:id", autorizarPerfis("ADMIN", "RECEPCAO"), atualizar);
router.post("/:id/enviar", autorizarPerfis("ADMIN", "RECEPCAO"), enviar);
router.post("/:id/aprovar", autorizarPerfis("ADMIN"), aprovar);
router.post("/:id/receber", autorizarPerfis("ADMIN", "RECEPCAO"), receber);
router.post("/:id/recebimentos/:recebimentoId/estornar", autorizarPerfis("ADMIN"), estornarRecebimento);
router.post("/:id/cancelar", autorizarPerfis("ADMIN"), cancelar);
export default router;
