// Testes de dinheiro em centavos (varredura 10, frente B).
// Rodar: node --test src/utils/moeda-centavos.test.mjs
import assert from "node:assert/strict";
import test from "node:test";
import {
  centavosParaNumero,
  dividirEmParcelasCentavos,
  formatarCentavos,
  paraCentavos,
  rotuloParcelamento,
  totalItemCentavos,
} from "./moeda-centavos.ts";

test("parse pt-BR e API para centavos exatos", () => {
  assert.equal(paraCentavos("50,00"), 5000);
  assert.equal(paraCentavos("1.234,56"), 123456);
  assert.equal(paraCentavos("R$ 500,00"), 50000);
  assert.equal(paraCentavos("1234.56"), 123456);
  assert.equal(paraCentavos("1.234"), 123400);
  assert.equal(paraCentavos(49.93), 4993);
  assert.equal(paraCentavos(""), null);
  assert.equal(paraCentavos("abc"), null);
});

test("desconto de 50 sobre 500 fecha 450,00 sem drift", () => {
  const subtotal = paraCentavos("500,00");
  const desconto = paraCentavos("50,00");
  assert.equal(formatarCentavos(subtotal - desconto), "R$ 450,00");
  assert.equal(centavosParaNumero(desconto), 50);
});

test("item quantidade x valor arredonda uma vez ao centavo", () => {
  assert.equal(totalItemCentavos("1", "10,00"), 1000);
  assert.equal(totalItemCentavos("3", "33,33"), 9999);
  assert.equal(totalItemCentavos("1,5", "10,00"), 1500);
});

test("parcelas fecham o total sem perder centavo", () => {
  assert.deepEqual(dividirEmParcelasCentavos(10000, 3), [3334, 3333, 3333]);
  assert.deepEqual(dividirEmParcelasCentavos(45000, 2), [22500, 22500]);
  assert.equal(
    dividirEmParcelasCentavos(9999, 7).reduce((a, b) => a + b, 0),
    9999,
  );
  assert.match(rotuloParcelamento(10000, 3), /3x/);
});
