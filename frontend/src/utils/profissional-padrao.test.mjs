// Varredura 8 (integração final): profissional TESTE/demo/"Outro" ou
// profissão OUTRO que o backend devolveu é visível/selecionável na
// área dele — escondê-lo recriava a lista vazia na clínica Demo.
// O que continua barrado é virar padrão AUTOMÁTICO sem escolha.
// Rodar: node --test src/utils/profissional-padrao.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import {
  nomeProfissionalExibicao,
  obterProfissionalPadraoId,
  profissionalPodeSerPadrao,
  profissionalVisivelNaArea,
} from "./profissional-padrao.ts";

test("TESTE/demo/Outro/OUTRO da área são visíveis e selecionáveis", () => {
  assert.equal(profissionalVisivelNaArea({ id: "p1", nome: "Profissional TESTE", profissao: "DENTISTA", areasPermitidas: ["ODONTOLOGIA"] }, "ODONTOLOGIA"), true);
  assert.equal(profissionalVisivelNaArea({ id: "p1", nome: "Profissional Demo", profissao: "DENTISTA" }, "ODONTOLOGIA"), true);
  assert.equal(profissionalVisivelNaArea({ id: "p1", nome: "Outro", profissao: "DENTISTA" }, "ODONTOLOGIA"), true);
  assert.equal(profissionalVisivelNaArea({ id: "p1", nome: "Dra. Ana", profissao: "OUTRO" }, "HARMONIZACAO"), true);
  assert.equal(profissionalVisivelNaArea({ id: "p1", nome: "TESTE HARMONIZACAO", profissao: "OUTRO", areasPermitidas: ["HARMONIZACAO"] }, "HARMONIZACAO"), true);
  // Sem nome ou sem id continua fora (não há o que selecionar).
  assert.equal(profissionalVisivelNaArea({ id: "p1", nome: "  ", profissao: "DENTISTA" }, "ODONTOLOGIA"), false);
  assert.equal(profissionalVisivelNaArea(null, "ODONTOLOGIA"), false);
});

test("demo/teste/OUTRO nunca viram padrão automático", () => {
  const teste = { id: "p1", nome: "Profissional TESTE", profissao: "DENTISTA", areasPermitidas: ["ODONTOLOGIA"] };
  assert.equal(profissionalPodeSerPadrao(teste, "ODONTOLOGIA"), false);
  assert.equal(obterProfissionalPadraoId([teste], "p1", "ODONTOLOGIA", "p1"), "");
  assert.equal(profissionalPodeSerPadrao({ id: "p2", nome: "Dra. Ana", profissao: "OUTRO" }, "HARMONIZACAO"), false);
  assert.equal(profissionalPodeSerPadrao({ id: "p3", nome: "Usuário Demo", profissao: "DENTISTA" }, "ODONTOLOGIA"), false);
  // Clínico real da área continua podendo ser o padrão (responsável).
  const real = { id: "p4", nome: "Dra. Ana", profissao: "DENTISTA", areasPermitidas: ["ODONTOLOGIA"] };
  assert.equal(profissionalPodeSerPadrao(real, "ODONTOLOGIA"), true);
  assert.equal(obterProfissionalPadraoId([real], null, "ODONTOLOGIA", "p4"), "p4");
});

test("nome de exibição mostra quem foi escolhido, inclusive TESTE", () => {
  assert.equal(nomeProfissionalExibicao({ nome: "Profissional TESTE", profissao: "DENTISTA" }), "Profissional TESTE");
  assert.equal(nomeProfissionalExibicao({ nome: "Usuário Demo", profissao: "OUTRO" }), "Usuário Demo");
  assert.equal(nomeProfissionalExibicao({ nome: "Dra. Ana", profissao: "DENTISTA" }), "Dra. Ana");
  assert.equal(nomeProfissionalExibicao(null), "Selecione o profissional responsável");
  assert.equal(nomeProfissionalExibicao({ nome: "" }, ""), "");
});

test("profissional só da outra área não vaza, mesmo sem áreas declaradas", () => {
  assert.equal(profissionalVisivelNaArea({ id: "p1", nome: "Dr. Dente", profissao: "DENTISTA" }, "HARMONIZACAO"), false);
  assert.equal(profissionalVisivelNaArea({ id: "p1", nome: "Dra. Harmo", profissao: "HARMONIZADOR" }, "ODONTOLOGIA"), false);
  assert.equal(profissionalVisivelNaArea({ id: "p1", nome: "Dra. Bio", profissao: "BIOMEDICO" }, "ODONTOLOGIA"), true);
  assert.equal(profissionalVisivelNaArea({ id: "p1", nome: "Dra. Bio", profissao: "BIOMEDICO" }, "HARMONIZACAO"), true);
  assert.equal(
    // Permissão explícita nas duas áreas vale (escolha do cadastro),
    // inclusive para profissional TESTE.
    profissionalVisivelNaArea({ id: "p1", nome: "Dr. Dente TESTE", profissao: "DENTISTA", areasPermitidas: ["AMBAS"] }, "HARMONIZACAO"),
    true,
  );
  assert.equal(
    profissionalVisivelNaArea({ id: "p1", nome: "TESTE ODONTO", profissao: "DENTISTA", areasPermitidas: ["ODONTOLOGIA"] }, "HARMONIZACAO"),
    false,
  );
});
