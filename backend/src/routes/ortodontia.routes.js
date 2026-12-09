// Rotas do módulo Acompanhamento Ortodôntico (framework multi-clínica).
// Montado em /api/ortodontia (ver app.js). O bloqueio por módulo do tenant
// ("ortodontia" desligado -> 403) é feito pelo middleware de módulo, pelo
// prefixo /ortodontia; os perfis, pelo middleware de permissões. A trava
// de área (só no ambiente de Odontologia) vale para todo o router.

import { Router } from "express";

import {
  atualizarManutencao,
  atualizarTratamento,
  buscarTratamento,
  criarManutencao,
  criarRetorno,
  criarTratamento,
  criarTrocaAlinhador,
  excluirManutencao,
  excluirTratamento,
  excluirTrocaAlinhador,
  listarTratamentos,
} from "../controllers/ortodontia.controller.js";

import { exigirAreaOdontologia } from "./odontologia.routes.js";

const ortodontiaRoutes = Router();

ortodontiaRoutes.use(exigirAreaOdontologia);

ortodontiaRoutes.get("/", listarTratamentos);
ortodontiaRoutes.get("/:id", buscarTratamento);
ortodontiaRoutes.post("/", criarTratamento);
ortodontiaRoutes.patch("/:id", atualizarTratamento);
ortodontiaRoutes.delete("/:id", excluirTratamento);

ortodontiaRoutes.post("/:id/manutencoes", criarManutencao);
ortodontiaRoutes.patch("/:id/manutencoes/:manutencaoId", atualizarManutencao);
ortodontiaRoutes.delete(
  "/:id/manutencoes/:manutencaoId",
  excluirManutencao,
);

ortodontiaRoutes.post("/:id/alinhadores", criarTrocaAlinhador);
ortodontiaRoutes.delete("/:id/alinhadores/:trocaId", excluirTrocaAlinhador);

ortodontiaRoutes.post("/:id/retorno", criarRetorno);

export default ortodontiaRoutes;
