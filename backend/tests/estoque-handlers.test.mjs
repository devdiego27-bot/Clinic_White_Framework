import assert from "node:assert/strict";
import test from "node:test";

import { Prisma } from "@prisma/client";

import {
  ajustarInventarioEstoque,
  estornarConsumoProcedimentoEstoque,
  estornarMovimentacaoEstoque,
  registrarConsumoProdutoEstoque,
  registrarEntradaEstoque,
  registrarSaidaEstoque,
} from "../src/modules/estoque/handlers-movimentacao-estoque.js";

const D = (valor) => new Prisma.Decimal(valor);
const usuario = { id: "usuario-1", nome: "Responsavel Teste" };

function criarBancoFake() {
  const estado = {
    produtos: [
      { id: "produto-1", ativo: true, deletedAt: null, estoqueMinimo: D("2.000"), custoUnitario: D("8.0000"), controlaValidade: false, categoriaCadastro: { controlaLote: false, controlaValidade: false } },
      { id: "produto-lote", ativo: true, deletedAt: null, estoqueMinimo: D("1.000"), custoUnitario: D("10.0000"), controlaValidade: false, categoriaCadastro: { controlaLote: true, controlaValidade: false } },
      { id: "produto-validade", ativo: true, deletedAt: null, estoqueMinimo: D("1.000"), custoUnitario: D("10.0000"), controlaValidade: true, categoriaCadastro: { controlaLote: false, controlaValidade: false } },
      { id: "produto-inativo", ativo: false, deletedAt: null, estoqueMinimo: D(0), custoUnitario: D(0) },
    ],
    estoques: [],
    movimentacoes: [],
    lotes: [],
    detalhesLote: [],
    sequencia: 0,
    falharMovimentacao: false,
    falharDetalhesLote: false,
  };
  const filas = new Map();

  function copiarEstado() {
    return {
      produtos: estado.produtos.map((item) => ({ ...item })),
      estoques: estado.estoques.map((item) => ({ ...item })),
      movimentacoes: estado.movimentacoes.map((item) => ({ ...item })),
      lotes: estado.lotes.map((item) => ({ ...item })),
      detalhesLote: estado.detalhesLote.map((item) => ({ ...item })),
      sequencia: estado.sequencia,
      falharMovimentacao: estado.falharMovimentacao,
      falharDetalhesLote: estado.falharDetalhesLote,
    };
  }

  function restaurar(snapshot) {
    Object.assign(estado, snapshot);
  }

  function corresponde(item, where = {}) {
    return Object.entries(where).every(([chave, valor]) => {
      if (valor && typeof valor === "object" && "gt" in valor) return D(item[chave]).greaterThan(valor.gt);
      return item[chave] === valor;
    });
  }

  function criarTx() {
    const liberacoes = [];
    const tx = {
      _snapshot: null,
      async $executeRaw(strings, ...valores) {
        assert.match(strings.join("?"), /pg_advisory_xact_lock/);
        const chave = valores[0];
        const anterior = filas.get(chave) || Promise.resolve();
        let liberar;
        const atual = new Promise((resolve) => { liberar = resolve; });
        filas.set(chave, anterior.then(() => atual));
        await anterior;
        tx._snapshot = copiarEstado();
        liberacoes.push(() => {
          liberar();
          if (filas.get(chave) === atual) filas.delete(chave);
        });
        return 1;
      },
      _liberar() {
        for (const liberar of liberacoes.reverse()) liberar();
      },
      produto: {
        async findFirst({ where }) {
          return estado.produtos.find((item) => corresponde(item, where)) || null;
        },
      },
      produtoEstoque: {
        async findFirst({ where }) {
          return estado.estoques.find((item) => corresponde(item, where)) || null;
        },
        async create({ data }) {
          const item = { id: `estoque-${++estado.sequencia}`, deletedAt: null, ...data };
          estado.estoques.push(item);
          return item;
        },
        async update({ where, data }) {
          const item = estado.estoques.find((registro) => corresponde(registro, where));
          if (!item) throw new Error("Estoque fake nao encontrado");
          Object.assign(item, data);
          return item;
        },
      },
      produtoLote: {
        async findFirst({ where }) {
          return estado.lotes.find((item) => corresponde(item, where)) || null;
        },
        async findMany({ where, orderBy, select }) {
          const itens = estado.lotes.filter((item) => corresponde(item, where));
          if (orderBy) {
            itens.sort((a, b) => {
              const validadeA = a.dataValidade?.getTime() ?? Number.POSITIVE_INFINITY;
              const validadeB = b.dataValidade?.getTime() ?? Number.POSITIVE_INFINITY;
              return validadeA - validadeB || a.recebidoEm - b.recebidoEm || a.id.localeCompare(b.id);
            });
          }
          return select
            ? itens.map((item) => Object.fromEntries(Object.keys(select).map((chave) => [chave, item[chave]])))
            : itens;
        },
        async create({ data }) {
          const numero = ++estado.sequencia;
          const item = { id: `lote-${String(numero).padStart(4, "0")}`, createdAt: new Date(1_700_000_000_000 + numero), ...data };
          estado.lotes.push(item);
          return item;
        },
        async update({ where, data }) {
          const item = estado.lotes.find((registro) => corresponde(registro, where));
          if (!item) throw new Error("Lote fake nao encontrado");
          Object.assign(item, data);
          return item;
        },
      },
      movimentacaoEstoque: {
        async findFirst({ where, orderBy, include }) {
          const itens = estado.movimentacoes.filter((item) => corresponde(item, where));
          if (orderBy) itens.sort((a, b) => b.createdAt - a.createdAt || b.id.localeCompare(a.id));
          const item = itens[0] || null;
          if (!item || !include?.construtorIaMovimentacaoEstoqueLoteMovimentacaoEstoqueId) return item;
          const detalhes = estado.detalhesLote
            .filter((detalhe) => detalhe.movimentacaoEstoqueId === item.id && detalhe.areaSistema === where.areaSistema)
            .sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id));
          return { ...item, construtorIaMovimentacaoEstoqueLoteMovimentacaoEstoqueId: detalhes };
        },
        async create({ data }) {
          if (estado.falharMovimentacao) throw new Error("falha controlada");
          const numero = ++estado.sequencia;
          const item = { id: `mov-${String(numero).padStart(4, "0")}`, createdAt: new Date(1_700_000_000_000 + numero), ...data };
          estado.movimentacoes.push(item);
          return item;
        },
        async update({ where, data }) {
          const item = estado.movimentacoes.find((registro) => corresponde(registro, where));
          if (!item) throw new Error("Movimentacao fake nao encontrada");
          Object.assign(item, data);
          return item;
        },
      },
      movimentacaoEstoqueLote: {
        async findMany({ where, orderBy }) {
          const itens = estado.detalhesLote.filter((item) => corresponde(item, where));
          if (orderBy) itens.sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id));
          return itens;
        },
        async create({ data }) {
          const numero = ++estado.sequencia;
          const item = { id: `det-${String(numero).padStart(4, "0")}`, createdAt: new Date(1_700_000_000_000 + numero), ...data };
          estado.detalhesLote.push(item);
          return item;
        },
        async createMany({ data }) {
          if (estado.falharDetalhesLote) throw new Error("falha controlada nos detalhes");
          for (const dados of data) {
            const numero = ++estado.sequencia;
            estado.detalhesLote.push({ id: `det-${String(numero).padStart(4, "0")}`, createdAt: new Date(1_700_000_000_000 + numero), ...dados });
          }
          return { count: data.length };
        },
      },
    };
    return tx;
  }

  return {
    estado,
    async transacao(handler) {
      const tx = criarTx();
      try {
        return await handler(tx);
      } catch (error) {
        if (tx._snapshot) restaurar(tx._snapshot);
        throw error;
      } finally {
        tx._liberar();
      }
    },
  };
}

