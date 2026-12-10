// Criptografia de segredos guardados no banco (tokens da Meta etc.).
//
// Mesmo padrão do módulo de Marketing (`services/marketing-meta.service.js`):
// AES-256-GCM, chave derivada com SHA-256 de META_TOKEN_ENCRYPTION_KEY, e o
// valor guardado no formato `v1.<iv>.<tag>.<dados>` (tudo base64url).
// Centralizado aqui para que WhatsApp Business e Marketing usem o mesmo
// formato — um token criptografado por um continua legível pelo outro.
//
// A chave vem de variável de ambiente do backend (nunca do banco, nunca do
// frontend). Sem ela, nada que dependa de segredo funciona — e o erro diz
// isso claramente em vez de falhar silenciosamente. Trocar a chave invalida
// todos os segredos guardados: as clínicas precisam reconectar.

import crypto from "node:crypto";

function obterChaveCriptografia() {
  const segredo = String(
    process.env.META_TOKEN_ENCRYPTION_KEY || "",
  ).trim();

  if (!segredo) {
    throw new Error(
      "META_TOKEN_ENCRYPTION_KEY nao configurada.",
    );
  }

  return crypto
    .createHash("sha256")
    .update(segredo)
    .digest();
}

export function chaveCriptografiaConfigurada() {
  return Boolean(
    String(
      process.env.META_TOKEN_ENCRYPTION_KEY || "",
    ).trim(),
  );
}

export function criptografarSegredo(valor) {
  const texto = String(valor || "");

  if (!texto) {
    throw new Error(
      "Nenhum valor para criptografar.",
    );
  }

  const iv = crypto.randomBytes(12);

  const cipher = crypto.createCipheriv(
    "aes-256-gcm",
    obterChaveCriptografia(),
    iv,
  );

  const criptografado = Buffer.concat([
    cipher.update(texto, "utf8"),
    cipher.final(),
  ]);

  const tag = cipher.getAuthTag();

  return [
    "v1",
    iv.toString("base64url"),
    tag.toString("base64url"),
    criptografado.toString("base64url"),
  ].join(".");
}

export function descriptografarSegredo(valor) {
  if (!valor) {
    throw new Error(
      "Nenhum segredo guardado.",
    );
  }

  const [
    versao,
    ivTexto,
    tagTexto,
    dadosTexto,
  ] = String(valor).split(".");

  if (
    versao !== "v1" ||
    !ivTexto ||
    !tagTexto ||
    !dadosTexto
  ) {
    throw new Error(
      "Formato do segredo invalido.",
    );
  }

  const decipher = crypto.createDecipheriv(
    "aes-256-gcm",
    obterChaveCriptografia(),
    Buffer.from(ivTexto, "base64url"),
  );

  decipher.setAuthTag(
    Buffer.from(tagTexto, "base64url"),
  );

  return Buffer.concat([
    decipher.update(
      Buffer.from(dadosTexto, "base64url"),
    ),
    decipher.final(),
  ]).toString("utf8");
}

// Gera um verify token para o webhook da Meta (string aleatória que o
// dono copia para o painel da Meta; não é credencial de API).
export function gerarVerifyToken() {
  return crypto
    .randomBytes(16)
    .toString("hex");
}
