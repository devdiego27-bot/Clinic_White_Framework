import assert from "node:assert/strict";
import test from "node:test";
import { Prisma } from "@prisma/client";

import {
  converterDataCalendario,
  extrairDataPuraISO,
  formatarDataHoraSaoPaulo,
  hojeSaoPauloISO,
} from "../src/utils/data-calendario.js";
import {
  filtrarPorBuscaSemAcento,
  textoCorrespondeBusca,
} from "../src/utils/normalizacao-texto.js";
import {
  intervalosConflitam,
  sugerirHorariosLivres,
} from "../src/services/agenda-conflito.service.js";
import { consumirEstoqueDoProcedimento } from "../src/services/consumo-procedimento.service.js";
import {
  ajustarInventarioEstoque,
  registrarEntradaEstoque,
  registrarSaidaEstoque,
} from "../src/modules/estoque/handlers-movimentacao-estoque.js";
import { pedidoEstaAtrasado } from "../src/services/laboratorio-protese.service.js";
import { calcularProximoRetorno } from "../src/services/ortodontia.service.js";

const D = (valor) => new Prisma.Decimal(valor);

// ---------- Item 10: datas puras sem fuso ----------

test("data pura grava meio-dia UTC e exibe o mesmo dia em São Paulo", () => {
  const data = converterDataCalendario("2026-12-12");
  assert.equal(data.toISOString(), "2026-12-12T12:00:00.000Z");
  assert.equal(formatarDataHoraSaoPaulo(data).startsWith("12/12/2026"), true);
  // Legado meia-noite UTC: a parte literal continua sendo o dia certo.
  assert.equal(extrairDataPuraISO("2026-12-12T00:00:00.000Z"), "2026-12-12");
  assert.equal(extrairDataPuraISO(data), "2026-12-12");
  assert.throws(() => converterDataCalendario("2026-02-30"));
});

test("hoje em São Paulo não vira o dia às 22h de Brasília", () => {
  // 2026-12-13T01:00Z = 12/12 22:00 em Brasília.
  assert.equal(hojeSaoPauloISO(new Date("2026-12-13T01:00:00Z")), "2026-12-12");
  assert.equal(
    pedidoEstaAtrasado(
      { status: "ENVIADO", prazoEntrega: "2026-12-12T12:00:00.000Z" },
      new Date("2026-12-13T01:00:00Z"),
    ),
    false,
  );
  assert.equal(
    pedidoEstaAtrasado(
      { status: "ENVIADO", prazoEntrega: "2026-12-11T12:00:00.000Z" },
      new Date("2026-12-13T01:00:00Z"),
    ),
    true,
  );
});

// ---------- Item 10: busca sem acento dos dois lados ----------

test("busca sem acento encontra produto/paciente/procedimento com e sem acento", () => {
  const produtos = [{ nome: "Résina Composta" }, { nome: "Ácido Fosfórico" }, { nome: "Luva" }];
  assert.deepEqual(
    filtrarPorBuscaSemAcento(produtos, "resina", ["nome"]).map((p) => p.nome),
    ["Résina Composta"],
  );
  assert.deepEqual(
    filtrarPorBuscaSemAcento(produtos, "ácido", ["nome"]).map((p) => p.nome),
    ["Ácido Fosfórico"],
  );
  assert.equal(textoCorrespondeBusca("João da Silva", "silva joao"), true);
  assert.equal(textoCorrespondeBusca("Joao da Silva", "joão"), true);
  assert.equal(textoCorrespondeBusca("Prótese dentária", "protese"), true);
  assert.equal(textoCorrespondeBusca("(61) 99999-1234", "6199999"), true);
  assert.equal(textoCorrespondeBusca("Résina", "luva"), false);
});

// ---------- Item 16: conflito, colado e sugestões ----------

test("horário colado ao término não conflita; sobreposto conflita", () => {
  const a = [new Date("2026-12-14T13:00:00Z"), new Date("2026-12-14T14:00:00Z")]; // 10h-11h SP
  const colado = [new Date("2026-12-14T14:00:00Z"), new Date("2026-12-14T14:30:00Z")];
  const sobreposto = [new Date("2026-12-14T13:30:00Z"), new Date("2026-12-14T14:30:00Z")];
  assert.equal(intervalosConflitam(a[0], a[1], colado[0], colado[1]), false);
  assert.equal(intervalosConflitam(a[0], a[1], sobreposto[0], sobreposto[1]), true);
});

