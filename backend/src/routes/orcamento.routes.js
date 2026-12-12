import {
  Router,
} from "express";

import {
  aprovarOrcamento,
  aprovarPlanoLegado,
  atualizarOrcamento,
  atualizarStatusOrcamento,
  buscarOrcamento,
  criarOrcamento,
  excluirOrcamento,
  listarOrcamentosPaciente,
  listarOrcamentosGeral,
  listarOrcamentosUnificados,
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
  "/orcamentos/unificados",
  listarOrcamentosUnificados,
);

orcamentoRoutes.post(
  "/orcamentos/unificados/plano-legado/:id/aprovar",
  aprovarPlanoLegado,
);

orcamentoRoutes.post(
  "/orcamentos/:id/aprovar",
  aprovarOrcamento,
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