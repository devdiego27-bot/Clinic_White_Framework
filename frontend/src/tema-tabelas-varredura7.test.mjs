// Regressões da varredura 7 no CSS global (tema Azul completo +
// tabelas/valores legíveis em 1257px/1920px), leitura estática.
// Rodar: node --test src/tema-tabelas-varredura7.test.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const css = readFileSync(new URL("./index.css", import.meta.url), "utf8");

test("tabela assume largura natural e rola no contêiner, sem comprimir", () => {
  assert.match(css, /main table:not\(\.fc table\):not\(\.budget-document table\) \{[^}]*width: max-content !important;[^}]*min-width: 100% !important;[^}]*max-width: none !important;/s);
  assert.ok(css.includes('[class*="tabela-container"]'));
  assert.match(css, /:has\(> table\)[^{]*\{[^}]*overflow-x: auto;/s);
});

test("valor não quebra no meio: filhos da célula e classes de valor", () => {
  assert.match(css, /main :is\(th, td\) :is\(span, div, strong, small, a, p\) \{[^}]*overflow-wrap: break-word !important;[^}]*word-break: normal !important;/s);
  assert.ok(!/main[^{]*\{[^}]*overflow-wrap: anywhere/.test(css),
    "anywhere no CSS global voltaria a partir valor/status");
  for (const trecho of ['[class*="valor"]', '[class*="total"]',
    '[class*="saldo"]', '[class*="status"]', "white-space: nowrap !important"]) {
    assert.ok(css.includes(trecho), trecho);
  }
  assert.match(css, /main td:not\(\.fc td\)[^{]*\{[^}]*max-width: 360px !important;/s);
});

test("tema: Filtrar/Aplicar/Exportar e secundária do filtro seguem --primary", () => {
  for (const trecho of ['[class*="filter-button"]', '[class*="filter-apply"]',
    '[class*="export-button"]', 'form:is([class*="filter"], [class*="filtro"])',
    '[class*="filter-clear"]', ".management-report-export-button.pdf",
    ".management-report-export-button.excel"]) {
    assert.ok(css.includes(trecho), trecho);
  }
});

test("tema: rótulos, ícones, abas ativas e receituário sem dourado fixo", () => {
  for (const trecho of ['[class*="eyebrow"]', '[class*="kpi-icon"]',
    '[class*="-icone"]', ".prescritor-historico-editar",
    ".prescritor-tipo-card--ativo", ".odontologia-acao-documento--arquivar",
    '[class*="tabs"]']) {
    assert.ok(css.includes(trecho), trecho);
  }
  // Semânticos preservados: excluir/perigo não entram na regra do tema.
  assert.ok(!/prescritor-historico-excluir[^{]*\{[^}]*var\(--primary\)/.test(css));
});

test("tema: FullCalendar (variáveis no .fc e evento dourado padrão)", () => {
  assert.match(css, /\.agenda-calendar-card \.fc \{[^}]*--fc-button-active-bg-color: var\(--primary\) !important;/s);
  assert.ok(css.includes('--fc-event-bg-color: var(--primary) !important'));
  assert.ok(css.includes('[style*="179, 139, 73"]'), "evento #B38B49 segue o tema");
});

test("nomes longos e placeholders: quebra segura e reticências", () => {
  assert.ok(css.includes("::placeholder"));
  assert.match(css, /::placeholder \{[^}]*text-overflow: ellipsis;/s);
  assert.match(css, /main :is\(input, select, textarea\) \{[^}]*min-width: 0;/s);
});