test("sugestões de horários livres respeitam ocupados e horário comercial", () => {
  // Segunda 14/12/2026, pedido 10h-11h SP ocupado; duração 60 min.
  const sugestoes = sugerirHorariosLivres({
    inicio: new Date("2026-12-14T13:00:00Z"),
    fim: new Date("2026-12-14T14:00:00Z"),
    ocupados: [
      { inicio: "2026-12-14T13:00:00Z", fim: "2026-12-14T14:00:00Z" },
      { inicio: "2026-12-14T15:00:00Z", fim: "2026-12-14T16:00:00Z" },
    ],
  });
  assert.ok(sugestoes.length >= 2);
  // Colado ao término (11h SP = 14:00Z) é uma sugestão válida.
  assert.ok(sugestoes.some((s) => s.inicio.toISOString() === "2026-12-14T14:00:00.000Z"));
  for (const sugestao of sugestoes) {
    assert.equal(
      intervalosConflitam(
        sugestao.inicio, sugestao.fim,
        new Date("2026-12-14T13:00:00Z"), new Date("2026-12-14T14:00:00Z"),
      ),
      false,
    );
  }
});

// ---------- Item 11: próximo retorno ----------

test("próximo retorno ignora manutenção passada e acha a futura", () => {
  const agora = new Date("2026-12-12T15:00:00Z");
  const proximo = calcularProximoRetorno(
    [
      { status: "AGENDADA", data: "2026-11-01T13:00:00Z" },
      { status: "AGENDADA", data: "2027-01-10T13:00:00Z" },
      { status: "REALIZADA", data: "2026-12-20T13:00:00Z" },
    ],
    agora,
  );
  assert.equal(proximo.toISOString(), "2027-01-10T13:00:00.000Z");
});

// ---------- Item 19: pendência sem bloquear ----------

test("produto inativo na ficha vira pendência e não bloqueia o procedimento", async () => {
  const consumos = [];
  const cliente = {
    consumoEstoqueProcedimento: {
      findFirst: async () => null,
      create: async ({ data }) => {
        const item = { id: "c1", ...data };
        consumos.push(item);
        return item;
      },
      update: async ({ data }) => Object.assign(consumos[0], data),
    },
    procedimento: {
      findFirst: async () => ({
        id: "p1",
        nome: "Restauração",
        construtorIaProcedimentoInsumoProcedimentoId: [
          { produtoId: "resina", quantidadePrevista: D("1.000"), produto: { nome: "Résina" } },
        ],
      }),
    },
    produtoEstoque: { findFirst: async () => ({ saldoAtual: D("5.000") }) },
    consumoEstoqueProcedimentoMovimentacao: { create: async () => ({}) },
  };
  const registrarConsumo = async () => {
    const erro = new Error("O produto informado nao existe ou esta inativo.");
    erro.codigo = "produto_ativo_nao_encontrado";
    throw erro;
  };
  const resultado = await consumirEstoqueDoProcedimento({
    cliente,
    areaSistema: "ODONTOLOGIA",
    usuario: { id: "u1" },
    procedimentoId: "p1",
    origemTipo: "ODONTOLOGIA_EVOLUCAO",
    origemRegistroId: "ev1",
    registrarConsumo,
    transferirEstoque: async () => { throw new Error("sem transferência"); },
  });
  assert.equal(resultado.pendencias.length, 1);
  assert.equal(resultado.pendencias[0].quantidadeFaltante, "1.000");
  assert.equal(consumos[0].pendenciasEstoque.length, 1);
});

// ---------- Itens 10/19: validade pura e saldo reconciliado ----------

