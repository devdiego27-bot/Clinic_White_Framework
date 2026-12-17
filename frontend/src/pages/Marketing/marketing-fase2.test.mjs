// Testes da fase 2 do Marketing: catálogo, comparativo, série
// diária, tabelas ordenáveis/drill-down, Leads e Funil.
// Rodar a partir de frontend/:
// node --test src/pages/Marketing/marketing-fase2.test.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  centavosParaReais,
  extrairPacientes,
  formatarCentavos,
  formatarVariacao,
  linkWhatsApp,
  normalizarSerieDiaria,
  ordenarPorCampo,
  periodoParaDatas,
  rotuloCatalogo,
  rotuloObjetivoMeta,
  rotuloOtimizacaoMeta,
  rotuloPrioridade,
  rotuloStatusLead,
  rotuloStatusMeta,
  telefoneWhatsApp,
  variacaoKpi,
} from "./marketing-fase2.ts";

const AQUI = dirname(fileURLToPath(import.meta.url));
const ler = (nome) => readFileSync(join(AQUI, nome), "utf8");
const marketing = ler("index.tsx");
const leadsFunil = ler("LeadsFunil.tsx");
const css = ler("marketing.css");

test("dinheiro em centavos: null vira —, nunca zero inventado", () => {
  assert.equal(centavosParaReais(null), null);
  assert.equal(centavosParaReais(undefined), null);
  assert.equal(centavosParaReais(12345), 123.45);
  assert.equal(formatarCentavos(null), "—");
  assert.match(formatarCentavos(12345), /123,45/);
  assert.match(formatarCentavos(0), /0,00/);
});

test("selo de variação é só número com sinal e %", () => {
  assert.equal(formatarVariacao(12.44), "+12,4%");
  assert.equal(formatarVariacao(-3), "-3,0%");
  assert.equal(formatarVariacao(0), "0,0%");
  assert.equal(formatarVariacao(null), "—");
  assert.doesNotMatch(formatarVariacao(1), /p\.p|pontos|período/);
});

test("série diária normaliza centavos e conversas; null fica null", () => {
  const serie = normalizarSerieDiaria([
    {
      data: "2026-12-01",
      investimentoCentavos: 15000,
      leads: 3,
      conversas: 5,
      cliques: 40,
    },
    {
      data: "2026-12-02",
      investimentoCentavos: null,
      leads: null,
      mensagens: 2,
      cliques: null,
    },
  ]);
  assert.deepEqual(serie[0], {
    data: "2026-12-01",
    investimento: 150,
    leads: 3,
    conversas: 5,
    cliques: 40,
  });
  assert.equal(serie[1].investimento, null);
  assert.equal(serie[1].conversas, 2);
  assert.deepEqual(normalizarSerieDiaria(null), []);
});

test("comparativo novo manda; campo antigo é só reserva", () => {
  const comparativo = {
    periodoAnterior: { inicio: "2026-11-01", fim: "2026-11-30" },
    kpis: {
      investimentoCentavos: { atual: 10, anterior: 8, variacaoPercentual: 25 },
      leads: { atual: 4, anterior: 0, variacaoPercentual: null },
    },
  };
  assert.equal(
    variacaoKpi(comparativo, ["investimento", "investimentoCentavos"], 99),
    25,
  );
  assert.equal(variacaoKpi(comparativo, ["leads"], 99), null);
  assert.equal(variacaoKpi(null, ["leads"], 7), 7);
  assert.equal(variacaoKpi(undefined, ["leads"]), null);
});

test("ordenação: null sempre por último nas duas direções", () => {
  const itens = [
    { nome: "B", investimento: null },
    { nome: "A", investimento: 50 },
    { nome: "C", investimento: 10 },
  ];
  assert.deepEqual(
    ordenarPorCampo(itens, "investimento", "desc").map((i) => i.nome),
    ["A", "C", "B"],
  );
  assert.deepEqual(
    ordenarPorCampo(itens, "investimento", "asc").map((i) => i.nome),
    ["C", "A", "B"],
  );
  assert.deepEqual(
    ordenarPorCampo(itens, "nome", "asc").map((i) => i.nome),
    ["A", "B", "C"],
  );
  assert.equal(itens[0].nome, "B", "não muta a lista original");
});

