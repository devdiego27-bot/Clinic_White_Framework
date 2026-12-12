// Varredura 3 (frente limpeza/status/marketing-whatsapp): regressões
// de status inativo na criação, manutenção ortodôntica do dia, busca
// por qualquer termo sem acento e marketing sem variável interna.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import { prepararDados } from "../src/modules/construtor-ia/runtime/crud-generico.js";
import {
  calcularProximoRetorno,
  dataPuraBrasilia,
} from "../src/services/ortodontia.service.js";
import { textoCorrespondeBusca } from "../src/utils/normalizacao-texto.js";

test("tipo de documento criado inativo continua inativo", () => {
  const campos = [
    { nome: "nome", rotulo: "Nome", tipo: "texto", obrigatorio: true },
    { nome: "ativo", rotulo: "Ativo", tipo: "booleano", obrigatorio: true },
  ];
  assert.equal(
    prepararDados(campos, { nome: "Termo", ativo: false }, { criacao: true })
      .ativo,
    false,
  );
  assert.equal(
    prepararDados(campos, { nome: "Termo", ativo: "false" }, { criacao: true })
      .ativo,
    false,
  );
  // Sem informar, o padrão continua ativo.
  assert.equal(
    prepararDados(campos, { nome: "Termo" }, { criacao: true }).ativo,
    true,
  );
});

test("manutenção ortodôntica do dia continua sendo o próximo retorno à tarde", () => {
  // 15:00 em Brasília: o marcador meio-dia UTC (09:00 BRT) já passou,
  // mas a manutenção é de hoje e não pode sumir.
  const agora = new Date("2026-12-12T15:00:00-03:00");
  assert.equal(dataPuraBrasilia(agora), "2026-12-12");
  const retorno = calcularProximoRetorno(
    [
      { data: "2026-12-12T12:00:00.000Z", status: "AGENDADA" },
      { data: "2027-01-12T12:00:00.000Z", status: "AGENDADA" },
      { data: "2026-12-11T12:00:00.000Z", status: "AGENDADA" },
    ],
    agora,
  );
  assert.equal(retorno?.toISOString(), "2026-12-12T12:00:00.000Z");
});

test("busca por qualquer termo, em qualquer ordem, sem acento", () => {
  assert.equal(textoCorrespondeBusca("Maria da Silva", "silva maria"), true);
  assert.equal(textoCorrespondeBusca("Résina composta", "resina"), true);
  assert.equal(textoCorrespondeBusca("Resina composta", "résina"), true);
  assert.equal(textoCorrespondeBusca("Maria da Silva", "maria souza"), false);
});

test("marketing não expõe nome de variável interna na tela", async () => {
  const tela = await readFile(
    new URL("../../frontend/src/pages/Marketing/index.tsx", import.meta.url),
    "utf8",
  );
  assert.doesNotMatch(tela, /META_[A-Z_]+/);
  const servico = await readFile(
    new URL("../src/services/marketing-meta.service.js", import.meta.url),
    "utf8",
  );
  assert.doesNotMatch(servico, /faltantes\.push\("META_/);
});
