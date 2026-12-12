// Atualização da base pelo painel do dono: regras puras (comparação de
// migrations aplicadas/pendentes/falhadas e conferência de que o banco
// alvo é exatamente o da clínica selecionada).
import assert from "node:assert/strict";
import test from "node:test";

import {
  compararMigrations,
  validarBancoClinica,
} from "../src/services/atualizacao-base.service.js";

const DISPONIVEIS = [
  "20261207_baseline_framework",
  "20261209_ortodontia",
  "20261211_laboratorio_protese",
];

test("base em dia: todas aplicadas, nenhuma pendente", () => {
  const estado = compararMigrations(
    DISPONIVEIS,
    DISPONIVEIS.map((nome) => ({
      migration_name: nome,
      finished_at: new Date("2026-12-11T10:00:00Z"),
      rolled_back_at: null,
    })),
  );
  assert.equal(estado.aplicadas.length, 3);
  assert.deepEqual(estado.pendentes, []);
  assert.deepEqual(estado.falhadas, []);
});

test("pendentes são as do código que o banco ainda não aplicou", () => {
  const estado = compararMigrations(DISPONIVEIS, [
    {
      migration_name: "20261207_baseline_framework",
      finished_at: new Date("2026-12-07T10:00:00Z"),
      rolled_back_at: null,
    },
  ]);
  assert.deepEqual(estado.pendentes, [
    "20261209_ortodontia",
    "20261211_laboratorio_protese",
  ]);
  assert.equal(estado.aplicadas[0].nome, "20261207_baseline_framework");
});

test("migration falhada (começou e não concluiu) é sinalizada", () => {
  const estado = compararMigrations(DISPONIVEIS, [
    {
      migration_name: "20261207_baseline_framework",
      finished_at: new Date("2026-12-07T10:00:00Z"),
      rolled_back_at: null,
    },
    {
      migration_name: "20261209_ortodontia",
      finished_at: null,
      rolled_back_at: null,
    },
  ]);
  assert.deepEqual(estado.falhadas, ["20261209_ortodontia"]);
  assert.ok(estado.pendentes.includes("20261209_ortodontia"));
});

test("revertida não conta como aplicada nem como falhada", () => {
  const estado = compararMigrations(DISPONIVEIS, [
    {
      migration_name: "20261209_ortodontia",
      finished_at: null,
      rolled_back_at: new Date("2026-12-09T10:00:00Z"),
    },
  ]);
  assert.deepEqual(estado.falhadas, []);
  assert.ok(estado.pendentes.includes("20261209_ortodontia"));
});

test("banco sem nenhum registro: tudo pendente", () => {
  const estado = compararMigrations(DISPONIVEIS, []);
  assert.deepEqual(estado.pendentes, DISPONIVEIS);
  assert.deepEqual(estado.aplicadas, []);
});

test("só atualiza o banco clinica_<slug> da própria clínica", () => {
  assert.equal(
    validarBancoClinica(
      "marcella-caetano",
      "postgresql://framework:segredo@postgres:5432/clinica_marcella_caetano",
    ),
    "clinica_marcella_caetano",
  );
  // Outra clínica, registro e banco base são recusados.
  for (const url of [
    "postgresql://framework:segredo@postgres:5432/clinica_outra_clinica",
    "postgresql://framework:segredo@postgres:5432/marcella_registro",
    "postgresql://framework:segredo@postgres:5432/marcella_principal",
    "nao-e-url",
  ]) {
    assert.throws(
      () => validarBancoClinica("marcella-caetano", url),
      /não confere/,
    );
  }
});
