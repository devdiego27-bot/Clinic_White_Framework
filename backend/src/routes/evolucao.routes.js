import {
  baixarPdfAssinadoEvolucao,
  registrarAssinaturaLocalEvolucao,
} from "../controllers/assinatura-local-evolucoes.controller.js";
import {
  Router,
} from "express";

import multer from "multer";

import {
  atualizarEvolucao,
  buscarEvolucao,
  cancelarEvolucao,
  criarEvolucao,
  excluirEvolucao,
  finalizarEvolucao,
  listarEvolucoes,
} from "../controllers/evolucao.controller.js";

/*
 * EVOLUCAO_CLINICA_V2_ROTAS
 */

const evolucaoRoutes =
  Router();
/*
 * ASSINATURA_LOCAL_EVOLUCAO_UPLOAD
 */
const uploadAssinaturaEvolucao =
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
      const nomeArquivo =
        String(
          file.originalname ||
          "",
        ).toLowerCase();

      const campoValido =
        file.fieldname ===
          "pdfOriginal" ||
        file.fieldname ===
          "pdfAssinado";

      const pdfValido =
        file.mimetype ===
          "application/pdf" ||
        nomeArquivo.endsWith(
          ".pdf",
        );

      if (
        !campoValido ||
        !pdfValido
      ) {
        callback(
          new Error(
            "Envie somente os arquivos PDF esperados.",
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

function receberAssinaturaEvolucao(
  request,
  response,
  next,
) {
  uploadAssinaturaEvolucao.fields([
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
            "Não foi possível receber os PDFs da evolução.",
        });
    },
  );
}
/*
 * ASSINATURA_LOCAL_EVOLUCAO_UPLOAD_FIM
 */

evolucaoRoutes.get(
  "/pacientes/:pacienteId/evolucoes",
  listarEvolucoes,
);

evolucaoRoutes.post(
  "/pacientes/:pacienteId/evolucoes",
  criarEvolucao,
);

evolucaoRoutes.post(
  "/evolucoes/:id/finalizar",
  finalizarEvolucao,
);

evolucaoRoutes.post(
  "/evolucoes/:id/cancelar",
  cancelarEvolucao,
);

evolucaoRoutes.get(
  "/evolucoes/:id",
  buscarEvolucao,
);

evolucaoRoutes.put(
  "/evolucoes/:id",
  atualizarEvolucao,
);

evolucaoRoutes.delete(
  "/evolucoes/:id",
  excluirEvolucao,
);

/*
 * ASSINATURA_LOCAL_EVOLUCAO_ROTAS
 */
evolucaoRoutes.post(
  "/evolucoes/:id/assinatura-local",
  receberAssinaturaEvolucao,
  registrarAssinaturaLocalEvolucao,
);

evolucaoRoutes.get(
  "/evolucoes/:id/pdf-assinado-local",
  baixarPdfAssinadoEvolucao,
);
/*
 * ASSINATURA_LOCAL_EVOLUCAO_ROTAS_FIM
 */
export default evolucaoRoutes;