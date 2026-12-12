// Testes do framework multi-tenant (Fase 2).
// Não precisam de banco real: cobrem catálogo de módulos, fábrica de
// clientes por tenant, middleware de módulo e o modo single-tenant da API
// (sem REGISTRO configurado, tudo continua funcionando como antes).

import assert from "node:assert/strict";

import { after, before, test } from "node:test";

// REGISTRO desligado para estes testes: modo single-tenant.
// Atribuir string vazia (em vez de `delete`): o dotenv, carregado na
// importação do app, não sobrescreve variáveis já definidas — com
// `delete`, um backend/.env presente religaria o REGISTRO e os testes
// de single-tenant falhariam com 404 de tenant.
process.env.REGISTRO_DATABASE_URL = "";

process.env.NODE_ENV = "test";
process.env.JWT_SECRET =
  "teste-local-fase2-segredo-com-mais-de-32-caracteres";

import {
  MODULOS_BASE,
  podeDesligarModulo,
  validarConjuntoModulos,
} from "../src/lib/catalogo-modulos.js";

import {
  clientePrismaEmCache,
  desconectarClientePrisma,
  desconectarTodosClientesPrisma,
  obterClientePrisma,
} from "../src/lib/prisma-tenant.js";

import {
  exigirModuloTenantPorRota,
  moduloDaRota,
} from "../src/middlewares/modulo-tenant.middleware.js";

import {
  nomeBancoClinica,
} from "../src/services/provisionamento.service.js";

after(async () => {
  await desconectarTodosClientesPrisma();
});

test("catálogo: módulos base não podem ser desligados", () => {
  const semDashboard = MODULOS_BASE.filter(
    (modulo) => modulo !== "dashboard",
  );

  assert.equal(validarConjuntoModulos(semDashboard).valido, false);
  assert.equal(validarConjuntoModulos(MODULOS_BASE).valido, true);
});

test("catálogo: dependência impede conjunto inválido", () => {
  const semProcedimentos = MODULOS_BASE.filter(
    (modulo) => modulo !== "procedimentos",
  );

  // orcamentos (base) depende de procedimentos.
  assert.equal(validarConjuntoModulos(semProcedimentos).valido, false);
});

test("catálogo: não desliga módulo com dependente habilitado", () => {
  const bloqueio = podeDesligarModulo(
    ["estoque", "lotes-estoque"],
    "estoque",
  );

  assert.equal(bloqueio.pode, false);
  assert.ok(bloqueio.dependentes.includes("lotes-estoque"));
});

test("catálogo: desliga módulo opcional sem dependentes", () => {
  const resultado = podeDesligarModulo(
    ["pacientes", "procedimentos", "orcamentos", "marketing"],
    "marketing",
  );

  assert.equal(resultado.pode, true);
});

test("fábrica: mesmo tenant reutiliza o cliente; tenants diferentes não se misturam", () => {
  const urlA = "postgresql://usuario:senha@localhost:5432/marcella_a";
  const urlB = "postgresql://usuario:senha@localhost:5432/marcella_b";

  const clienteA1 = obterClientePrisma({ id: "tenant-a", databaseUrl: urlA });
  const clienteA2 = obterClientePrisma({ id: "tenant-a", databaseUrl: urlA });
  const clienteB = obterClientePrisma({ id: "tenant-b", databaseUrl: urlB });

  assert.equal(clienteA1, clienteA2);
  assert.notEqual(clienteA1, clienteB);
  assert.equal(clientePrismaEmCache("tenant-a"), clienteA1);
});

test("fábrica: desconectar remove o cliente do cache", async () => {
  obterClientePrisma({
    id: "tenant-c",
    databaseUrl: "postgresql://usuario:senha@localhost:5432/marcella_c",
  });

  assert.ok(clientePrismaEmCache("tenant-c"));

  await desconectarClientePrisma("tenant-c");

  assert.equal(clientePrismaEmCache("tenant-c"), null);
});

