// Testes — domínio com porta (bug 2026-12-09).
//
// O painel guardava o domínio exatamente como digitado
// (`marcella.localhost:8080`), mas a resolução por Host procurava só
// `marcella.localhost`: o login respondia "Clínica não encontrada".
// A correção normaliza o host num só lugar (`normalizarHost`, em
// lib/registro.js) e usa nos dois lados — escrita e leitura.
//
// Sem banco real: cobre a normalização/validação (puras), a resolução por
// Host com um REGISTRO falso injetado em
// `buscarTenantPorHostComRegistro` e a conclusão do subdomínio com o
// DOMINIO_BASE (`resolverHostDominio`, bug da VPS em 2026-12-11: clínica
// criada com tipo SUBDOMINIO digitando só o rótulo gravava o host sem o
// domínio base e o HTTPS do subdomínio falhava). O fluxo de API real
// (provisionamento + login com Host com porta) está em
// validacao-local/fluxo-dominio-com-porta.mjs.

import assert from "node:assert/strict";

import { test } from "node:test";

import {
  buscarTenantPorHostComRegistro,
  normalizarHost,
  resolverHostDominio,
  validarHost,
} from "../src/lib/registro.js";

test("normalizarHost: tira porta, esquema, barra/path, maiúsculas e espaços", () => {
  assert.equal(normalizarHost("marcella.localhost:8080"), "marcella.localhost");
  assert.equal(normalizarHost("http://marcella.localhost:8080"), "marcella.localhost");
  assert.equal(normalizarHost("https://marcella.localhost:8080/"), "marcella.localhost");
  assert.equal(normalizarHost("https://MARCELLA.localhost:8080/login?x=1"), "marcella.localhost");
  assert.equal(normalizarHost("  Marcella.Localhost:8080  "), "marcella.localhost");
  assert.equal(normalizarHost("HTTP://MARCELLA.LOCALHOST:8080/"), "marcella.localhost");
});

test("normalizarHost: não quebra domínios já corretos, subdomínios e personalizados", () => {
  assert.equal(normalizarHost("marcella.localhost"), "marcella.localhost");
  assert.equal(normalizarHost("clinica.exemplo.com.br"), "clinica.exemplo.com.br");
  assert.equal(normalizarHost("www.clinica.exemplo.com.br"), "www.clinica.exemplo.com.br");
  assert.equal(normalizarHost("localhost"), "localhost");
  assert.equal(normalizarHost("localhost:3333"), "localhost");
  assert.equal(normalizarHost("clinica.exemplo.com.br."), "clinica.exemplo.com.br");
});

test("normalizarHost: entrada inválida vira string vazia", () => {
  assert.equal(normalizarHost(""), "");
  assert.equal(normalizarHost("   "), "");
  assert.equal(normalizarHost(null), "");
  assert.equal(normalizarHost(undefined), "");
  assert.equal(normalizarHost("http://"), "");
  assert.equal(normalizarHost(":8080"), "");
  assert.equal(normalizarHost("foo bar"), "");
  // Porta fora do intervalo: o endereço não existe — inválido, não guardável.
  assert.equal(normalizarHost("marcella.localhost:99999"), "");
});

test("validarHost: aceita os formatos que o painel precisa e rejeita inválidos", () => {
  assert.equal(validarHost("marcella.localhost"), true);
  assert.equal(validarHost("marcella.localhost:8080"), true);
  assert.equal(validarHost("http://marcella.localhost:8080/"), true);
  assert.equal(validarHost("clinica.exemplo.com.br"), true);
  assert.equal(validarHost("localhost"), true);
  assert.equal(validarHost("http://[::1]:8080"), true);

  assert.equal(validarHost(""), false);
  assert.equal(validarHost("http://"), false);
  assert.equal(validarHost("foo..bar"), false);
  assert.equal(validarHost("-foo.com"), false);
  assert.equal(validarHost("foo-.com"), false);
  assert.equal(validarHost("foo_bar.com"), false);
  assert.equal(validarHost("a".repeat(300)), false);
});

// REGISTRO falso: devolve sempre o mesmo tenant, mas registra o `host`
// exato que a resolução consultou — é assim que se prova que a consulta
// sai normalizada (sem porta) mesmo quando a entrada vem com porta.
function registroFalso() {
  const consultas = [];

  const tenant = {
    id: "tenant-teste",
    slug: "clinica-teste",
    nome: "Clínica Teste",
    nomeSistema: "Clínica Teste",
    status: "ATIVO",
    modeloAcesso: "VITALICIO",
    assinaturaInicio: null,
    assinaturaFim: null,
    databaseUrl: "postgresql://usuario:senha@localhost:5432/clinica_teste",
    tema: null,
    modulos: [],
    dominios: [{ host: "marcella.localhost", tipo: "SUBDOMINIO", principal: true }],
  };

  return {
    consultas,
    dominio: {
      async findUnique({ where }) {
        consultas.push(where.host);

        if (where.host === "marcella.localhost") {
          return { tenant };
        }

        return null;
      },
    },
  };
}