function bancoEstoqueFake() {
  const estado = {
    produtos: [{
      id: "prod-1", nome: "Résina", ativo: true, deletedAt: null,
      estoqueMinimo: D("0"), custoUnitario: D("10"), controlaValidade: false,
      categoriaCadastro: { controlaLote: false, controlaValidade: false },
    }],
    estoques: [],
    lotes: [],
    movimentacoes: [],
    detalhes: [],
    seq: 0,
  };
  const corresponde = (item, where = {}) =>
    Object.entries(where).every(([chave, valor]) => {
      if (valor && typeof valor === "object" && "gt" in valor) {
        return D(item[chave]).greaterThan(valor.gt);
      }
      return item[chave] === valor;
    });
  const tx = {
    $executeRaw: async () => 1,
    produto: { findFirst: async ({ where }) => estado.produtos.find((i) => corresponde(i, where)) || null },
    produtoEstoque: {
      findFirst: async ({ where }) => estado.estoques.find((i) => corresponde(i, where)) || null,
      create: async ({ data }) => {
        const item = { id: `est-${++estado.seq}`, deletedAt: null, ...data };
        estado.estoques.push(item);
        return item;
      },
      update: async ({ where, data }) => Object.assign(
        estado.estoques.find((i) => corresponde(i, where)), data),
    },
    produtoLote: {
      findFirst: async ({ where }) => estado.lotes.find((i) => corresponde(i, where)) || null,
      findMany: async ({ where, select }) => {
        const itens = estado.lotes.filter((i) => corresponde(i, where));
        return select
          ? itens.map((i) => Object.fromEntries(Object.keys(select).map((c) => [c, i[c]])))
          : itens;
      },
      create: async ({ data }) => {
        const item = { id: `lote-${++estado.seq}`, ...data };
        estado.lotes.push(item);
        return item;
      },
      update: async ({ where, data }) => Object.assign(
        estado.lotes.find((i) => corresponde(i, where)), data),
    },
    movimentacaoEstoque: {
      create: async ({ data }) => {
        const item = { id: `mov-${++estado.seq}`, createdAt: new Date(), ...data };
        estado.movimentacoes.push(item);
        return item;
      },
    },
    movimentacaoEstoqueLote: {
      create: async ({ data }) => {
        const item = { id: `det-${++estado.seq}`, ...data };
        estado.detalhes.push(item);
        return item;
      },
    },
  };
  return { estado, tx };
}

const contextoEstoque = (tx, entrada) => ({
  prisma: tx,
  areaSistema: "ODONTOLOGIA",
  usuario: { id: "u1", nome: "Teste" },
  entrada,
});

test("validade do lote grava data pura e saldo reconcilia com lotes no ajuste", async () => {
  const { estado, tx } = bancoEstoqueFake();

  await registrarEntradaEstoque(contextoEstoque(tx, {
    produtoId: "prod-1", quantidade: "10.000", custoUnitario: "10.0000",
    numeroLote: "L1", dataValidade: "2027-01-01",
  }));
  assert.equal(estado.lotes[0].dataValidade.toISOString(), "2027-01-01T12:00:00.000Z");
  assert.equal(D(estado.estoques[0].saldoAtual).toFixed(3), "10.000");

  // Saída sem informar lote consome o lote existente (não diverge).
  await registrarSaidaEstoque(contextoEstoque(tx, {
    produtoId: "prod-1", quantidade: "4.000",
  }));
  assert.equal(D(estado.lotes[0].saldoAtual).toFixed(3), "6.000");
  assert.equal(D(estado.estoques[0].saldoAtual).toFixed(3), "6.000");

  // Ajuste negativo também baixa o lote: soma dos lotes = saldo área.
  await ajustarInventarioEstoque(contextoEstoque(tx, {
    produtoId: "prod-1", quantidadeFisica: "5.000", observacao: "contagem",
  }));
  const somaLotes = estado.lotes.reduce(
    (total, lote) => total.plus(D(lote.saldoAtual)), D(0));
  assert.equal(somaLotes.toFixed(3), D(estado.estoques[0].saldoAtual).toFixed(3));

  // Ajuste positivo entra em lote identificado, reconciliado.
  await ajustarInventarioEstoque(contextoEstoque(tx, {
    produtoId: "prod-1", quantidadeFisica: "8.000", observacao: "contagem 2",
    numeroLote: "L2", dataValidade: "2027-06-01", custoUnitario: "10.0000",
  }));
  const somaFinal = estado.lotes.reduce(
    (total, lote) => total.plus(D(lote.saldoAtual)), D(0));
  assert.equal(somaFinal.toFixed(3), "8.000");
  assert.equal(D(estado.estoques[0].saldoAtual).toFixed(3), "8.000");

  // Entrada sem lote com lote existente é recusada com explicação.
  await assert.rejects(
    registrarEntradaEstoque(contextoEstoque(tx, {
      produtoId: "prod-1", quantidade: "1.000", custoUnitario: "10.0000",
    })),
    (erro) => erro.codigo === "numero_lote_obrigatorio",
  );
});
