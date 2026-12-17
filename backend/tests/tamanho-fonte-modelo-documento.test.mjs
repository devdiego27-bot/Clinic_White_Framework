// Tamanho de fonte do modelo persiste e sai igual na prévia e no
// PDF: os dois renderizam o HTML de renderizarModeloDocumento, e o
// sanitizador não pode remover o font-size gravado pelo editor.
import assert from "node:assert/strict";
import test from "node:test";

import {
  renderizarModeloDocumento,
  sanitizarHtmlDocumento,
} from "../src/services/documentos-modelo-renderizacao.service.js";

const conteudoHtml =
  '<p style="font-size: 14pt">Paciente {{paciente.nome}}</p>' +
  '<p><span style="font-size: 18pt">ATESTADO</span> ' +
  '<span style="font-size: 10pt">rodapé</span></p>';

test("sanitizador preserva font-size inline do modelo", () => {
  const limpo = sanitizarHtmlDocumento(conteudoHtml);
  assert.match(limpo, /font-size: 14pt/);
  assert.match(limpo, /font-size: 18pt/);
  assert.match(limpo, /font-size: 10pt/);
});

test("renderização (prévia = PDF) mantém os tamanhos do modelo", () => {
  const html = renderizarModeloDocumento({
    modelo: { nome: "Atestado", conteudoHtml },
    valoresAutomaticos: { "paciente.nome": "Maria Teste" },
  });
  assert.match(html, /font-size: 14pt">Paciente Maria Teste/);
  assert.match(html, /font-size: 18pt">ATESTADO/);
  assert.match(html, /font-size: 10pt">rodapé/);
});
