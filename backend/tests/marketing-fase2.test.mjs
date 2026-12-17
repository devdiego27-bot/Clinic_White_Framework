// Marketing fase 2: catálogo atual × histórico, comparativo com
// período anterior, leads e funil por fato registrado (30 dias).
//
// Parte unitária roda sempre. Parte com Postgres real roda quando
// MARKETING_TEST_DATABASE_URL aponta para um banco de teste (o nome
// precisa conter "teste" ou "test"), já com as migrations de
// prisma/migrations aplicadas na ordem. A Meta é sempre mockada
// (fetch), sem token real.

import assert from "node:assert/strict";
import crypto from "node:crypto";
import { readFileSync } from "node:fs";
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
  centavosPorUnidade,
  filtrarPorCatalogo,
  mascararDadosMarketing,
  montarComparativoKpi,
  montarRespostaCatalogo,
  paraCentavos,
  resolverFiltroCatalogo,
  variacaoPercentual,
} = await import("../src/services/marketing-comum.service.js");

const { estadoLeadsFormulario, STATUS_LEAD_MARKETING } = await import(
  "../src/services/marketing-leads.service.js"
);

const {
  autorizarAcessoIndividualPorModulo,
  autorizarAcessoPorModulo,
} = await import("../src/middlewares/permissoes.middleware.js");

test("catálogo: padrão atual com snapshot, todos sem snapshot", () => {
  const comSnapshot = { snapshotCatalogoMetaEm: new Date() };
  const semSnapshot = { snapshotCatalogoMetaEm: null };
  assert.equal(resolverFiltroCatalogo(comSnapshot, undefined), "atual");
  assert.equal(resolverFiltroCatalogo(semSnapshot, undefined), "todos");
  assert.equal(resolverFiltroCatalogo(null, undefined), "todos");
  assert.equal(resolverFiltroCatalogo(comSnapshot, "historico"), "historico");
  assert.equal(resolverFiltroCatalogo(comSnapshot, "TODOS"), "todos");
  assert.equal(resolverFiltroCatalogo(comSnapshot, "lixo"), "atual");
  assert.equal(resolverFiltroCatalogo(semSnapshot, "lixo"), "todos");
});

test("catálogo: atual/histórico pelo snapshot; sem snapshot nada some", () => {
  const itens = [{ metaId: "a" }, { metaId: "b" }, { metaId: "c" }];
  const atuais = new Set(["a", "c"]);
  assert.deepEqual(
    filtrarPorCatalogo(itens, atuais, "atual", true).map((i) => i.metaId),
    ["a", "c"],
  );
  assert.deepEqual(
    filtrarPorCatalogo(itens, atuais, "historico", true).map((i) => i.metaId),
    ["b"],
  );
  assert.equal(filtrarPorCatalogo(itens, atuais, "todos", true).length, 3);
  // Sem snapshot: atual mostra tudo, histórico não inventa nada.
  assert.equal(filtrarPorCatalogo(itens, atuais, "atual", false).length, 3);
  assert.equal(filtrarPorCatalogo(itens, atuais, "historico", false).length, 0);
});

test("catálogo: resposta com filtro, snapshotEm, totais e contagens", () => {
  const resposta = montarRespostaCatalogo({
    integracao: {
      snapshotCatalogoMetaEm: new Date("2026-12-17T12:00:00.000Z"),
      campanhasAtuaisMetaIds: ["camp-1"],
      conjuntosAtuaisMetaIds: ["conj-1", "conj-2"],
      anunciosAtuaisMetaIds: [],
    },
    filtro: "atual",
    estrutura: {
      campanhas: [{ metaId: "camp-1" }, { metaId: "camp-2" }],
      conjuntos: [{ metaId: "conj-1" }, { metaId: "conj-2" }, { metaId: "conj-3" }],
      anuncios: [{ metaId: "anun-1" }],
    },
  });
  assert.equal(resposta.filtro, "atual");
  assert.equal(resposta.snapshotEm, "2026-12-17T12:00:00.000Z");
  assert.deepEqual(resposta.totais, { atual: 1, historico: 1 });
  assert.deepEqual(resposta.contagens.atual, {
    campanhas: 1,
    conjuntos: 2,
    anuncios: 0,
  });
  assert.deepEqual(resposta.contagens.historico, {
    campanhas: 1,
    conjuntos: 1,
    anuncios: 1,
  });

  const semSnapshot = montarRespostaCatalogo({
    integracao: null,
    filtro: "todos",
    estrutura: { campanhas: [{ metaId: "x" }], conjuntos: [], anuncios: [] },
  });
  assert.equal(semSnapshot.snapshotEm, null);
  assert.deepEqual(semSnapshot.totais, { atual: 1, historico: 0 });
});

