import { Router } from "express";
import { consultarAlertasEstoque } from "../controllers/estoque-alertas.controller.js";
import { autorizarPerfis } from "../middlewares/autenticacao.middleware.js";

const estoqueAlertasRoutes = Router();

estoqueAlertasRoutes.get(
  "/alertas",
  autorizarPerfis("ADMIN", "RECEPCAO", "FINANCEIRO"),
  consultarAlertasEstoque,
);

export default estoqueAlertasRoutes;
