import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

function ler(caminho) {
  return fs.readFileSync(new URL(caminho, import.meta.url), "utf8");
}

test("Agenda permite PROFISSIONAL na gestao", () => {
  const fonte = ler("../src/middlewares/permissoes.middleware.js");

  const bloco = fonte.match(
    /const\s+PERFIS_AGENDA_GESTAO\s*=\s*\[([\s\S]*?)\];/,
  );

  assert.ok(bloco);
  assert.match(bloco[1], /"PROFISSIONAL"/);
});

test("Express confia somente no reverse proxy local", () => {
  const fonte = ler("../src/app.js");

  assert.match(
    fonte,
    /app\.set\(\s*["']trust proxy["']\s*,\s*["']loopback["']/,
  );
});

test("Contas a pagar nao usa transaction-array no proxy multiarea", () => {
  const fonte = ler("../src/controllers/contas-pagar.controller.js");

  assert.doesNotMatch(
    fonte,
    /\$transaction\s*\(\s*\[/,
  );

  assert.match(
    fonte,
    /atualizarStatusVencidos/,
  );

  assert.match(
    fonte,
    /cancelarContaPagar/,
  );
});

test("Configuracao criada pela API nasce multiarea", () => {
  // O seed (modo AMBOS + as duas áreas) vive em lib/configuracao-clinica.js
  // desde que a gravação passou para o painel do dono: o controller da
  // clínica é só leitura e reutiliza obterOuCriarConfiguracao da lib.
  const fonte = ler("../src/lib/configuracao-clinica.js");

  assert.match(
    fonte,
    /modoClinica:\s*"AMBOS"/,
  );

  assert.match(
    fonte,
    /"HARMONIZACAO"/,
  );

  assert.match(
    fonte,
    /"ODONTOLOGIA"/,
  );
});

test("Fallbacks de autenticacao continuam multiarea", () => {
  for (
    const caminho of [
      "../src/controllers/auth.controller.js",
      "../src/middlewares/autenticacao.middleware.js",
    ]
  ) {
    const fonte =
      ler(
        caminho,
      );

    const bloco =
      fonte.match(
        /const\s+configuracaoClinicaPadrao\s*=\s*\{[\s\S]*?\};/,
      );

    assert.ok(
      bloco,
    );

    assert.match(
      bloco[0],
      /"AMBOS"/,
    );

    assert.match(
      bloco[0],
      /"HARMONIZACAO"/,
    );

    assert.match(
      bloco[0],
      /"ODONTOLOGIA"/,
    );
  }
});
