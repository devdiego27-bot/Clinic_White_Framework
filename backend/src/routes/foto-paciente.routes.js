import { Router } from "express";

import {
  atualizarFotoPaciente,
  baixarArquivoFotoPaciente,
  buscarFotoPaciente,
  criarFotoPaciente,
  excluirFotoPaciente,
  listarFotosPaciente,
} from "../controllers/foto-paciente.controller.js";

import uploadFoto from "../middlewares/upload-foto.middleware.js";

const fotoPacienteRoutes = Router();

fotoPacienteRoutes.get(
  "/pacientes/:pacienteId/fotos",
  listarFotosPaciente,
);

fotoPacienteRoutes.post(
  "/pacientes/:pacienteId/fotos",
  uploadFoto.single("arquivo"),
  criarFotoPaciente,
);

fotoPacienteRoutes.get(
  "/fotos/:id/arquivo",
  baixarArquivoFotoPaciente,
);

fotoPacienteRoutes.get(
  "/fotos/:id",
  buscarFotoPaciente,
);

fotoPacienteRoutes.put(
  "/fotos/:id",
  atualizarFotoPaciente,
);

fotoPacienteRoutes.delete(
  "/fotos/:id",
  excluirFotoPaciente,
);

export default fotoPacienteRoutes;