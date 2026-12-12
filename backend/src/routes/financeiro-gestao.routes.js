import {
  Router,
} from "express";

import {
  alterarStatusCategoriaFinanceira,
  atualizarCategoriaFinanceira,
  buscarCategoriaFinanceira,
  criarCategoriaFinanceira,
  excluirCategoriaFinanceira,
  listarCategoriasFinanceiras,
} from "../controllers/categorias-financeiras.controller.js";

import {
  obterDre,
  obterFluxoCaixa,
} from "../controllers/fluxo-caixa-dre.controller.js";

import {
  atualizarContaPagar,
  buscarContaPagar,
  cancelarContaPagar,
  criarContaPagar,
  estornarPagamentoPagar,
  excluirContaPagar,
  listarContasPagar,
  registrarPagamentoParcela,
} from "../controllers/contas-pagar.controller.js";

import {
  alterarStatusFornecedor,
  atualizarFornecedor,
  buscarFornecedor,
  criarFornecedor,
  excluirFornecedor,
  listarFornecedores,
} from "../controllers/fornecedores.controller.js";

import {
  autenticarUsuario,
  autorizarPerfis,
} from "../middlewares/autenticacao.middleware.js";

import {
  buscarContaReceber,
  listarContasReceberGestao,
  registrarPagamento,
} from "../controllers/financeiro.controller.js";

const financeiroGestaoRoutes =
  Router();

financeiroGestaoRoutes.use(
  autenticarUsuario,
);

financeiroGestaoRoutes.use(
  autorizarPerfis(
    "ADMIN",
    "FINANCEIRO",
  ),
);

/*
 * Categorias financeiras.
 */
financeiroGestaoRoutes.get(
  "/categorias",
  listarCategoriasFinanceiras,
);

financeiroGestaoRoutes.post(
  "/categorias",
  criarCategoriaFinanceira,
);

financeiroGestaoRoutes.get(
  "/categorias/:id",
  buscarCategoriaFinanceira,
);

financeiroGestaoRoutes.put(
  "/categorias/:id",
  atualizarCategoriaFinanceira,
);

financeiroGestaoRoutes.patch(
  "/categorias/:id/status",
  alterarStatusCategoriaFinanceira,
);

financeiroGestaoRoutes.delete(
  "/categorias/:id",
  autorizarPerfis(
    "ADMIN",
  ),
  excluirCategoriaFinanceira,
);

/*
 * Fornecedores.
 */
financeiroGestaoRoutes.get(
  "/fornecedores",
  listarFornecedores,
);

financeiroGestaoRoutes.post(
  "/fornecedores",
  criarFornecedor,
);

financeiroGestaoRoutes.get(
  "/fornecedores/:id",
  buscarFornecedor,
);

financeiroGestaoRoutes.put(
  "/fornecedores/:id",
  atualizarFornecedor,
);

financeiroGestaoRoutes.patch(
  "/fornecedores/:id/status",
  alterarStatusFornecedor,
);

financeiroGestaoRoutes.delete(
  "/fornecedores/:id",
  autorizarPerfis(
    "ADMIN",
  ),
  excluirFornecedor,
);

/*
 * Contas a pagar.
 */
financeiroGestaoRoutes.get(
  "/contas-pagar",
  listarContasPagar,
);

financeiroGestaoRoutes.post(
  "/contas-pagar",
  criarContaPagar,
);

financeiroGestaoRoutes.get(
  "/contas-pagar/:id",
  buscarContaPagar,
);

financeiroGestaoRoutes.put(
  "/contas-pagar/:id",
  atualizarContaPagar,
);

financeiroGestaoRoutes.patch(
  "/contas-pagar/:id/cancelar",
  cancelarContaPagar,
);

financeiroGestaoRoutes.delete(
  "/contas-pagar/:id",
  autorizarPerfis(
    "ADMIN",
  ),
  excluirContaPagar,
);

/*
 * Pagamentos de contas a pagar.
 */
financeiroGestaoRoutes.post(
  "/parcelas-pagar/:parcelaId/pagamentos",
  registrarPagamentoParcela,
);

financeiroGestaoRoutes.patch(
  "/pagamentos-pagar/:id/estornar",
  estornarPagamentoPagar,
);

/*
 * Fluxo de caixa e DRE gerencial (Parte 3).
 *
 * Dados reais de contas a receber/pagar e movimentações
 * do período consultado.
 */
/*
 * Contas a receber (Gestão Financeira): listagem com filtros e baixa
 * de pagamento — mesmos dados da aba Financeiro do paciente.
 */
financeiroGestaoRoutes.get(
  "/contas-receber",
  listarContasReceberGestao,
);

financeiroGestaoRoutes.get(
  "/contas-receber/:id",
  buscarContaReceber,
);

financeiroGestaoRoutes.post(
  "/parcelas-receber/:parcelaId/pagamentos",
  registrarPagamento,
);

financeiroGestaoRoutes.get(
  "/fluxo-caixa",
  obterFluxoCaixa,
);

financeiroGestaoRoutes.get(
  "/dre",
  obterDre,
);

export default financeiroGestaoRoutes;