test("buscarTenantPorHost: resolve com porta, esquema e maiúsculas na entrada", async () => {
  const registro = registroFalso();

  for (const entrada of [
    "marcella.localhost",
    "marcella.localhost:8080",
    "http://marcella.localhost:8080",
    "https://MARCELLA.localhost:8080/",
    "  Marcella.Localhost:8080  ",
  ]) {
    const tenant = await buscarTenantPorHostComRegistro(registro, entrada);

    assert.equal(tenant?.slug, "clinica-teste", `entrada: ${entrada}`);
  }

  // Todas as consultas ao REGISTRO saíram com o host canônico.
  assert.deepEqual(registro.consultas, [
    "marcella.localhost",
    "marcella.localhost",
    "marcella.localhost",
    "marcella.localhost",
    "marcella.localhost",
  ]);
});

test("buscarTenantPorHost: host desconhecido continua null e entrada vazia não consulta", async () => {
  const registro = registroFalso();

  assert.equal(await buscarTenantPorHostComRegistro(registro, "outra.localhost:8080"), null);
  assert.equal(await buscarTenantPorHostComRegistro(registro, ""), null);
  assert.equal(await buscarTenantPorHostComRegistro(registro, "http://"), null);
  assert.equal(await buscarTenantPorHostComRegistro(null, "marcella.localhost"), null);

  // Só o host desconhecido gerou consulta; as entradas vazias/inválidas
  // nem chegam ao banco.
  assert.deepEqual(registro.consultas, ["outra.localhost"]);
});

test("resolverHostDominio: SUBDOMINIO só com o rótulo completa com o DOMINIO_BASE", () => {
  assert.equal(
    resolverHostDominio("marcellacaetano", "SUBDOMINIO", "dmsolucoes.digital"),
    "marcellacaetano.dmsolucoes.digital",
  );
  // A normalização continua valendo antes de completar.
  assert.equal(
    resolverHostDominio("https://MarcellaCaetano:8443/login", "SUBDOMINIO", "dmsolucoes.digital"),
    "marcellacaetano.dmsolucoes.digital",
  );
  // DOMINIO_BASE também é normalizado (caixa, esquema, porta, ponto final).
  assert.equal(
    resolverHostDominio("marcellacaetano", "SUBDOMINIO", "https://DMSolucoes.Digital:443/"),
    "marcellacaetano.dmsolucoes.digital",
  );
  assert.equal(
    resolverHostDominio("marcellacaetano", "SUBDOMINIO", "dmsolucoes.digital."),
    "marcellacaetano.dmsolucoes.digital",
  );
});

test("resolverHostDominio: SUBDOMINIO já completo não duplica o domínio base", () => {
  assert.equal(
    resolverHostDominio(
      "marcellacaetano.dmsolucoes.digital",
      "SUBDOMINIO",
      "dmsolucoes.digital",
    ),
    "marcellacaetano.dmsolucoes.digital",
  );
  assert.equal(
    resolverHostDominio(
      "https://MarcellaCaetano.DMSolucoes.Digital:8443/",
      "SUBDOMINIO",
      "dmsolucoes.digital",
    ),
    "marcellacaetano.dmsolucoes.digital",
  );
  // O próprio domínio base não ganha sufixo.
  assert.equal(
    resolverHostDominio("dmsolucoes.digital", "SUBDOMINIO", "dmsolucoes.digital"),
    "dmsolucoes.digital",
  );
});

test("resolverHostDominio: PERSONALIZADO nunca completa com o DOMINIO_BASE", () => {
  assert.equal(
    resolverHostDominio("www.clinica.com.br", "PERSONALIZADO", "dmsolucoes.digital"),
    "www.clinica.com.br",
  );
  assert.equal(
    resolverHostDominio("clinica", "PERSONALIZADO", "dmsolucoes.digital"),
    "clinica",
  );
});

test("resolverHostDominio: sem DOMINIO_BASE mantém como digitado (local)", () => {
  assert.equal(
    resolverHostDominio("marcella.localhost", "SUBDOMINIO", ""),
    "marcella.localhost",
  );
  assert.equal(
    resolverHostDominio("marcella.localhost:8080", "SUBDOMINIO", ""),
    "marcella.localhost",
  );
  assert.equal(
    resolverHostDominio("marcellacaetano", "SUBDOMINIO", "   "),
    "marcellacaetano",
  );
});

test("resolverHostDominio: usa DOMINIO_BASE do ambiente quando não informado", () => {
  const anterior = process.env.DOMINIO_BASE;

  try {
    process.env.DOMINIO_BASE = "dmsolucoes.digital";

    assert.equal(
      resolverHostDominio("marcellacaetano", "SUBDOMINIO"),
      "marcellacaetano.dmsolucoes.digital",
    );

    process.env.DOMINIO_BASE = "";

    assert.equal(
      resolverHostDominio("marcella.localhost", "SUBDOMINIO"),
      "marcella.localhost",
    );
  } finally {
    if (anterior === undefined) {
      delete process.env.DOMINIO_BASE;
    } else {
      process.env.DOMINIO_BASE = anterior;
    }
  }
});

test("resolverHostDominio: entrada inválida continua inválida para validarHost", () => {
  assert.equal(resolverHostDominio("", "SUBDOMINIO", "dmsolucoes.digital"), "");
  assert.equal(
    validarHost(resolverHostDominio("foo_bar", "SUBDOMINIO", "dmsolucoes.digital")),
    false,
  );
  assert.equal(
    validarHost(
      resolverHostDominio("marcellacaetano", "SUBDOMINIO", "dmsolucoes.digital"),
    ),
    true,
  );
});
