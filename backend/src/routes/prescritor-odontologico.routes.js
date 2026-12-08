import {
  Router,
} from "express";

import {
  atualizarRascunho,
  buscarMedicamentos,
  criarRascunho,
  excluirRascunho,
  listar,
  obterContexto,
  obterPorId,
} from "../controllers/prescritor-odontologico.controller.js";

import {
  exigirAreaOdontologia,
} from "./odontologia.routes.js";

import {
  emitirPrescricao,
} from "../controllers/prescritor-odontologico.controller.js";
const prescritorOdontologicoRoutes =
  Router();

prescritorOdontologicoRoutes.use(
  "/pacientes/:pacienteId/odontologia",
  exigirAreaOdontologia,
);

prescritorOdontologicoRoutes.get(
  "/pacientes/:pacienteId/odontologia/prescritor/contexto",
  obterContexto,
);

prescritorOdontologicoRoutes.get(
  "/pacientes/:pacienteId/odontologia/prescritor/medicamentos",
  buscarMedicamentos,
);

prescritorOdontologicoRoutes.get(
  "/pacientes/:pacienteId/odontologia/prescricoes",
  listar,
);

prescritorOdontologicoRoutes.post(
  "/pacientes/:pacienteId/odontologia/prescricoes",
  criarRascunho,
);

prescritorOdontologicoRoutes.get(
  "/pacientes/:pacienteId/odontologia/prescricoes/:id",
  obterPorId,
);

prescritorOdontologicoRoutes.patch(
  "/pacientes/:pacienteId/odontologia/prescricoes/:id",
  atualizarRascunho,
);

prescritorOdontologicoRoutes.post(
  "/pacientes/:pacienteId/odontologia/prescricoes/:id/emitir",
  emitirPrescricao,
);
prescritorOdontologicoRoutes.delete(
  "/pacientes/:pacienteId/odontologia/prescricoes/:id",
  excluirRascunho,
);

export default prescritorOdontologicoRoutes;