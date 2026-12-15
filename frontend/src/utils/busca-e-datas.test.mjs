// Testes de busca sem acento e data/hora (varredura 9, frente C).
// Rodar: node --test src/utils/busca-e-datas.test.mjs
import assert from "node:assert/strict";
import test from "node:test";
import {
  dataHoraInputValida,
  textoCorrespondeBusca,
} from "./busca-e-datas.ts";

test("busca sem acento casa pelo início da palavra, não substring solta", () => {
  assert.equal(textoCorrespondeBusca("Résina composta", "resina"), true);
  assert.equal(textoCorrespondeBusca("Resina composta", "résina"), true);
  assert.equal(textoCorrespondeBusca("Maria Silva", "maria sil"), true);
  assert.equal(textoCorrespondeBusca("Maria Silva", "silva"), true);
  // Casamento solto antigo: meio de palavra não vale mais.
  assert.equal(textoCorrespondeBusca("Mariana Souza", "ana"), false);
  assert.equal(textoCorrespondeBusca("Harmonização facial", "mar"), false);
  assert.equal(textoCorrespondeBusca("Banana", "ana"), false);
  assert.equal(textoCorrespondeBusca("Maria Silva", ""), true);
  assert.equal(textoCorrespondeBusca("Maria Silva", "maria souza"), false);
});

test("busca de dígitos (telefone/código) casa pelo meio do número", () => {
  assert.equal(textoCorrespondeBusca("(61) 99988-7766", "98877"), true);
  assert.equal(textoCorrespondeBusca("Paciente 12345", "234"), true);
});

test("data/hora rejeita ano 202609 e datas impossíveis", () => {
  assert.equal(dataHoraInputValida("2026-12-14T10:30"), true);
  assert.equal(dataHoraInputValida("202609-12-14T10:30"), false);
  assert.equal(dataHoraInputValida("9999-12-14T10:30"), false);
  assert.equal(dataHoraInputValida("1999-12-14T10:30"), false);
  assert.equal(dataHoraInputValida("2026-02-30T10:30"), false);
  assert.equal(dataHoraInputValida("2026-12-14T25:30"), false);
  assert.equal(dataHoraInputValida(""), false);
  assert.equal(dataHoraInputValida("14/12/2026 10:30"), false);
});

import {
  erroDataAbsurda,
  erroDataNascimento,
  idadePlausivel,
  validadeVencida,
} from "./busca-e-datas.ts";

test("nascimento ano 9999/futuro é recusado e idade nunca é negativa", () => {
  assert.match(erroDataNascimento("9999-01-01"), /válida|futuro/);
  assert.match(erroDataNascimento("2999-01-01"), /futuro|válida/);
  assert.equal(erroDataNascimento("1990-05-10"), null);
  assert.equal(erroDataNascimento(""), null);
  assert.equal(idadePlausivel("9999-01-01"), null);
  assert.equal(typeof idadePlausivel("1990-05-10"), "number");
});

test("validade vencida e data absurda são detectadas", () => {
  assert.equal(validadeVencida("2020-01-01"), true);
  assert.equal(validadeVencida("2099-01-01"), false);
  assert.match(erroDataAbsurda("9999-01-01"), /incorreta/);
  assert.equal(erroDataAbsurda("2027-01-01"), null);
});
