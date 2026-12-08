import {
  Router,
} from "express";

import {
  atualizarContaReceber,
  buscarContaReceber,
  cancelarContaReceber,
  criarContaReceber,
  estornarPagamento,
  excluirContaReceber,
  listarContasPaciente,
  registrarPagamento,
  resumoFinanceiroPaciente,
} from "../controllers/financeiro.controller.js";

const financeiroRoutes =
  Router();

financeiroRoutes.get(
  "/pacientes/:pacienteId/financeiro/resumo",
  resumoFinanceiroPaciente,
);

financeiroRoutes.get(
  "/pacientes/:pacienteId/contas-receber",
  listarContasPaciente,
);

financeiroRoutes.post(
  "/pacientes/:pacienteId/contas-receber",
  criarContaReceber,
);

financeiroRoutes.get(
  "/contas-receber/:id",
  buscarContaReceber,
);

financeiroRoutes.put(
  "/contas-receber/:id",
  atualizarContaReceber,
);

financeiroRoutes.patch(
  "/contas-receber/:id/cancelar",
  cancelarContaReceber,
);

financeiroRoutes.delete(
  "/contas-receber/:id",
  excluirContaReceber,
);

financeiroRoutes.post(
  "/parcelas-receber/:parcelaId/pagamentos",
  registrarPagamento,
);

financeiroRoutes.patch(
  "/pagamentos-receber/:id/estornar",
  estornarPagamento,
);

export default financeiroRoutes;