test("centavos e variação: inteiro exato, divisão por zero é null", () => {
  assert.equal(paraCentavos(199.9), 19990);
  assert.equal(paraCentavos("10.005"), 1001);
  assert.equal(paraCentavos(0), 0);
  assert.equal(centavosPorUnidade(30000, 15), 2000);
  assert.equal(centavosPorUnidade(30000, 0), null);
  assert.equal(centavosPorUnidade(null, 5), null);
  assert.equal(variacaoPercentual(150, 100), 50);
  assert.equal(variacaoPercentual(50, 100), -50);
  assert.equal(variacaoPercentual(100, 0), null);
  assert.equal(variacaoPercentual(0, 0), null);
  assert.equal(variacaoPercentual(null, 100), null);
  assert.deepEqual(montarComparativoKpi(10, 0), {
    atual: 10,
    anterior: 0,
    variacaoPercentual: null,
  });
});

test("máscara fase 2: comparativo mantém formato, série e tabelas sem dinheiro", () => {
  const dados = {
    comparativo: {
      kpis: {
        investimentoCentavos: { atual: 30000, anterior: 15000, variacaoPercentual: 100 },
        cplCentavos: { atual: 2000, anterior: 3000, variacaoPercentual: -33.33 },
        leads: { atual: 15, anterior: 5, variacaoPercentual: 200 },
        cliques: { atual: 300, anterior: 100, variacaoPercentual: 200 },
      },
    },
    serieDiaria: [{ data: "2026-12-02", investimentoCentavos: 20000, leads: 10, conversas: 5, cliques: 200 }],
    rankings: { campanhas: [{ nome: "A", investimento: 300, investimentoCentavos: 30000, leads: 15 }] },
  };

  const semInvestimento = mascararDadosMarketing(dados, {
    visao: true, investimento: false, leads: true, configuracao: false,
  });
  assert.deepEqual(semInvestimento.comparativo.kpis.investimentoCentavos, {
    atual: null, anterior: null, variacaoPercentual: null,
  });
  assert.deepEqual(semInvestimento.comparativo.kpis.cplCentavos, {
    atual: null, anterior: null, variacaoPercentual: null,
  });
  assert.equal(semInvestimento.comparativo.kpis.leads.atual, 15);
  assert.equal(semInvestimento.serieDiaria[0].investimentoCentavos, null);
  assert.equal(semInvestimento.serieDiaria[0].leads, 10);
  assert.equal(semInvestimento.rankings.campanhas[0].investimentoCentavos, null);
  assert.equal(semInvestimento.rankings.campanhas[0].investimento, null);

  const semLeads = mascararDadosMarketing(dados, {
    visao: true, investimento: true, leads: false, configuracao: false,
  });
  assert.deepEqual(semLeads.comparativo.kpis.leads, {
    atual: null, anterior: null, variacaoPercentual: null,
  });
  assert.deepEqual(semLeads.comparativo.kpis.cplCentavos, {
    atual: null, anterior: null, variacaoPercentual: null,
  });
  assert.equal(semLeads.comparativo.kpis.investimentoCentavos.atual, 30000);
  assert.equal(semLeads.serieDiaria[0].leads, null);
  assert.equal(semLeads.serieDiaria[0].investimentoCentavos, 20000);
});

test("leads de formulário: sem leads_retrieval estado claro, sem inventar", () => {
  const sem = estadoLeadsFormulario({ scopes: ["ads_read"] });
  assert.equal(sem.disponivel, false);
  assert.match(sem.motivo, /leads_retrieval/);
  assert.equal(estadoLeadsFormulario(null).disponivel, false);
  assert.deepEqual(
    estadoLeadsFormulario({ scopes: ["ads_read", "leads_retrieval"] }),
    { disponivel: true, motivo: null },
  );
  assert.deepEqual(STATUS_LEAD_MARKETING, [
    "NOVO", "CONTATO", "AGENDADO", "COMPARECEU", "ORCAMENTO", "FECHADO", "PERDIDO",
  ]);
});

test("migration do catálogo é idempotente (IF NOT EXISTS nas 4 colunas)", () => {
  const sql = readFileSync(
    new URL(
      "../prisma/migrations/20261217_marketing_catalogo_atual_fase2/migration.sql",
      import.meta.url,
    ),
    "utf8",
  );
  for (const coluna of [
    "campanhasAtuaisMetaIds",
    "conjuntosAtuaisMetaIds",
    "anunciosAtuaisMetaIds",
    "snapshotCatalogoMetaEm",
  ]) {
    assert.match(sql, new RegExp(`ADD COLUMN IF NOT EXISTS "${coluna}"`));
  }
});

