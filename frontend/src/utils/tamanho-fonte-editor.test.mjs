// Tamanho de fonte no editor de modelos (apontado por Diego em
// 2026-12-17: barra sem opção de tamanho). Rodar a partir de
// frontend/: node --test src/utils/tamanho-fonte-editor.test.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import {
  substituirMarcadorTamanhoFonte,
  TAMANHOS_FONTE_DOCUMENTO,
  tamanhoFonteDocumentoValido,
} from "./tamanho-fonte-editor.ts";

const ler = (caminho) =>
  readFileSync(new URL(caminho, import.meta.url), "utf8").replace(
    /\r\n/g,
    "\n",
  );

test("tamanhos usuais de documento, de 8 a 36pt", () => {
  assert.equal(TAMANHOS_FONTE_DOCUMENTO[0], 8);
  assert.equal(
    TAMANHOS_FONTE_DOCUMENTO[TAMANHOS_FONTE_DOCUMENTO.length - 1],
    36,
  );
  for (const tamanho of [10, 12, 14, 18, 24]) {
    assert.equal(tamanhoFonteDocumentoValido(tamanho), true);
  }
  assert.equal(tamanhoFonteDocumentoValido(13), false);
  assert.equal(tamanhoFonteDocumentoValido(72), false);
});

test("seleção marcada vira font-size em pt persistido no modelo", () => {
  const html =
    '<p>Antes <font size="7">título grande</font> depois</p>';
  const resultado = substituirMarcadorTamanhoFonte(html, 18);
  assert.match(
    resultado,
    /<span data-tamanho-fonte-aplicado="1" style="font-size: 18pt">título grande<\/span>/,
  );
  assert.doesNotMatch(resultado, /<font/);
});

test("tamanho fora da lista não altera o HTML", () => {
  const html = '<p><font size="7">texto</font></p>';
  assert.equal(substituirMarcadorTamanhoFonte(html, 99), html);
});

test("barra do editor tem seletor de tamanho e editor único no sistema", () => {
  const editor = ler(
    "../pages/ModelosDocumentos/index.tsx",
  );
  assert.match(editor, /aria-label="Tamanho da fonte"/);
  assert.match(editor, /TAMANHOS_FONTE_DOCUMENTO\.map/);
  assert.match(editor, /aplicarTamanhoFonte/);
  // Sem seleção, aplica no parágrafo/bloco.
  assert.match(editor, /selecao\.isCollapsed/);
  assert.match(editor, /bloco\.style\.fontSize/);

  // Inventário de duplicidade: só um editor rico (contentEditable)
  // no sistema; WhatsApp/Confirmações são campos de texto simples.
  for (const caminho of [
    "../pages/WhatsApp/index.tsx",
    "../pages/CentralConfirmacoes/index.tsx",
    "../components/WhatsAppAgendaActions/index.tsx",
  ]) {
    assert.doesNotMatch(ler(caminho), /contentEditable/);
  }
});
