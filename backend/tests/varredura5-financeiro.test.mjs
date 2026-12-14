// Varredura 5 — financeiro/repasse/cobrança/recibo/relatórios.
// Testes sem banco: regras puras + clientes Prisma falsos.

import assert from "node:assert/strict";
import test from "node:test";

import {
  areaUnicaProducoes,
  buscarContaManualCompativel,
  contaManualCompativel,
  limparTextoFinanceiroVisivel,
  origemContaReceber,
} from "../src/services/cobranca-unica.service.js";
import { resolverAreaFechamentoRepasse } from "../src/services/fechamento-repasse-profissional.service.js";
import { aprovarOrcamentoUnificado } from "../src/services/orcamento-unificado.service.js";
import { registrarFinanceiroEProducaoHarmonizacao } from "../src/services/producao-profissional.service.js";
import {
  liberarProducoesDaContaQuitada,
  reverterLiberacaoProducoesDaConta,
} from "../src/services/gestao-repasse-profissional.service.js";
import { calcularDre } from "../src/controllers/fluxo-caixa-dre.controller.js";

const agora = new Date("2026-12-14T12:00:00Z");

test("limparTextoFinanceiroVisivel remove IDs internos e mantém o texto", () => {
  assert.equal(
    limparTextoFinanceiroVisivel(
      "Procedimento Botox - evolução cm1234567890abcdefghijklm",
    ),
    "Procedimento Botox",
  );
  assert.equal(
    limparTextoFinanceiroVisivel(
      "Gerada automaticamente pela evolução clínica cm1234567890abcdefghijklm.",
    ),
    "Gerada automaticamente pela evolução clínica.",
  );
  assert.equal(
    limparTextoFinanceiroVisivel("Plano de tratamento odontológico"),
    "Plano de tratamento odontológico",
  );
});

test("areaUnicaProducoes: única, vazia e mista", () => {
  assert.equal(
    areaUnicaProducoes([{ areaSistema: "HARMONIZACAO" }, { areaSistema: "HARMONIZACAO" }]),
    "HARMONIZACAO",
  );
  assert.equal(areaUnicaProducoes([]), null);
  assert.throws(
    () =>
      areaUnicaProducoes([
        { areaSistema: "HARMONIZACAO" },
        { areaSistema: "ODONTOLOGIA" },
      ]),
    /áreas diferentes/,
  );
});

test("resolverAreaFechamentoRepasse exige área válida", () => {
  assert.equal(resolverAreaFechamentoRepasse("harmonizacao"), "HARMONIZACAO");
  assert.throws(() => resolverAreaFechamentoRepasse(null), /Informe a área/);
  assert.throws(() => resolverAreaFechamentoRepasse("AMBAS"), /Informe a área/);
});

const contaManual = {
  id: "conta-manual-1",
  pacienteId: "pac-1",
  areaSistema: "HARMONIZACAO",
  status: "PENDENTE",
  descricao: "Botox",
  valorTotal: 500,
  dataCompetencia: new Date("2026-12-10T12:00:00Z"),
  orcamentoId: null,
  planoTratamentoOdontologicoId: null,
  planoTratamentoOdontologicoItemId: null,
  evolucaoClinicaId: null,
};
const criterio = {
  pacienteId: "pac-1",
  areaSistema: "HARMONIZACAO",
  procedimentoNome: "Botox",
  valorCentavos: 50000,
  referenciaEm: agora,
};