test("provisionamento: banco da clínica usa o prefixo clinica_", () => {
  // O nome do banco de uma clínica nova não pode carregar a marca antiga
  // do produto (antes: marcella_<slug>).
  assert.equal(nomeBancoClinica("clinica-validacao"), "clinica_clinica_validacao");
  assert.equal(nomeBancoClinica("clinica-dois"), "clinica_clinica_dois");
});

test("middleware de módulo: mapeia prefixos da API para o catálogo", () => {
  assert.equal(moduloDaRota("/marketing"), "marketing");
  assert.equal(moduloDaRota("/marketing/campanhas"), "marketing");
  assert.equal(moduloDaRota("/estoque"), "estoque");
  assert.equal(moduloDaRota("/compras"), "pedidos-compra");
  assert.equal(moduloDaRota("/pacientes/dashboard/geral"), "dashboard-pacientes");
  assert.equal(moduloDaRota("/pacientes"), null);
  assert.equal(moduloDaRota("/agenda"), null);
});

test("middleware de módulo: submódulos de estoque respeitam o módulo desligado", () => {
  // Sem estes mapeamentos, uma clínica com o estoque desligado ainda
  // conseguia listar e movimentar o estoque pelas rotas publicadas
  // (/movimentacoes-estoque, /produto-lote, /produto-estoque), porque
  // só /estoque e /compras estavam no mapa.
  assert.equal(moduloDaRota("/movimentacoes-estoque"), "movimentacoes-estoque");
  assert.equal(moduloDaRota("/movimentacoes-estoque/acoes/registrar-entrada"), "movimentacoes-estoque");
  assert.equal(moduloDaRota("/produto-lote"), "lotes-estoque");
  assert.equal(moduloDaRota("/movimentacao-estoque-lote"), "lotes-estoque");
  assert.equal(moduloDaRota("/produto-estoque"), "estoque");
  assert.equal(moduloDaRota("/procedimento-insumo"), "estoque");
  assert.equal(moduloDaRota("/consumo-estoque-procedimento"), "estoque");
  assert.equal(moduloDaRota("/consumo-estoque-procedimento-movimentacao"), "estoque");
});

function respostaFalsa() {
  const resposta = {
    statusCode: null,
    corpo: null,
    status(codigo) {
      this.statusCode = codigo;
      return this;
    },
    json(corpo) {
      this.corpo = corpo;
      return this;
    },
  };

  return resposta;
}

test("middleware de módulo: bloqueia módulo desligado e libera habilitado", () => {
  const requisicao = {
    path: "/marketing",
    tenant: { id: "t1", modulos: ["pacientes", "agenda"] },
  };

  const resposta = respostaFalsa();
  let passou = false;

  exigirModuloTenantPorRota(requisicao, resposta, () => {
    passou = true;
  });

  assert.equal(passou, false);
  assert.equal(resposta.statusCode, 403);
  assert.equal(resposta.corpo.erro, "modulo_desabilitado_para_clinica");

  const requisicaoLiberada = {
    path: "/marketing",
    tenant: { id: "t1", modulos: ["pacientes", "marketing"] },
  };

  const respostaLiberada = respostaFalsa();
  let passouLiberada = false;

  exigirModuloTenantPorRota(requisicaoLiberada, respostaLiberada, () => {
    passouLiberada = true;
  });

  assert.equal(passouLiberada, true);
});

test("middleware de módulo: sem tenant (single-tenant) não bloqueia nada", () => {
  const requisicao = { path: "/marketing", tenant: undefined };
  const resposta = respostaFalsa();
  let passou = false;

  exigirModuloTenantPorRota(requisicao, resposta, () => {
    passou = true;
  });

  assert.equal(passou, true);
});

let server = null;
let baseUrl = "";

