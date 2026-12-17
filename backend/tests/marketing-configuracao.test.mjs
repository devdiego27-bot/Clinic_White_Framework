// Primeira entrega do Marketing: configuração, token ilegível com
// reconexão, erros pt-BR, subpermissões e desconectar sem apagar
// histórico.
//
// Parte unitária roda sempre. Parte com Postgres real roda quando
// MARKETING_TEST_DATABASE_URL aponta para um banco de teste (o nome do
// banco precisa conter "teste" ou "test"), já com as migrations de
// prisma/migrations aplicadas na ordem. Exemplo local:
//   MARKETING_TEST_DATABASE_URL=postgresql://postgres@localhost:55433/clinica_teste \
//     node --test tests/marketing-configuracao.test.mjs
// A Meta é sempre mockada (fetch), sem token real.

import assert from "node:assert/strict";
import crypto from "node:crypto";
import test from "node:test";

process.env.NODE_ENV = "test";
process.env.META_TOKEN_ENCRYPTION_KEY =
  process.env.META_TOKEN_ENCRYPTION_KEY || "chave-de-teste-marketing";
process.env.DATABASE_URL =
  process.env.MARKETING_TEST_DATABASE_URL ||
  process.env.DATABASE_URL ||
  "postgresql://teste:teste@localhost:5432/teste";
process.env.REGISTRO_DATABASE_URL =
  process.env.REGISTRO_DATABASE_URL || process.env.DATABASE_URL;

const {
  mascararDadosMarketing,
  normalizarErroMarketing,
  permissoesMarketingUsuario,
} = await import("../src/services/marketing-comum.service.js");

const { estadoConexaoMeta, testarConexaoMeta } = await import(
  "../src/services/marketing-meta.service.js"
);

const {
  autorizarAcessoIndividualPorModulo,
  autorizarAcessoPorModulo,
} = await import("../src/middlewares/permissoes.middleware.js");

// Token criptografado válido no mesmo formato v1 do serviço, para o
// teste unitário do estado sem precisar do banco.
function tokenCriptografadoValido(token) {
  const chave = crypto
    .createHash("sha256")
    .update(process.env.META_TOKEN_ENCRYPTION_KEY)
    .digest();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", chave, iv);
  const dados = Buffer.concat([cipher.update(token, "utf8"), cipher.final()]);
  return [
    "v1",
    iv.toString("base64url"),
    cipher.getAuthTag().toString("base64url"),
    dados.toString("base64url"),
  ].join(".");
}

test("permissões: ADMIN tudo, legado sem configuração, subpermissões somam", () => {
  assert.deepEqual(
    permissoesMarketingUsuario({ perfil: "ADMIN", modulosPermitidos: [] }),
    { visao: true, investimento: true, leads: true, configuracao: true },
  );
  assert.deepEqual(
    permissoesMarketingUsuario({
      perfil: "RECEPCAO",
      modulosPermitidos: ["MARKETING"],
    }),
    { visao: true, investimento: true, leads: true, configuracao: false },
  );
  assert.deepEqual(
    permissoesMarketingUsuario({
      perfil: "RECEPCAO",
      modulosPermitidos: ["MARKETING_VISAO", "MARKETING_LEADS"],
    }),
    { visao: true, investimento: false, leads: true, configuracao: false },
  );
  assert.deepEqual(
    permissoesMarketingUsuario({
      perfil: "PROFISSIONAL",
      modulosPermitidos: ["MARKETING_CONFIGURACAO"],
    }),
    { visao: false, investimento: false, leads: false, configuracao: true },
  );
  assert.deepEqual(
    permissoesMarketingUsuario({ perfil: "RECEPCAO", modulosPermitidos: [] }),
    { visao: false, investimento: false, leads: false, configuracao: false },
  );
});

test("máscara: sem investimento some valor, sem leads some contagem e CPL", () => {
  const dados = {
    indicadores: { investimento: 100, leads: 4, custoPorLead: 25, cliques: 10 },
    campanhas: [{ nome: "A", investimento: 100, cpl: 25, leads: 4 }],
  };

  const semInvestimento = mascararDadosMarketing(dados, {
    visao: true,
    investimento: false,
    leads: true,
    configuracao: false,
  });
  assert.equal(semInvestimento.indicadores.investimento, null);
  assert.equal(semInvestimento.indicadores.custoPorLead, null);
  assert.equal(semInvestimento.campanhas[0].cpl, null);
  assert.equal(semInvestimento.indicadores.leads, 4);
  assert.equal(semInvestimento.indicadores.cliques, 10);

  const semLeads = mascararDadosMarketing(dados, {
    visao: true,
    investimento: true,
    leads: false,
    configuracao: false,
  });
  assert.equal(semLeads.indicadores.leads, null);
  assert.equal(semLeads.indicadores.custoPorLead, null);
  assert.equal(semLeads.campanhas[0].cpl, null);
  assert.equal(semLeads.indicadores.investimento, 100);

  // Original intacto.
  assert.equal(dados.indicadores.investimento, 100);
});

