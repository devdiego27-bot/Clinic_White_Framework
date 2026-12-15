// Varredura 10 — Frente A: centavos exatos e cancelamento de
// evolução completo (estoque + financeiro + idempotência).
import assert from "node:assert/strict";
import test from "node:test";
import { Prisma } from "@prisma/client";

import {
  deCentavos,
  paraCentavos,
  parcelasCentavos,
  percentualCentavos,
  ratearCentavos,
} from "../src/utils/dinheiro.js";
import { calcularValorItemPlano } from "../src/services/plano-tratamento-odontologico.service.js";
import {
  gerarParcelasReceber,
  mapearPlanoLegado,
  totalOrcamentoCentavos,
} from "../src/services/orcamento-unificado.service.js";
import { calcularRepasseProcedimento } from "../src/services/repasse-procedimento.js";
import { calcularTotaisPedido } from "../src/services/compras.service.js";
import { estornarEstoqueDoProcedimento } from "../src/services/consumo-procedimento.service.js";
import { cancelarFinanceiroEProducaoEvolucao } from "../src/services/producao-profissional.service.js";

// ---------- Centavos exatos ----------

test("desconto de R$ 50,00 sobre R$ 500,00 fecha em R$ 450,00 (não 450,07)", () => {
  const total = totalOrcamentoCentavos({
    itens: [{ quantidade: 1, valorUnitario: "500,00" }],
    desconto: "50,00",
  });
  assert.equal(total, 45000);
  assert.equal(deCentavos(total), 450);
});

test("valores que quebram float arredondam half-up exato", () => {
  assert.equal(paraCentavos(1.005), 101);
  assert.equal(paraCentavos("2,675"), 268);
  assert.equal(paraCentavos("49,93"), 4993);
  assert.equal(paraCentavos(0.1 + 0.2), 30);
});

test("rateio e parcelas somam exatamente o total", () => {
  assert.deepEqual(parcelasCentavos(10000, 3), [3334, 3333, 3333]);
  const rateio = ratearCentavos(5000, [1, 1, 1]);
  assert.equal(rateio.reduce((a, b) => a + b, 0), 5000);
  const parcelas = gerarParcelasReceber({
    valorTotalCentavos: 45000,
    numeroParcelas: 3,
    primeiroVencimento: "2027-01-10",
  });
  const soma = parcelas.reduce(
    (total, parcela) => total + paraCentavos(parcela.valor), 0,
  );
  assert.equal(soma, 45000);
});

test("percentual de repasse em centavos exatos", () => {
  assert.equal(percentualCentavos(45000, "33,33"), 14999);
  const repasse = calcularRepasseProcedimento({
    procedimento: {
      tipoRepasseProfissional: "PERCENTUAL",
      percentualRepasseProfissional: "33.33",
      baseCalculoRepasseProfissional: "VALOR_COBRADO",
    },
    quantidade: 1,
    valorTabela: 500,
    valorCobrado: 450,
  });
  assert.equal(repasse.valorRepasse, 149.99);
});

test("desconto maior que o total é erro claro, sem clamp silencioso", () => {
  assert.throws(
    () => totalOrcamentoCentavos({
      itens: [{ quantidade: 1, valorUnitario: 100 }],
      desconto: 150,
    }),
    (erro) => erro.codigo === "DESCONTO_MAIOR_QUE_TOTAL",
  );
  assert.throws(
    () => calcularValorItemPlano({
      quantidade: 1, valorUnitario: 100, desconto: 150, acrescimo: 0,
    }),
    (erro) => erro.codigo === "DESCONTO_ITEM_MAIOR_QUE_VALOR",
  );
  assert.equal(
    calcularValorItemPlano({
      quantidade: 2, valorUnitario: "166,67", desconto: "50,00", acrescimo: 0,
    }),
    283.34,
  );
});

test("plano legado mapeado: subtotal do item e desconto exibido exatos", () => {
  const mapeado = mapearPlanoLegado({
    id: "plano1",
    areaSistema: "ODONTOLOGIA",
    desconto: "50.00",
    acrescimo: 0,
    valorTotal: "450.00",
    parcelas: 3,
    itens: [{
      id: "item1", ordem: 1, procedimentoNome: "Clareamento",
      quantidade: 1, valorUnitario: "500.00", valorTotal: "500.00",
      desconto: 0, acrescimo: 0,
    }],
    prontuario: { pacienteId: "pac1", paciente: { id: "pac1", nome: "Ana" } },
  });
  assert.equal(mapeado.subtotal, 500);
  assert.equal(mapeado.desconto, 50);
  assert.equal(mapeado.total, 450);
  assert.equal(mapeado.valorParcela, 150);
  assert.equal(mapeado.formaPagamentoCombinada, null);
});

