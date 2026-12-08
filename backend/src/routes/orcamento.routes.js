import {
  Router,
} from "express";

import {
  atualizarOrcamento,
  atualizarStatusOrcamento,
  buscarOrcamento,
  criarOrcamento,
  excluirOrcamento,
  listarOrcamentosPaciente,
  listarOrcamentosGeral,
} from "../controllers/orcamento.controller.js";

const orcamentoRoutes =
  Router();

orcamentoRoutes.get(
  "/orcamentos",
  listarOrcamentosGeral,
);

orcamentoRoutes.get(
  "/pacientes/:pacienteId/orcamentos",
  listarOrcamentosPaciente,
);

orcamentoRoutes.post(
  "/pacientes/:pacienteId/orcamentos",
  criarOrcamento,
);

orcamentoRoutes.get(
  "/orcamentos/:id",
  buscarOrcamento,
);

orcamentoRoutes.put(
  "/orcamentos/:id",
  atualizarOrcamento,
);

orcamentoRoutes.patch(
  "/orcamentos/:id/status",
  atualizarStatusOrcamento,
);

orcamentoRoutes.delete(
  "/orcamentos/:id",
  excluirOrcamento,
);

export default orcamentoRoutes;