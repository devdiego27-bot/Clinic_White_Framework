import test from "node:test";
import assert from "node:assert/strict";
import {
  escopoAreaRegistro,
  registroAgendaDaArea,
  rotuloEscopoArea,
} from "./area-e-forma-pagamento.ts";

test("Anestésico Ambas é compartilhado com selo claro nas duas áreas", () => {
  const anestesico = { areaSistema: "AMBAS" };
  assert.equal(escopoAreaRegistro(anestesico.areaSistema, "HARMONIZACAO"), "AMBAS");
  assert.equal(rotuloEscopoArea(anestesico.areaSistema, "HARMONIZACAO"), "Ambas as áreas (compartilhado)");
  assert.equal(rotuloEscopoArea("HARMONIZACAO", "HARMONIZACAO"), "Somente Harmonização");
  assert.equal(escopoAreaRegistro("ODONTOLOGIA", "HARMONIZACAO"), "OUTRA");
});

test("bloqueio legado de dentista não cruza para Harmonização", () => {
  const bloqueioOdonto = { profissional: { profissao: "DENTISTA" } };
  assert.equal(registroAgendaDaArea(bloqueioOdonto, "HARMONIZACAO"), false);
  assert.equal(registroAgendaDaArea(bloqueioOdonto, "ODONTOLOGIA"), true);
  const bloqueioHarmo = { profissional: { profissao: "HARMONIZADOR" } };
  assert.equal(registroAgendaDaArea(bloqueioHarmo, "ODONTOLOGIA"), false);
  assert.equal(registroAgendaDaArea({}, "HARMONIZACAO"), true);
  assert.equal(registroAgendaDaArea({ areaSistema: "AMBAS" }, "ODONTOLOGIA"), true);
});
