import {
  Router,
} from "express";

import {
  obterDashboardFinanceiro,
} from "../controllers/dashboard-financeiro.controller.js";

const dashboardFinanceiroRoutes =
  Router();

dashboardFinanceiroRoutes.get(
  "/financeiro/dashboard",
  obterDashboardFinanceiro,
);

export default dashboardFinanceiroRoutes;