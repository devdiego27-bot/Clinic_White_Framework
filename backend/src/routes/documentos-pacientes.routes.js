import multer from "multer";

import {
  Router,
} from "express";

import {
  autenticarUsuario,
  autorizarPerfis,
} from "../middlewares/autenticacao.middleware.js";

import {
  buscarMedicamentosDocumentos,
  cancelarDocumentoPaciente,
  emitirDocumentoPaciente,
  listarDocumentosPaciente,
  previaDocumentoPaciente,
} from "../controllers/documentos-pacientes.controller.js";

import {
  assinarDocumentoA1,
  baixarPdfAssinado,
  obterStatusAssinadorA3,
} from "../controllers/assinatura-digital-documentos.controller.js";

import {
  baixarPdfAssinadoLocal,
  obterConfiguracaoAssinadorLocal,
  registrarAssinaturaLocal,
} from "../controllers/assinatura-local-documentos.controller.js";

const router = Router();

/* ASSINADOR_LOCAL_WINDOWS_MIDDLEWARE */
const uploadAssinaturaWindows =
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
      const nome =
        String(
          file.originalname ||
          "",
        ).toLowerCase();

      const campoValido =
        file.fieldname ===
          "pdfOriginal" ||
        file.fieldname ===
          "pdfAssinado";

      const arquivoPdf =
        file.mimetype ===
          "application/pdf" ||
        nome.endsWith(
          ".pdf",
        );

      if (
        !campoValido ||
        !arquivoPdf
      ) {
        const erro =
          new Error(
            "Somente arquivos PDF são permitidos.",
          );

        erro.status =
          422;

        callback(
          erro,
        );

        return;
      }

      callback(
        null,
        true,
      );
    },
  })
    .fields([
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
    ]);

function receberAssinaturaWindows(
  request,
  response,
  next,
) {
  uploadAssinaturaWindows(
    request,
    response,
    (erro) => {
      if (!erro) {
        next();
        return;
      }

      response
        .status(
          erro.status ||
          (
            erro instanceof
            multer.MulterError
              ? 413
              : 422
          ),
        )
        .json({
          erro:
            erro.message ||
            "Não foi possível receber os PDFs.",
        });
    },
  );
}


/* INTEGRACAO_ASSINATURA_DIGITAL_UPLOAD_INICIO */
const uploadAssinaturaA1 =
  multer({
    storage:
      multer.memoryStorage(),

    limits: {
      files:
        2,

      fields:
        3,

      fieldSize:
        2048,

      fileSize:
        20 * 1024 * 1024,
    },

    fileFilter(
      request,
      file,
      callback,
    ) {
      const nome =
        String(
          file.originalname ||
          "",
        ).toLowerCase();

      if (
        file.fieldname === "pdf"
      ) {
        const valido =
          file.mimetype ===
            "application/pdf" ||
          nome.endsWith(
            ".pdf",
          );

        if (!valido) {
          const erro =
            new Error(
              "O documento enviado precisa ser um PDF.",
            );

          erro.status =
            422;

          callback(
            erro,
          );

          return;
        }

        callback(
          null,
          true,
        );

        return;
      }

      if (
        file.fieldname ===
        "certificado"
      ) {
        const valido =
          nome.endsWith(
            ".pfx",
          ) ||
          nome.endsWith(
            ".p12",
          );

        if (!valido) {
          const erro =
            new Error(
              "O certificado precisa estar no formato PFX ou P12.",
            );

          erro.status =
            422;

          callback(
            erro,
          );

          return;
        }

        callback(
          null,
          true,
        );

        return;
      }

      const erro =
        new Error(
          "Campo de arquivo não permitido.",
        );

      erro.status =
        422;

      callback(
        erro,
      );
    },
  })
    .fields([
      {
        name:
          "pdf",

        maxCount:
          1,
      },

      {
        name:
          "certificado",

        maxCount:
          1,
      },
    ]);

function receberArquivosAssinaturaA1(
  request,
  response,
  next,
) {
  uploadAssinaturaA1(
    request,
    response,
    (error) => {
      if (!error) {
        next();
        return;
      }

      const status =
        error.status ||
        (
          error instanceof
          multer.MulterError
            ? 413
            : 422
        );

      response
        .status(
          status,
        )
        .json({
          erro:
            error.message ||
            "Não foi possível receber os arquivos.",
        });
    },
  );
}
/* INTEGRACAO_ASSINATURA_DIGITAL_UPLOAD_FIM */



/* ASSINADOR_LOCAL_WINDOWS_ROTAS */
router.get(
  "/assinatura-local/configuracao",
  autenticarUsuario,
  autorizarPerfis(
    "ADMIN",
    "PROFISSIONAL",
  ),
  obterConfiguracaoAssinadorLocal,
);

router.post(
  "/:id/assinatura-local",
  autenticarUsuario,
  autorizarPerfis(
    "ADMIN",
    "PROFISSIONAL",
  ),
  receberAssinaturaWindows,
  registrarAssinaturaLocal,
);

router.get(
  "/:id/pdf-assinado-local",
  autenticarUsuario,
  autorizarPerfis(
    "ADMIN",
    "PROFISSIONAL",
  ),
  baixarPdfAssinadoLocal,
);

router.use(
  autenticarUsuario,
);

router.get(
  "/paciente/:pacienteId",
  autorizarPerfis(
    "ADMIN",
    "RECEPCAO",
    "PROFISSIONAL",
    "FINANCEIRO",
  ),
  listarDocumentosPaciente,
);

router.post(
  "/paciente/:pacienteId",
  autorizarPerfis(
    "ADMIN",
    "RECEPCAO",
    "PROFISSIONAL",
  ),
  emitirDocumentoPaciente,
);

// Catálogo de medicamentos em Documentos nas duas áreas
// (seed idempotente sob demanda; varredura 13).
router.get(
  "/paciente/:pacienteId/medicamentos",
  autorizarPerfis(
    "ADMIN",
    "RECEPCAO",
    "PROFISSIONAL",
  ),
  buscarMedicamentosDocumentos,
);

// Prévia do modelo selecionado (HTML real do modelo, sem emitir).
router.post(
  "/paciente/:pacienteId/previa",
  autorizarPerfis(
    "ADMIN",
    "RECEPCAO",
    "PROFISSIONAL",
  ),
  previaDocumentoPaciente,
);

router.patch(
  "/:id/cancelar",
  autorizarPerfis(
    "ADMIN",
    "PROFISSIONAL",
  ),
  cancelarDocumentoPaciente,
);


/* INTEGRACAO_ASSINATURA_DIGITAL_ROTAS_INICIO */
router.get(
  "/assinatura-digital/a3/status",
  autorizarPerfis(
    "ADMIN",
    "PROFISSIONAL",
  ),
  obterStatusAssinadorA3,
);

router.post(
  "/:id/assinatura-digital/a1",
  autorizarPerfis(
    "ADMIN",
    "PROFISSIONAL",
  ),
  receberArquivosAssinaturaA1,
  assinarDocumentoA1,
);

router.get(
  "/:id/pdf-assinado",
  autorizarPerfis(
    "ADMIN",
    "RECEPCAO",
    "PROFISSIONAL",
    "FINANCEIRO",
  ),
  baixarPdfAssinado,
);
/* INTEGRACAO_ASSINATURA_DIGITAL_ROTAS_FIM */

export default router;