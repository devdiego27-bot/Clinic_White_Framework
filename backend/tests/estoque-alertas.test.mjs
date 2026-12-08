import assert from "node:assert/strict";
import test from "node:test";

import {
  classificarValidade,
  obterAlertasEstoque,
} from "../src/services/estoque-alertas.service.js";

class DecimalTeste {
  constructor(valor) { this.valor = Number(valor); }
  lte(outro) { return this.valor <= Number(outro.valor ?? outro); }
  toString() { return String(this.valor); }
}

const hoje = new Date("2026-08-18T12:00:00.000Z");
const dataMaisDias = (dias) => new Date(hoje.getTime() + dias * 86_400_000);

function criarPrismaTeste(areaConsultada) {
  const estoques = [
    ["mínimo", 5, 5, "HARMONIZACAO"],
    ["abaixo", 2, 5, "HARMONIZACAO"],
    ["acima", 6, 5, "HARMONIZACAO"],
    ["odonto", 1, 2, "ODONTOLOGIA"],
  ];
  const lotes = [
    ["vencido", -1, true, 1, "HARMONIZACAO"],
    ["hoje", 0, true, 1, "HARMONIZACAO"],
    ["dia30", 30, true, 1, "HARMONIZACAO"],
    ["dia31", 31, true, 1, "HARMONIZACAO"],
    ["dia60", 60, true, 1, "HARMONIZACAO"],
    ["dia61", 61, true, 1, "HARMONIZACAO"],
    ["sem", null, true, 1, "HARMONIZACAO"],
    ["inativo", 1, false, 1, "HARMONIZACAO"],
    ["zerado", 1, true, 0, "HARMONIZACAO"],
    ["odonto", 1, true, 1, "ODONTOLOGIA"],
  ];
  return {
    produtoEstoque: { findMany: async ({ where }) => estoques
      .filter(([, , , area]) => area === where.areaSistema && area === areaConsultada)
      .map(([nome, saldo, minimo], indice) => ({
        produtoId: `p${indice}`, produto: { nome },
        saldoAtual: new DecimalTeste(saldo), estoqueMinimo: new DecimalTeste(minimo),
      })) },
    produtoLote: { findMany: async ({ where }) => lotes
      .filter(([, , ativo, saldo, area]) => area === where.areaSistema && area === areaConsultada && ativo && saldo > 0)
      .map(([nome, dias, , saldo], indice) => ({
        id: `l${indice}`, produtoId: `p${indice}`, produto: { nome }, numeroLote: nome,
        dataValidade: dias === null ? null : dataMaisDias(dias), saldoAtual: new DecimalTeste(saldo),
      })) },
  };
}

test("classifica todos os limites de validade com data fixa", () => {
  assert.equal(classificarValidade(dataMaisDias(-1), hoje), "VENCIDO");
  assert.equal(classificarValidade(dataMaisDias(0), hoje), "ATE_30_DIAS");
  assert.equal(classificarValidade(dataMaisDias(30), hoje), "ATE_30_DIAS");
  assert.equal(classificarValidade(dataMaisDias(31), hoje), "DE_31_A_60_DIAS");
  assert.equal(classificarValidade(dataMaisDias(60), hoje), "DE_31_A_60_DIAS");
  assert.equal(classificarValidade(dataMaisDias(61), hoje), "NORMAL");
  assert.equal(classificarValidade(null, hoje), "SEM_VALIDADE");
});

test("calcula alertas e contagens do dashboard sem lotes inativos ou zerados", async () => {
  const resumo = await obterAlertasEstoque({
    areaSistema: "HARMONIZACAO", agora: hoje,
    clientePrisma: criarPrismaTeste("HARMONIZACAO"),
  });
  assert.equal(resumo.estoqueBaixo.quantidade, 2);
  assert.deepEqual(resumo.estoqueBaixo.itens.map((item) => item.produtoNome), ["mínimo", "abaixo"]);
  assert.equal(resumo.validade.vencidos.length, 1);
  assert.equal(resumo.validade.ate30Dias.length, 2);
  assert.equal(resumo.validade.de31a60Dias.length, 2);
  assert.equal(resumo.validade.normal.length, 1);
  assert.equal(resumo.validade.semValidade.length, 1);
  assert.equal(Object.values(resumo.validade).flat().some((item) => ["inativo", "zerado"].includes(item.numeroLote)), false);
});

test("isola integralmente os alertas pela área ativa", async () => {
  const resumo = await obterAlertasEstoque({
    areaSistema: "ODONTOLOGIA", agora: hoje,
    clientePrisma: criarPrismaTeste("ODONTOLOGIA"),
  });
  assert.equal(resumo.estoqueBaixo.quantidade, 1);
  assert.deepEqual(resumo.validade.ate30Dias.map((item) => item.numeroLote), ["odonto"]);
  assert.equal(Object.values(resumo.validade).flat().some((item) => item.numeroLote !== "odonto"), false);
});