function contexto(prisma, entrada, areaSistema = "ODONTOLOGIA") {
  return { prisma, entrada, areaSistema, usuario };
}

test("entrada cria saldo por area e calcula custo medio ponderado com Decimal", async () => {
  const banco = criarBancoFake();
  await banco.transacao((tx) => registrarEntradaEstoque(contexto(tx, {
    produtoId: "produto-1", quantidade: "10.000", custoUnitario: "5.0000",
  })));
  await banco.transacao((tx) => registrarEntradaEstoque(contexto(tx, {
    produtoId: "produto-1", quantidade: "5.000", custoUnitario: "8.0000",
  })));

  const estoque = banco.estado.estoques[0];
  assert.equal(estoque.saldoAtual.toFixed(3), "15.000");
  assert.equal(estoque.custoMedio.toFixed(4), "6.0000");
  assert.equal(estoque.estoqueMinimo.toFixed(3), "2.000");
  assert.equal(banco.estado.movimentacoes[1].custoTotal.toFixed(2), "40.00");
  assert.equal(banco.estado.movimentacoes[1].responsavel, "Responsavel Teste (usuario-1)");
});

test("saida preserva custo medio e impede saldo negativo", async () => {
  const banco = criarBancoFake();
  await banco.transacao((tx) => registrarEntradaEstoque(contexto(tx, {
    produtoId: "produto-1", quantidade: "4.000", custoUnitario: "7.5000",
  })));
  await banco.transacao((tx) => registrarSaidaEstoque(contexto(tx, {
    produtoId: "produto-1", quantidade: "1.250",
  })));

  assert.equal(banco.estado.estoques[0].saldoAtual.toFixed(3), "2.750");
  const totalMovimentacoes = banco.estado.movimentacoes.length;
  assert.equal(banco.estado.estoques[0].custoMedio.toFixed(4), "7.5000");
  await assert.rejects(
    banco.transacao((tx) => registrarSaidaEstoque(contexto(tx, { produtoId: "produto-1", quantidade: "3.000" }))),
    (erro) => erro.codigo === "estoque_insuficiente",
  );
  assert.equal(banco.estado.estoques[0].saldoAtual.toFixed(3), "2.750");
  assert.equal(banco.estado.movimentacoes.length, totalMovimentacoes);
});