test("pedido de compra 1 x R$ 10,00 totaliza R$ 10,00 (texto brasileiro)", () => {
  const pedido = calcularTotaisPedido([
    { produtoId: "p1", quantidade: 1, valorUnitario: "10,00" },
  ]);
  assert.equal(pedido.subtotal.toFixed(2), "10.00");
  assert.equal(pedido.valorTotal.toFixed(2), "10.00");
  const comFrete = calcularTotaisPedido(
    [{ produtoId: "p1", quantidade: "3", valorUnitario: "33,33" }],
    "9,99",
    "10,00",
  );
  assert.equal(comFrete.valorTotal.toFixed(2), "100.00");
});

// ---------- Cancelamento: estoque ----------

function cenarioEstorno() {
  const estado = {
    consumo: {
      id: "consumo1",
      areaSistema: "HARMONIZACAO",
      origemTipo: "HARMONIZACAO_EVOLUCAO",
      origemRegistroId: "evo1",
      estornadoEm: null,
      pendenciasEstoque: [{
        produtoId: "toxina", quantidadeFaltante: "1.000",
      }],
    },
    vinculos: [
      {
        consumoEstoqueProcedimentoId: "consumo1",
        movimentacaoEstoqueId: "mov-consumo",
        areaSistema: "HARMONIZACAO",
        movimentacaoEstoque: {
          id: "mov-consumo", produtoId: "toxina",
          tipoMovimentacao: "CONSUMO", areaSistema: "HARMONIZACAO",
        },
      },
      {
        consumoEstoqueProcedimentoId: "consumo1",
        movimentacaoEstoqueId: "mov-entrada",
        areaSistema: "HARMONIZACAO",
        movimentacaoEstoque: {
          id: "mov-entrada", produtoId: "toxina",
          tipoMovimentacao: "TRANSFERENCIA_ENTRADA", areaSistema: "HARMONIZACAO",
        },
      },
      {
        // Perna da outra área: era filtrada e nunca estornada.
        consumoEstoqueProcedimentoId: "consumo1",
        movimentacaoEstoqueId: "mov-saida",
        areaSistema: "ODONTOLOGIA",
        movimentacaoEstoque: {
          id: "mov-saida", produtoId: "toxina",
          tipoMovimentacao: "TRANSFERENCIA_SAIDA", areaSistema: "ODONTOLOGIA",
        },
      },
    ],
    estornos: [],
  };
  const cliente = {
    consumoEstoqueProcedimento: {
      findFirst: async ({ include }) => ({
        ...estado.consumo,
        construtorIaConsumoEstoqueProcedimentoMovimentacaoConsumoEstoqueProcedimentoId:
          include ? estado.vinculos : [],
      }),
      update: async ({ data }) => Object.assign(estado.consumo, data),
    },
  };
  const estornarMovimentacao = async ({ areaSistema, entrada }) => {
    estado.estornos.push({ areaSistema, movimentacaoId: entrada.movimentacaoId });
    return { movimentacao: { id: `estorno-${entrada.movimentacaoId}` } };
  };
  return { estado, cliente, estornarMovimentacao };
}

test("cancelar devolve consumo + transferência das duas áreas e limpa pendência", async () => {
  const { estado, cliente, estornarMovimentacao } = cenarioEstorno();
  const resultado = await estornarEstoqueDoProcedimento({
    cliente,
    areaSistema: "HARMONIZACAO",
    usuario: { id: "u1", nome: "Diego" },
    origemTipo: "HARMONIZACAO_EVOLUCAO",
    origemRegistroId: "evo1",
    observacao: "Cancelamento teste",
    estornarMovimentacao,
  });
  assert.equal(resultado.idempotente, false);
  assert.deepEqual(
    estado.estornos.map((e) => e.movimentacaoId),
    ["mov-consumo", "mov-entrada", "mov-saida"],
  );
  assert.equal(estado.estornos[2].areaSistema, "ODONTOLOGIA");
  assert.equal(resultado.pendenciasLimpas, 1);
  assert.equal(estado.consumo.pendenciasEstoque, null);
  assert.ok(estado.consumo.estornadoEm);

  // Idempotente: cancelar de novo não devolve segunda vez.
  const repetido = await estornarEstoqueDoProcedimento({
    cliente,
    areaSistema: "HARMONIZACAO",
    usuario: { id: "u1", nome: "Diego" },
    origemTipo: "HARMONIZACAO_EVOLUCAO",
    origemRegistroId: "evo1",
    observacao: "Cancelamento teste",
    estornarMovimentacao,
  });
  assert.equal(repetido.idempotente, true);
  assert.equal(estado.estornos.length, 3);
});

