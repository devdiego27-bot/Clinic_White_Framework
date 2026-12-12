import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

import { Prisma } from "@prisma/client";

import {
  areaDoGrupoCategoria,
  escopoVisivelNaArea,
  grupoPadraoCategoria,
  resolverEscopoArea,
  whereEscopoArea,
} from "../src/lib/escopo-area.js";
import { statusEstoqueArea } from "../src/services/produto-estoque.service.js";
import { registrarSaidaEstoque } from "../src/modules/estoque/handlers-movimentacao-estoque.js";

const D = (valor) => new Prisma.Decimal(valor);
const ler = (caminho) => readFileSync(new URL(caminho, import.meta.url), "utf8");

test("escopo: cadastro novo nasce na área ativa, Ambas compartilha, edição mantém", () => {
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
  assert.equal(
    resolverEscopoArea({
      entrada: {},
      areaAtiva: "HARMONIZACAO",
      escopoAtual: "ODONTOLOGIA",
      criacao: false,
    }),
    "ODONTOLOGIA",
  );
  assert.throws(
    () =>
      resolverEscopoArea({
        entrada: { areaSistema: "CLINICA" },
        areaAtiva: "ODONTOLOGIA",
        criacao: true,
      }),
    /Área inválida/,
  );
});

test("escopo: filtro lista área ativa + compartilhados, sem vazar", () => {
  assert.deepEqual(whereEscopoArea("HARMONIZACAO"), {
    OR: [{ areaSistema: "HARMONIZACAO" }, { areaSistema: null }],
  });
  assert.equal(escopoVisivelNaArea("ODONTOLOGIA", "HARMONIZACAO"), false);
  assert.equal(escopoVisivelNaArea(null, "HARMONIZACAO"), true);
  assert.equal(escopoVisivelNaArea("HARMONIZACAO", "HARMONIZACAO"), true);
});

test("categoria: grupo padrão é a área ativa e grupo legado define escopo", () => {
  assert.equal(grupoPadraoCategoria("ODONTOLOGIA"), "Odontologia");
  assert.equal(grupoPadraoCategoria("HARMONIZACAO"), "Harmonização facial");
  assert.equal(areaDoGrupoCategoria("Odontologia"), "ODONTOLOGIA");
  assert.equal(areaDoGrupoCategoria("Harmonização facial"), "HARMONIZACAO");
  assert.equal(areaDoGrupoCategoria("Medicamentos"), null);
});

test("estoque por área: status sempre preenchido", () => {
  assert.equal(statusEstoqueArea({ saldoAtual: 0, estoqueMinimo: 2 }), "SEM_ESTOQUE");
  assert.equal(statusEstoqueArea({ saldoAtual: 2, estoqueMinimo: 2 }), "ESTOQUE_BAIXO");
  assert.equal(statusEstoqueArea({ saldoAtual: 9, estoqueMinimo: 2 }), "EM_ESTOQUE");
});