test("ajuste positivo mais recente pode ser estornado de 7 para 6", async () => {
  const banco = criarBancoFake();
  await banco.transacao((tx) => registrarEntradaEstoque(contexto(tx, {
    produtoId: "produto-1", quantidade: "6.000", custoUnitario: "8.0000",
  })));
  const ajuste = await banco.transacao((tx) => ajustarInventarioEstoque(contexto(tx, {
    produtoId: "produto-1", quantidadeFisica: "7.000", observacao: "Contagem E2E",
  })));

  const estorno = await banco.transacao((tx) => estornarMovimentacaoEstoque(contexto(tx, {
    movimentacaoId: ajuste.movimentacao.id, observacao: "Estorno E2E",
  })));

  assert.equal(ajuste.movimentacao.tipoMovimentacao, "AJUSTE_POSITIVO");
  assert.ok(ajuste.movimentacao.estornadaEm instanceof Date);
  assert.equal(estorno.movimentacao.tipoMovimentacao, "ESTORNO");
  assert.equal(estorno.movimentacao.movimentacaoOrigemId, ajuste.movimentacao.id);
  assert.equal(estorno.movimentacao.saldoAnterior.toFixed(3), "7.000");
  assert.equal(estorno.movimentacao.saldoPosterior.toFixed(3), "6.000");
  assert.equal(banco.estado.estoques[0].saldoAtual.toFixed(3), "6.000");
});

test("inventario exige divergencia e observacao, sem alterar custo medio", async () => {
  const banco = criarBancoFake();
  await banco.transacao((tx) => registrarEntradaEstoque(contexto(tx, {
    produtoId: "produto-1", quantidade: "3.000", custoUnitario: "9.0000",
  })));
  await banco.transacao((tx) => ajustarInventarioEstoque(contexto(tx, {
    produtoId: "produto-1", quantidadeFisica: "5.500", observacao: "Contagem fisica",
  })));

  const movimento = banco.estado.movimentacoes.at(-1);
  assert.equal(movimento.tipoMovimentacao, "AJUSTE_POSITIVO");
  assert.equal(movimento.origem, "INVENTARIO");
  assert.equal(banco.estado.estoques[0].saldoAtual.toFixed(3), "5.500");
  assert.equal(banco.estado.estoques[0].custoMedio.toFixed(4), "9.0000");
  await banco.transacao((tx) => ajustarInventarioEstoque(contexto(tx, {
    produtoId: "produto-1", quantidadeFisica: "1.250", observacao: "Recontagem fisica",
  })));
  assert.equal(banco.estado.movimentacoes.at(-1).tipoMovimentacao, "AJUSTE_NEGATIVO");
  assert.equal(banco.estado.movimentacoes.at(-1).quantidade.toFixed(3), "4.250");
  await assert.rejects(
    banco.transacao((tx) => ajustarInventarioEstoque(contexto(tx, {
      produtoId: "produto-1", quantidadeFisica: "1.250", observacao: "Nova contagem",
    }))),
    (erro) => erro.codigo === "estoque_sem_divergencia",
  );
});

