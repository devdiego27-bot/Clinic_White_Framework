import assert from "node:assert/strict";
import test from "node:test";
import { Prisma } from "@prisma/client";
import { consumirEstoqueDoProcedimento, estornarEstoqueDoProcedimento } from "../src/services/consumo-procedimento.service.js";
import {
  cancelarFinanceiroEProducaoHarmonizacao,
  registrarFinanceiroEProducaoHarmonizacao,
} from "../src/services/producao-profissional.service.js";

function cenario() {
  const estado = { consumos: [], vinculos: [], chamadas: [], estornos: [] };
  const insumos = [
    { produtoId: "resina", quantidadePrevista: new Prisma.Decimal("0.500"), produto: { nome: "Resina" } },
    { produtoId: "acido", quantidadePrevista: new Prisma.Decimal("0.200"), produto: { nome: "Acido" } },
  ];
  const cliente = {
    consumoEstoqueProcedimento: {
      findFirst: async ({ where, include }) => {
        const consumo = estado.consumos.find((item) => item.areaSistema === where.areaSistema && item.origemTipo === where.origemTipo && item.origemRegistroId === where.origemRegistroId);
        if (!consumo) return null;
        return { ...consumo, construtorIaConsumoEstoqueProcedimentoMovimentacaoConsumoEstoqueProcedimentoId: include ? estado.vinculos.map((vinculo) => ({ ...vinculo, movimentacaoEstoque: { id: vinculo.movimentacaoEstoqueId, produtoId: vinculo.produtoId } })) : [] };
      },
      create: async ({ data }) => { const item = { id: `c${estado.consumos.length + 1}`, ...data }; estado.consumos.push(item); return item; },
      update: async ({ where, data }) => Object.assign(estado.consumos.find((item) => item.id === where.id), data),
    },
    procedimento: {
      findFirst: async ({ where }) => where.areaSistema === "ODONTOLOGIA" ? {
        id: where.id, nome: "Restauracao",
        construtorIaProcedimentoInsumoProcedimentoId: insumos,
      } : null,
    },
    consumoEstoqueProcedimentoMovimentacao: {
      create: async ({ data }) => { const chamada = estado.chamadas.at(-1); estado.vinculos.push({ ...data, produtoId: chamada.produtoId }); return data; },
    },
  };
  const registrarConsumo = async ({ entrada, areaSistema }) => {
    estado.chamadas.push({ produtoId: entrada.produtoId, quantidade: entrada.quantidade.toFixed(3), areaSistema });
    return { movimentacao: { id: `m${estado.chamadas.length}` } };
  };
  const estornarMovimentacao = async ({ entrada }) => {
    estado.estornos.push(entrada.movimentacaoId);
    return { movimentacao: { id: `e${estado.estornos.length}` } };
  };
  return { estado, cliente, registrarConsumo, estornarMovimentacao };
}

test("consumo multiplica receita, vincula movimentos e e idempotente", async () => {
  const fake = cenario();
  const entrada = {
    cliente: fake.cliente, areaSistema: "ODONTOLOGIA", usuario: { id: "u1", nome: "Admin" },
    procedimentoId: "p1", quantidadeRealizada: "2.000", origemTipo: "ODONTOLOGIA_PLANO_ITEM", origemRegistroId: "item1",
    registrarConsumo: fake.registrarConsumo,
  };
  const primeiro = await consumirEstoqueDoProcedimento(entrada);
  const segundo = await consumirEstoqueDoProcedimento(entrada);
  assert.equal(primeiro.idempotente, false);
  assert.equal(segundo.idempotente, true);
  assert.deepEqual(fake.estado.chamadas.map((item) => [item.produtoId, item.quantidade]), [["resina", "1.000"], ["acido", "0.400"]]);
  assert.equal(fake.estado.vinculos.length, 2);
  assert.equal(fake.estado.consumos.length, 1);
});