// ---------- Cancelamento: financeiro ----------

function cenarioFinanceiro({ pagamentos = [], parcelas = [], contaDoOrcamento = false } = {}) {
  const estado = {
    producao: {
      id: "prod1",
      statusRepasse: "PREVISTO",
      contaReceberId: "conta1",
      dadosSnapshot: contaDoOrcamento ? { orcamentoId: "orc1" } : {},
      contaReceber: {
        id: "conta1",
        orcamentoId: contaDoOrcamento ? "orc1" : null,
        status: "PENDENTE",
        pagamentos,
        parcelas,
      },
    },
    contasCanceladas: [],
    parcelasCanceladas: 0,
  };
  const cliente = {
    producaoProfissional: {
      findUnique: async () => estado.producao,
      update: async ({ data }) => Object.assign(estado.producao, data),
    },
    parcelaReceber: {
      updateMany: async () => { estado.parcelasCanceladas += 1; return { count: 1 }; },
    },
    contaReceber: {
      update: async ({ data }) => {
        estado.contasCanceladas.push(data);
        return data;
      },
    },
  };
  return { estado, cliente };
}

test("conta própria com valor recebido bloqueia o cancelamento (409 claro)", async () => {
  const { cliente } = cenarioFinanceiro({
    pagamentos: [{ id: "pag1", valor: 450, estornado: false }],
    parcelas: [{ id: "par1", status: "PAGA", valorPago: 450 }],
  });
  await assert.rejects(
    cancelarFinanceiroEProducaoEvolucao({
      cliente, evolucaoId: "evo1", motivo: "erro de lançamento",
      areaSistema: "ODONTOLOGIA",
    }),
    (erro) => erro.codigo === "FINANCEIRO_EVOLUCAO_NAO_CANCELAVEL"
      && /Estorne o pagamento/.test(erro.message),
  );
});

test("pagamento já estornado não bloqueia; conta e produção cancelam", async () => {
  const { estado, cliente } = cenarioFinanceiro({
    pagamentos: [{ id: "pag1", valor: 450, estornado: true }],
    parcelas: [{ id: "par1", status: "PENDENTE", valorPago: 0 }],
  });
  const producao = await cancelarFinanceiroEProducaoEvolucao({
    cliente, evolucaoId: "evo1", motivo: "erro de lançamento",
    areaSistema: "HARMONIZACAO",
  });
  assert.equal(producao.statusRepasse, "CANCELADO");
  assert.equal(estado.contasCanceladas.length, 1);
  assert.equal(estado.parcelasCanceladas, 1);
});

// Varredura 11: este teste codificava o defeito — conta
// compartilhada do orçamento COM pagamento ativo cancelava a
// evolução sem bloquear. A regra certa: sem recebimento a conta
// compartilhada é preservada; com recebimento bloqueia 409.
test("conta compartilhada do orçamento sem recebimento é preservada", async () => {
  const { estado, cliente } = cenarioFinanceiro({
    pagamentos: [],
    parcelas: [{ id: "par1", status: "PENDENTE", valorPago: 0 }],
    contaDoOrcamento: true,
  });
  const producao = await cancelarFinanceiroEProducaoEvolucao({
    cliente, evolucaoId: "evo1", motivo: "erro de lançamento",
    areaSistema: "HARMONIZACAO",
  });
  assert.equal(producao.statusRepasse, "CANCELADO");
  assert.equal(estado.contasCanceladas.length, 0);
});

test("conta compartilhada do orçamento com recebimento bloqueia (varredura 11)", async () => {
  const { estado, cliente } = cenarioFinanceiro({
    pagamentos: [{ id: "pag1", valor: 450, estornado: false }],
    contaDoOrcamento: true,
  });
  await assert.rejects(
    cancelarFinanceiroEProducaoEvolucao({
      cliente, evolucaoId: "evo1", motivo: "erro de lançamento",
      areaSistema: "HARMONIZACAO",
    }),
    (erro) => erro.codigo === "FINANCEIRO_EVOLUCAO_NAO_CANCELAVEL"
      && /Estorne o pagamento/.test(erro.message),
  );
  assert.equal(estado.producao.statusRepasse, "PREVISTO");
  assert.equal(estado.contasCanceladas.length, 0);
});

test("Decimal continua exato no caminho do dinheiro", () => {
  assert.equal(new Prisma.Decimal("450.00").minus("50.00").toFixed(2), "400.00");
});