test("WhatsApp manual: normaliza DDI 55 e recusa telefone curto", () => {
  assert.equal(telefoneWhatsApp("(61) 99999-1234"), "5561999991234");
  assert.equal(telefoneWhatsApp("+55 61 99999-1234"), "5561999991234");
  assert.equal(telefoneWhatsApp("61 3333-1234"), "556133331234");
  assert.equal(telefoneWhatsApp("9999-1234"), null);
  assert.equal(telefoneWhatsApp(null), null);
  assert.equal(
    linkWhatsApp("61999991234"),
    "https://wa.me/5561999991234",
  );
});

test("período da tela vira inicio/fim de leads e funil", () => {
  const hoje = new Date(2026, 11, 17);
  assert.deepEqual(periodoParaDatas("7", "", "", hoje), {
    inicio: "2026-12-11",
    fim: "2026-12-17",
  });
  assert.deepEqual(periodoParaDatas("1", "", "", hoje), {
    inicio: "2026-12-17",
    fim: "2026-12-17",
  });
  assert.deepEqual(
    periodoParaDatas("PERSONALIZADO", "2026-12-01", "2026-12-10", hoje),
    { inicio: "2026-12-01", fim: "2026-12-10" },
  );
});

test("rótulos de catálogo e status; paciente aceita lista ou objeto", () => {
  assert.equal(rotuloCatalogo("atual"), "Atual");
  assert.equal(rotuloCatalogo("historico"), "Histórico");
  assert.equal(rotuloCatalogo("todos"), "Todos");
  assert.equal(rotuloStatusLead("NOVO"), "Novo");
  assert.equal(rotuloStatusLead("DESCONHECIDO"), "Desconhecido");
  assert.equal(extrairPacientes([{ id: "1" }]).length, 1);
  assert.equal(extrairPacientes({ pacientes: [{ id: "1" }] }).length, 1);
  assert.deepEqual(extrairPacientes(null), []);
});

test("catálogo entra no gerencial e snapshot aparece quando houver", () => {
  assert.match(marketing, /resultado\.catalogo = catalogo/);
  assert.match(marketing, /OPCOES_CATALOGO\.map/);
  assert.match(marketing, /dashboard\.catalogo\.snapshotEm/);
  assert.match(marketing, /dashboard\.catalogo\.totais/);
  assert.match(marketing, /comparativo\?\.periodoAnterior/);
});

