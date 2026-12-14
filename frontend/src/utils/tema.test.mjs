// Testes da prioridade do tema (varredura 5).
// Rodar com: node --test src/utils/tema.test.mjs (a partir de frontend/).
import assert from "node:assert/strict";
import test from "node:test";

// tema.ts usa document/localStorage só dentro das funções de
// aplicação/marca; resolverCorTema com cor fora do padrão não toca
// no armazenamento. Para o caso "dourado explícito", simulamos o
// localStorage mínimo.
const armazenamento = new Map();
globalThis.window = {
  localStorage: {
    getItem: (chave) => armazenamento.get(chave) ?? null,
    setItem: (chave, valor) => armazenamento.set(chave, valor),
  },
};

const { resolverCorTema, marcarTemaUsuarioExplicito } = await import(
  "./tema.ts"
);

test("Azul salvo vence o tema dourado da clínica", () => {
  assert.equal(
    resolverCorTema({
      corUsuario: "#2563EB",
      corClinica: "#C6A96B",
      usuarioId: "u1",
    }),
    "#2563EB",
  );
});

test("sem preferência explícita, vale a identidade da clínica", () => {
  assert.equal(
    resolverCorTema({
      corUsuario: "#C6A96B",
      corClinica: "#0EA5E9",
      usuarioId: "u2",
    }),
    "#0EA5E9",
  );
});

test("dourado salvo explicitamente vence clínica de outra cor", () => {
  marcarTemaUsuarioExplicito("u3", "#C6A96B");
  assert.equal(
    resolverCorTema({
      corUsuario: "#C6A96B",
      corClinica: "#0EA5E9",
      usuarioId: "u3",
    }),
    "#C6A96B",
  );
});

test("antes do login (sem usuário), vale a clínica", () => {
  assert.equal(
    resolverCorTema({ corClinica: "#16A34A" }),
    "#16A34A",
  );
});

test("cores inválidas caem no padrão", () => {
  assert.equal(
    resolverCorTema({ corUsuario: "azul", corClinica: null }),
    "#C6A96B",
  );
});

// --- Varredura 6: tema alcança botões primários, diálogos e tabelas ---
import { readFileSync } from "node:fs";
const cssGlobal = readFileSync(new URL("../index.css", import.meta.url), "utf8");
const { aplicarTema } = await import("./tema.ts");

test("aplicarTema Azul publica todas as variáveis do tema", () => {
  const vars = {};
  globalThis.document = {
    documentElement: { style: { setProperty: (k, v) => { vars[k] = v; } } },
  };
  aplicarTema("#2563EB");
  assert.equal(vars["--primary"], "#2563EB");
  assert.equal(vars["--primary-rgb"], "37, 99, 235");
  assert.equal(vars["--primary-foreground"], "#FFFFFF");
  for (const k of ["--primary-hover", "--primary-active", "--primary-light",
    "--primary-muted", "--focus-ring"]) assert.ok(vars[k], k);
});

test("CSS global: primário/salvar/abas ativas seguem var(--primary)", () => {
  assert.match(cssGlobal, /\[class\*="primary"\][\s\S]*?background: var\(--primary\) !important/);
  assert.ok(cssGlobal.includes(".whatsapp-send-button"));
  // Padronização visual: Pedidos de Compra saiu do remendo global
  // (todos os botões forçados a primário) e ganhou classes próprias
  // primário/secundário/linha no CSS da tela.
  assert.ok(!cssGlobal.includes(".compras-page button"));
  const pedidos = readFileSync(
    new URL("../pages/PedidosCompra/pedidos-compra.css", import.meta.url),
    "utf8",
  );
  assert.match(
    pedidos,
    /\.compras-button--primary \{[^}]*background: var\(--primary\)/s,
  );
  assert.ok(cssGlobal.includes("--fc-button-active-bg-color: var(--primary)"));
});

test("diálogo SweetAlert2: confirmar no tema, perigo continua vermelho, sem roxo padrão", () => {
  assert.match(cssGlobal, /\.swal2-styled\.swal2-confirm \{[^}]*background-color: var\(--primary\) !important/s);
  assert.ok(cssGlobal.includes('[style*="161, 62, 62"]'));
  assert.ok(!/background[^;]*#7066e0/.test(cssGlobal));
});

test("tabelas: célula não quebra palavra/valor/status no meio", () => {
  assert.match(cssGlobal, /main :is\(th, td\) \{[^}]*overflow-wrap: normal !important;[^}]*word-break: normal !important;/s);
  assert.match(cssGlobal, /main th \{[^}]*white-space: nowrap;/s);
  assert.ok(cssGlobal.includes('[class*="table-wrapper"]'));
  assert.ok(cssGlobal.includes('[role="tablist"]'));
});

test("contraste do texto sobre a cor principal (varredura 8)", async () => {
  const { corTextoSobrePrincipal } = await import("./tema.ts");
  assert.equal(corTextoSobrePrincipal("#2563EB"), "#FFFFFF");
  assert.equal(corTextoSobrePrincipal("#C6A96B"), "#211F1B");
  assert.equal(corTextoSobrePrincipal("#7FB3E8"), "#211F1B");
});

test("CSS varredura 8: aba ativa herda cor, KPI não quebra, dropdown largo", () => {
  assert.match(cssGlobal, /\[aria-selected="true"\]\)\s*\n\s*:is\(span, small, strong, svg\)/);
  assert.match(cssGlobal, /\[class\*="kpi"\] strong[\s\S]*?white-space: nowrap/);
  assert.ok(cssGlobal.includes("min-width: min(11rem, 100%)"));
});