test("regra conservadora manual x evolução", () => {
  assert.equal(contaManualCompativel(contaManual, criterio), true);
  // valor diferente, outra área, vínculo explícito, fora da janela,
  // descrição sem o procedimento: não junta.
  assert.equal(
    contaManualCompativel({ ...contaManual, valorTotal: 499 }, criterio),
    false,
  );
  assert.equal(
    contaManualCompativel({ ...contaManual, areaSistema: "ODONTOLOGIA" }, criterio),
    false,
  );
  assert.equal(
    contaManualCompativel({ ...contaManual, orcamentoId: "orc-1" }, criterio),
    false,
  );
  assert.equal(
    contaManualCompativel(
      { ...contaManual, dataCompetencia: new Date("2026-01-01T12:00:00Z") },
      criterio,
    ),
    false,
  );
  assert.equal(
    contaManualCompativel({ ...contaManual, descricao: "Consulta" }, criterio),
    false,
  );
  assert.equal(
    contaManualCompativel({ ...contaManual, status: "CANCELADA" }, criterio),
    false,
  );
});

test("buscarContaManualCompativel: ambiguidade não junta nada", async () => {
  const cliente = (contas) => ({
    contaReceber: { findMany: async () => contas },
    producaoProfissional: { findFirst: async () => null },
  });
  assert.equal(
    (await buscarContaManualCompativel(cliente([contaManual]), criterio)).id,
    "conta-manual-1",
  );
  assert.equal(
    await buscarContaManualCompativel(
      cliente([contaManual, { ...contaManual, id: "conta-manual-2" }]),
      criterio,
    ),
    null,
  );
  const comProducao = {
    contaReceber: { findMany: async () => [contaManual] },
    producaoProfissional: { findFirst: async () => ({ id: "prod-1" }) },
  };
  assert.equal(await buscarContaManualCompativel(comProducao, criterio), null);
});

test("origemContaReceber expõe origem e vínculos", () => {
  assert.equal(origemContaReceber({ evolucaoClinicaId: "e1" }).origem, "EVOLUCAO");
  assert.equal(origemContaReceber({ orcamentoId: "o1" }).origem, "ORCAMENTO");
  assert.equal(
    origemContaReceber({ planoTratamentoOdontologicoItemId: "i1" }).origem,
    "FECHAMENTO_PROCEDIMENTO",
  );
  assert.equal(origemContaReceber({}).origem, "MANUAL");
});

test("DRE percentuais sobre a receita", () => {
  const dre = calcularDre({
    receitasRealizadas: [{ valor: 1000 }],
    despesasRealizadas: [
      { valor: 300, categoria: { id: "c1", nome: "Insumos" } },
      { valor: 100, categoria: null },
    ],
    receitasPrevistas: [],
    despesasPrevistas: [],
  });
  assert.equal(dre.receitas.percentual, 100);
  assert.equal(dre.despesas.percentual, 40);
  assert.equal(dre.resultado, 600);
  assert.equal(dre.resultadoPercentual, 60);
  assert.equal(dre.despesas.porCategoria[0].percentual, 30);
  const semReceita = calcularDre({
    receitasRealizadas: [],
    despesasRealizadas: [{ valor: 10, categoria: null }],
    receitasPrevistas: [],
    despesasPrevistas: [],
  });
  assert.equal(semReceita.despesas.percentual, null);
  assert.equal(semReceita.resultadoPercentual, null);
});