test("estado: token ilegível é detectável sem sincronizar", () => {
  assert.equal(estadoConexaoMeta(null), "DESCONECTADO");
  assert.equal(
    estadoConexaoMeta({ tokenCriptografado: null, adAccountId: "act_1" }),
    "DESCONECTADO",
  );
  assert.equal(
    estadoConexaoMeta({
      tokenCriptografado: "v1.lixo.lixo.lixo",
      adAccountId: "act_123456789012345",
      status: "CONECTADO",
    }),
    "ERRO_DESCRIPTOGRAFIA",
  );
  assert.equal(
    estadoConexaoMeta({
      tokenCriptografado: tokenCriptografadoValido("token-de-teste-1234567890"),
      adAccountId: "act_123456789012345",
      status: "CONECTADO",
    }),
    "CONECTADO",
  );
  assert.equal(
    estadoConexaoMeta({
      tokenCriptografado: tokenCriptografadoValido("token-de-teste-1234567890"),
      adAccountId: "act_123456789012345",
      status: "ERRO_TOKEN",
    }),
    "ERRO_TOKEN",
  );
});

test("erro pt-BR: Meta recusando nunca vaza inglês cru", async () => {
  const fetchOriginal = globalThis.fetch;
  try {
    globalThis.fetch = async () => ({
      ok: false,
      status: 400,
      text: async () =>
        JSON.stringify({
          error: { code: 190, message: "Invalid OAuth access token." },
        }),
    });
    await assert.rejects(
      testarConexaoMeta({
        adAccountId: "123456789012345",
        token: "token-invalido-de-teste-123456",
      }),
      (error) => {
        assert.equal(error.codigo, "TOKEN_INVALIDO");
        assert.match(error.mensagem, /Token da Meta expirado ou inválido/);
        assert.ok(error.acao.length > 0);
        assert.ok(!/Invalid OAuth/.test(error.mensagem + error.acao));
        return true;
      },
    );

    globalThis.fetch = async () => ({
      ok: false,
      status: 500,
      text: async () =>
        JSON.stringify({
          error: { code: 999, message: "Something went wrong internally." },
        }),
    });
    await assert.rejects(
      testarConexaoMeta({
        adAccountId: "123456789012345",
        token: "token-qualquer-de-teste-123456",
      }),
      (error) => {
        assert.equal(error.codigo, "META_RECUSOU");
        assert.ok(!/Something went wrong/.test(error.mensagem + error.acao));
        return true;
      },
    );

    globalThis.fetch = async () => {
      throw new TypeError("fetch failed");
    };
    await assert.rejects(
      testarConexaoMeta({
        adAccountId: "123456789012345",
        token: "token-qualquer-de-teste-123456",
      }),
      (error) => {
        assert.equal(error.codigo, "REDE_META");
        assert.match(error.mensagem, /Não foi possível falar com a Meta/);
        return true;
      },
    );
  } finally {
    globalThis.fetch = fetchOriginal;
  }

  // Erro desconhecido vira genérico pt-BR, sem texto cru.
  const generico = normalizarErroMarketing(
    new Error("Unsupported state or unable to authenticate data"),
  );
  assert.equal(generico.codigo, "ERRO_INTERNO_MARKETING");
  assert.ok(!/Unsupported/.test(generico.mensagem));
});

