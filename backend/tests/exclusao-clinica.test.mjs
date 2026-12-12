// Exclusão de clínica pelo painel do dono: regra pura de conferência
// de que o banco a apagar é exatamente o da clínica selecionada.
import assert from "node:assert/strict";
import test from "node:test";

import { validarBancoExclusao } from "../src/services/exclusao-clinica.service.js";

test("aceita o banco clinica_<slug> da própria clínica", () => {
  assert.equal(
    validarBancoExclusao(
      "demo",
      "postgresql://framework:segredo@postgres:5432/clinica_demo",
    ),
    "clinica_demo",
  );
  assert.equal(
    validarBancoExclusao(
      "marcella-caetano",
      "postgresql://framework:segredo@postgres:5432/clinica_marcella_caetano",
    ),
    "clinica_marcella_caetano",
  );
});

test("recusa banco de outra clínica, registro, banco base e URL inválida", () => {
  for (const url of [
    "postgresql://framework:segredo@postgres:5432/clinica_outra_clinica",
    "postgresql://framework:segredo@postgres:5432/marcella_registro",
    "postgresql://framework:segredo@postgres:5432/marcella_principal",
    "postgresql://framework:segredo@postgres:5432/postgres",
    "nao-e-url",
    "",
  ]) {
    assert.throws(
      () => validarBancoExclusao("demo", url),
      /não confere/,
      url,
    );
  }
});

test("slug inválido é recusado antes de qualquer coisa", () => {
  for (const slug of ["../demo", "Demo", "demo/clinica", "", "demo clinica"]) {
    assert.throws(
      () =>
        validarBancoExclusao(
          slug,
          "postgresql://framework:segredo@postgres:5432/clinica_demo",
        ),
      undefined,
      slug,
    );
  }
});