test("aprovação de orçamento adota a conta da evolução, sem duplicar", async () => {
  const contaEvolucao = {
    id: "conta-evolucao-1",
    pacienteId: "pac-1",
    areaSistema: "HARMONIZACAO",
    status: "PENDENTE",
    descricao: "Procedimento Botox",
    valorTotal: 500,
    dataCompetencia: agora,
    orcamentoId: null,
    evolucaoClinicaId: "evo-1",
    formaPagamento: null,
    parcelas: [{ numero: 1, valor: 500, vencimento: agora }],
    pagamentos: [],
  };
  let contasCriadas = 0;
  const cliente = {
    orcamento: {
      findUnique: async () => ({
        id: "orc-1",
        pacienteId: "pac-1",
        areaSistema: "HARMONIZACAO",
        status: "RASCUNHO",
        titulo: "Botox",
        desconto: 0,
        acrescimo: 0,
        parcelas: 1,
        formaPagamento: null,
        primeiroVencimento: agora,
        itens: [
          {
            procedimentoId: "proc-1",
            procedimento: "Botox",
            quantidade: 1,
            valorUnitario: 500,
          },
        ],
        paciente: { id: "pac-1", nome: "Paciente" },
      }),
      update: async ({ data }) => ({ id: "orc-1", ...data }),
    },
    formaPagamento: { findMany: async () => [] },
    producaoProfissional: {
      findMany: async () => [{ contaReceberId: "conta-evolucao-1" }],
    },
    contaReceber: {
      findMany: async () => [],
      findFirst: async ({ where }) => {
        if (where.orcamentoId) {
          return contaEvolucao.orcamentoId === where.orcamentoId
            ? contaEvolucao
            : null;
        }
        return contaEvolucao;
      },
      update: async ({ data }) => Object.assign(contaEvolucao, data),
      create: async () => {
        contasCriadas += 1;
        return contaEvolucao;
      },
    },
    parcelaReceber: {
      deleteMany: async () => ({}),
      createMany: async () => ({}),
    },
  };
  const resultado = await aprovarOrcamentoUnificado({
    cliente,
    orcamentoId: "orc-1",
    usuario: { id: "u1", nome: "Diego" },
    dados: {},
  });
  assert.equal(contasCriadas, 0);
  assert.equal(resultado.contaAdotada, true);
  assert.equal(resultado.conta.id, "conta-evolucao-1");
  assert.equal(contaEvolucao.orcamentoId, "orc-1");
  assert.equal(contaEvolucao.evolucaoClinicaId, "evo-1");
});

test("evolução Harmonização reutiliza conta manual compatível", async () => {
  let contasCriadas = 0;
  let producaoCriada = null;
  const cliente = {
    producaoProfissional: {
      findUnique: async () => null,
      findFirst: async () => null,
      create: async ({ data }) => {
        producaoCriada = { id: "prod-1", ...data };
        return producaoCriada;
      },
    },
    procedimento: {
      findFirst: async () => ({
        id: "proc-1",
        nome: "Botox",
        valorPadrao: 500,
        tipoRepasseProfissional: "PERCENTUAL",
        percentualRepasseProfissional: 30,
        baseCalculoRepasseProfissional: "VALOR_COBRADO",
      }),
    },
    usuario: {
      findFirst: async () => ({ id: "prof-1", nome: "Profissional" }),
    },
    orcamento: { findMany: async () => [] },
    contaReceber: {
      findMany: async () => [contaManual],
      create: async () => {
        contasCriadas += 1;
        return { id: "conta-nova" };
      },
    },
  };
  const resultado = await registrarFinanceiroEProducaoHarmonizacao({
    cliente,
    evolucao: {
      id: "evo-1",
      pacienteId: "pac-1",
      procedimentoId: "proc-1",
      quantidadeRealizada: 1,
      paciente: { nome: "Paciente" },
    },
    profissional: { id: "prof-1" },
  });
  assert.equal(contasCriadas, 0);
  assert.equal(resultado.contaReutilizada, true);
  assert.equal(resultado.origemContaReutilizada, "MANUAL");
  assert.equal(producaoCriada.contaReceberId, "conta-manual-1");
});

test("quitação libera repasse e estorno reverte só LIBERADO sem fechamento", async () => {
  const chamadas = [];
  const cliente = {
    producaoProfissional: {
      findMany: async () => [{ id: "prod-1", procedimentoId: null }],
      updateMany: async ({ where, data }) => {
        chamadas.push({ where, data });
        return { count: 1 };
      },
    },
  };
  assert.equal(await liberarProducoesDaContaQuitada(cliente, "conta-1"), 1);
  assert.equal(chamadas[0].data.statusRepasse, "LIBERADO");
  assert.equal(await reverterLiberacaoProducoesDaConta(cliente, "conta-1"), 1);
  assert.equal(chamadas[1].where.fechamentoRepasseId, null);
  assert.equal(chamadas[1].data.statusRepasse, "PREVISTO");
});
