// Separação de arquivos por clínica (2026-12-12): escrita sempre em
// storage/<slug>/..., leitura isolada por clínica com fallback legado.

import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";

const raiz = await fs.mkdtemp(
  path.join(os.tmpdir(), "arquivos-clinica-"),
);
process.env.ARQUIVOS_STORAGE_DIR = raiz;

const {
  caminhoArquivoClinicaAtual,
  garantirPastaClinica,
  gravarArquivoClinicaAtual,
  pastaClinica,
  resolverArquivoClinicaAtual,
  slugClinicaAtual,
} = await import("../src/lib/arquivos-clinica.js");
const { executarComContextoTenant } = await import(
  "../src/lib/contexto-tenant.js"
);

const comoClinica = (slug, fn) =>
  executarComContextoTenant({ tenant: { slug } }, fn);

test("escrita vai para storage/<slug>/<subpasta>/", async () => {
  const caminho = await comoClinica("clinica-a", () =>
    gravarArquivoClinicaAtual(
      "documentos-assinados",
      "doc-a.pdf",
      Buffer.from("A"),
    ),
  );
  assert.equal(
    caminho,
    path.join(raiz, "clinica-a", "documentos-assinados", "doc-a.pdf"),
  );
  assert.equal(await fs.readFile(caminho, "utf8"), "A");
});

test("clínica B não resolve arquivo da clínica A", async () => {
  const resolvido = await comoClinica("clinica-b", () =>
    resolverArquivoClinicaAtual("documentos-assinados", "doc-a.pdf"),
  );
  assert.equal(resolvido, null);
});

test("clínica A resolve o próprio arquivo", async () => {
  const resolvido = await comoClinica("clinica-a", () =>
    resolverArquivoClinicaAtual("documentos-assinados", "doc-a.pdf"),
  );
  assert.equal(
    resolvido,
    path.join(raiz, "clinica-a", "documentos-assinados", "doc-a.pdf"),
  );
});

test("arquivo legado na pasta compartilhada continua legível", async () => {
  const pastaLegada = path.join(raiz, "documentos-assinados");
  await fs.mkdir(pastaLegada, { recursive: true });
  await fs.writeFile(path.join(pastaLegada, "doc-antigo.pdf"), "legado");

  const resolvido = await comoClinica("clinica-a", () =>
    resolverArquivoClinicaAtual(
      "documentos-assinados",
      "doc-antigo.pdf",
    ),
  );
  assert.equal(resolvido, path.join(pastaLegada, "doc-antigo.pdf"));
});

test("pasta da clínica tem prioridade sobre a legada", async () => {
  await comoClinica("clinica-a", () =>
    gravarArquivoClinicaAtual(
      "documentos-assinados",
      "doc-antigo.pdf",
      Buffer.from("novo"),
    ),
  );
  const resolvido = await comoClinica("clinica-a", () =>
    resolverArquivoClinicaAtual(
      "documentos-assinados",
      "doc-antigo.pdf",
    ),
  );
  assert.equal(
    resolvido,
    path.join(
      raiz,
      "clinica-a",
      "documentos-assinados",
      "doc-antigo.pdf",
    ),
  );
});

test("path traversal no nome é rejeitado", async () => {
  await assert.rejects(
    comoClinica("clinica-a", () =>
      resolverArquivoClinicaAtual(
        "documentos-assinados",
        "../clinica-b/documentos-assinados/doc-a.pdf",
      ),
    ),
    /Nome de arquivo inválido/,
  );
  assert.throws(
    () =>
      comoClinica("clinica-a", () =>
        caminhoArquivoClinicaAtual("uploads", "..\\segredo.txt"),
      ),
    /Nome de arquivo inválido/,
  );
});

test("sem tenant resolvido, escrita é recusada", async () => {
  assert.throws(() => slugClinicaAtual(), /Clínica não resolvida/);
  await assert.rejects(
    gravarArquivoClinicaAtual("documentos-assinados", "x.pdf", "x"),
    /Clínica não resolvida/,
  );
});

test("slug inválido é recusado", () => {
  assert.throws(() => pastaClinica("../fora"), /Clínica não resolvida/);
  assert.throws(() => pastaClinica("Clinica A"), /Clínica não resolvida/);
});

test("garantirPastaClinica cria storage/<slug>/", async () => {
  const pasta = await garantirPastaClinica("clinica-nova");
  assert.equal(pasta, path.join(raiz, "clinica-nova"));
  const stat = await fs.stat(pasta);
  assert.ok(stat.isDirectory());
});
