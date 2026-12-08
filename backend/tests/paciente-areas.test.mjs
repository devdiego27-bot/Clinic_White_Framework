// Testes do cadastro de paciente sem area explicita (bug reportado pelo
// Diego na demonstracao: o cadastro exigia pelo menos uma area, mas o
// wizard de Atendimento nao tinha campo para vincular — e o frontend
// enviava areasAtendimento: [], que o backend rejeitava com 400 antes
// do fallback ao ambiente atual ser alcancado).
// Cobrem as funcoes puras, sem banco de dados: a validacao de ponta a
// ponta (POST /pacientes com [] criando com 201) esta no fluxo de
// validacao da demonstracao.

import assert from "node:assert/strict";

import test from "node:test";

import {
  normalizarAreasPaciente,
  resolverAreasCriacaoPaciente,
} from "../src/controllers/paciente.controller.js";

test("normalizarAreasPaciente: lista vazia equivale a ausencia", () => {
  assert.equal(
    normalizarAreasPaciente([]),
    undefined,
  );
});

test("normalizarAreasPaciente: ausente continua ausente", () => {
  assert.equal(
    normalizarAreasPaciente(undefined),
    undefined,
  );
});

test("normalizarAreasPaciente: normaliza e remove duplicadas", () => {
  assert.deepEqual(
    normalizarAreasPaciente([
      "odontologia",
      "ODONTOLOGIA",
      " harmonizacao ",
    ]),
    [
      "ODONTOLOGIA",
      "HARMONIZACAO",
    ],
  );
});

test("normalizarAreasPaciente: area invalida continua rejeitada", () => {
  assert.throws(
    () =>
      normalizarAreasPaciente([
        "ODONTOLOGIA",
        "PEDIATRIA",
      ]),
    /Area de atendimento invalida/,
  );
});

test("normalizarAreasPaciente: nao-lista continua rejeitada", () => {
  assert.throws(
    () => normalizarAreasPaciente("ODONTOLOGIA"),
    /devem ser enviadas em uma lista/,
  );
});

test("resolverAreasCriacaoPaciente: lista vazia usa o ambiente atual", () => {
  assert.deepEqual(
    resolverAreasCriacaoPaciente(
      undefined,
      "ODONTOLOGIA",
    ),
    ["ODONTOLOGIA"],
  );
});

test("resolverAreasCriacaoPaciente: areas explicitas sao respeitadas", () => {
  assert.deepEqual(
    resolverAreasCriacaoPaciente(
      [
        "ODONTOLOGIA",
        "HARMONIZACAO",
      ],
      "ODONTOLOGIA",
    ),
    [
      "ODONTOLOGIA",
      "HARMONIZACAO",
    ],
  );
});

test("criarPaciente: [] normalizado cai no fallback do ambiente atual", () => {
  // O caminho real do controller: normalizar -> resolver.
  const areasSolicitadas = normalizarAreasPaciente([]);

  assert.deepEqual(
    resolverAreasCriacaoPaciente(
      areasSolicitadas,
      "HARMONIZACAO",
    ),
    ["HARMONIZACAO"],
  );
});
