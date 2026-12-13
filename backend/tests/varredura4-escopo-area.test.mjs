import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

import { executarComContextoArea } from "../src/lib/contexto-area-requisicao.js";
import { criarClienteMultiarea } from "../src/lib/prisma-multiarea.js";
import {
  escopoVisivelNaArea,
  resolverEscopoArea,
  whereEscopoArea,
} from "../src/lib/escopo-area.js";
import { registrarSaidaEstoque } from "../src/modules/estoque/handlers-movimentacao-estoque.js";

const ler = (caminho) => readFileSync(new URL(caminho, import.meta.url), "utf8");

// Cliente Prisma fake: grava os argumentos que o proxy multi-área
// realmente entrega ao delegate (é o filtro que vai para o banco).
function clienteFake() {
  const chamadas = [];
  const delegate = (modelo) => ({
    async findMany(args) {
      chamadas.push({ modelo, operacao: "findMany", args });
      return [];
    },
    async findFirst(args) {
      chamadas.push({ modelo, operacao: "findFirst", args });
      return null;
    },
    async create(args) {
      chamadas.push({ modelo, operacao: "create", args });
      return args.data;
    },
    async update(args) {
      chamadas.push({ modelo, operacao: "update", args });
      return args.data;
    },
    async delete(args) {
      chamadas.push({ modelo, operacao: "delete", args });
      return {};
    },
    async count(args) {
      chamadas.push({ modelo, operacao: "count", args });
      return 0;
    },
  });
  const cliente = { chamadas };
  for (const modelo of [
    "marcaProduto",
    "unidadeMedida",
    "formaPagamento",
    "equipamento",
    "origemPaciente",
    "tipoDocumento",
    "categoriaFinanceira",
    "modeloMensagemWhatsApp",
    "bloqueioAgenda",
    "fornecedor",
    "produto",
  ]) {
    cliente[modelo] = delegate(modelo);
  }
  return cliente;
}

test("escopo: campo Área travado na área ativa (só atual ou Ambas)", () => {
  assert.equal(
    resolverEscopoArea({ entrada: {}, areaAtiva: "ODONTOLOGIA", criacao: true }),
    "ODONTOLOGIA",
  );
  assert.equal(
    resolverEscopoArea({
      entrada: { areaSistema: "AMBAS" },
      areaAtiva: "ODONTOLOGIA",
      criacao: true,
    }),
    null,
  );
  assert.throws(
    () =>
      resolverEscopoArea({
        entrada: { areaSistema: "HARMONIZACAO" },
        areaAtiva: "ODONTOLOGIA",
        criacao: true,
      }),
    /travada no ambiente ativo/,
  );
  assert.throws(
    () =>
      resolverEscopoArea({
        entrada: { areaSistema: "ODONTOLOGIA" },
        areaAtiva: "HARMONIZACAO",
        escopoAtual: null,
        criacao: false,
      }),
    /travada no ambiente ativo/,
  );
  // Edição sem informar área mantém o escopo atual (inclusive Ambas).
  assert.equal(
    resolverEscopoArea({
      entrada: {},
      areaAtiva: "HARMONIZACAO",
      escopoAtual: null,
      criacao: false,
    }),
    null,
  );
});

test("proxy: cadastros da varredura 4 listam área ativa + Ambas, sem vazar", async () => {
  const fake = clienteFake();
  const prisma = criarClienteMultiarea(fake);
  const esperado = {
    AND: [{ OR: [{ areaSistema: "HARMONIZACAO" }, { areaSistema: null }] }],
  };

  await executarComContextoArea("HARMONIZACAO", async () => {
    await prisma.marcaProduto.findMany({ where: { deletedAt: null } });
    await prisma.unidadeMedida.findMany({});
    await prisma.formaPagamento.findMany({});
    await prisma.equipamento.findMany({});
    await prisma.origemPaciente.findMany({});
    await prisma.tipoDocumento.findMany({});
    await prisma.categoriaFinanceira.findMany({});
    await prisma.modeloMensagemWhatsApp.findMany({});
    await prisma.bloqueioAgenda.findMany({});
    await prisma.fornecedor.findMany({});
  });

  assert.equal(fake.chamadas.length, 10);
  for (const chamada of fake.chamadas) {
    assert.deepEqual(
      chamada.args.where.AND,
      esperado.AND,
      `${chamada.modelo} sem filtro de escopo`,
    );
  }
});

test("proxy: busca por id, edição e exclusão respeitam o escopo", async () => {
  const fake = clienteFake();
  const prisma = criarClienteMultiarea(fake);

  await executarComContextoArea("ODONTOLOGIA", async () => {
    await prisma.equipamento.findFirst({ where: { id: "eq-1" } });
    await prisma.equipamento.update({
      where: { id: "eq-1" },
      data: { nome: "Laser" },
    });
    await prisma.equipamento.delete({ where: { id: "eq-1" } });
  });

  for (const chamada of fake.chamadas) {
    assert.deepEqual(chamada.args.where.AND, [
      { OR: [{ areaSistema: "ODONTOLOGIA" }, { areaSistema: null }] },
    ]);
  }
  // Edição sem área informada não move o registro de área.
  const update = fake.chamadas.find((c) => c.operacao === "update");
  assert.equal("areaSistema" in update.args.data, false);
});

