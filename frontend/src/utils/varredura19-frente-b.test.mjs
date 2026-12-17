// Varredura 19 — frente B (frontend): conta manual digitando
// "450" gerou R$ 449,96; "450,00" gerou certo.
//
// Causa raiz: o campo Valor total da conta manual (Financeiro do
// paciente) era <input type="number" min="0.01" step="0.01"> e o
// envio fazia Number(texto). Nesse padrão o navegador pode alterar
// o valor já digitado sem digitação nova: roda do mouse sobre o
// campo focado e setas ↑/↓ somam/subtraem o step (0,01) a cada
// clique/tecla — 4 passos para baixo de 450,00 = 449,96 exatos —
// e o Number() do envio aceitava o valor alterado em silêncio.
// Não havia máscara onChange, taxa, desconto nem divisão de
// parcelas no caminho: paraCentavos("450") sempre foi 45000 e o
// backend grava em centavos exatos. O mesmo padrão type=number
// monetário existia em orçamento, plano, fechamento e compras
// (inclusive estado pt-BR "50,00" dentro de type=number, que o
// navegador exibe vazio por sanitização).
//
// Correção: campo monetário é texto com inputMode="decimal"
// (padrão já adotado no ModuloCrudGenerico na varredura 5), sem
// step para a roda/setas mexerem, parse só em centavos inteiros
// (numeroCampoMoeda) e máscara só no blur
// (normalizarTextoCampoMoeda: "450" vira "450,00" ao sair do
// campo, conferível antes de salvar; onChange nunca reformata).
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";

import {
  dividirEmParcelasCentavos,
  normalizarTextoCampoMoeda,
  numeroCampoMoeda,
  paraCentavos,
  totalComDescontoCentavos,
  totalItemCentavos,
} from "./moeda-centavos.ts";

test("varredura 19: digitar 450 não vira 449,96 — antes (step) e depois (texto+centavos)", () => {
  // ANTES: type=number step=0.01 — cada passo da roda/seta mexe
  // 0,01 no valor focado; 4 passos abaixo de 450 fecham 449,96,
  // que o Number(texto) do envio mandava para a conta.
  let valorComStep = 450;
  for (let passo = 0; passo < 4; passo += 1) valorComStep -= 0.01;
  assert.equal(valorComStep.toFixed(2), "449.96");
  assert.equal(Number("449.96"), 449.96);

  // DEPOIS: o texto digitado não tem step para alterar e o parse
  // é em centavos inteiros, sem float intermediário.
  assert.equal(paraCentavos("450"), 45000);
  assert.equal(numeroCampoMoeda("450"), 450);
  assert.equal(normalizarTextoCampoMoeda("450"), "450,00");
  assert.notEqual(numeroCampoMoeda("450"), 449.96);
});

test("invariante exata do campo monetário: 450, 450,5, 0,01, 1.234,56", () => {
  const casos = [
    ["450", 45000, 450, "450,00"],
    ["450,00", 45000, 450, "450,00"],
    ["450,5", 45050, 450.5, "450,50"],
    ["450,50", 45050, 450.5, "450,50"],
    ["0,01", 1, 0.01, "0,01"],
    ["1.234,56", 123456, 1234.56, "1.234,56"],
    ["1234.56", 123456, 1234.56, "1.234,56"],
    ["R$ 500,00", 50000, 500, "500,00"],
  ];
  for (const [texto, centavos, numero, normalizado] of casos) {
    assert.equal(paraCentavos(texto), centavos, texto);
    assert.equal(numeroCampoMoeda(texto), numero, texto);
    assert.equal(normalizarTextoCampoMoeda(texto), normalizado, texto);
  }
  // Vazio/inválido não inventa valor: parse null, texto preservado
  // para a validação da tela recusar com mensagem.
  assert.equal(numeroCampoMoeda(""), null);
  assert.equal(numeroCampoMoeda("abc"), null);
  assert.equal(normalizarTextoCampoMoeda(""), "");
  assert.equal(normalizarTextoCampoMoeda("abc"), "abc");
});

test("nenhum campo monetário continua type=number (step mexe no valor)", () => {
  const raiz = new URL("..", import.meta.url);
  const arquivos = readdirSync(raiz, { recursive: true }).filter((nome) =>
    /\.tsx$/.test(nome),
  );
  const monetario =
    /valor|desconto|acrescimo|custo|frete|preco|preço/i;
  const ofensores = [];
  for (const nome of arquivos) {
    const fonte = readFileSync(new URL(nome, raiz), "utf8");
    for (const trecho of fonte.matchAll(/<input\b[^>]*?>/gs)) {
      const tag = trecho[0];
      if (!/type="number"/.test(tag)) continue;
      const valor = tag.match(/value=\{([^}]*)\}/s)?.[1] ?? "";
      const rotulo = tag.match(/aria-label="([^"]*)"/)?.[1] ?? "";
      if (monetario.test(valor) || monetario.test(rotulo)) {
        ofensores.push(`${nome}: ${valor.trim() || rotulo}`);
      }
    }
  }
  assert.deepEqual(ofensores, []);
});

test("regressão de dinheiro: desconto, item e parcelas fecham no centavo", () => {
  assert.deepEqual(totalComDescontoCentavos(50000, 5000), {
    totalCentavos: 45000,
    erroDesconto: null,
  });
  assert.equal(totalItemCentavos("3", "33,33"), 9999);
  assert.deepEqual(dividirEmParcelasCentavos(45000, 7), [
    6429, 6429, 6429, 6429, 6428, 6428, 6428,
  ]);
  assert.equal(
    dividirEmParcelasCentavos(45000, 7).reduce((a, b) => a + b, 0),
    45000,
  );
});