// ---------------------------------------------------------------------
// Postgres real + rotas reais + Meta mockada.
// ---------------------------------------------------------------------
const urlBancoTeste = process.env.MARKETING_TEST_DATABASE_URL || "";
const temBancoTeste = /teste|test/i.test(urlBancoTeste);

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

test(
  "fluxo fase 2 no Postgres real (catálogo, comparativo, leads, funil, sync)",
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
    const VISAO_LEADS = {
      id: "visao-leads", perfil: "RECEPCAO",
      modulosPermitidos: ["MARKETING_VISAO", "MARKETING_LEADS"],
    };
    const VISAO_INV = {
      id: "visao-inv", perfil: "RECEPCAO",
      modulosPermitidos: ["MARKETING_VISAO", "MARKETING_INVESTIMENTO"],
    };
    const SO_VISAO = {
      id: "so-visao", perfil: "RECEPCAO",
      modulosPermitidos: ["MARKETING_VISAO"],
    };

    const fetchReal = globalThis.fetch;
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

    // Mock da Meta para o sync gravar o snapshot (só o catálogo atual).
    globalThis.fetch = async (url, opcoes = {}) => {
      const texto = String(url);
      if (!texto.includes("graph.facebook.com")) return fetchReal(url, opcoes);
      const responder = (dados) => ({
        ok: true, status: 200, text: async () => JSON.stringify(dados),
      });
      if (texto.includes("/campaigns")) {
        return responder({ data: [{ id: "camp-atual", name: "Campanha Atual", objective: "OUTCOME_LEADS", status: "ACTIVE", effective_status: "ACTIVE" }] });
      }
      if (texto.includes("/adsets")) {
        return responder({ data: [{ id: "conj-atual", campaign_id: "camp-atual", name: "Conjunto Atual", status: "ACTIVE", effective_status: "ACTIVE" }] });
      }
      if (texto.includes("/ads")) {
        return responder({ data: [{ id: "anun-atual", campaign_id: "camp-atual", adset_id: "conj-atual", name: "Anúncio Atual", status: "ACTIVE", effective_status: "ACTIVE" }] });
      }
      if (texto.includes("/insights")) return responder({ data: [] });
      return responder({ data: [] });
    };

    const PERIODO = "inicio=2026-12-01&fim=2026-12-10";

    try {
      // Base limpa das tabelas envolvidas, só no banco de teste.
      await prisma.pagamentoReceber.deleteMany();
      await prisma.parcelaReceber.deleteMany();
      await prisma.contaReceber.deleteMany();
      await prisma.orcamentoItem.deleteMany();
      await prisma.orcamento.deleteMany();
      await prisma.agendamento.deleteMany();
      await prisma.marketingLead.deleteMany();
      await prisma.marketingInsight.deleteMany();
      await prisma.marketingAnuncio.deleteMany();
      await prisma.marketingConjuntoAnuncio.deleteMany();
      await prisma.marketingCampanha.deleteMany();
      await prisma.marketingCriativo.deleteMany();
      await prisma.marketingSincronizacao.deleteMany();
      await prisma.marketingMetaIntegracao.deleteMany();
      await prisma.auditoria.deleteMany({ where: { modulo: "MARKETING" } });
      await prisma.paciente.deleteMany();

      const snapshotEm = new Date("2026-12-10T12:00:00.000Z");
      await prisma.marketingMetaIntegracao.create({
        data: {
          id: "principal",
          adAccountId: "act_123456789012345",
          nomeConta: "Conta da Clínica",
          moeda: "BRL",
          timezone: "America/Sao_Paulo",
          status: "CONECTADO",
          scopes: ["ads_read"], // sem leads_retrieval, como a Marcella
          tokenCriptografado: tokenCriptografadoValido("token-novo-de-teste-1234567890"),
          campanhasAtuaisMetaIds: ["camp-atual"],
          conjuntosAtuaisMetaIds: ["conj-atual"],
          anunciosAtuaisMetaIds: ["anun-atual"],
          snapshotCatalogoMetaEm: snapshotEm,
        },
      });

      const campAtual = await prisma.marketingCampanha.create({
        data: { integracaoId: "principal", metaId: "camp-atual", nome: "Campanha Atual", statusEfetivo: "ACTIVE" },
      });
      const campHist = await prisma.marketingCampanha.create({
        data: { integracaoId: "principal", metaId: "camp-hist", nome: "Campanha Histórica", statusEfetivo: "ARCHIVED" },
      });
      const conjAtual = await prisma.marketingConjuntoAnuncio.create({
        data: { integracaoId: "principal", campanhaId: campAtual.id, metaId: "conj-atual", nome: "Conjunto Atual" },
      });
      const conjHist = await prisma.marketingConjuntoAnuncio.create({
        data: { integracaoId: "principal", campanhaId: campHist.id, metaId: "conj-hist", nome: "Conjunto Histórico" },
      });
      await prisma.marketingAnuncio.create({
        data: { integracaoId: "principal", campanhaId: campAtual.id, conjuntoId: conjAtual.id, metaId: "anun-atual", nome: "Anúncio Atual", statusEfetivo: "ACTIVE" },
      });
      await prisma.marketingAnuncio.create({
        data: { integracaoId: "principal", campanhaId: campHist.id, conjuntoId: conjHist.id, metaId: "anun-hist", nome: "Anúncio Histórico", statusEfetivo: "ARCHIVED" },
      });

      const insight = (objetoMetaId, data, valores) =>
        prisma.marketingInsight.create({
          data: {
            integracaoId: "principal",
            chaveUnica: `act_123456789012345:ad:${objetoMetaId}:${data}`,
            nivel: "AD",
            objetoMetaId,
            data: new Date(`${data}T00:00:00.000Z`),
            ...valores,
          },
        });
      // Período atual (01–10/12), catálogo atual: R$ 300, 15 leads.
      await insight("anun-atual", "2026-12-02", { investimento: 200, impressoes: 10000n, alcance: 8000n, cliques: 200n, leads: 10, mensagens: 5 });
      await insight("anun-atual", "2026-12-03", { investimento: 100, impressoes: 5000n, alcance: 4000n, cliques: 100n, leads: 5, mensagens: 5 });
      // Histórico no mesmo período: não soma no atual.
      await insight("anun-hist", "2026-12-02", { investimento: 999, impressoes: 99999n, alcance: 1n, cliques: 1n, leads: 99, mensagens: 99 });
      // Período anterior (21–30/11): R$ 150, 5 leads.
      await insight("anun-atual", "2026-11-25", { investimento: 150, impressoes: 10000n, alcance: 5000n, cliques: 100n, leads: 5, mensagens: 2 });

      const paciente1 = await prisma.paciente.create({ data: { nome: "Paciente Um" } });
      const paciente2 = await prisma.paciente.create({ data: { nome: "Paciente Dois" } });
      const agendamento1 = await prisma.agendamento.create({
        data: {
          pacienteId: paciente1.id, titulo: "Avaliação", status: "ATENDIDO",
          inicio: new Date("2026-12-05T14:00:00.000Z"),
          fim: new Date("2026-12-05T15:00:00.000Z"),
          atendidoEm: new Date("2026-12-05T14:30:00.000Z"),
        },
      });
      const agendamento2 = await prisma.agendamento.create({
        data: {
          pacienteId: paciente2.id, titulo: "Avaliação", status: "FALTOU",
          inicio: new Date("2026-12-06T14:00:00.000Z"),
          fim: new Date("2026-12-06T15:00:00.000Z"),
        },
      });

      const lead = (dados) =>
        prisma.marketingLead.create({
          data: { integracaoId: "principal", origem: "META_ADS", ...dados },
        });
      const lead1 = await lead({
        metaLeadId: "lead-1", nome: "Lead Fechado", telefone: "61999990001",
        email: "fechado@exemplo.com", status: "FECHADO",
        capturadoEm: new Date("2026-12-02T10:00:00.000Z"),
        campanhaMetaId: "camp-atual", conjuntoMetaId: "conj-atual", anuncioMetaId: "anun-atual",
        pacienteId: paciente1.id, agendamentoId: agendamento1.id,
      });
      const lead2 = await lead({
        metaLeadId: "lead-2", nome: "Lead Contato", telefone: "61999990002",
        status: "CONTATO", capturadoEm: new Date("2026-12-03T10:00:00.000Z"),
        campanhaMetaId: "camp-atual", conjuntoMetaId: "conj-atual", anuncioMetaId: "anun-atual",
      });
      await lead({
        metaLeadId: "lead-3", nome: "Lead Histórico", status: "NOVO",
        capturadoEm: new Date("2026-12-04T10:00:00.000Z"),
        campanhaMetaId: "camp-hist", conjuntoMetaId: "conj-hist", anuncioMetaId: "anun-hist",
      });
      await lead({
        metaLeadId: "lead-4", nome: "Lead Faltou", status: "AGENDADO",
        capturadoEm: new Date("2026-12-05T10:00:00.000Z"),
        campanhaMetaId: "camp-atual", conjuntoMetaId: "conj-atual", anuncioMetaId: "anun-atual",
        pacienteId: paciente2.id, agendamentoId: agendamento2.id,
      });

      // Orçamento dentro da janela (paciente 1) e fora (paciente 2).
      await prisma.orcamento.create({
        data: { pacienteId: paciente1.id, status: "APROVADO", createdAt: new Date("2026-12-06T10:00:00.000Z") },
      });
      await prisma.orcamento.create({
        data: { pacienteId: paciente2.id, status: "APROVADO", createdAt: new Date("2027-02-01T10:00:00.000Z") },
      });
      // Receita: R$ 600 recebido na janela; estorno e fora da janela fora.
      const conta = await prisma.contaReceber.create({
        data: { pacienteId: paciente1.id, descricao: "Tratamento", valorTotal: 1500, status: "PARCIAL" },
      });
      await prisma.pagamentoReceber.create({
        data: { contaReceberId: conta.id, valor: 600, formaPagamento: "PIX", dataPagamento: new Date("2026-12-07T10:00:00.000Z") },
      });
      await prisma.pagamentoReceber.create({
        data: { contaReceberId: conta.id, valor: 400, formaPagamento: "PIX", dataPagamento: new Date("2026-12-08T10:00:00.000Z"), estornado: true },
      });
      await prisma.pagamentoReceber.create({
        data: { contaReceberId: conta.id, valor: 500, formaPagamento: "PIX", dataPagamento: new Date("2027-02-01T10:00:00.000Z") },
      });

      await t.test("dashboard: período, catálogo padrão atual e comparativo em centavos", async () => {
        const dash = await chamar(ADMIN, "GET", `/dashboard?${PERIODO}`);
        assert.equal(dash.status, 200);
        assert.deepEqual(dash.dados.periodo, { inicio: "2026-12-01", fim: "2026-12-10", dias: 10 });
        assert.equal(dash.dados.catalogo.filtro, "atual");
        assert.equal(dash.dados.catalogo.snapshotEm, snapshotEm.toISOString());
        assert.deepEqual(dash.dados.catalogo.totais, { atual: 1, historico: 1 });
        // Campos antigos intactos + centavos novos.
        assert.equal(dash.dados.indicadores.investimento, 300);
        assert.equal(dash.dados.indicadores.investimentoCentavos, 30000);
        assert.equal(dash.dados.indicadores.leads, 15);
        assert.equal(dash.dados.indicadores.conversas, 10);
        assert.equal(dash.dados.indicadores.custoPorLead, 20);
        assert.equal(dash.dados.indicadores.cplCentavos, 2000);

        const comp = dash.dados.comparativo;
        assert.deepEqual(comp.periodoAnterior, { inicio: "2026-11-21", fim: "2026-11-30" });
        assert.deepEqual(comp.kpis.investimentoCentavos, { atual: 30000, anterior: 15000, variacaoPercentual: 100 });
        assert.deepEqual(comp.kpis.impressoes, { atual: 15000, anterior: 10000, variacaoPercentual: 50 });
        assert.deepEqual(comp.kpis.alcance, { atual: 12000, anterior: 5000, variacaoPercentual: 140 });
        assert.deepEqual(comp.kpis.cliques, { atual: 300, anterior: 100, variacaoPercentual: 200 });
        assert.deepEqual(comp.kpis.ctr, { atual: 2, anterior: 1, variacaoPercentual: 100 });
        assert.deepEqual(comp.kpis.cpcCentavos, { atual: 100, anterior: 150, variacaoPercentual: -33.33 });
        assert.deepEqual(comp.kpis.cpmCentavos, { atual: 2000, anterior: 1500, variacaoPercentual: 33.33 });
        assert.deepEqual(comp.kpis.leads, { atual: 15, anterior: 5, variacaoPercentual: 200 });
        assert.deepEqual(comp.kpis.conversas, { atual: 10, anterior: 2, variacaoPercentual: 400 });
        assert.deepEqual(comp.kpis.cplCentavos, { atual: 2000, anterior: 3000, variacaoPercentual: -33.33 });

        assert.equal(dash.dados.serieDiaria.length, 10);
        const dia2 = dash.dados.serieDiaria.find((d) => d.data === "2026-12-02");
        assert.equal(dia2.investimentoCentavos, 20000);
        assert.equal(dia2.leads, 10);
        assert.equal(dia2.conversas, 5);
        assert.equal(dia2.cliques, 200);
        const diaVazio = dash.dados.serieDiaria.find((d) => d.data === "2026-12-09");
        assert.equal(diaVazio.investimentoCentavos, 0);
        assert.equal(diaVazio.cplCentavos, null);
      });

      await t.test("dashboard: histórico e todos não misturam com atual", async () => {
        const hist = await chamar(ADMIN, "GET", `/dashboard?${PERIODO}&catalogo=historico`);
        assert.equal(hist.dados.catalogo.filtro, "historico");
        assert.equal(hist.dados.indicadores.investimentoCentavos, 99900);
        assert.equal(hist.dados.indicadores.leads, 99);
        // Sem dado no período anterior: variação null, nunca inventada.
        assert.equal(hist.dados.comparativo.kpis.investimentoCentavos.anterior, 0);
        assert.equal(hist.dados.comparativo.kpis.investimentoCentavos.variacaoPercentual, null);
        assert.equal(hist.dados.comparativo.kpis.ctr.anterior, null);

        const todos = await chamar(ADMIN, "GET", `/dashboard?${PERIODO}&catalogo=todos`);
        assert.equal(todos.dados.indicadores.investimentoCentavos, 129900);
        assert.equal(todos.dados.indicadores.leads, 114);
      });

      await t.test("gerencial: catálogo filtra tabelas, filtros e métricas", async () => {
        const atual = await chamar(ADMIN, "GET", `/gerencial?${PERIODO}`);
        assert.equal(atual.status, 200);
        assert.equal(atual.dados.catalogo.filtro, "atual");
        assert.deepEqual(atual.dados.catalogo.totais, { atual: 1, historico: 1 });
        assert.equal(atual.dados.indicadores.investimentoCentavos, 30000);
        assert.deepEqual(atual.dados.rankings.campanhas.map((c) => c.metaId), ["camp-atual"]);
        assert.deepEqual(atual.dados.rankings.conjuntos.map((c) => c.metaId), ["conj-atual"]);
        assert.deepEqual(atual.dados.rankings.anuncios.map((a) => a.metaId), ["anun-atual"]);
        assert.deepEqual(atual.dados.filtros.campanhas.map((c) => c.metaId), ["camp-atual"]);
        assert.equal(atual.dados.comparativo.kpis.leads.atual, 15);
        const dia2 = atual.dados.serieDiaria.find((d) => d.data === "2026-12-02");
        assert.equal(dia2.investimentoCentavos, 20000);
        assert.equal(dia2.conversas, 5);

        const hist = await chamar(ADMIN, "GET", `/gerencial?${PERIODO}&catalogo=historico`);
        assert.deepEqual(hist.dados.rankings.campanhas.map((c) => c.metaId), ["camp-hist"]);
        assert.equal(hist.dados.indicadores.investimentoCentavos, 99900);
        assert.deepEqual(hist.dados.filtros.anuncios.map((a) => a.metaId), ["anun-hist"]);
      });

      await t.test("permissões: visão sem investimento/leads mascara comparativo, série e tabelas", async () => {
        const semInv = await chamar(VISAO_LEADS, "GET", `/dashboard?${PERIODO}`);
        assert.equal(semInv.dados.indicadores.investimento, null);
        assert.equal(semInv.dados.indicadores.investimentoCentavos, null);
        assert.deepEqual(semInv.dados.comparativo.kpis.investimentoCentavos, {
          atual: null, anterior: null, variacaoPercentual: null,
        });
        assert.equal(semInv.dados.comparativo.kpis.leads.atual, 15);
        assert.ok(semInv.dados.serieDiaria.every((d) => d.investimentoCentavos === null));
        assert.equal(semInv.dados.serieDiaria.find((d) => d.data === "2026-12-02").leads, 10);

        const gerSemInv = await chamar(VISAO_LEADS, "GET", `/gerencial?${PERIODO}`);
        assert.equal(gerSemInv.dados.rankings.campanhas[0].investimento, null);
        assert.equal(gerSemInv.dados.rankings.campanhas[0].investimentoCentavos, null);
        assert.equal(gerSemInv.dados.rankings.campanhas[0].leads, 15);

        const semLeads = await chamar(VISAO_INV, "GET", `/dashboard?${PERIODO}`);
        assert.equal(semLeads.dados.indicadores.leads, null);
        assert.deepEqual(semLeads.dados.comparativo.kpis.leads, {
          atual: null, anterior: null, variacaoPercentual: null,
        });
        assert.deepEqual(semLeads.dados.comparativo.kpis.cplCentavos, {
          atual: null, anterior: null, variacaoPercentual: null,
        });
        assert.equal(semLeads.dados.comparativo.kpis.investimentoCentavos.atual, 30000);
        assert.ok(semLeads.dados.serieDiaria.every((d) => d.leads === null));
      });

      await t.test("leads: lista com origem/vínculos, filtros e estado leads_retrieval", async () => {
        const lista = await chamar(ADMIN, "GET", "/leads");
        assert.equal(lista.status, 200);
        assert.equal(lista.dados.total, 4);
        assert.equal(lista.dados.leadsFormulario.disponivel, false);
        assert.match(lista.dados.leadsFormulario.motivo, /leads_retrieval/);
        assert.ok(!("investimento" in lista.dados));

        const fechado = lista.dados.leads.find((l) => l.id === lead1.id);
        assert.equal(fechado.nome, "Lead Fechado");
        assert.equal(fechado.campanhaNome, "Campanha Atual");
        assert.equal(fechado.conjuntoNome, "Conjunto Atual");
        assert.equal(fechado.anuncioNome, "Anúncio Atual");
        assert.equal(fechado.pacienteNome, "Paciente Um");
        assert.equal(fechado.agendamentoStatus, "ATENDIDO");
        assert.equal(fechado.agendamentoData, "2026-12-05T14:00:00.000Z");

        assert.equal((await chamar(ADMIN, "GET", "/leads?status=NOVO")).dados.total, 1);
        assert.equal((await chamar(ADMIN, "GET", "/leads?campanhaMetaId=camp-atual")).dados.total, 3);
        assert.equal((await chamar(ADMIN, "GET", "/leads?busca=fechado")).dados.total, 1);
        assert.equal((await chamar(ADMIN, "GET", "/leads?busca=61999990002")).dados.total, 1);
        assert.equal(
          (await chamar(ADMIN, "GET", "/leads?inicio=2026-12-03&fim=2026-12-04")).dados.total,
          2,
        );

        // Sem MARKETING_LEADS: 403 em lista, funil e PATCH.
        assert.equal((await chamar(SO_VISAO, "GET", "/leads")).status, 403);
        assert.equal((await chamar(VISAO_INV, "GET", "/leads")).status, 403);
        assert.equal((await chamar(SO_VISAO, "GET", `/funil?${PERIODO}`)).status, 403);
        assert.equal(
          (await chamar(SO_VISAO, "PATCH", `/leads/${lead2.id}`, { status: "CONTATO" })).status,
          403,
        );
      });

      await t.test("funil: fato registrado, 30 dias, receita recebida sem estorno", async () => {
        const funil = await chamar(ADMIN, "GET", `/funil?${PERIODO}`);
        assert.equal(funil.status, 200);
        assert.equal(funil.dados.atribuicaoDias, 30);
        assert.equal(funil.dados.investimentoCentavos, 30000);
        assert.equal(funil.dados.receitaRecebidaCentavos, 60000);
        const etapa = Object.fromEntries(funil.dados.etapas.map((e) => [e.chave, e]));
        assert.deepEqual(
          funil.dados.etapas.map((e) => [e.chave, e.quantidade]),
          [["LEAD", 3], ["CONTATO", 3], ["AGENDAMENTO", 2], ["COMPARECEU", 1], ["ORCAMENTO", 1], ["FECHADO", 1]],
        );
        assert.equal(etapa.LEAD.conversaoPercentual, null);
        assert.equal(etapa.CONTATO.conversaoPercentual, 100);
        assert.equal(etapa.AGENDAMENTO.conversaoPercentual, 66.67);
        assert.equal(etapa.COMPARECEU.conversaoPercentual, 50);
        assert.equal(etapa.LEAD.custoCentavos, 10000);
        assert.equal(etapa.FECHADO.custoCentavos, 30000);

        const hist = await chamar(ADMIN, "GET", `/funil?${PERIODO}&catalogo=historico`);
        assert.equal(hist.dados.etapas[0].quantidade, 1);
        assert.equal(hist.dados.etapas[1].quantidade, 0);
        assert.equal(hist.dados.etapas[1].custoCentavos, null);
        assert.equal(hist.dados.investimentoCentavos, 99900);
        assert.equal(hist.dados.receitaRecebidaCentavos, 0);

        // Leads sem investimento: quantidades sim, dinheiro null.
        const semInv = await chamar(VISAO_LEADS, "GET", `/funil?${PERIODO}`);
        assert.equal(semInv.status, 200);
        assert.equal(semInv.dados.investimentoCentavos, null);
        assert.equal(semInv.dados.receitaRecebidaCentavos, null);
        assert.ok(semInv.dados.etapas.every((e) => e.custoCentavos === null));
        assert.equal(semInv.dados.etapas[0].quantidade, 3);
      });

      await t.test("PATCH lead: valida vínculo/status e audita sem dado pessoal", async () => {
        const invalido = await chamar(ADMIN, "PATCH", `/leads/${lead2.id}`, { status: "VOANDO" });
        assert.equal(invalido.status, 400);
        assert.equal(invalido.dados.codigo, "DADOS_LEAD_INVALIDOS");

        const pacienteInexistente = await chamar(ADMIN, "PATCH", `/leads/${lead2.id}`, {
          pacienteId: "paciente-que-nao-existe",
        });
        assert.equal(pacienteInexistente.status, 400);

        const outroPaciente = await chamar(ADMIN, "PATCH", `/leads/${lead2.id}`, {
          pacienteId: paciente2.id,
          agendamentoId: agendamento1.id, // agendamento do paciente 1
        });
        assert.equal(outroPaciente.status, 400);
        assert.match(outroPaciente.dados.mensagem, /outro paciente/);

        const naoEncontrado = await chamar(ADMIN, "PATCH", "/leads/lead-que-nao-existe", {
          status: "CONTATO",
        });
        assert.equal(naoEncontrado.status, 404);

        // Vincular agendamento traz o paciente dono dele.
        const vinculado = await chamar(ADMIN, "PATCH", `/leads/${lead2.id}`, {
          status: "AGENDADO",
          agendamentoId: agendamento2.id,
        });
        assert.equal(vinculado.status, 200);
        assert.equal(vinculado.dados.status, "AGENDADO");
        assert.equal(vinculado.dados.pacienteId, paciente2.id);
        assert.equal(vinculado.dados.pacienteNome, "Paciente Dois");
        assert.equal(vinculado.dados.agendamentoStatus, "FALTOU");

        const auditorias = await prisma.auditoria.findMany({
          where: { modulo: "MARKETING", entidade: "lead" },
        });
        assert.equal(auditorias.length, 1);
        const texto = JSON.stringify(auditorias[0]);
        assert.ok(!texto.includes("Lead Contato"));
        assert.ok(!texto.includes("61999990002"));
        assert.equal(auditorias[0].dadosNovos.status, "AGENDADO");
        assert.equal(auditorias[0].dadosNovos.pacienteVinculado, true);
      });

      await t.test("sync manual grava snapshot do catálogo atual", async () => {
        const antes = await prisma.marketingMetaIntegracao.findUnique({
          where: { id: "principal" },
        });
        const sync = await chamar(ADMIN, "POST", "/meta/sincronizar");
        assert.equal(sync.status, 200);
        const depois = await prisma.marketingMetaIntegracao.findUnique({
          where: { id: "principal" },
        });
        assert.deepEqual(depois.campanhasAtuaisMetaIds, ["camp-atual"]);
        assert.deepEqual(depois.conjuntosAtuaisMetaIds, ["conj-atual"]);
        assert.deepEqual(depois.anunciosAtuaisMetaIds, ["anun-atual"]);
        assert.ok(depois.snapshotCatalogoMetaEm > antes.snapshotCatalogoMetaEm);
        // Histórico continua no banco, fora do snapshot.
        assert.equal(await prisma.marketingCampanha.count(), 2);
      });

      await t.test("sem snapshot padrão é todos; snapshot vazio atual é zero", async () => {
        await prisma.marketingMetaIntegracao.update({
          where: { id: "principal" },
          data: {
            campanhasAtuaisMetaIds: [],
            conjuntosAtuaisMetaIds: [],
            anunciosAtuaisMetaIds: [],
            snapshotCatalogoMetaEm: null,
          },
        });
        const semSnapshot = await chamar(ADMIN, "GET", `/dashboard?${PERIODO}`);
        assert.equal(semSnapshot.dados.catalogo.filtro, "todos");
        assert.equal(semSnapshot.dados.catalogo.snapshotEm, null);
        assert.equal(semSnapshot.dados.indicadores.investimentoCentavos, 129900);

        await prisma.marketingMetaIntegracao.update({
          where: { id: "principal" },
          data: { snapshotCatalogoMetaEm: new Date() },
        });
        const atualVazio = await chamar(ADMIN, "GET", `/dashboard?${PERIODO}`);
        assert.equal(atualVazio.dados.catalogo.filtro, "atual");
        assert.equal(atualVazio.dados.indicadores.investimentoCentavos, 0);
        assert.deepEqual(atualVazio.dados.catalogo.totais, { atual: 0, historico: 2 });
        const histTudo = await chamar(ADMIN, "GET", `/dashboard?${PERIODO}&catalogo=historico`);
        assert.equal(histTudo.dados.indicadores.investimentoCentavos, 129900);
      });
    } finally {
      globalThis.fetch = fetchReal;
      servidor.close();
      await prisma.$disconnect().catch(() => {});
    }
  },
);