test("consumo nao atravessa area e estorno sistemico nao duplica", async () => {
  const fake = cenario();
  await assert.rejects(
    consumirEstoqueDoProcedimento({
      cliente: fake.cliente, areaSistema: "HARMONIZACAO", usuario: { id: "u1" }, procedimentoId: "p1",
      origemTipo: "HARMONIZACAO_EVOLUCAO", origemRegistroId: "ev1", registrarConsumo: fake.registrarConsumo,
    }),
    (erro) => erro.codigo === "procedimento_invalido_para_area",
  );
  await consumirEstoqueDoProcedimento({
    cliente: fake.cliente, areaSistema: "ODONTOLOGIA", usuario: { id: "u1" }, procedimentoId: "p1",
    origemTipo: "ODONTOLOGIA_PLANO_ITEM", origemRegistroId: "item1", registrarConsumo: fake.registrarConsumo,
  });
  const dados = {
    cliente: fake.cliente, areaSistema: "ODONTOLOGIA", usuario: { id: "u1" },
    origemTipo: "ODONTOLOGIA_PLANO_ITEM", origemRegistroId: "item1", estornarMovimentacao: fake.estornarMovimentacao,
  };
  const primeiro = await estornarEstoqueDoProcedimento(dados);
  const segundo = await estornarEstoqueDoProcedimento(dados);
  assert.equal(primeiro.idempotente, false);
  assert.equal(segundo.idempotente, true);
  assert.deepEqual(fake.estado.estornos.sort(), ["m1", "m2"]);
});

function cenarioFinanceiroHarmonizacao() {
  const estado = { producoes: [], contas: [], parcelas: [], falharProducao: false };
  const cliente = {
    producaoProfissional: {
      findUnique: async ({ where }) => {
        const item = estado.producoes.find((producao) =>
          producao.origem === where.origem_origemRegistroId.origem &&
          producao.origemRegistroId === where.origem_origemRegistroId.origemRegistroId);
        return item ? { ...item, contaReceber: estado.contas.find((conta) => conta.id === item.contaReceberId) || null } : null;
      },
      create: async ({ data }) => {
        if (estado.falharProducao) throw new Error("falha intermediaria");
        const item = { id: `prod-${estado.producoes.length + 1}`, ...data };
        estado.producoes.push(item);
        return item;
      },
      update: async ({ where, data }) => Object.assign(estado.producoes.find((item) => item.id === where.id), data),
    },
    procedimento: {
      findFirst: async () => ({
        id: "proc-1", nome: "Botox", valorPadrao: new Prisma.Decimal(100),
        tipoRepasseProfissional: "PERCENTUAL", percentualRepasseProfissional: new Prisma.Decimal(10),
        valorFixoRepasseProfissional: null, baseCalculoRepasseProfissional: "VALOR_COBRADO",
      }),
    },
    usuario: { findFirst: async () => ({ id: "prof-1", nome: "Profissional E2E" }) },
    contaReceber: {
      create: async ({ data }) => {
        const item = { id: `conta-${estado.contas.length + 1}`, ...data, pagamentos: [] };
        estado.contas.push(item);
        estado.parcelas.push({ contaReceberId: item.id, ...data.parcelas.create });
        return item;
      },
      update: async ({ where, data }) => Object.assign(estado.contas.find((item) => item.id === where.id), data),
    },
    parcelaReceber: {
      updateMany: async ({ where, data }) => {
        estado.parcelas.filter((item) => item.contaReceberId === where.contaReceberId).forEach((item) => Object.assign(item, data));
      },
    },
  };
  return { estado, cliente };
}