test("middleware delega /marketing às subpermissões da rota", () => {
  const executar = (middleware, { method, path, perfil, modulosPermitidos }) => {
    let chamouNext = false;
    let status = 200;
    const response = {
      status(codigo) {
        status = codigo;
        return this;
      },
      json() {
        return this;
      },
    };
    middleware(
      { method, path, usuario: { id: "u1", perfil, modulosPermitidos } },
      response,
      () => {
        chamouNext = true;
      },
    );
    return { chamouNext, status };
  };

  // Recepção com subpermissão de configuração alcança a rota de sync.
  assert.equal(
    executar(autorizarAcessoPorModulo, {
      method: "POST",
      path: "/marketing/meta/sincronizar",
      perfil: "RECEPCAO",
      modulosPermitidos: ["MARKETING_CONFIGURACAO"],
    }).chamouNext,
    true,
  );
  // Profissional só com subpermissão (sem legado) também.
  assert.equal(
    executar(autorizarAcessoIndividualPorModulo, {
      method: "GET",
      path: "/marketing/meta/configuracao",
      perfil: "PROFISSIONAL",
      modulosPermitidos: ["MARKETING_CONFIGURACAO"],
    }).chamouNext,
    true,
  );
  // Fora do Marketing, a regra antiga continua valendo.
  assert.equal(
    executar(autorizarAcessoPorModulo, {
      method: "GET",
      path: "/relatorios",
      perfil: "RECEPCAO",
      modulosPermitidos: ["MARKETING_CONFIGURACAO"],
    }).status,
    403,
  );
});

// ---------------------------------------------------------------------
// Postgres real + rotas reais + Meta mockada.
// ---------------------------------------------------------------------
const urlBancoTeste = process.env.MARKETING_TEST_DATABASE_URL || "";
const temBancoTeste = /teste|test/i.test(urlBancoTeste);

