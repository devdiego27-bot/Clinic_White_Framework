import {
  Router,
} from "express";

import {
  atualizarDente,
  atualizarOdontograma,
  atualizarProntuario,
  buscarOdontograma,
  buscarProntuario,
  criarOdontograma,
  criarProntuario,
  listarHistorico,
  listarOdontogramas,
  salvarFace,
} from "../controllers/odontologia.controller.js";

function exigirAreaOdontologia(
  request,
  response,
  next,
) {
  const areaAtiva =
    request.areaAtiva ||
    request.contextoClinica
      ?.areaAtiva;

  if (
    areaAtiva !==
    "ODONTOLOGIA"
  ) {
    return response
      .status(403)
      .json({
        erro:
          "O módulo odontológico somente pode ser acessado no ambiente de Odontologia.",

        codigo:
          "AREA_ODONTOLOGIA_OBRIGATORIA",
      });
  }

  return next();
}

const odontologiaRoutes =
  Router();

odontologiaRoutes.use(
  "/pacientes/:pacienteId/odontologia",
  exigirAreaOdontologia,
);

odontologiaRoutes.get(
  "/pacientes/:pacienteId/odontologia/prontuario",
  buscarProntuario,
);

odontologiaRoutes.post(
  "/pacientes/:pacienteId/odontologia/prontuario",
  criarProntuario,
);

odontologiaRoutes.patch(
  "/pacientes/:pacienteId/odontologia/prontuario",
  atualizarProntuario,
);

odontologiaRoutes.get(
  "/pacientes/:pacienteId/odontologia/odontogramas",
  listarOdontogramas,
);

odontologiaRoutes.post(
  "/pacientes/:pacienteId/odontologia/odontogramas",
  criarOdontograma,
);

odontologiaRoutes.get(
  "/pacientes/:pacienteId/odontologia/odontogramas/:odontogramaId",
  buscarOdontograma,
);

odontologiaRoutes.patch(
  "/pacientes/:pacienteId/odontologia/odontogramas/:odontogramaId",
  atualizarOdontograma,
);

odontologiaRoutes.patch(
  "/pacientes/:pacienteId/odontologia/odontogramas/:odontogramaId/dentes/:denteId",
  atualizarDente,
);

odontologiaRoutes.put(
  "/pacientes/:pacienteId/odontologia/odontogramas/:odontogramaId/dentes/:denteId/faces/:face",
  salvarFace,
);

odontologiaRoutes.get(
  "/pacientes/:pacienteId/odontologia/odontogramas/:odontogramaId/historico",
  listarHistorico,
);

export {
  exigirAreaOdontologia,
};

export default odontologiaRoutes;