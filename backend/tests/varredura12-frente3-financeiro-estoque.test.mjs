// Varredura 12, frente 3 (financeiro/recibos/parcelas/estoque):
// 1. "Saldo restante" da agenda financeira é o saldo REAL DA CONTA
//    (450 com 150 recebido => 300; 333,33 com 111,11 => 222,22),
//    nunca só o resto da parcela exibida — nas duas áreas, pois o
//    resumo é o mesmo da ficha compartilhada.
// 2. Estoque mínimo com fonte única: editar em Produtos propaga
//    para ProdutoEstoque das áreas, e o alerta lê o mínimo novo.
import assert from "node:assert/strict";
import test from "node:test";

import { montarProximoVencimentoResumo } from "../src/controllers/financeiro.controller.js";
import { atualizarProduto } from "../src/services/produtos.service.js";
import { obterAlertasEstoque } from "../src/services/estoque-alertas.service.js";

const HOJE = new Date("2026-12-15T12:00:00.000Z");
const FUTURO = "2027-01-15T12:00:00.000Z";
const FUTURO2 = "2027-02-15T12:00:00.000Z";

function conta({ id, valorTotal, parcelas, pagamentos }) {
  return {
    id,
    descricao: `Conta ${id}`,
    status: "PARCIAL",
    valorTotal,
    parcelas,
    pagamentos,
  };
}

test("saldo restante 450/150 = 300 (conta), não 150 (parcela)", () => {
  const proximo = montarProximoVencimentoResumo(
    [
      conta({
        id: "c1",
        valorTotal: 450,
        parcelas: [
          { id: "p1", numero: 1, valor: 150, valorPago: 150, status: "PAGA", vencimento: "2026-12-01T12:00:00.000Z" },
          { id: "p2", numero: 2, valor: 150, valorPago: 0, status: "PENDENTE", vencimento: FUTURO },
          { id: "p3", numero: 3, valor: 150, valorPago: 0, status: "PENDENTE", vencimento: FUTURO2 },
        ],
        pagamentos: [{ valor: 150, estornado: false }],
      }),
    ],
    HOJE,
  );
  assert.equal(proximo.numero, 2);
  assert.equal(proximo.valor, 150);
  assert.equal(proximo.saldoParcela, 150);
  assert.equal(proximo.saldo, 300);
  assert.equal(proximo.saldoCentavos, 30000);
  assert.equal(proximo.contaId, "c1");
});

test("saldo restante 333,33/111,11 = 222,22 exato em centavos", () => {
  const proximo = montarProximoVencimentoResumo(
    [
      conta({
        id: "c2",
        valorTotal: "333.33",
        parcelas: [
          { id: "p1", numero: 1, valor: "111.11", valorPago: "111.11", status: "PAGA", vencimento: "2026-12-01T12:00:00.000Z" },
          { id: "p2", numero: 2, valor: "111.11", valorPago: 0, status: "PENDENTE", vencimento: FUTURO },
          { id: "p3", numero: 3, valor: "111.11", valorPago: 0, status: "PENDENTE", vencimento: FUTURO2 },
        ],
        pagamentos: [{ valor: "111.11", estornado: false }],
      }),
    ],
    HOJE,
  );
  assert.equal(proximo.saldo, 222.22);
  assert.equal(proximo.saldoCentavos, 22222);
});

test("parcela parcial: saldo da conta desconta todo o recebido, estorno não conta", () => {
  const proximo = montarProximoVencimentoResumo(
    [
      conta({
        id: "c3",
        valorTotal: 500,
        parcelas: [
          { id: "p1", numero: 1, valor: 250, valorPago: 100, status: "PARCIAL", vencimento: FUTURO },
          { id: "p2", numero: 2, valor: 250, valorPago: 0, status: "PENDENTE", vencimento: FUTURO2 },
        ],
        pagamentos: [
          { valor: 100, estornado: false },
          { valor: 50, estornado: true },
        ],
      }),
    ],
    HOJE,
  );
  assert.equal(proximo.saldoParcela, 150);
  assert.equal(proximo.saldo, 400);
});

test("sem parcela futura em aberto, próximo vencimento é null", () => {
  assert.equal(
    montarProximoVencimentoResumo(
      [
        conta({
          id: "c4",
          valorTotal: 100,
          parcelas: [
            { id: "p1", numero: 1, valor: 100, valorPago: 100, status: "PAGA", vencimento: FUTURO },
          ],
          pagamentos: [{ valor: 100, estornado: false }],
        }),
      ],
      HOJE,
    ),
    null,
  );
});