// Banco fake mínimo para a baixa com saldo legado sem lote.
function criarTxLegado() {
  const estado = {
    produto: {
      id: "produto-1",
      nome: "Resina",
      ativo: true,
      deletedAt: null,
      estoqueMinimo: D(1),
      custoUnitario: D(10),
      controlaValidade: true,
      lote: "L-SEED",
      dataValidade: new Date("2027-01-01T12:00:00Z"),
      categoriaCadastro: { controlaLote: true, controlaValidade: true },
    },
    estoque: {
      id: "estoque-1",
      produtoId: "produto-1",
      areaSistema: "ODONTOLOGIA",
      saldoAtual: D(7),
      estoqueMinimo: D(1),
      custoMedio: D(10),
      deletedAt: null,
    },
    lotes: [],
    movimentacoes: [],
    detalhes: [],
    sequencia: 0,
  };
  const corresponde = (item, where = {}) =>
    Object.entries(where).every(([chave, valor]) => {
      if (valor && typeof valor === "object" && "gt" in valor) {
        return D(item[chave]).greaterThan(valor.gt);
      }
      return item[chave] === valor;
    });
  const tx = {
    estado,
    async $executeRaw() {},
    produto: {
      async findFirst({ where }) {
        return corresponde(estado.produto, where) ? estado.produto : null;
      },
    },
    produtoEstoque: {
      async findFirst({ where }) {
        return corresponde(estado.estoque, where) ? estado.estoque : null;
      },
      async update({ data }) {
        Object.assign(estado.estoque, data);
        return estado.estoque;
      },
    },
    produtoLote: {
      async findFirst({ where }) {
        return estado.lotes.find((lote) => corresponde(lote, where)) || null;
      },
      async findMany({ where }) {
        return estado.lotes.filter((lote) => corresponde(lote, where));
      },
      async create({ data }) {
        const lote = { id: `lote-${++estado.sequencia}`, ...data };
        estado.lotes.push(lote);
        return lote;
      },
      async update({ where, data }) {
        const lote = estado.lotes.find((item) => item.id === where.id);
        Object.assign(lote, data);
        return lote;
      },
    },
    movimentacaoEstoque: {
      async create({ data }) {
        const movimentacao = { id: `mov-${++estado.sequencia}`, ...data };
        estado.movimentacoes.push(movimentacao);
        return movimentacao;
      },
    },
    movimentacaoEstoqueLote: {
      async create({ data }) {
        const detalhe = { id: `det-${++estado.sequencia}`, ...data };
        estado.detalhes.push(detalhe);
        return detalhe;
      },
    },
  };
  return tx;
}

test("saldo inicial/seed sem lote reconcilia e a baixa automática funciona", async () => {
  const tx = criarTxLegado();
  const resultado = await registrarSaidaEstoque({
    prisma: tx,
    areaSistema: "ODONTOLOGIA",
    usuario: { id: "usuario-1", nome: "Teste" },
    entrada: { produtoId: "produto-1", quantidade: 3 },
  });
  // Saldo da área e soma dos lotes batem depois da saída.
  assert.equal(Number(resultado.estoque.saldoAtual), 4);
  const somaLotes = tx.estado.lotes.reduce(
    (total, lote) => total + Number(lote.saldoAtual),
    0,
  );
  assert.equal(somaLotes, 4);
  assert.equal(tx.estado.lotes[0].numeroLote, "L-SEED");
});

test("schema e migration do escopo existem", () => {
  const schema = ler("../prisma/schema.prisma");
  assert.match(schema, /model Produto \{[\s\S]*?areaSistema\s+AreaSistema\?/);
  assert.match(schema, /model CategoriaProduto \{[\s\S]*?areaSistema\s+AreaSistema\?/);
  assert.match(schema, /model Fornecedor \{[\s\S]*?areaSistema AreaSistema\?/);
  assert.match(schema, /model SalaAtendimento \{[\s\S]*?areaSistema\s+AreaSistema\?/);
  const migration = ler(
    "../prisma/migrations/20261212_escopo_area_cadastros/migration.sql",
  );
  assert.match(migration, /ALTER TABLE "produtos"/);
  assert.match(migration, /UPDATE "categorias_produtos"/);
});

test("interface sem ID interno nos módulos da frente", () => {
  const pedidos = ler("../../frontend/src/pages/PedidosCompra/index.tsx");
  assert.doesNotMatch(pedidos, /window\.confirm/);
  assert.match(pedidos, /confirmacaoAcao/);
  assert.match(pedidos, /rotuloPedidoCompra/);
  const movimentacoes = ler(
    "../../frontend/src/pages/MovimentacaoEstoque/index.tsx",
  );
  assert.match(movimentacoes, /busque pelo produto/);
  const compras = ler("../src/services/compras.service.js");
  assert.doesNotMatch(compras, /PC-\$\{Date\.now/);
  assert.match(compras, /numeroDocumento: null/);
});
