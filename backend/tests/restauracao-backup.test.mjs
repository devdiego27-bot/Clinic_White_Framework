// Restauração de backup pelo painel do dono: regras puras (escolha do
// último backup, nome da pasta no Drive, validação do pacote de
// arquivos contra path traversal e mistura entre clínicas).
import assert from "node:assert/strict";
import test from "node:test";

import {
  escolherUltimoBackup,
  nomePastaClinicaDrive,
  validarEntradasTar,
} from "../src/services/restauracao-backup.service.js";

test("nome da pasta no Drive troca barra por hífen (mesma regra do script)", () => {
  assert.equal(nomePastaClinicaDrive("Marcella Caetano"), "Marcella Caetano");
  assert.equal(nomePastaClinicaDrive("Clínica A/B"), "Clínica A-B");
});

test("escolhe a pasta de backup mais recente e ignora o resto", () => {
  assert.equal(
    escolherUltimoBackup([
      "2026-12-11_0300",
      "2026-12-12_1041/",
      "2026-12-12_0300",
      "lixo",
      "_sistema",
    ]),
    "2026-12-12_1041",
  );
  assert.equal(escolherUltimoBackup([]), null);
  assert.equal(escolherUltimoBackup(["qualquer-coisa"]), null);
});

test("pacote de arquivos só pode conter a pasta da própria clínica", () => {
  assert.equal(
    validarEntradasTar(
      ["marcella-caetano/", "marcella-caetano/documentos-assinados/a.pdf"],
      "marcella-caetano",
    ),
    true,
  );
  assert.equal(validarEntradasTar([], "marcella-caetano"), true);
  // Outra clínica, traversal e caminho absoluto são recusados.
  assert.equal(
    validarEntradasTar(["outra-clinica/documentos-assinados/a.pdf"], "marcella-caetano"),
    false,
  );
  assert.equal(
    validarEntradasTar(["marcella-caetano/../outra-clinica/a.pdf"], "marcella-caetano"),
    false,
  );
  assert.equal(
    validarEntradasTar(["/etc/passwd"], "marcella-caetano"),
    false,
  );
  assert.equal(
    validarEntradasTar(["marcella-caetano-maliciosa/a.pdf"], "marcella-caetano"),
    false,
  );
});