test("Harmonizacao gera financeiro e producao idempotentes e cancela preservando historico", async () => {
  const fake = cenarioFinanceiroHarmonizacao();
  const entrada = {
    cliente: fake.cliente,
    evolucao: { id: "ev-1", procedimentoId: "proc-1", pacienteId: "pac-1", paciente: { nome: "Paciente" }, quantidadeRealizada: 2 },
    profissional: { id: "prof-1", nome: "Profissional E2E" },
  };
  const primeira = await registrarFinanceiroEProducaoHarmonizacao(entrada);
  const segunda = await registrarFinanceiroEProducaoHarmonizacao(entrada);
  assert.equal(primeira.id, segunda.id);
  assert.equal(fake.estado.contas.length, 1);
  assert.equal(fake.estado.producoes.length, 1);
  assert.equal(Number(primeira.valorCobrado), 200);
  assert.equal(Number(primeira.valorRepasse), 20);

  await cancelarFinanceiroEProducaoHarmonizacao({ cliente: fake.cliente, evolucaoId: "ev-1", motivo: "Cancelamento E2E" });
  await cancelarFinanceiroEProducaoHarmonizacao({ cliente: fake.cliente, evolucaoId: "ev-1", motivo: "Cancelamento E2E" });
  assert.equal(fake.estado.producoes[0].statusRepasse, "CANCELADO");
  assert.equal(fake.estado.contas[0].status, "CANCELADA");
  assert.equal(fake.estado.parcelas[0].status, "CANCELADA");
});

test("saldo insuficiente baixa parcial, registra pendencia e nao bloqueia", async () => {
  const fake = cenario();
  // Resina precisa de 0.500 e só há 0.300; ácido precisa de 0.200 e há 0.
  const saldos = { resina: "0.300", acido: "0" };
  fake.cliente.produtoEstoque = {
    findFirst: async ({ where }) => ({ saldoAtual: new Prisma.Decimal(saldos[where.produtoId]) }),
  };
  const registrarComSaldo = async (contexto) => {
    const { produtoId, quantidade } = contexto.entrada;
    if (quantidade.greaterThan(saldos[produtoId])) {
      const erro = new Error("Estoque insuficiente.");
      erro.codigo = "estoque_insuficiente";
      erro.status = 409;
      throw erro;
    }
    return fake.registrarConsumo(contexto);
  };
  const resultado = await consumirEstoqueDoProcedimento({
    cliente: fake.cliente, areaSistema: "ODONTOLOGIA", usuario: { id: "u1" },
    procedimentoId: "p1", quantidadeRealizada: "1.000",
    origemTipo: "ODONTOLOGIA_EVOLUCAO", origemRegistroId: "ev-sem-saldo",
    pacienteId: "pac1", pacienteNome: "Paciente Teste",
    registrarConsumo: registrarComSaldo,
  });
  assert.equal(resultado.idempotente, false);
  assert.deepEqual(fake.estado.chamadas.map((c) => [c.produtoId, c.quantidade]), [["resina", "0.300"]]);
  assert.equal(resultado.pendencias.length, 2);
  assert.equal(resultado.pendencias[0].quantidadeFaltante, "0.200");
  assert.equal(resultado.pendencias[1].quantidadeBaixada, "0.000");
  assert.equal(fake.estado.consumos[0].pendenciasEstoque.length, 2);
});

test("dedupe entre origens no mesmo dia para o mesmo paciente e procedimento", async () => {
  const fake = cenario();
  const base = {
    cliente: fake.cliente, areaSistema: "ODONTOLOGIA", usuario: { id: "u1" },
    procedimentoId: "p1", pacienteId: "pac1",
    registrarConsumo: fake.registrarConsumo,
  };
  // O fake não filtra NOT/createdAt: simula a busca de mesmo dia.
  const original = fake.cliente.consumoEstoqueProcedimento.findFirst;
  fake.cliente.consumoEstoqueProcedimento.findFirst = async (args) => {
    if (args.where.NOT) {
      return fake.estado.consumos.find((c) =>
        c.pacienteId === args.where.pacienteId && !c.estornadoEm) || null;
    }
    return original(args);
  };
  const evolucao = await consumirEstoqueDoProcedimento({
    ...base, origemTipo: "ODONTOLOGIA_EVOLUCAO", origemRegistroId: "ev1",
  });
  const plano = await consumirEstoqueDoProcedimento({
    ...base, origemTipo: "ODONTOLOGIA_PLANO_ITEM", origemRegistroId: "item1",
  });
  assert.equal(evolucao.idempotente, false);
  assert.equal(plano.idempotente, true);
  assert.equal(plano.duplicadoMesmoDia, true);
  assert.equal(fake.estado.consumos.length, 1);
  assert.equal(fake.estado.chamadas.length, 2);
});
