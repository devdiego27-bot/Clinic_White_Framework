// Testes do fluxo de caixa e da DRE gerencial (Parte 3).
// Cobrem as funções puras de agregação, sem banco de dados:
// tudo que os endpoints GET /financeiro/fluxo-caixa e /financeiro/dre
// devolvem é calculado a partir dessas funções.

import assert from "node:assert/strict";

import test from "node:test";

import {
  agruparDespesasPorCategoria,
  agruparPorFormaPagamento,
  agruparPorMes,
  calcularDre,
  calcularFluxoCaixa,
  criarMesesPeriodo,
  saldoParcelaCentavos,
  somarCentavos,
} from "../src/controllers/fluxo-caixa-dre.controller.js";

const inicio = new Date(
  "2026-12-01T00:00:00.000Z",
);

const fim = new Date(
  "2026-12-31T00:00:00.000Z",
);

test(
  "somarCentavos evita erro de ponto flutuante",
  () => {
    assert.equal(
      somarCentavos([
        0.1,
        0.2,
      ]),
      30,
    );

    assert.equal(
      somarCentavos([
        "10.05",
        5,
      ]),
      1505,
    );
  },
);

test(
  "saldoParcelaCentavos desconta o valor pago e nunca e negativo",
  () => {
    assert.equal(
      saldoParcelaCentavos({
        valor: 100,
        valorPago: 40,
      }),
      6000,
    );

    assert.equal(
      saldoParcelaCentavos({
        valor: 100,
        valorPago: 100,
      }),
      0,
    );

    assert.equal(
      saldoParcelaCentavos({
        valor: 100,
        valorPago: 150,
      }),
      0,
    );
  },
);

test(
  "criarMesesPeriodo lista todos os meses do intervalo",
  () => {
    assert.deepEqual(
      criarMesesPeriodo(
        new Date(
          "2026-11-15T00:00:00.000Z",
        ),
        new Date(
          "2027-01-10T00:00:00.000Z",
        ),
      ),
      [
        "2026-11",
        "2026-12",
        "2027-01",
      ],
    );
  },
);

test(
  "agruparPorMes preenche meses sem movimento com zero",
  () => {
    const resultado =
      agruparPorMes(
        [
          {
            data: "2026-12-05T00:00:00.000Z",
            valor: 150.5,
          },
        ],
        new Date(
          "2026-11-01T00:00:00.000Z",
        ),
        new Date(
          "2026-12-31T00:00:00.000Z",
        ),
      );

    assert.deepEqual(
      resultado,
      [
        {
          mes: "2026-11",
          total: 0,
        },
        {
          mes: "2026-12",
          total: 150.5,
        },
      ],
    );
  },
);

test(
  "agruparPorFormaPagamento soma por forma e ordena pelo maior total",
  () => {
    assert.deepEqual(
      agruparPorFormaPagamento([
        {
          formaPagamento: "PIX",
          valor: 100,
        },
        {
          formaPagamento: "DINHEIRO",
          valor: 50,
        },
        {
          formaPagamento: "PIX",
          valor: 25.5,
        },
      ]),
      [
        {
          formaPagamento: "PIX",
          formaPagamentoNome: "PIX",
          total: 125.5,
        },
        {
          formaPagamento: "DINHEIRO",
          formaPagamentoNome: "DINHEIRO",
          total: 50,
        },
      ],
    );
  },
);

test(
  "agruparDespesasPorCategoria agrupa sem categoria e ordena",
  () => {
    assert.deepEqual(
      agruparDespesasPorCategoria([
        {
          valor: 80,
          categoria: {
            id: "cat-1",
            nome: "Aluguel",
            tipo: "DESPESA",
            natureza: "FIXA",
          },
        },
        {
          valor: 30,
          categoria: null,
        },
        {
          valor: 20,
          categoria: {
            id: "cat-1",
            nome: "Aluguel",
            tipo: "DESPESA",
            natureza: "FIXA",
          },
        },
      ]),
      [
        {
          categoriaId: "cat-1",
          categoria: "Aluguel",
          tipo: "DESPESA",
          natureza: "FIXA",
          total: 100,
        },
        {
          categoriaId: null,
          categoria: "Sem categoria",
          tipo: null,
          natureza: null,
          total: 30,
        },
      ],
    );
  },
);