// ------------------------------------------------------ estoque mínimo
function criarClienteProdutoFake() {
  const categoria = {
    id: "cat-1",
    nome: "Materiais",
    grupo: null,
    controlaLote: false,
    controlaValidade: false,
    permiteEstoqueNegativo: false,
    ativo: true,
    areaSistema: null,
  };
  const unidade = {
    id: "un-1",
    nome: "Unidade",
    sigla: "UN",
    tipo: "Quantidade",
    permiteFracionamento: true,
    casasDecimais: 3,
    ativo: true,
    areaSistema: null,
  };
  const produto = {
    id: "prod-1",
    nome: "Resina composta",
    codigoInterno: null,
    areaSistema: null,
    categoriaId: "cat-1",
    marcaId: null,
    fornecedorId: null,
    unidadeMedidaId: "un-1",
    lote: null,
    dataValidade: null,
    custoUnitario: "10.00",
    estoqueAtual: "0.000",
    estoqueMinimo: "2.000",
    localizacao: null,
    controlaValidade: false,
    ativo: true,
    observacoes: null,
    deletedAt: null,
  };
  const estoques = [
    { id: "est-odonto", produtoId: "prod-1", areaSistema: "ODONTOLOGIA", saldoAtual: 4, estoqueMinimo: 2, deletedAt: null },
    { id: "est-harm", produtoId: "prod-1", areaSistema: "HARMONIZACAO", saldoAtual: 4, estoqueMinimo: 2, deletedAt: null },
    { id: "est-outro", produtoId: "prod-2", areaSistema: "ODONTOLOGIA", saldoAtual: 4, estoqueMinimo: 9, deletedAt: null },
    { id: "est-apagado", produtoId: "prod-1", areaSistema: "ODONTOLOGIA", saldoAtual: 4, estoqueMinimo: 2, deletedAt: new Date() },
  ];
  const cliente = {
    categoriaProduto: { findFirst: async () => categoria },
    unidadeMedida: { findFirst: async () => unidade },
    marcaProduto: { findFirst: async () => null },
    fornecedor: { findUnique: async () => null },
    movimentacaoEstoque: { count: async () => 0 },
    produto: {
      findFirst: async () => ({ ...produto }),
      update: async ({ data }) => {
        Object.assign(produto, data);
        return {
          ...produto,
          categoriaCadastro: categoria,
          marcaCadastro: null,
          fornecedorCadastro: null,
          unidadeCadastro: unidade,
          construtorIaProdutoEstoqueProdutoId: estoques
            .filter((e) => e.produtoId === "prod-1" && !e.deletedAt)
            .map((e) => ({
              areaSistema: e.areaSistema,
              saldoAtual: e.saldoAtual,
              estoqueMinimo: e.estoqueMinimo,
            })),
          _count: { construtorIaMovimentacaoEstoqueProdutoId: 0 },
        };
      },
    },
    produtoEstoque: {
      updateMany: async ({ where, data }) => {
        let count = 0;
        for (const estoque of estoques) {
          if (
            estoque.produtoId === where.produtoId &&
            (where.deletedAt === null ? !estoque.deletedAt : true)
          ) {
            Object.assign(estoque, data);
            count += 1;
          }
        }
        return { count };
      },
    },
    async $transaction(callback) {
      return callback(cliente);
    },
  };
  return { cliente, produto, estoques };
}

test("editar mínimo em Produtos propaga para ProdutoEstoque das duas áreas", async () => {
  const { cliente, estoques } = criarClienteProdutoFake();
  const atualizado = await atualizarProduto(
    "prod-1",
    {
      nome: "Resina composta",
      categoriaId: "cat-1",
      unidadeMedidaId: "un-1",
      custoUnitario: 10,
      estoqueMinimo: 5,
    },
    cliente,
  );
  assert.equal(atualizado.estoqueMinimo, 5);
  // As duas áreas refletem o mínimo novo; outro produto e registro
  // apagado não são tocados.
  assert.equal(Number(estoques[0].estoqueMinimo), 5);
  assert.equal(Number(estoques[1].estoqueMinimo), 5);
  assert.equal(Number(estoques[2].estoqueMinimo), 9);
  assert.equal(Number(estoques[3].estoqueMinimo), 2);
  // A resposta já reflete o mínimo novo por área.
  assert.deepEqual(
    atualizado.saldosPorArea.map((s) => s.estoqueMinimo).sort(),
    [5, 5],
  );
});

test("alerta de estoque baixo lê o mínimo propagado (saldo 4, mínimo novo 5)", async () => {
  const { cliente, estoques } = criarClienteProdutoFake();
  await atualizarProduto(
    "prod-1",
    {
      nome: "Resina composta",
      categoriaId: "cat-1",
      unidadeMedidaId: "un-1",
      custoUnitario: 10,
      estoqueMinimo: 5,
    },
    cliente,
  );
  class DecimalTeste {
    constructor(valor) { this.valor = Number(valor); }
    lte(outro) { return this.valor <= Number(outro.valor ?? outro); }
    toString() { return String(this.valor); }
  }
  for (const areaSistema of ["ODONTOLOGIA", "HARMONIZACAO"]) {
    const alertas = await obterAlertasEstoque({
      areaSistema,
      agora: HOJE,
      clientePrisma: {
        produtoEstoque: {
          findMany: async ({ where }) =>
            estoques
              .filter(
                (e) =>
                  e.areaSistema === where.areaSistema && !e.deletedAt &&
                  e.produtoId === "prod-1",
              )
              .map((e) => ({
                produtoId: e.produtoId,
                saldoAtual: new DecimalTeste(e.saldoAtual),
                estoqueMinimo: new DecimalTeste(e.estoqueMinimo),
                produto: { nome: "Resina composta" },
              })),
        },
        produtoLote: { findMany: async () => [] },
      },
    });
    assert.equal(alertas.estoqueBaixo.quantidade, 1, areaSistema);
    assert.equal(alertas.estoqueBaixo.itens[0].estoqueMinimo, "5");
  }
});
