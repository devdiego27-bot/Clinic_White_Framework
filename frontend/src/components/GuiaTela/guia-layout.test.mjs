// Regressões de layout do guia (varreduras 4-7), leitura estática:
// botão gigante (top+bottom), gaveta de altura forçada, reserva
// lateral que comprimia tabelas e — varredura 7 — guia flutuante
// cobrindo conteúdo ao rolar/com dados reais na Demo. A correção é
// guia SEMPRE no fluxo da página: cobertura zero por construção.
// Rodar: node --test src/components/GuiaTela/guia-layout.test.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const css = readFileSync(new URL("./guia-tela.css", import.meta.url), "utf8")
  .replace(/\/\*[\s\S]*?\*\//g, ""); // comentários citam o defeito antigo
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

test("guia sempre no fluxo abaixo do cabeçalho (slot), nunca flutuante", () => {
  assert.match(css, /\.guia-tela-cartao--fluxo \{[^}]*position: static;/s);
  assert.match(css, /\.guia-tela-botao-ver--fluxo \{[^}]*position: static;/s);
  assert.ok(layout.includes('id="guia-tela-slot"'));
  assert.ok(layout.indexOf('id="guia-tela-slot"') < layout.lastIndexOf("<Outlet"));
  assert.ok(tsx.includes("createPortal"));
});

test("varredura 7: nenhum position fixed/absolute no guia (rolagem não cobre)", () => {
  // Elemento fixo sobre conteúdo que rola cobre durante a rolagem por
  // construção; a prova antiga media só a página parada (topo/meio/fim).
  assert.ok(!/position:\s*fixed/.test(css), "guia flutuante voltou");
  assert.ok(!/position:\s*absolute/.test(css), "guia absoluto voltou");
  assert.ok(!/position:\s*sticky/.test(css), "guia sticky cobriria ao rolar");
  // Sem busca de vão livre nem reposicionamento ao rolar: não há posição
  // calculada para ficar velha quando os dados reais chegam.
  assert.ok(!tsx.includes("colocacao"), "colocação flutuante voltou ao componente");
  assert.ok(!tsx.includes("escolherPosicaoLivre"));
  assert.ok(!tsx.includes("addEventListener(\"scroll\""));
  assert.ok(!tsx.includes("guia-tela-botao-ver--compacto"));
  assert.ok(!tsx.includes("guia-tela-botao-ver--aba"));
});

test("botão e cartão nascem no fluxo, sem estado de posição/oculto", () => {
  assert.ok(tsx.includes('className="guia-tela-botao-ver guia-tela-botao-ver--fluxo"'));
  assert.ok(tsx.includes('className="guia-tela-cartao guia-tela-cartao--fluxo"'));
  assert.ok(!tsx.includes("estadoBotao") && !tsx.includes("estadoCartao"));
  assert.ok(!tsx.includes("visibility: \"hidden\""), "guia invisível provisório voltou");
});

test("guia por tela preservado: Avançar/Pular/Voltar, sem tela Atendimento", () => {
  for (const trecho of ["Avançar", "Pular", "Voltar", "`Passo ${passoAtual + 1} de ${passos.length}`"]) {
    assert.ok(tsx.includes(trecho), trecho);
  }
  assert.ok(!tsx.includes("Atendimento\"") || tsx.includes("guia da tela"));
});