test(
  "calcularFluxoCaixa separa realizado de previsto e monta serie mensal",
  () => {
    const resultado =
      calcularFluxoCaixa({
        entradasRealizadas: [
          {
            valor: 1000,
            dataPagamento:
              "2026-12-05T00:00:00.000Z",
            formaPagamento: "PIX",
          },
          {
            valor: 500,
            dataPagamento:
              "2026-12-20T00:00:00.000Z",
            formaPagamento: "DINHEIRO",
          },
        ],

        saidasRealizadas: [
          {
            valor: 300,
            dataPagamento:
              "2026-12-10T00:00:00.000Z",
            formaPagamento: "BOLETO",
          },
        ],

        entradasPrevistas: [
          {
            valor: 200,
            valorPago: 50,
          },
        ],

        saidasPrevistas: [
          {
            valor: 100,
            valorPago: 0,
          },
        ],

        dataInicio: inicio,
        dataFim: fim,
      });

    assert.deepEqual(
      resultado.realizado,
      {
        entradas: 1500,
        saidas: 300,
        saldo: 1200,
      },
    );

    assert.deepEqual(
      resultado.previsto,
      {
        entradas: 150,
        saidas: 100,
        saldo: 50,
      },
    );

    assert.deepEqual(
      resultado.porMes,
      [
        {
          mes: "2026-12",
          entradas: 1500,
          saidas: 300,
          saldo: 1200,
        },
      ],
    );

    assert.deepEqual(
      resultado.entradasPorFormaPagamento,
      [
        {
          formaPagamento: "PIX",
          formaPagamentoNome: "PIX",
          total: 1000,
        },
        {
          formaPagamento: "DINHEIRO",
          formaPagamentoNome: "DINHEIRO",
          total: 500,
        },
      ],
    );
  },
);

test(
  "calcularFluxoCaixa sem movimento devolve zeros, nao numeros inventados",
  () => {
    const resultado =
      calcularFluxoCaixa({
        entradasRealizadas: [],
        saidasRealizadas: [],
        entradasPrevistas: [],
        saidasPrevistas: [],
        dataInicio: inicio,
        dataFim: fim,
      });

    assert.deepEqual(
      resultado.realizado,
      {
        entradas: 0,
        saidas: 0,
        saldo: 0,
      },
    );

    assert.deepEqual(
      resultado.previsto,
      {
        entradas: 0,
        saidas: 0,
        saldo: 0,
      },
    );

    assert.deepEqual(
      resultado.porMes,
      [
        {
          mes: "2026-12",
          entradas: 0,
          saidas: 0,
          saldo: 0,
        },
      ],
    );
  },
);

test(
  "calcularDre soma receitas, despesas por categoria e resultado",
  () => {
    const resultado =
      calcularDre({
        receitasRealizadas: [
          { valor: 2000 },
          { valor: 500 },
        ],

        despesasRealizadas: [
          {
            valor: 800,
            categoria: {
              id: "cat-1",
              nome: "Aluguel",
              tipo: "DESPESA",
              natureza: "FIXA",
            },
          },
          {
            valor: 200,
            categoria: null,
          },
        ],

        receitasPrevistas: [
          {
            valor: 400,
            valorPago: 100,
          },
        ],

        despesasPrevistas: [],
      });

    assert.equal(
      resultado.receitas.total,
      2500,
    );

    assert.equal(
      resultado.despesas.total,
      1000,
    );

    assert.deepEqual(
      resultado.despesas.porCategoria,
      [
        {
          categoriaId: "cat-1",
          categoria: "Aluguel",
          tipo: "DESPESA",
          natureza: "FIXA",
          total: 800,
          // Varredura 5: percentual sobre a receita realizada.
          percentual: 32,
        },
        {
          categoriaId: null,
          categoria: "Sem categoria",
          tipo: null,
          natureza: null,
          total: 200,
          percentual: 8,
        },
      ],
    );

    assert.equal(
      resultado.resultado,
      1500,
    );

    assert.deepEqual(
      resultado.previsto,
      {
        receitas: 300,
        despesas: 0,
        resultado: 300,
      },
    );
  },
);

test(
  "calcularDre permite resultado negativo quando despesas superam receitas",
  () => {
    const resultado =
      calcularDre({
        receitasRealizadas: [
          { valor: 100 },
        ],

        despesasRealizadas: [
          {
            valor: 250,
            categoria: {
              id: "cat-1",
              nome: "Fornecedores",
              tipo: "DESPESA",
              natureza: "VARIAVEL",
            },
          },
        ],

        receitasPrevistas: [],
        despesasPrevistas: [],
      });

    assert.equal(
      resultado.resultado,
      -150,
    );
  },
);