test("estorno e idempotente, restrito a area e a ultima movimentacao", async () => {
  const banco = criarBancoFake();
  const primeira = await banco.transacao((tx) => registrarEntradaEstoque(contexto(tx, {
    produtoId: "produto-1", quantidade: "2.000", custoUnitario: "4.0000",
  })));
  const segunda = await banco.transacao((tx) => registrarEntradaEstoque(contexto(tx, {
    produtoId: "produto-1", quantidade: "3.000", custoUnitario: "10.0000",
  })));

  await assert.rejects(
    banco.transacao((tx) => estornarMovimentacaoEstoque(contexto(tx, {
      movimentacaoId: primeira.movimentacao.id, observacao: "Tentativa fora de ordem",
    }))),
    (erro) => erro.codigo === "estorno_apenas_ultima_movimentacao",
  );
  await assert.rejects(
    banco.transacao((tx) => estornarMovimentacaoEstoque(contexto(tx, {
      movimentacaoId: segunda.movimentacao.id, observacao: "Area errada",
    }, "HARMONIZACAO"))),
    (erro) => erro.codigo === "movimentacao_nao_encontrada",
  );

  const estorno = await banco.transacao((tx) => estornarMovimentacaoEstoque(contexto(tx, {
    movimentacaoId: segunda.movimentacao.id, observacao: "Entrada duplicada",
  })));
  assert.equal(estorno.movimentacao.tipoMovimentacao, "ESTORNO");
  assert.equal(estorno.movimentacao.movimentacaoOrigemId, segunda.movimentacao.id);
  assert.equal(banco.estado.estoques[0].saldoAtual.toFixed(3), "2.000");
  assert.equal(banco.estado.estoques[0].custoMedio.toFixed(4), "4.0000");
  await assert.rejects(
    banco.transacao((tx) => estornarMovimentacaoEstoque(contexto(tx, {
      movimentacaoId: segunda.movimentacao.id, observacao: "Repeticao",
    }))),
    (erro) => erro.codigo === "movimentacao_ja_estornada",
  );
  await assert.rejects(
    banco.transacao((tx) => estornarMovimentacaoEstoque(contexto(tx, {
      movimentacaoId: estorno.movimentacao.id, observacao: "Estorno de estorno",
    }))),
    (erro) => erro.codigo === "estorno_de_estorno_bloqueado",
  );
});

test("area e responsavel do body sao ignorados em favor do contexto autenticado", async () => {
  const banco = criarBancoFake();
  await banco.transacao((tx) => registrarEntradaEstoque(contexto(tx, {
    produtoId: "produto-1",
    quantidade: "1.000",
    custoUnitario: "2.0000",
    areaSistema: "HARMONIZACAO",
    responsavel: "Pessoa forjada",
  }, "ODONTOLOGIA")));
  assert.equal(banco.estado.estoques[0].areaSistema, "ODONTOLOGIA");
  assert.equal(banco.estado.movimentacoes[0].areaSistema, "ODONTOLOGIA");
  assert.equal(banco.estado.movimentacoes[0].responsavel, "Responsavel Teste (usuario-1)");
});

test("estorno que produziria saldo negativo e bloqueado", async () => {
  const banco = criarBancoFake();
  const entrada = await banco.transacao((tx) => registrarEntradaEstoque(contexto(tx, {
    produtoId: "produto-1", quantidade: "2.000", custoUnitario: "3.0000",
  })));
  banco.estado.estoques[0].saldoAtual = D("1.000");
  await assert.rejects(
    banco.transacao((tx) => estornarMovimentacaoEstoque(contexto(tx, {
      movimentacaoId: entrada.movimentacao.id, observacao: "Cenario inconsistente controlado",
    }))),
    (erro) => erro.codigo === "estoque_insuficiente_para_estorno",
  );
  assert.equal(banco.estado.estoques[0].saldoAtual.toFixed(3), "1.000");
  assert.equal(entrada.movimentacao.estornadaEm, null);
});