test("abas Leads/Funil só com permissão leads, sem chamada sem ela", () => {
  assert.match(marketing, /permissoes\.leads\s*\n?\s*\? \(\[\s*\n?\s*\["LEADS", "Leads"\]/);
  assert.match(
    marketing,
    /\(aba === "LEADS" \|\| aba === "FUNIL"\) &&\s*\n?\s*permissoes\.leads/,
  );
  assert.match(marketing, /aba === "LEADS" \|\| aba === "FUNIL"\) return/);
  assert.match(leadsFunil, /api\.get\("\/marketing\/leads"/);
  assert.match(leadsFunil, /api\.get\("\/marketing\/funil"/);
  assert.match(leadsFunil, /api\.patch\(`\/marketing\/leads\//);
});

test("leads: busca/status, wa.me manual, vínculo e formulário indisponível", () => {
  assert.match(leadsFunil, /params\.busca/);
  assert.match(leadsFunil, /params\.status/);
  assert.match(leadsFunil, /params\.campanhaMetaId/);
  assert.match(leadsFunil, /linkWhatsApp\(lead\.telefone\)/);
  assert.doesNotMatch(leadsFunil, /sendMessage|enviarMensagem|automatico/i);
  assert.match(leadsFunil, /api\.get\("\/pacientes"/);
  assert.match(leadsFunil, /pesquisa: texto\.trim\(\)/);
  assert.match(leadsFunil, /\{ pacienteId: paciente\.id \}/);
  assert.match(leadsFunil, /leadsFormulario|formulario\.disponivel === false/);
  assert.match(leadsFunil, /Nenhum lead no período\./);
});

test("funil: etapas, custo e receita só com valor e permissão", () => {
  assert.match(leadsFunil, /etapa\.conversaoPercentual/);
  assert.match(leadsFunil, /formatarCentavos\(etapa\.custoCentavos\)/);
  assert.match(leadsFunil, /receitaRecebidaCentavos/);
  assert.match(leadsFunil, /Atribuição:/);
  assert.match(leadsFunil, /mostrarInvestimento\s*\n?\s*\? formatarCentavos/);
});

test("tabelas ordenáveis com aria-sort e drill-down de campanha", () => {
  assert.match(marketing, /aria-sort=/);
  assert.match(marketing, /alternarOrdenacao/);
  assert.match(marketing, /selecionarCampanha\(item\.metaId\);\s*\n\s*setAba\("CONJUNTOS"\)/);
  assert.match(marketing, /selecionarCampanha\(item\.metaId\);\s*\n\s*setAba\("ANUNCIOS"\)/);
  assert.match(marketing, /marketing-drill-chip/);
  assert.match(marketing, /placeholder="Buscar por nome\.\.\."/);
});

test("sem permissão de investimento dinheiro não aparece", () => {
  assert.match(marketing, /mostrarInvestimento=\{permissoes\.investimento\}/);
  assert.match(
    marketing,
    /mostrarInvestimento=\{\s*\n?\s*permissoes\.investimento\s*\n?\s*\}/,
  );
  assert.match(marketing, /if \(valor === null \|\| valor === undefined\) \{\s*\n\s*return "—";/);
});

test("matriz estática: celular sem overflow nas peças novas", () => {
  assert.match(css, /\.marketing-leads-table \{\s*\n\s*min-width: 880px;/);
  assert.match(css, /\.marketing-table-wrapper \{\s*\n\s*overflow-x: auto;/);
  assert.match(css, /@media \(max-width: 700px\) \{[\s\S]*\.marketing-funil-resumo/);
  assert.match(css, /\.marketing-tabs \{\s*\n\s*max-width: 100%;\s*\n\s*overflow-x: auto;/);
  assert.match(css, /\.marketing-period-line \{\s*\n\s*flex-wrap: wrap;/);
});

test("gráfico: nenhum texto dentro do SVG, legenda e datas fora", () => {
  const grafico = marketing.slice(
    marketing.indexOf("function Grafico({"),
    marketing.indexOf("function Kpi({"),
  );
  assert.doesNotMatch(grafico, /<text/);
  assert.match(grafico, /marketing-chart-legend/);
  assert.match(grafico, /marketing-chart-labels/);
  assert.match(grafico, /Investimento \(máx\./);
  assert.match(grafico, /item\.investimento !== null/);
});

test("objetivos Meta traduzidos, valor interno intacto", () => {
  assert.equal(rotuloObjetivoMeta("OUTCOME_TRAFFIC"), "Tráfego");
  assert.equal(rotuloObjetivoMeta("OUTCOME_ENGAGEMENT"), "Engajamento");
  assert.equal(rotuloObjetivoMeta("OUTCOME_LEADS"), "Leads");
  assert.equal(rotuloObjetivoMeta("OUTCOME_SALES"), "Vendas");
  assert.equal(rotuloObjetivoMeta("OUTCOME_AWARENESS"), "Reconhecimento");
  assert.equal(rotuloObjetivoMeta("OUTCOME_MESSAGES"), "Mensagens");
  assert.equal(rotuloObjetivoMeta("OUTCOME_NOVO_XYZ"), "Novo xyz");
  assert.ok(!rotuloObjetivoMeta("OUTCOME_NOVO_XYZ").includes("OUTCOME_"));
  assert.match(marketing, /value=\{\s*item\s*\}[\s\S]{0,80}rotuloObjetivoMeta\(item\)/);
  assert.match(marketing, /rotuloObjetivoMeta\(item\.objetivo\)/);
  assert.match(marketing, /rotuloOtimizacaoMeta\(/);
  assert.equal(rotuloOtimizacaoMeta("LINK_CLICKS"), "Cliques no link");
  assert.equal(rotuloStatusMeta("WITH_ISSUES"), "Com problemas");
  assert.equal(rotuloStatusMeta("ALGO_NOVO"), "Algo novo");
  assert.equal(rotuloPrioridade("MEDIA"), "Média");
});
