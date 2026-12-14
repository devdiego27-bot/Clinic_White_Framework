// Varredura 7 — forma de pagamento vazando entre áreas e nome
// virando "Outro"; orçamento item nome livre e descrição da conta.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import {
  aprovarOrcamentoUnificado,
  descricaoContaOrcamento,
  nomeExibivelFormaPagamento,
  validarFormaPagamentoCadastrada,
} from "../src/services/orcamento-unificado.service.js";
import { agruparPorFormaPagamento } from "../src/controllers/fluxo-caixa-dre.controller.js";
import { prepararItensOrcamento } from "../src/controllers/orcamento.controller.js";

const ler = (caminho) => readFile(new URL(caminho, import.meta.url), "utf8");

const formas = [
  { id: "f-harm", nome: "Pix Harmonização", tipo: "PIX", areaSistema: "HARMONIZACAO" },
  { id: "f-odonto", nome: "Pix Odonto", tipo: "PIX", areaSistema: "ODONTOLOGIA" },
  { id: "f-ambas", nome: "Cartão Stone", tipo: "CARTAO_CREDITO", areaSistema: null },
  { id: "f-outro", nome: "Permuta parceiro", tipo: "OUTRO", areaSistema: null },
];
const clienteFormas = {
  formaPagamento: { findMany: async () => formas },
};

test("forma somente-Harmonização não entra na Odonto e vice-versa", async () => {
  await assert.rejects(
    validarFormaPagamentoCadastrada(clienteFormas, "Pix Harmonização", {
      areaSistema: "ODONTOLOGIA",
    }),
    (erro) => erro.codigo === "FORMA_PAGAMENTO_OUTRA_AREA",
  );
  await assert.rejects(
    validarFormaPagamentoCadastrada(clienteFormas, "f-odonto", {
      areaSistema: "HARMONIZACAO",
    }),
    (erro) => erro.codigo === "FORMA_PAGAMENTO_OUTRA_AREA",
  );
  const odonto = await validarFormaPagamentoCadastrada(
    clienteFormas,
    "Pix Odonto",
    { areaSistema: "ODONTOLOGIA" },
  );
  assert.equal(odonto.nome, "Pix Odonto");
  assert.equal(odonto.compartilhadoAmbas, false);
});

test("Ambas vale nas duas áreas com selo; tipo prefere a forma da área", async () => {
  for (const areaSistema of ["ODONTOLOGIA", "HARMONIZACAO"]) {
    const ambas = await validarFormaPagamentoCadastrada(
      clienteFormas,
      "Cartão Stone",
      { areaSistema },
    );
    assert.equal(ambas.nome, "Cartão Stone");
    assert.equal(ambas.compartilhadoAmbas, true);
    assert.equal(ambas.areaSistemaRotulo, "Ambas");
  }
  const tipoOdonto = await validarFormaPagamentoCadastrada(
    clienteFormas,
    "PIX",
    { areaSistema: "ODONTOLOGIA" },
  );
  assert.equal(tipoOdonto.nome, "Pix Odonto");
  const tipoHarm = await validarFormaPagamentoCadastrada(
    clienteFormas,
    "PIX",
    { areaSistema: "HARMONIZACAO" },
  );
  assert.equal(tipoHarm.nome, "Pix Harmonização");
});

test("nome cadastrado nunca vira só tipo/Outro na exibição e no fluxo", () => {
  assert.equal(
    nomeExibivelFormaPagamento({
      formaPagamento: "OUTRO",
      formaPagamentoNome: "Permuta parceiro",
    }),
    "Permuta parceiro",
  );
  const agrupado = agruparPorFormaPagamento([
    { valor: 100, formaPagamento: "PIX", formaPagamentoNome: "Pix Odonto" },
    { valor: 50, formaPagamento: "PIX", formaPagamentoNome: "Pix Harmonização" },
    { valor: 30, formaPagamento: "OUTRO", formaPagamentoNome: "Permuta parceiro" },
    { valor: 20, formaPagamento: "PIX", formaPagamentoNome: "Pix Odonto" },
  ]);
  // À mão: Pix Odonto 120, Pix Harmonização 50, Permuta 30.
  assert.deepEqual(
    agrupado.map((item) => [item.formaPagamentoNome, item.total]),
    [
      ["Pix Odonto", 120],
      ["Pix Harmonização", 50],
      ["Permuta parceiro", 30],
    ],
  );
});