test("duas entradas concorrentes no mesmo produto e area nao perdem atualizacao", async () => {
  const banco = criarBancoFake();
  await Promise.all([
    banco.transacao((tx) => registrarEntradaEstoque(contexto(tx, {
      produtoId: "produto-1", quantidade: "1.000", custoUnitario: "2.0000",
    }))),
    banco.transacao((tx) => registrarEntradaEstoque(contexto(tx, {
      produtoId: "produto-1", quantidade: "2.000", custoUnitario: "5.0000",
    }))),
  ]);
  assert.equal(banco.estado.estoques.length, 1);
  assert.equal(banco.estado.estoques[0].saldoAtual.toFixed(3), "3.000");
  assert.equal(banco.estado.estoques[0].custoMedio.toFixed(4), "4.0000");
});

test("falha apos atualizar saldo e revertida pela transacao da action", async () => {
  const banco = criarBancoFake();
  banco.estado.falharMovimentacao = true;
  await assert.rejects(
    banco.transacao((tx) => registrarEntradaEstoque(contexto(tx, {
      produtoId: "produto-1", quantidade: "1.000", custoUnitario: "3.0000",
    }))),
    /falha controlada/,
  );
  assert.equal(banco.estado.estoques.length, 0);
  assert.equal(banco.estado.movimentacoes.length, 0);
});

test("validacoes rejeitam produto inativo, quantidade e custo invalidos", async () => {
  const banco = criarBancoFake();
  await assert.rejects(
    banco.transacao((tx) => registrarEntradaEstoque(contexto(tx, {
      produtoId: "produto-inativo", quantidade: "1.000", custoUnitario: "1.0000",
    }))),
    (erro) => erro.codigo === "produto_ativo_nao_encontrado",
  );
  await assert.rejects(
    banco.transacao((tx) => registrarEntradaEstoque(contexto(tx, {
      produtoId: "produto-1", quantidade: "0", custoUnitario: "1.0000",
    }))),
    (erro) => erro.codigo === "quantidade_invalida",
  );
  await assert.rejects(
    banco.transacao((tx) => registrarEntradaEstoque(contexto(tx, {
      produtoId: "produto-1", quantidade: "-0.001", custoUnitario: "1.0000",
    }))),
    (erro) => erro.codigo === "quantidade_invalida",
  );
  await assert.rejects(
    banco.transacao((tx) => registrarEntradaEstoque(contexto(tx, {
      produtoId: "produto-1", quantidade: "1.000", custoUnitario: "-1.0000",
    }))),
    (erro) => erro.codigo === "valor_negativo_invalido",
  );
});

test("entrada controlada cria lote, incrementa, pondera custo e reativa lote", async () => {
  const banco = criarBancoFake();
  await assert.rejects(
    banco.transacao((tx) => registrarEntradaEstoque(contexto(tx, {
      produtoId: "produto-lote", quantidade: "1.000", custoUnitario: "10.0000",
    }))),
    (erro) => erro.codigo === "campo_obrigatorio",
  );
  await assert.rejects(
    banco.transacao((tx) => registrarEntradaEstoque(contexto(tx, {
      produtoId: "produto-validade", numeroLote: "VAL-1", quantidade: "1.000", custoUnitario: "10.0000",
    }))),
    (erro) => erro.codigo === "data_validade_obrigatoria",
  );

  await banco.transacao((tx) => registrarEntradaEstoque(contexto(tx, {
    produtoId: "produto-lote", numeroLote: "L-1", quantidade: "2.000", custoUnitario: "10.0000",
  })));
  banco.estado.lotes[0].ativo = false;
  await banco.transacao((tx) => registrarEntradaEstoque(contexto(tx, {
    produtoId: "produto-lote", numeroLote: "L-1", quantidade: "3.000", custoUnitario: "20.0000",
  })));

  assert.equal(banco.estado.lotes.length, 1);
  assert.equal(banco.estado.lotes[0].saldoAtual.toFixed(3), "5.000");
  assert.equal(banco.estado.lotes[0].custoUnitario.toFixed(4), "16.0000");
  assert.equal(banco.estado.lotes[0].ativo, true);
  assert.equal(banco.estado.estoques[0].custoMedio.toFixed(4), "16.0000");
  assert.equal(banco.estado.detalhesLote.length, 2);
  assert.equal(banco.estado.detalhesLote[1].saldoLoteAnterior.toFixed(3), "2.000");
  assert.equal(banco.estado.detalhesLote[1].saldoLotePosterior.toFixed(3), "5.000");
});

