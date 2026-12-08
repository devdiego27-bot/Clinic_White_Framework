import { Router } from "express";

import {
  obterDashboardPacientes,
} from "../controllers/dashboard-pacientes.controller.js";

import {
  atualizarPaciente,
  buscarPaciente,
  criarPaciente,
  excluirPaciente,
  listarOpcoesPaciente,
  listarPacientes,
} from "../controllers/paciente.controller.js";

const pacienteRoutes = Router();

pacienteRoutes.get(
  "/dashboard/geral",
  obterDashboardPacientes,
);

pacienteRoutes.get(
  "/opcoes/cadastro",
  listarOpcoesPaciente,
);

pacienteRoutes.get(
  "/",
  listarPacientes,
);

pacienteRoutes.get(
  "/:id",
  buscarPaciente,
);

pacienteRoutes.post(
  "/",
  criarPaciente,
);

pacienteRoutes.put(
  "/:id",
  atualizarPaciente,
);

pacienteRoutes.delete(
  "/:id",
  excluirPaciente,
);

export default pacienteRoutes;