test("proxy: cadastro novo nasce na área ativa; Ambas explícito é respeitado", async () => {
  const fake = clienteFake();
  const prisma = criarClienteMultiarea(fake);

  await executarComContextoArea("ODONTOLOGIA", async () => {
    await prisma.marcaProduto.create({ data: { nome: "Marca odonto" } });
    await prisma.marcaProduto.create({
      data: { nome: "Marca compartilhada", areaSistema: null },
    });
    await prisma.modeloMensagemWhatsApp.create({
      data: { nome: "Pós-procedimento", areaSistema: "ODONTOLOGIA" },
    });
  });

  assert.equal(fake.chamadas[0].args.data.areaSistema, "ODONTOLOGIA");
  assert.equal(fake.chamadas[1].args.data.areaSistema, null);
  assert.equal(fake.chamadas[2].args.data.areaSistema, "ODONTOLOGIA");
});

test("proxy: busca com OR próprio (pesquisa) soma o escopo, não substitui", async () => {
  const fake = clienteFake();
  const prisma = criarClienteMultiarea(fake);

  await executarComContextoArea("HARMONIZACAO", async () => {
    await prisma.fornecedor.findMany({
      where: { OR: [{ nomeFantasia: { contains: "dental" } }] },
    });
  });

  assert.deepEqual(fake.chamadas[0].args.where.OR, [
    { nomeFantasia: { contains: "dental" } },
  ]);
  assert.deepEqual(fake.chamadas[0].args.where.AND, [
    { OR: [{ areaSistema: "HARMONIZACAO" }, { areaSistema: null }] },
  ]);
});

test("filtro: Ambas aparece nas duas, área definida só na dela", () => {
  assert.deepEqual(whereEscopoArea("ODONTOLOGIA"), {
    OR: [{ areaSistema: "ODONTOLOGIA" }, { areaSistema: null }],
  });
  assert.equal(escopoVisivelNaArea(null, "ODONTOLOGIA"), true);
  assert.equal(escopoVisivelNaArea(null, "HARMONIZACAO"), true);
  assert.equal(escopoVisivelNaArea("HARMONIZACAO", "ODONTOLOGIA"), false);
  assert.equal(escopoVisivelNaArea("HARMONIZACAO", "HARMONIZACAO"), true);
});

test("produto com área definida não movimenta na outra área", async () => {
  const tx = {
    async $executeRaw() {},
    produto: {
      async findFirst() {
        return {
          id: "produto-toxina",
          nome: "Toxina botulínica",
          areaSistema: "HARMONIZACAO",
          ativo: true,
          deletedAt: null,
          estoqueMinimo: 1,
          custoUnitario: 100,
          controlaValidade: false,
          lote: null,
          dataValidade: null,
          categoriaCadastro: null,
        };
      },
    },
  };

  await assert.rejects(
    registrarSaidaEstoque({
      prisma: tx,
      areaSistema: "ODONTOLOGIA",
      usuario: { id: "usuario-1", nome: "Teste" },
      entrada: { produtoId: "produto-toxina", quantidade: 1 },
    }),
    /pertence à outra área/,
  );
});

test("schema e migration do escopo completo existem", () => {
  const schema = ler("../prisma/schema.prisma");
  for (const modelo of [
    "MarcaProduto",
    "UnidadeMedida",
    "FormaPagamento",
    "Equipamento",
    "OrigemPaciente",
    "TipoDocumento",
    "CategoriaFinanceira",
    "ModeloMensagemWhatsApp",
    "BloqueioAgenda",
  ]) {
    assert.match(
      schema,
      new RegExp(`model ${modelo} \\{[\\s\\S]*?areaSistema AreaSistema\\?`),
      modelo,
    );
  }

  const migration = ler(
    "../prisma/migrations/20261213_escopo_area_completo/migration.sql",
  );
  for (const tabela of [
    "marcas_produtos",
    "unidades_medida",
    "formas_pagamento",
    "equipamentos",
    "origens_pacientes",
    "tipos_documentos",
    "CategoriaFinanceira",
    "ModeloMensagemWhatsApp",
    "BloqueioAgenda",
  ]) {
    assert.match(migration, new RegExp(`ALTER TABLE "${tabela}"`), tabela);
  }
  // Backfill só com inferência segura; recibo continua Ambas.
  assert.match(migration, /RECIBO_PAGAMENTO/);
  assert.match(migration, /COUNT\(DISTINCT "areaSistema"\) = 1/);
});