test("saida explicita consome somente o lote informado e respeita area", async () => {
  const banco = criarBancoFake();
  await banco.transacao((tx) => registrarEntradaEstoque(contexto(tx, {
    produtoId: "produto-lote", numeroLote: "OD-A", quantidade: "2.000", custoUnitario: "7.0000",
  })));
  await banco.transacao((tx) => registrarEntradaEstoque(contexto(tx, {
    produtoId: "produto-lote", numeroLote: "HA-A", quantidade: "8.000", custoUnitario: "30.0000",
  }, "HARMONIZACAO")));
  const saida = await banco.transacao((tx) => registrarSaidaEstoque(contexto(tx, {
    produtoId: "produto-lote", numeroLote: "OD-A", quantidade: "1.500",
  })));

  assert.equal(saida.detalhesLote.length, 1);
  assert.equal(saida.detalhesLote[0].quantidade.toFixed(3), "1.500");
  assert.equal(banco.estado.lotes.find((item) => item.numeroLote === "OD-A").saldoAtual.toFixed(3), "0.500");
  assert.equal(banco.estado.lotes.find((item) => item.numeroLote === "HA-A").saldoAtual.toFixed(3), "8.000");
  await assert.rejects(
    banco.transacao((tx) => registrarSaidaEstoque(contexto(tx, {
      produtoId: "produto-lote", numeroLote: "HA-A", quantidade: "1.000",
    }))),
    (erro) => erro.codigo === "lote_nao_encontrado",
  );
});

test("FEFO multilote deixa validade nula por ultimo e calcula custos efetivos", async () => {
  const banco = criarBancoFake();
  const entradas = [
    { numeroLote: "A", quantidade: "3.000", custoUnitario: "10.0000", dataValidade: "2027-02-01" },
    { numeroLote: "SEM-VALIDADE", quantidade: "5.000", custoUnitario: "20.0000" },
    { numeroLote: "C", quantidade: "2.000", custoUnitario: "5.0000", dataValidade: "2027-01-01" },
  ];
  for (const entrada of entradas) {
    await banco.transacao((tx) => registrarEntradaEstoque(contexto(tx, { produtoId: "produto-lote", ...entrada })));
  }

  const saida = await banco.transacao((tx) => registrarSaidaEstoque(contexto(tx, {
    produtoId: "produto-lote", quantidade: "4.000",
  })));
  assert.equal(saida.detalhesLote.length, 2);
  const lotesDetalhe = saida.detalhesLote.map((detalhe) => banco.estado.lotes.find((lote) => lote.id === detalhe.produtoLoteId).numeroLote);
  assert.deepEqual(lotesDetalhe, ["C", "A"]);
  assert.deepEqual(saida.detalhesLote.map((item) => item.quantidade.toFixed(3)), ["2.000", "2.000"]);
  assert.equal(saida.movimentacao.custoTotal.toFixed(2), "30.00");
  assert.equal(saida.movimentacao.custoUnitario.toFixed(4), "7.5000");
  assert.equal(saida.estoque.saldoAtual.toFixed(3), "6.000");
  assert.equal(saida.estoque.custoMedio.toFixed(4), "18.3333");
  assert.equal(banco.estado.lotes.find((item) => item.numeroLote === "SEM-VALIDADE").saldoAtual.toFixed(3), "5.000");
});

test("FEFO de um lote ignora lote com validade anterior de outra area", async () => {
  const banco = criarBancoFake();
  await banco.transacao((tx) => registrarEntradaEstoque(contexto(tx, {
    produtoId: "produto-lote", numeroLote: "OD", quantidade: "2.000", custoUnitario: "8.0000", dataValidade: "2027-02-01",
  })));
  await banco.transacao((tx) => registrarEntradaEstoque(contexto(tx, {
    produtoId: "produto-lote", numeroLote: "HA", quantidade: "2.000", custoUnitario: "3.0000", dataValidade: "2027-01-01",
  }, "HARMONIZACAO")));
  const saida = await banco.transacao((tx) => registrarSaidaEstoque(contexto(tx, {
    produtoId: "produto-lote", quantidade: "1.000",
  })));
  const loteConsumido = banco.estado.lotes.find((item) => item.id === saida.detalhesLote[0].produtoLoteId);
  assert.equal(loteConsumido.numeroLote, "OD");
  assert.equal(loteConsumido.areaSistema, "ODONTOLOGIA");
  assert.equal(banco.estado.lotes.find((item) => item.numeroLote === "HA").saldoAtual.toFixed(3), "2.000");
});