test(
  "fluxo completo no Postgres real (token ilegível → reconexão → sync)",
  { skip: !temBancoTeste && "sem MARKETING_TEST_DATABASE_URL" },
  async (t) => {
    const express = (await import("express")).default;
    const prisma = (await import("../src/lib/prisma.js")).default;
    const marketingRoutes = (await import("../src/routes/marketing.routes.js"))
      .default;

    const app = express();
    app.use(express.json());
    app.use("/api", (request, _response, next) => {
      request.usuario = JSON.parse(
        Buffer.from(request.headers["x-usuario"], "base64").toString("utf8"),
      );
      next();
    });
    app.use("/api", autorizarAcessoIndividualPorModulo);
    app.use("/api", autorizarAcessoPorModulo);
    app.use("/api/marketing", marketingRoutes);
    const servidor = app.listen(0);
    const base = `http://127.0.0.1:${servidor.address().port}/api/marketing`;

    const ADMIN = { id: "admin", perfil: "ADMIN", modulosPermitidos: [] };
    const LEGADO = {
      id: "legado",
      perfil: "RECEPCAO",
      modulosPermitidos: ["MARKETING"],
    };
    const VISAO_LEADS = {
      id: "visao-leads",
      perfil: "RECEPCAO",
      modulosPermitidos: ["MARKETING_VISAO", "MARKETING_LEADS"],
    };
    const SO_VISAO = {
      id: "so-visao",
      perfil: "RECEPCAO",
      modulosPermitidos: ["MARKETING_VISAO"],
    };
    const SO_CONFIG = {
      id: "so-config",
      perfil: "PROFISSIONAL",
      modulosPermitidos: ["MARKETING_CONFIGURACAO"],
    };
    const SEM_ACESSO = { id: "sem", perfil: "RECEPCAO", modulosPermitidos: [] };

    const chamar = async (usuario, metodo, caminho, corpo) => {
      const resposta = await fetchReal(`${base}${caminho}`, {
        method: metodo,
        headers: {
          "content-type": "application/json",
          "x-usuario": Buffer.from(JSON.stringify(usuario)).toString("base64"),
        },
        body: corpo ? JSON.stringify(corpo) : undefined,
      });
      return { status: resposta.status, dados: await resposta.json() };
    };

    // Mock da Meta: token "token-novo..." funciona; qualquer outro é 190.
    const fetchReal = globalThis.fetch;
    globalThis.fetch = async (url, opcoes = {}) => {
      const texto = String(url);
      if (!texto.includes("graph.facebook.com")) {
        return fetchReal(url, opcoes);
      }
      const autorizado = String(opcoes.headers?.Authorization || "").includes(
        "token-novo",
      );
      const responder = (ok, dados) => ({
        ok,
        status: ok ? 200 : 400,
        text: async () => JSON.stringify(dados),
      });
      if (!autorizado) {
        return responder(false, {
          error: { code: 190, message: "Invalid OAuth access token." },
        });
      }
      if (/act_\d+\?/.test(texto) || /act_\d+$/.test(texto.split("?")[0])) {
        return responder(true, {
          id: "act_123456789012345",
          name: "Conta da Clínica",
          currency: "BRL",
          timezone_name: "America/Sao_Paulo",
        });
      }
      if (texto.includes("/campaigns")) {
        return responder(true, {
          data: [
            {
              id: "camp-1",
              name: "Campanha Teste",
              objective: "OUTCOME_LEADS",
              status: "ACTIVE",
              effective_status: "ACTIVE",
            },
          ],
        });
      }
      if (texto.includes("/adsets")) {
        return responder(true, {
          data: [
            {
              id: "conj-1",
              campaign_id: "camp-1",
              name: "Conjunto Teste",
              status: "ACTIVE",
              effective_status: "ACTIVE",
            },
          ],
        });
      }
      if (texto.includes("/ads")) {
        return responder(true, {
          data: [
            {
              id: "anun-1",
              campaign_id: "camp-1",
              adset_id: "conj-1",
              name: "Anúncio Teste",
              status: "ACTIVE",
              effective_status: "ACTIVE",
            },
          ],
        });
      }
      if (texto.includes("/insights")) {
        const hoje = new Date().toISOString().slice(0, 10);
        return responder(true, {
          data: [
            {
              ad_id: "anun-1",
              campaign_id: "camp-1",
              adset_id: "conj-1",
              date_start: hoje,
              date_stop: hoje,
              spend: "100.00",
              impressions: "1000",
              reach: "800",
              clicks: "50",
              actions: [
                { action_type: "lead", value: "4" },
                {
                  action_type: "onsite_conversion.messaging_conversation_started_7d",
                  value: "2",
                },
              ],
            },
          ],
        });
      }
      return responder(true, { data: [] });
    };

    try {
      // Base limpa só das tabelas do Marketing, no banco de teste.
      await prisma.marketingLead.deleteMany();
      await prisma.marketingInsight.deleteMany();
      await prisma.marketingAnuncio.deleteMany();
      await prisma.marketingConjuntoAnuncio.deleteMany();
      await prisma.marketingCampanha.deleteMany();
      await prisma.marketingCriativo.deleteMany();
      await prisma.marketingSincronizacao.deleteMany();
      await prisma.marketingMetaIntegracao.deleteMany();

      const hoje = new Date();
      hoje.setUTCHours(0, 0, 0, 0);
      await prisma.marketingMetaIntegracao.create({
        data: {
          id: "principal",
          adAccountId: "act_123456789012345",
          pageId: "pagina-1",
          instagramAccountId: "insta-1",
          nomeConta: "Conta da Clínica",
          moeda: "BRL",
          timezone: "America/Sao_Paulo",
          status: "CONECTADO",
          tokenCriptografado: "v1.lixo.lixo.lixo",
          ultimaSincronizacao: hoje,
          ultimoErro: "Unsupported state or unable to authenticate data",
        },
      });
      const campanha = await prisma.marketingCampanha.create({
        data: {
          integracaoId: "principal",
          metaId: "camp-1",
          nome: "Campanha Teste",
        },
      });
      await prisma.marketingInsight.create({
        data: {
          integracaoId: "principal",
          chaveUnica: "act_123456789012345:ad:anun-1:antigo",
          nivel: "AD",
          objetoMetaId: "anun-1",
          data: hoje,
          investimento: 100,
          leads: 4,
          mensagens: 2,
        },
      });
      await prisma.marketingLead.create({
        data: {
          integracaoId: "principal",
          metaLeadId: "lead-1",
          nome: "Lead Teste",
          campanhaMetaId: "camp-1",
        },
      });
      await prisma.marketingSincronizacao.create({
        data: {
          integracaoId: "principal",
          tipo: "META_ADS_90_DIAS",
          status: "SUCESSO",
          finalizadoEm: hoje,
          registrosLidos: 3,
          registrosGravados: 3,
        },
      });
      assert.ok(campanha.id);

      await t.test("token ilegível → estado na configuração e no status", async () => {
        const config = await chamar(ADMIN, "GET", "/meta/configuracao");
        assert.equal(config.status, 200);
        assert.equal(config.dados.conexao.estado, "ERRO_DESCRIPTOGRAFIA");
        assert.equal(config.dados.conexao.conectado, false);
        assert.equal(config.dados.conexao.contaAnunciosId, "act_123456789012345");
        assert.equal(config.dados.conexao.paginaId, "pagina-1");
        assert.equal(config.dados.conexao.instagramId, "insta-1");
        assert.equal(config.dados.conexao.ultimoErro.codigo, "TOKEN_ILEGIVEL");
        assert.match(config.dados.conexao.ultimoErro.mensagem, /não pôde ser lido/);
        assert.ok(config.dados.conexao.ultimoErro.acao.length > 0);
        assert.equal(config.dados.atribuicaoDias, 30);
        assert.deepEqual(config.dados.permissoesUsuario, {
          visao: true,
          investimento: true,
          leads: true,
          configuracao: true,
        });
        assert.equal(config.dados.sincronizacoes.length, 1);
        assert.equal(config.dados.sincronizacoes[0].status, "SUCESSO");
        assert.equal(config.dados.sincronizacoes[0].registros, 3);
        // Nem token nem erro cru em inglês na resposta.
        assert.ok(!JSON.stringify(config.dados).includes("lixo"));
        assert.ok(!JSON.stringify(config.dados).includes("Unsupported"));

        const status = await chamar(LEGADO, "GET", "/meta/status");
        assert.equal(status.dados.estado, "ERRO_DESCRIPTOGRAFIA");
        assert.equal(status.dados.conectado, false);
      });

      await t.test("sync com token ilegível registra erro pt-BR e não apaga dados", async () => {
        const sync = await chamar(ADMIN, "POST", "/meta/sincronizar");
        assert.equal(sync.status, 400);
        assert.equal(sync.dados.codigo, "TOKEN_ILEGIVEL");
        assert.match(sync.dados.mensagem, /não pôde ser lido/);
        assert.ok(sync.dados.acao.length > 0);

        const config = await chamar(ADMIN, "GET", "/meta/configuracao");
        assert.equal(config.dados.sincronizacoes.length, 2);
        assert.equal(config.dados.sincronizacoes[0].status, "ERRO");
        assert.match(config.dados.sincronizacoes[0].mensagem, /não pôde ser lido/);
        assert.equal(config.dados.sincronizacoes[1].status, "SUCESSO");

        assert.equal(await prisma.marketingCampanha.count(), 1);
        assert.equal(await prisma.marketingInsight.count(), 1);
        assert.equal(await prisma.marketingLead.count(), 1);
      });

      await t.test("permissões papel menor: sem config 403, sem investimento sem valores, legado", async () => {
        assert.equal((await chamar(LEGADO, "GET", "/meta/configuracao")).status, 403);
        assert.equal((await chamar(LEGADO, "POST", "/meta/sincronizar")).status, 403);
        assert.equal(
          (
            await chamar(LEGADO, "POST", "/meta/testar-conexao", {
              adAccountId: "123456789012345",
              token: "token-novo-de-teste-1234567890",
            })
          ).status,
          403,
        );
        assert.equal((await chamar(LEGADO, "POST", "/meta/desconectar")).status, 403);

        // Legado vê dados com valores.
        const dashLegado = await chamar(LEGADO, "GET", "/dashboard");
        assert.equal(dashLegado.status, 200);
        assert.equal(dashLegado.dados.indicadores.investimento, 100);
        assert.equal(dashLegado.dados.indicadores.leads, 4);

        // Visão+leads sem investimento: valores mascarados, leads visíveis.
        const dashSemInv = await chamar(VISAO_LEADS, "GET", "/dashboard");
        assert.equal(dashSemInv.dados.indicadores.investimento, null);
        assert.equal(dashSemInv.dados.indicadores.custoPorLead, null);
        assert.equal(dashSemInv.dados.indicadores.leads, 4);
        assert.equal(
          (await chamar(VISAO_LEADS, "GET", "/inteligencia")).status,
          403,
        );
        const gerencialSemInv = await chamar(VISAO_LEADS, "GET", "/gerencial");
        assert.equal(gerencialSemInv.status, 200);
        assert.ok(
          !JSON.stringify(gerencialSemInv.dados).includes('"investimento":100'),
        );
        assert.ok(
          JSON.stringify(gerencialSemInv.dados).includes('"investimento":null'),
        );

        // Só visão: leads também mascarados.
        const dashSoVisao = await chamar(SO_VISAO, "GET", "/dashboard");
        assert.equal(dashSoVisao.dados.indicadores.leads, null);
        assert.equal(dashSoVisao.dados.indicadores.investimento, null);

        // Só configuração: configura, não vê dados.
        assert.equal((await chamar(SO_CONFIG, "GET", "/meta/configuracao")).status, 200);
        assert.equal((await chamar(SO_CONFIG, "GET", "/dashboard")).status, 403);

        // Sem nada: sem acesso.
        assert.equal((await chamar(SEM_ACESSO, "GET", "/dashboard")).status, 403);
        assert.equal((await chamar(SEM_ACESSO, "GET", "/meta/status")).status, 403);
        const semAcesso = await chamar(SEM_ACESSO, "GET", "/meta/configuracao");
        assert.equal(semAcesso.status, 403);
        assert.equal(semAcesso.dados.codigo, "SEM_PERMISSAO");
      });

      await t.test("reconexão mock substitui token preservando histórico; sync mock sucesso idempotente", async () => {
        const conectar = await chamar(ADMIN, "POST", "/meta/conectar-token", {
          adAccountId: "123456789012345",
          token: "token-novo-de-teste-1234567890",
        });
        assert.equal(conectar.status, 200);
        assert.equal(conectar.dados.estado, "CONECTADO");
        assert.ok(!JSON.stringify(conectar.dados).includes("token-novo"));

        const config = await chamar(ADMIN, "GET", "/meta/configuracao");
        assert.equal(config.dados.conexao.estado, "CONECTADO");
        assert.equal(config.dados.conexao.conectado, true);
        assert.equal(config.dados.conexao.ultimoErro, null);
        assert.equal(config.dados.conexao.paginaId, "pagina-1");
        assert.equal(config.dados.sincronizacoes.length, 2);

        const sync = await chamar(ADMIN, "POST", "/meta/sincronizar");
        assert.equal(sync.status, 200);
        assert.equal(sync.dados.sucesso, true);
        assert.equal(sync.dados.campanhas, 1);
        assert.equal(sync.dados.insights, 1);

        // Rodar de novo não duplica campanha nem insight do dia.
        const sync2 = await chamar(ADMIN, "POST", "/meta/sincronizar");
        assert.equal(sync2.status, 200);
        assert.equal(await prisma.marketingCampanha.count(), 1);
        assert.equal(
          await prisma.marketingInsight.count({
            where: { objetoMetaId: "anun-1" },
          }),
          2, // o antigo semeado + o do sync (chave do dia)
        );
        assert.equal(await prisma.marketingLead.count(), 1);

        const config2 = await chamar(ADMIN, "GET", "/meta/configuracao");
        assert.equal(config2.dados.sincronizacoes[0].status, "SUCESSO");
        assert.ok(config2.dados.sincronizacoes[0].registros > 0);
        assert.ok(config2.dados.conexao.ultimaSincronizacao);
      });

      await t.test("erro pt-BR ao reconectar com token inválido não derruba a conexão boa", async () => {
        const conectar = await chamar(ADMIN, "POST", "/meta/conectar-token", {
          adAccountId: "123456789012345",
          token: "token-velho-invalido-1234567890",
        });
        assert.equal(conectar.status, 400);
        assert.equal(conectar.dados.codigo, "TOKEN_INVALIDO");
        assert.ok(!JSON.stringify(conectar.dados).includes("Invalid OAuth"));

        const config = await chamar(ADMIN, "GET", "/meta/configuracao");
        assert.equal(config.dados.conexao.estado, "CONECTADO");
      });

      await t.test("desconectar apaga token e mantém histórico e dados", async () => {
        const antes = await chamar(ADMIN, "GET", "/meta/configuracao");
        const totalHistorico = antes.dados.sincronizacoes.length;

        const desconectar = await chamar(ADMIN, "POST", "/meta/desconectar");
        assert.equal(desconectar.status, 200);
        assert.equal(desconectar.dados.estado, "DESCONECTADO");

        const config = await chamar(ADMIN, "GET", "/meta/configuracao");
        assert.equal(config.dados.conexao.estado, "DESCONECTADO");
        assert.equal(config.dados.conexao.conectado, false);
        assert.equal(config.dados.conexao.contaAnunciosId, "act_123456789012345");
        assert.equal(config.dados.sincronizacoes.length, totalHistorico);
        assert.equal(await prisma.marketingCampanha.count(), 1);
        assert.equal(await prisma.marketingLead.count(), 1);

        const integracao = await prisma.marketingMetaIntegracao.findUnique({
          where: { id: "principal" },
        });
        assert.equal(integracao.tokenCriptografado, null);

        // Sync desconectado: erro pt-BR registrado, sem apagar nada.
        const sync = await chamar(ADMIN, "POST", "/meta/sincronizar");
        assert.equal(sync.status, 400);
        assert.equal(sync.dados.codigo, "NAO_CONECTADO");
        assert.equal(await prisma.marketingCampanha.count(), 1);
      });
    } finally {
      globalThis.fetch = fetchReal;
      servidor.close();
      await prisma.$disconnect().catch(() => {});
    }
  },
);
