// Regressões de layout do guia (varreduras 4-6), leitura estática:
// botão gigante (top+bottom), gaveta de altura forçada, reserva
// lateral que comprimia tabelas, painel cortado pela scrollbar.
// Rodar: node --test src/components/GuiaTela/guia-layout.test.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const css = readFileSync(new URL("./guia-tela.css", import.meta.url), "utf8");
const tsx = readFileSync(new URL("./index.tsx", import.meta.url), "utf8");
const layout = readFileSync(new URL("../../layouts/AppLayout.tsx", import.meta.url), "utf8");

test("cartão sem altura forçada: altura só do conteúdo", () => {
  assert.ok(!/(^|[^-])height:\s*calc\(100vh/m.test(css), "height calc(100vh) voltou");
  assert.ok(!/(^|[^-])height:\s*calc\(100dvh/m.test(css));
  assert.match(css, /\.guia-tela-cartao \{[^}]*height: auto;/s);
  assert.match(css, /\.guia-tela-cartao--fluxo \{[^}]*height: auto;[^}]*max-height: none;/s);
});

test("sem reserva lateral que comprime o conteúdo", () => {
  assert.ok(!/html\.guia-reserva/.test(css), "reserva lateral voltou");
  assert.ok(!/padding-right:\s*(52|396)px/.test(css));
  assert.ok(!tsx.includes("reservaGaveta") && !tsx.includes("guia-tela-cartao--gaveta"));
});

test("sem vão, guia entra no fluxo abaixo do cabeçalho (slot)", () => {
  assert.match(css, /\.guia-tela-cartao--fluxo \{[^}]*position: static;/s);
  assert.match(css, /\.guia-tela-botao-ver--fluxo \{[^}]*position: static;/s);
  assert.ok(layout.includes('id="guia-tela-slot"'));
  assert.ok(layout.indexOf('id="guia-tela-slot"') < layout.lastIndexOf("<Outlet"));
  assert.ok(tsx.includes("createPortal"));
});

test("área útil exclui scrollbar (painel não corta à direita)", () => {
  assert.ok(tsx.includes("documentElement.clientWidth"));
  assert.ok(!tsx.includes("window.innerWidth - margem"));
});

test("obstáculos incluem texto de card/badge/total/cabeçalho", () => {
  for (const trecho of ["span", "strong", "small", "[class*='badge']",
    "[class*='total']", "[class*='card']", "temTextoDireto"]) {
    assert.ok(tsx.includes(trecho), `faltou obstáculo ${trecho}`);
  }
});

test("guia por tela preservado: Avançar/Pular/Voltar, sem tela Atendimento", () => {
  for (const trecho of ["Avançar", "Pular", "Voltar", "Passo {passoAtual + 1} de {passos.length}"]) {
    assert.ok(tsx.includes(trecho), trecho);
  }
  assert.ok(!tsx.includes("Atendimento\"") || tsx.includes("guia da tela"));
});