before(async () => {
  const { default: app } = await import(
    `../src/app.js?testeMultiTenant=${Date.now()}`
  );

  server = app.listen(0, "127.0.0.1");

  await new Promise((resolve) => server.once("listening", resolve));

  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("API sem REGISTRO: contexto do tenant responde em modo single-tenant", async () => {
  const response = await fetch(`${baseUrl}/api/tenant/contexto`);

  assert.equal(response.status, 200);

  const corpo = await response.json();

  assert.equal(corpo.modo, "single-tenant");
  assert.equal(corpo.tema.corPrimaria, "#C6A96B");
});

test("API sem REGISTRO: health continua público e login sem corpo continua 400", async () => {
  const health = await fetch(`${baseUrl}/api/health`);

  assert.equal(health.status, 200);

  const login = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({}),
  });

  assert.equal(login.status, 400);
});

test("API sem REGISTRO: rota protegida sem token continua 401 (não 404 de tenant)", async () => {
  const response = await fetch(`${baseUrl}/api/pacientes`);

  assert.equal(response.status, 401);
});

// Certificado sob demanda (Caddy on-demand TLS): sem certificado
// curinga, cada subdomínio ganha certificado individual no primeiro
// acesso — mas só se a clínica estiver cadastrada no REGISTRO.
async function avaliarCertificado(hostBruto, opcoes = {}) {
  const { avaliarPermissaoCertificado } = await import(
    "../src/routes/tenant-contexto.routes.js"
  );

  const hostsCadastrados = new Set([
    "marcellacaetano.dmsolucoes.digital",
    "www.clinica-exemplo.com.br",
  ]);

  return avaliarPermissaoCertificado({
    hostBruto,
    dominioBase: "dmsolucoes.digital",
    registroAtivo: () => true,
    buscarTenant: async (host) =>
      hostsCadastrados.has(host) ? { slug: "clinica" } : null,
    ...opcoes,
  });
}

test("certificado sob demanda: aprova domínio base e hosts cadastrados", async () => {
  // Domínio base (painel do dono).
  assert.equal(await avaliarCertificado("dmsolucoes.digital"), 200);
  // Subdomínio de clínica cadastrada no painel.
  assert.equal(
    await avaliarCertificado("marcellacaetano.dmsolucoes.digital"),
    200,
  );
  // Domínio personalizado cadastrado.
  assert.equal(await avaliarCertificado("www.clinica-exemplo.com.br"), 200);
});

test("certificado sob demanda: hosts do Precifica delegam ao registro dele", async () => {
  const consultarPrecifica = async (host) =>
    host === "precifica.dmsolucoes.digital" ||
    host === "clinica-demo.precifica.dmsolucoes.digital";
  // Painel do dono do Precifica e cliente cadastrado lá: aprova.
  assert.equal(
    await avaliarCertificado("precifica.dmsolucoes.digital", { consultarPrecifica }),
    200,
  );
  assert.equal(
    await avaliarCertificado("clinica-demo.precifica.dmsolucoes.digital", {
      consultarPrecifica,
    }),
    200,
  );
  // Cliente do Precifica não cadastrado: recusa, sem consultar clínicas.
  assert.equal(
    await avaliarCertificado("naoexiste.precifica.dmsolucoes.digital", {
      consultarPrecifica,
    }),
    404,
  );
});

test("certificado sob demanda: recusa subdomínio não cadastrado e host ausente", async () => {
  // Subdomínio do domínio base sem clínica: não pode forçar emissão
  // de certificado (abuso/rate-limit da Let's Encrypt).
  assert.equal(
    await avaliarCertificado("qualquer-coisa.dmsolucoes.digital"),
    404,
  );
  // Host qualquer fora do domínio base e do REGISTRO.
  assert.equal(await avaliarCertificado("desconhecido.exemplo.com"), 404);
  // Sem host: 400.
  assert.equal(await avaliarCertificado(""), 400);
  assert.equal(await avaliarCertificado(undefined), 400);
});

test("certificado sob demanda: sem REGISTRO, só o domínio base é aprovado", async () => {
  const semRegistro = { registroAtivo: () => false };

  assert.equal(await avaliarCertificado("dmsolucoes.digital", semRegistro), 200);
  assert.equal(
    await avaliarCertificado("marcellacaetano.dmsolucoes.digital", semRegistro),
    404,
  );
});