test("FEFO desempata por recebidoEm e id e bloqueia saldo total insuficiente", async () => {
  const banco = criarBancoFake();
  for (const numeroLote of ["B", "A"] ) {
    await banco.transacao((tx) => registrarEntradaEstoque(contexto(tx, {
      produtoId: "produto-lote", numeroLote, quantidade: "1.000", custoUnitario: "4.0000", dataValidade: "2027-01-01",
    })));
  }
  for (const lote of banco.estado.lotes) lote.recebidoEm = new Date("2026-01-01T00:00:00Z");
  banco.estado.lotes.find((item) => item.numeroLote === "A").id = "lote-a";
  banco.estado.lotes.find((item) => item.numeroLote === "B").id = "lote-b";
  const saida = await banco.transacao((tx) => registrarSaidaEstoque(contexto(tx, {
    produtoId: "produto-lote", quantidade: "1.000",
  })));
  assert.equal(saida.detalhesLote[0].produtoLoteId, "lote-a");
  const movimentosAntes = banco.estado.movimentacoes.length;
  await assert.rejects(
    banco.transacao((tx) => registrarSaidaEstoque(contexto(tx, {
      produtoId: "produto-lote", quantidade: "2.000",
    }))),
    (erro) => erro.codigo === "estoque_lote_insuficiente",
  );
  assert.equal(banco.estado.movimentacoes.length, movimentosAntes);
});

test("estorno de saida restaura lotes exatos e cria detalhes inversos", async () => {
  const banco = criarBancoFake();
  for (const entrada of [
    { numeroLote: "A", quantidade: "2.000", custoUnitario: "5.0000", dataValidade: "2027-01-01" },
    { numeroLote: "B", quantidade: "5.000", custoUnitario: "9.0000", dataValidade: "2027-02-01" },
  ]) {
    await banco.transacao((tx) => registrarEntradaEstoque(contexto(tx, { produtoId: "produto-lote", ...entrada })));
  }
  const saida = await banco.transacao((tx) => registrarSaidaEstoque(contexto(tx, {
    produtoId: "produto-lote", quantidade: "4.000",
  })));
  const estorno = await banco.transacao((tx) => estornarMovimentacaoEstoque(contexto(tx, {
    movimentacaoId: saida.movimentacao.id, observacao: "Restaurar lotes exatos",
  })));

  assert.deepEqual(estorno.detalhesLote.map((item) => item.produtoLoteId), saida.detalhesLote.map((item) => item.produtoLoteId));
  assert.deepEqual(estorno.detalhesLote.map((item) => item.quantidade.toFixed(3)), ["2.000", "2.000"]);
  assert.equal(banco.estado.lotes.find((item) => item.numeroLote === "A").saldoAtual.toFixed(3), "2.000");
  assert.equal(banco.estado.lotes.find((item) => item.numeroLote === "B").saldoAtual.toFixed(3), "5.000");
  assert.equal(estorno.estoque.saldoAtual.toFixed(3), "7.000");
  await assert.rejects(
    banco.transacao((tx) => estornarMovimentacaoEstoque(contexto(tx, {
      movimentacaoId: saida.movimentacao.id, observacao: "Segundo estorno",
    }))),
    (erro) => erro.codigo === "movimentacao_ja_estornada",
  );
});

test("estorno de entrada por lote bloqueia saldo negativo", async () => {
  const banco = criarBancoFake();
  const entrada = await banco.transacao((tx) => registrarEntradaEstoque(contexto(tx, {
    produtoId: "produto-lote", numeroLote: "A", quantidade: "2.000", custoUnitario: "5.0000",
  })));
  banco.estado.lotes[0].saldoAtual = D("1.000");
  banco.estado.estoques[0].saldoAtual = D("2.000");
  await assert.rejects(
    banco.transacao((tx) => estornarMovimentacaoEstoque(contexto(tx, {
      movimentacaoId: entrada.movimentacao.id, observacao: "Saldo do lote insuficiente",
    }))),
    (erro) => erro.codigo === "estoque_lote_insuficiente_para_estorno",
  );
  assert.equal(entrada.movimentacao.estornadaEm, null);
  assert.equal(banco.estado.lotes[0].saldoAtual.toFixed(3), "1.000");
});

