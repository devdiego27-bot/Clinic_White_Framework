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

// Varredura 9 — Frente B
import {
  registroLegadoDaOutraArea,
  resolverFormaSelecionadaId,
  rotuloFormaComArea,
} from "./area-e-forma-pagamento.ts";

test("rótulo da forma sempre com área (opção truncada não esconde a área)", () => {
  assert.equal(rotuloFormaComArea("Pix TESTE V8", "ODONTOLOGIA"), "Pix TESTE V8 · Odontologia");
  assert.equal(rotuloFormaComArea("Pix TESTE V8", "HARMONIZACAO"), "Pix TESTE V8 · Harmonização");
  assert.equal(rotuloFormaComArea("Pix", null), "Pix · Ambas as áreas");
});

test("forma gravada resolve para o ID estável da área ativa", () => {
  const formas = [
    { id: "v6", nome: "Pix TESTE VARREDURA 6", tipo: "PIX", areaSistema: null },
    { id: "v8-harm", nome: "Pix TESTE VARREDURA 8", tipo: "PIX", areaSistema: "HARMONIZACAO" },
    { id: "v8-odonto", nome: "Pix TESTE VARREDURA 8", tipo: "PIX", areaSistema: "ODONTOLOGIA" },
  ];
  assert.equal(
    resolverFormaSelecionadaId(formas, "Pix TESTE VARREDURA 8", "HARMONIZACAO"),
    "v8-harm",
  );
  assert.equal(
    resolverFormaSelecionadaId(formas, "Pix TESTE VARREDURA 8", "ODONTOLOGIA"),
    "v8-odonto",
  );
  assert.equal(resolverFormaSelecionadaId(formas, "v6", "HARMONIZACAO"), "v6");
  assert.equal(resolverFormaSelecionadaId(formas, "Forma combinada", "HARMONIZACAO"), "");
});

test("legado Ambas de nome da outra área fora da tela", () => {
  assert.equal(
    registroLegadoDaOutraArea({ nome: "Bloqueio Odonto", areaSistema: null }, "HARMONIZACAO"),
    true,
  );
  assert.equal(
    registroLegadoDaOutraArea({ nome: "Pix", areaSistema: null }, "HARMONIZACAO"),
    false,
  );
});
