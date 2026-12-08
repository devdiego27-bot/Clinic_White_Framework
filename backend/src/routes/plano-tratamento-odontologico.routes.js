import {
  Router,
} from "express";

import {
  adicionarItemPlanoTratamento,
  atualizarItemPlanoTratamento,
  atualizarPlanoTratamento,
  buscarPlanoTratamento,
  cancelarConclusaoItemPlanoTratamento,
  concluirPlanoTratamento,
  criarPlanoTratamento,
  listarPlanosTratamento,
  obterOpcoesPlanoTratamento,
  removerItemPlanoTratamento,
} from "../controllers/plano-tratamento-odontologico.controller.js";

import { autorizarPerfis } from "../middlewares/autenticacao.middleware.js";

import {
  registrarAceitePlanoTratamento,
} from "../controllers/aceite-plano-tratamento-odontologico.controller.js";

import {
  baixarPdfAssinadoPlanoTratamentoOdontologico,
  receberAssinaturaPlanoTratamentoOdontologico,
  registrarAssinaturaLocalPlanoTratamentoOdontologico,
} from "../controllers/assinatura-local-planos-tratamento-odontologicos.controller.js";

import {
  exigirAreaOdontologia,
} from "./odontologia.routes.js";

const planoTratamentoOdontologicoRoutes =
  Router();

planoTratamentoOdontologicoRoutes.use(
  "/pacientes/:pacienteId/odontologia",
  exigirAreaOdontologia,
);

planoTratamentoOdontologicoRoutes.get(
  "/pacientes/:pacienteId/odontologia/planos-tratamento/opcoes",
  obterOpcoesPlanoTratamento,
);

planoTratamentoOdontologicoRoutes.get(
  "/pacientes/:pacienteId/odontologia/planos-tratamento",
  listarPlanosTratamento,
);

planoTratamentoOdontologicoRoutes.post(
  "/pacientes/:pacienteId/odontologia/planos-tratamento",
  criarPlanoTratamento,
);

planoTratamentoOdontologicoRoutes.get(
  "/pacientes/:pacienteId/odontologia/planos-tratamento/:planoId",
  buscarPlanoTratamento,
);

planoTratamentoOdontologicoRoutes.patch(
  "/pacientes/:pacienteId/odontologia/planos-tratamento/:planoId",
  atualizarPlanoTratamento,
);

planoTratamentoOdontologicoRoutes.post(
  "/pacientes/:pacienteId/odontologia/planos-tratamento/:planoId/itens/:itemId/cancelar-conclusao",
  autorizarPerfis("ADMIN", "PROFISSIONAL"),
  cancelarConclusaoItemPlanoTratamento,
);

planoTratamentoOdontologicoRoutes.post(
  "/pacientes/:pacienteId/odontologia/planos-tratamento/:planoId/concluir",
  concluirPlanoTratamento,
);
planoTratamentoOdontologicoRoutes.post(
  "/pacientes/:pacienteId/odontologia/planos-tratamento/:planoId/aceite",
  registrarAceitePlanoTratamento,
);

planoTratamentoOdontologicoRoutes.post(
  "/pacientes/:pacienteId/odontologia/planos-tratamento/:planoId/assinatura-local",
  receberAssinaturaPlanoTratamentoOdontologico,
  registrarAssinaturaLocalPlanoTratamentoOdontologico,
);

planoTratamentoOdontologicoRoutes.get(
  "/pacientes/:pacienteId/odontologia/planos-tratamento/:planoId/pdf-assinado-local",
  baixarPdfAssinadoPlanoTratamentoOdontologico,
);

planoTratamentoOdontologicoRoutes.post(
  "/pacientes/:pacienteId/odontologia/planos-tratamento/:planoId/itens",
  adicionarItemPlanoTratamento,
);

planoTratamentoOdontologicoRoutes.patch(
  "/pacientes/:pacienteId/odontologia/planos-tratamento/:planoId/itens/:itemId",
  atualizarItemPlanoTratamento,
);

planoTratamentoOdontologicoRoutes.delete(
  "/pacientes/:pacienteId/odontologia/planos-tratamento/:planoId/itens/:itemId",
  removerItemPlanoTratamento,
);

export default planoTratamentoOdontologicoRoutes;
