import multer from "multer";

import {
  Router,
} from "express";

import {
  autorizarPerfis,
} from "../middlewares/autenticacao.middleware.js";

import {
  baixarPdfAssinadoAnamneseOdontologica,
  registrarAssinaturaLocalAnamneseOdontologica,
} from "../controllers/assinatura-local-anamneses-odontologicas.controller.js";

import {
  atualizar,
  cancelar,
  criar,
  excluir,
  finalizar,
  listar,
  listarVersoes,
  obterPorId,
  reabrir,
} from "../controllers/anamnese-odontologica.controller.js";

import {
  exigirAnamneseDoPaciente,
} from "../middlewares/anamnese-odontologica-paciente.middleware.js";

import {
  exigirAreaOdontologia,
} from "./odontologia.routes.js";

const anamneseOdontologicaRoutes =
  Router();

const uploadAssinaturaAnamneseOdontologica =
  multer({
    storage:
      multer.memoryStorage(),

    limits: {
      files:
        2,

      fields:
        5,

      fieldSize:
        64 * 1024,

      fileSize:
        20 * 1024 * 1024,
    },

    fileFilter(
      request,
      file,
      callback,
    ) {
      const campoValido =
        [
          "pdfOriginal",
          "pdfAssinado",
        ].includes(
          file.fieldname,
        );

      const nome =
        String(
          file.originalname ||
          "",
        ).toLowerCase();

      const tipoValido =
        file.mimetype ===
          "application/pdf" ||
        nome.endsWith(
          ".pdf",
        );

      if (
        !campoValido ||
        !tipoValido
      ) {
        callback(
          new Error(
            "Envie somente os dois arquivos PDF esperados.",
          ),
        );

        return;
      }

      callback(
        null,
        true,
      );
    },
  });

function receberAssinaturaAnamneseOdontologica(
  request,
  response,
  next,
) {
  uploadAssinaturaAnamneseOdontologica.fields([
    {
      name:
        "pdfOriginal",

      maxCount:
        1,
    },

    {
      name:
        "pdfAssinado",

      maxCount:
        1,
    },
  ])(
    request,
    response,
    (
      error,
    ) => {
      if (!error) {
        next();
        return;
      }

      return response
        .status(400)
        .json({
          erro:
            error.message ||
            "Não foi possível receber os PDFs da anamnese odontológica.",

          codigo:
            "UPLOAD_PDF_ANAMNESE_ODONTOLOGICA_INVALIDO",
        });
    },
  );
}

anamneseOdontologicaRoutes.use(
  "/pacientes/:pacienteId/odontologia",
  exigirAreaOdontologia,
);

anamneseOdontologicaRoutes.get(
  "/pacientes/:pacienteId/odontologia/anamneses",
  listar,
);

anamneseOdontologicaRoutes.post(
  "/pacientes/:pacienteId/odontologia/anamneses",
  criar,
);

anamneseOdontologicaRoutes.get(
  "/pacientes/:pacienteId/odontologia/anamneses/:id",
  exigirAnamneseDoPaciente,
  obterPorId,
);

anamneseOdontologicaRoutes.get(
  "/pacientes/:pacienteId/odontologia/anamneses/:id/versoes",
  exigirAnamneseDoPaciente,
  listarVersoes,
);

anamneseOdontologicaRoutes.patch(
  "/pacientes/:pacienteId/odontologia/anamneses/:id",
  exigirAnamneseDoPaciente,
  atualizar,
);

anamneseOdontologicaRoutes.post(
  "/pacientes/:pacienteId/odontologia/anamneses/:id/finalizar",
  exigirAnamneseDoPaciente,
  finalizar,
);

anamneseOdontologicaRoutes.post(
  "/pacientes/:pacienteId/odontologia/anamneses/:id/reabrir",
  exigirAnamneseDoPaciente,
  reabrir,
);

anamneseOdontologicaRoutes.post(
  "/pacientes/:pacienteId/odontologia/anamneses/:id/cancelar",
  exigirAnamneseDoPaciente,
  cancelar,
);

anamneseOdontologicaRoutes.post(
  "/pacientes/:pacienteId/odontologia/anamneses/:id/assinatura-local",
  autorizarPerfis(
    "ADMIN",
    "PROFISSIONAL",
  ),
  exigirAnamneseDoPaciente,
  receberAssinaturaAnamneseOdontologica,
  registrarAssinaturaLocalAnamneseOdontologica,
);

anamneseOdontologicaRoutes.get(
  "/pacientes/:pacienteId/odontologia/anamneses/:id/pdf-assinado-local",
  autorizarPerfis(
    "ADMIN",
    "PROFISSIONAL",
  ),
  exigirAnamneseDoPaciente,
  baixarPdfAssinadoAnamneseOdontologica,
);

anamneseOdontologicaRoutes.delete(
  "/pacientes/:pacienteId/odontologia/anamneses/:id",
  exigirAnamneseDoPaciente,
  excluir,
);

export default anamneseOdontologicaRoutes;