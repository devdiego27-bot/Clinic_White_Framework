// Rotas do módulo Laboratório de Prótese (framework multi-clínica).
// Montado em /api/laboratorio-protese (ver app.js). O bloqueio por módulo
// do tenant ("laboratorio-protese" desligado -> 403) é feito pelo
// middleware de módulo, pelo prefixo /laboratorio-protese; os perfis,
// pelo middleware de permissões. A trava de área (só no ambiente de
// Odontologia) vale para todo o router.

import { Router } from "express";

import {
  atualizarPedido,
  buscarPedido,
  criarPedido,
  excluirPedido,
  listarLaboratorios,
  listarPedidos,
} from "../controllers/laboratorio-protese.controller.js";

import { exigirAreaOdontologia } from "./odontologia.routes.js";

const laboratorioProteseRoutes = Router();

laboratorioProteseRoutes.use(exigirAreaOdontologia);

laboratorioProteseRoutes.get("/", listarPedidos);
// Antes de /:id para "laboratorios" não ser lido como id de pedido.
laboratorioProteseRoutes.get("/laboratorios", listarLaboratorios);
laboratorioProteseRoutes.get("/:id", buscarPedido);
laboratorioProteseRoutes.post("/", criarPedido);
laboratorioProteseRoutes.patch("/:id", atualizarPedido);
laboratorioProteseRoutes.delete("/:id", excluirPedido);

export default laboratorioProteseRoutes;
