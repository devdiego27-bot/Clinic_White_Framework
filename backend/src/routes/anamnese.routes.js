import multer from "multer";

import {
  Router,
} from "express";

import {
  autorizarPerfis,
} from "../middlewares/autenticacao.middleware.js";

import {
  baixarPdfAssinadoAnamnese,
  registrarAssinaturaLocalAnamnese,
} from "../controllers/assinatura-local-anamneses.controller.js";

import {
  atualizarAnamnese,
  buscarAnamnese,
  cancelarAnamnese,
  criarAnamnese,
  excluirAnamnese,
  finalizarAnamnese,
  listarAnamneses,
} from "../controllers/anamnese.controller.js";

const anamneseRoutes =
  Router();

/* ASSINATURA_LOCAL_ANAMNESE_UPLOAD */
const uploadAssinaturaAnamnese =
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

function receberAssinaturaAnamnese(
  request,
  response,
  next,
) {
  uploadAssinaturaAnamnese.fields([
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
            "Não foi possível receber os PDFs da anamnese.",
        });
    },
  );
}


anamneseRoutes.get(
  "/pacientes/:pacienteId/anamneses",
  listarAnamneses,
);

anamneseRoutes.post(
  "/pacientes/:pacienteId/anamneses",
  criarAnamnese,
);

anamneseRoutes.get(
  "/anamneses/:id",
  buscarAnamnese,
);

anamneseRoutes.put(
  "/anamneses/:id",
  atualizarAnamnese,
);

anamneseRoutes.delete(
  "/anamneses/:id",
  excluirAnamnese,
);

anamneseRoutes.post(
  "/anamneses/:id/finalizar",
  finalizarAnamnese,
);

anamneseRoutes.post(
  "/anamneses/:id/cancelar",
  cancelarAnamnese,
);

/* ASSINATURA_LOCAL_ANAMNESE_ROTAS */
anamneseRoutes.post(
  "/anamneses/:id/assinatura-local",
  autorizarPerfis(
    "ADMIN",
    "PROFISSIONAL",
  ),
  receberAssinaturaAnamnese,
  registrarAssinaturaLocalAnamnese,
);

anamneseRoutes.get(
  "/anamneses/:id/pdf-assinado-local",
  autorizarPerfis(
    "ADMIN",
    "PROFISSIONAL",
  ),
  baixarPdfAssinadoAnamnese,
);

export default anamneseRoutes;
