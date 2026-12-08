import path from "node:path";

import multer from "multer";

const LIMITE_ARQUIVO =
  10 * 1024 * 1024;

const extensoesPermitidas =
  new Set([
    ".jpg",
    ".jpeg",
    ".png",
    ".webp",
    ".heic",
    ".heif",
  ]);

const tiposPermitidos =
  new Set([
    "image/jpeg",
    "image/png",
    "image/webp",
    "image/heic",
    "image/heif",
  ]);

function filtrarArquivo(
  request,
  file,
  callback,
) {
  const extensao =
    path
      .extname(
        file.originalname,
      )
      .toLowerCase();

  const tipoValido =
    tiposPermitidos.has(
      file.mimetype,
    ) &&
    extensoesPermitidas.has(
      extensao,
    );

  if (!tipoValido) {
    return callback(
      new Error(
        "Formato inválido. Envie JPG, JPEG, PNG, WEBP, HEIC ou HEIF.",
      ),
    );
  }

  return callback(
    null,
    true,
  );
}

/*
 * memoryStorage e intencional:
 * - producao envia o buffer diretamente ao Supabase Storage privado;
 * - development/homologacao podem manter fallback local controlado no controller;
 * - evita depender de disco persistente do servidor web.
 */
const uploadFoto =
  multer({
    storage:
      multer.memoryStorage(),

    fileFilter:
      filtrarArquivo,

    limits: {
      fileSize:
        LIMITE_ARQUIVO,
      files:
        1,
    },
  });

export default uploadFoto;