test("falha ao criar detalhes inversos reverte integralmente o estorno multilote", async () => {
  const banco = criarBancoFake();
  for (const entrada of [
    { numeroLote: "A", quantidade: "2.000", custoUnitario: "5.0000", dataValidade: "2027-01-01" },
    { numeroLote: "B", quantidade: "5.000", custoUnitario: "9.0000", dataValidade: "2027-02-01" },
  ]) {
    await banco.transacao((tx) => registrarEntradaEstoque(contexto(tx, { produtoId: "produto-lote", ...entrada })));
  }
  const saida = await banco.transacao((tx) => registrarSaidaEstoque(contexto(tx, {
    produtoId: "produto-lote", quantidade: "4.000",
  })));
  banco.estado.falharDetalhesLote = true;
  const movimentosAntes = banco.estado.movimentacoes.length;
  const detalhesAntes = banco.estado.detalhesLote.length;
  await assert.rejects(
    banco.transacao((tx) => estornarMovimentacaoEstoque(contexto(tx, {
      movimentacaoId: saida.movimentacao.id, observacao: "Falha atomica controlada",
    }))),
    /falha controlada nos detalhes/,
  );
  assert.equal(banco.estado.estoques[0].saldoAtual.toFixed(3), "3.000");
  assert.deepEqual(banco.estado.lotes.map((item) => item.saldoAtual.toFixed(3)), ["0.000", "3.000"]);
  assert.equal(banco.estado.movimentacoes.find((item) => item.id === saida.movimentacao.id).estornadaEm, null);
  assert.equal(banco.estado.movimentacoes.length, movimentosAntes);
  assert.equal(banco.estado.detalhesLote.length, detalhesAntes);
});

test("duas saidas concorrentes nao consomem o mesmo saldo de lote", async () => {
  const banco = criarBancoFake();
  await banco.transacao((tx) => registrarEntradaEstoque(contexto(tx, {
    produtoId: "produto-lote", numeroLote: "A", quantidade: "5.000", custoUnitario: "5.0000",
  })));
  const resultados = await Promise.allSettled([
    banco.transacao((tx) => registrarSaidaEstoque(contexto(tx, { produtoId: "produto-lote", quantidade: "3.000" }))),
    banco.transacao((tx) => registrarSaidaEstoque(contexto(tx, { produtoId: "produto-lote", quantidade: "3.000" }))),
  ]);
  assert.equal(resultados.filter((item) => item.status === "fulfilled").length, 1);
  assert.equal(resultados.filter((item) => item.status === "rejected" && item.reason.codigo === "estoque_lote_insuficiente").length, 1);
  assert.equal(banco.estado.estoques[0].saldoAtual.toFixed(3), "2.000");
  assert.equal(banco.estado.lotes[0].saldoAtual.toFixed(3), "2.000");
});

test("consumo de procedimento reutiliza FEFO e registra tipo e origem de dominio", async () => {
  const banco = criarBancoFake();
  for (const entrada of [
    { numeroLote: "A", quantidade: "2.000", custoUnitario: "5.0000", dataValidade: "2027-01-01" },
    { numeroLote: "B", quantidade: "5.000", custoUnitario: "9.0000", dataValidade: "2027-02-01" },
  ]) await banco.transacao((tx) => registrarEntradaEstoque(contexto(tx, { produtoId: "produto-lote", ...entrada })));

  const consumo = await banco.transacao((tx) => registrarConsumoProdutoEstoque(contexto(tx, {
    produtoId: "produto-lote", quantidade: "4.000", observacao: "Procedimento teste",
  })));
  assert.equal(consumo.movimentacao.tipoMovimentacao, "CONSUMO");
  assert.equal(consumo.movimentacao.origem, "PROCEDIMENTO");
  assert.deepEqual(consumo.detalhesLote.map((item) => item.quantidade.toFixed(3)), ["2.000", "2.000"]);

  await banco.transacao((tx) => registrarEntradaEstoque(contexto(tx, {
    produtoId: "produto-lote", numeroLote: "C", quantidade: "1.000", custoUnitario: "8.0000",
  })));
  const estorno = await banco.transacao((tx) => estornarConsumoProcedimentoEstoque(contexto(tx, {
    movimentacaoId: consumo.movimentacao.id, observacao: "Cancelamento clinico posterior",
  })));
  assert.equal(estorno.movimentacao.tipoMovimentacao, "ESTORNO");
  assert.equal(banco.estado.lotes.find((item) => item.numeroLote === "A").saldoAtual.toFixed(3), "2.000");
  assert.equal(banco.estado.lotes.find((item) => item.numeroLote === "B").saldoAtual.toFixed(3), "5.000");
});
