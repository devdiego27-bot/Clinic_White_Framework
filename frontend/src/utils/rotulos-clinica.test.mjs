// Testes de rótulos/plural (varredura 6, item 13).
// Rodar: node --test src/utils/rotulos-clinica.test.mjs
import assert from "node:assert/strict";
import test from "node:test";
import { contagemLegivel, formatarRotuloClinica, formatarValorClinica } from "./rotulos-clinica.ts";

test("códigos internos viram texto acentuado, nunca cru", () => {
  assert.equal(formatarValorClinica("CRIACAO"), "Criação");
  assert.equal(formatarValorClinica("CARIE"), "Cárie");
  assert.equal(formatarValorClinica("HARMONIZACAO"), "Harmonização");
  assert.equal(formatarValorClinica("SAUDAVEL"), "Saudável");
  assert.equal(formatarValorClinica("RESTAURACAO"), "Restauração");
});

test("camelCase ganha espaço e acento (áreaOdontologia)", () => {
  assert.equal(formatarRotuloClinica("areaOdontologia"), "Área odontologia");
  assert.equal(formatarRotuloClinica("areaSistema"), "Área");
  assert.equal(formatarRotuloClinica("historicoClinico"), "Histórico clínico");
  assert.equal(formatarRotuloClinica("dataCriacao"), "Data criação");
});

test("contagem com plural certo e espaço (0/1/2)", () => {
  assert.equal(contagemLegivel(0, "produção", "produções"), "0 produções");
  assert.equal(contagemLegivel(1, "produção", "produções"), "1 produção");
  assert.equal(contagemLegivel(2, "item", "itens"), "2 itens");
  assert.equal(contagemLegivel(1, "conta pendente", "contas pendentes"), "1 conta pendente");
  assert.equal(contagemLegivel(undefined, "registro", "registros"), "0 registros");
});