test("listagem de formas: todasAreas não vaza outra área e buscarPorId não quebra", async () => {
  const servico = await ler("../src/services/formas-pagamento.service.js");
  assert.doesNotMatch(servico, /todasAreas === true \|\| todasAreas === "true"\s*\n?\s*\? \{\}/);
  assert.match(servico, /comSeloEscopoArea\(item/);
  // Bug varredura 6: variável inexistente em buscarFormaPagamentoPorId.
  const trecho = servico.slice(servico.indexOf("export function buscarFormaPagamentoPorId"));
  assert.doesNotMatch(trecho.slice(0, 600), /todasAreas/);
  // Criar sem escolha explícita continua Ambas (varredura 6 preservada).
  assert.match(servico, /dados\.areaSistema = areaInformada/);
});

test("orçamento item nome livre aceito (nome/descricao/valor) sem procedimentoId", () => {
  const itens = prepararItensOrcamento([
    { nome: "Avaliação especial", valor: 150, quantidade: 1 },
    { descricao: "Retorno programado", valorUnitario: 50, quantidade: 2 },
    { procedimento: "Botox", procedimentoId: "proc-1", valorUnitario: 400 },
  ]);
  assert.equal(itens[0].procedimento, "Avaliação especial");
  assert.equal(itens[0].procedimentoId, null);
  assert.equal(Number(itens[0].valorUnitario), 150);
  assert.equal(itens[1].procedimento, "Retorno programado");
  assert.equal(itens[2].procedimentoId, "proc-1");
});

test("descrição da conta lista TODOS os itens", () => {
  const descricao = descricaoContaOrcamento({
    titulo: "Tratamento",
    itens: [
      { procedimento: "Botox", quantidade: 1 },
      { procedimento: "Preenchimento", quantidade: 2 },
      { nome: "Retorno", quantidade: 1 },
    ],
  });
  assert.match(descricao, /Botox/);
  assert.match(descricao, /2x Preenchimento/);
  assert.match(descricao, /Retorno/);
});

test("aprovar orçamento multi-item nome livre: cobrança única e descrição completa", async () => {
  const estado = { contas: [], criadas: 0 };
  const cliente = {
    orcamento: {
      findUnique: async () => ({
        id: "orc-1",
        pacienteId: "pac-1",
        areaSistema: "HARMONIZACAO",
        status: "RASCUNHO",
        titulo: "Tratamento",
        desconto: 0,
        acrescimo: 0,
        parcelas: 1,
        formaPagamento: "Pix Harmonização",
        primeiroVencimento: new Date("2026-12-20T12:00:00Z"),
        itens: [
          { procedimentoId: null, procedimento: "Avaliação especial", quantidade: 1, valorUnitario: 400 },
          { procedimentoId: null, procedimento: "Retorno programado", quantidade: 1, valorUnitario: 400 },
        ],
        paciente: { id: "pac-1", nome: "Paciente" },
      }),
      update: async ({ data }) => ({ id: "orc-1", ...data }),
    },
    formaPagamento: { findMany: async () => formas },
    producaoProfissional: { findMany: async () => [] },
    contaReceber: {
      findFirst: async ({ where }) =>
        estado.contas.find((conta) =>
          Object.entries(where).every(([chave, valor]) => conta[chave] === valor),
        ) || null,
      findMany: async () => [],
      create: async ({ data }) => {
        estado.criadas += 1;
        const conta = {
          id: "conta-1",
          ...data,
          valorTotal: Number(data.valorTotal),
          parcelas: data.parcelas.create,
          pagamentos: [],
        };
        estado.contas.push(conta);
        return conta;
      },
      update: async ({ where, data }) =>
        Object.assign(estado.contas.find((c) => c.id === where.id), data),
    },
    parcelaReceber: { deleteMany: async () => ({}), createMany: async () => ({}) },
  };
  const resultado = await aprovarOrcamentoUnificado({
    cliente,
    orcamentoId: "orc-1",
    dados: {},
  });
  assert.equal(estado.criadas, 1);
  assert.equal(Number(resultado.conta.valorTotal), 800);
  assert.match(resultado.conta.descricao, /Avaliação especial/);
  assert.match(resultado.conta.descricao, /Retorno programado/);
  assert.equal(resultado.conta.formaPagamento, "Pix Harmonização");
  // Reaprovar não duplica (cobrança única multi-item preservada).
  await aprovarOrcamentoUnificado({ cliente, orcamentoId: "orc-1", dados: {} });
  assert.equal(estado.criadas, 1);
  assert.equal(estado.contas.length, 1);
});
