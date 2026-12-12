// Correções do lançamento manual na clínica Demo (2026-12-12):
// 1. categorias de procedimento recusadas pelo backend;
// 2. estoque inicial do produto sem saldo operacional/movimentação,
//    duplicidade de categoria/unidade e acentuação da mensagem de saldo;
// 5. busca de paciente por nome completo no Laboratório de Prótese;
// 6. datas da Ortodontia gravando um dia a menos (fuso).
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import { Prisma } from "@prisma/client";

import { prepararDados } from "../src/modules/construtor-ia/runtime/crud-generico.js";
import { registrarSaidaEstoque } from "../src/modules/estoque/handlers-movimentacao-estoque.js";
import { converterDataCalendario } from "../src/services/ortodontia.service.js";
import { CATEGORIAS_PROCEDIMENTO } from "../src/services/procedimentos.service.js";
import { criarProduto } from "../src/services/produtos.service.js";
import {
  encontrarNomeDuplicado,
  filtroNomePorTermos,
  normalizarTextoComparacao,
} from "../src/utils/normalizacao-texto.js";

const D = (valor) => new Prisma.Decimal(valor);

// ---------------------------------------------------------------- item 1
test("categorias de procedimento cobrem harmonização e odontologia do frontend", () => {
  const exibidasNoFrontend = [
    // categoriasHarmonizacao
    "Harmonização facial",
    "Toxina botulínica",
    "Preenchimento",
    "Bioestimulador",
    "Fios de PDO",
    "Microagulhamento",
    "Peeling",
    "Clareamento",
    "Outro",
    // categoriasOdontologia
    "Avaliação",
    "Limpeza e prevenção",
    "Dentística",
    "Endodontia",
    "Cirurgia",
    "Periodontia",
    "Prótese dentária",
    "Implantodontia",
    "Ortodontia",
    "Odontopediatria",
    "Radiologia odontológica",
    "Urgência odontológica",
  ];

  for (const categoria of exibidasNoFrontend) {
    assert.ok(
      CATEGORIAS_PROCEDIMENTO.includes(categoria),
      `categoria ausente no backend: ${categoria}`,
    );
  }
  assert.equal(new Set(CATEGORIAS_PROCEDIMENTO).size, CATEGORIAS_PROCEDIMENTO.length);
});

test("validação de seleção aceita Implantodontia/Prótese dentária/Ortodontia", () => {
  const campos = [
    {
      nome: "categoria",
      rotulo: "Categoria",
      tipo: "selecao",
      obrigatorio: true,
      opcoes: CATEGORIAS_PROCEDIMENTO,
    },
  ];

  for (const categoria of ["Implantodontia", "Prótese dentária", "Ortodontia", "Periodontia"]) {
    assert.deepEqual(
      prepararDados(campos, { categoria }, { criacao: true }),
      { categoria },
    );
  }
  assert.throws(
    () => prepararDados(campos, { categoria: "Categoria inventada" }, { criacao: true }),
    /não é válida/,
  );
});

// ---------------------------------------------------------------- item 2
function criarClienteFake({ categoria = {}, produto = {} } = {}) {
  const estado = {
    produtos: [],
    estoques: [],
    movimentacoes: [],
    lotes: [],
    detalhesLote: [],
    sequencia: 0,
  };
  const categoriaCadastro = {
    id: "cat-1",
    nome: "Materiais",
    codigo: null,
    grupo: "Odontologia",
    controlaLote: false,
    controlaValidade: false,
    permiteEstoqueNegativo: false,
    ativo: true,
    ...categoria,
  };
  const unidadeCadastro = {
    id: "un-1",
    nome: "Unidade",
    sigla: "UN",
    tipo: "Quantidade",
    permiteFracionamento: false,
    casasDecimais: 0,
    ativo: true,
  };

  const tx = {
    async $executeRaw() {
      return 1;
    },
    produto: {
      async create({ data }) {
        const criado = {
          id: `produto-${++estado.sequencia}`,
          ...data,
          categoriaCadastro,
          marcaCadastro: null,
          fornecedorCadastro: null,
          unidadeCadastro,
          ...produto,
        };
        estado.produtos.push(criado);
        return criado;
      },
      async findFirst({ where }) {
        const achado = estado.produtos.find((item) => item.id === where.id);
        if (!achado || achado.ativo !== true) return null;
        return {
          id: achado.id,
          nome: achado.nome,
          estoqueMinimo: D(achado.estoqueMinimo),
          custoUnitario: D(achado.custoUnitario),
          controlaValidade: achado.controlaValidade,
          categoriaCadastro: {
            controlaLote: categoriaCadastro.controlaLote,
            controlaValidade: categoriaCadastro.controlaValidade,
          },
        };
      },
    },
    produtoEstoque: {
      async findFirst({ where }) {
        return (
          estado.estoques.find(
            (item) =>
              item.produtoId === where.produtoId &&
              item.areaSistema === where.areaSistema &&
              !item.deletedAt,
          ) || null
        );
      },
      async create({ data }) {
        const criado = { id: `estoque-${++estado.sequencia}`, deletedAt: null, ...data };
        estado.estoques.push(criado);
        return criado;
      },
      async update({ where, data }) {
        const estoque = estado.estoques.find((item) => item.id === where.id);
        Object.assign(estoque, data);
        return estoque;
      },
    },
    movimentacaoEstoque: {
      async create({ data }) {
        const criada = { id: `mov-${++estado.sequencia}`, ...data };
        estado.movimentacoes.push(criada);
        return criada;
      },
    },
    produtoLote: {
      async findFirst({ where }) {
        return (
          estado.lotes.find(
            (item) =>
              item.produtoId === where.produtoId &&
              item.areaSistema === where.areaSistema &&
              item.numeroLote === where.numeroLote,
          ) || null
        );
      },
      async findMany({ where }) {
        return estado.lotes.filter(
          (item) =>
            item.produtoId === where.produtoId &&
            item.areaSistema === where.areaSistema &&
            D(item.saldoAtual).greaterThan(0),
        );
      },
      async create({ data }) {
        const criado = { id: `lote-${++estado.sequencia}`, ...data };
        estado.lotes.push(criado);
        return criado;
      },
      async update({ where, data }) {
        const lote = estado.lotes.find((item) => item.id === where.id);
        Object.assign(lote, data);
        return lote;
      },
    },
    movimentacaoEstoqueLote: {
      async create({ data }) {
        const criado = { id: `detalhe-${++estado.sequencia}`, ...data };
        estado.detalhesLote.push(criado);
        return criado;
      },
    },
  };

  const cliente = {
    categoriaProduto: {
      async findFirst() {
        return categoriaCadastro;
      },
    },
    unidadeMedida: {
      async findFirst() {
        return unidadeCadastro;
      },
    },
    marcaProduto: {
      async findFirst() {
        return null;
      },
    },
    fornecedor: {
      async findUnique() {
        return null;
      },
    },
    produto: tx.produto,
    async $transaction(callback) {
      return callback(tx);
    },
  };

  return { cliente, tx, estado };
}

const entradaProduto = {
  nome: "Resina composta",
  categoriaId: "cat-1",
  unidadeMedidaId: "un-1",
  custoUnitario: "10,00",
  estoqueAtual: 5,
  estoqueMinimo: 1,
};
const contexto = {
  areaSistema: "ODONTOLOGIA",
  usuario: { id: "usuario-1", nome: "Diego" },
};

test("produto criado com estoque gera saldo operacional e movimentação SALDO_INICIAL na área ativa", async () => {
  const { cliente, estado } = criarClienteFake();

  const produto = await criarProduto(entradaProduto, contexto, cliente);

  assert.equal(produto.estoqueAtual, 5);
  assert.equal(estado.estoques.length, 1);
  assert.equal(estado.estoques[0].areaSistema, "ODONTOLOGIA");
  assert.equal(estado.estoques[0].saldoAtual.toString(), "5");
  assert.equal(estado.movimentacoes.length, 1);
  const movimentacao = estado.movimentacoes[0];
  assert.equal(movimentacao.tipoMovimentacao, "SALDO_INICIAL");
  assert.equal(movimentacao.origem, "SALDO_INICIAL");
  assert.equal(movimentacao.areaSistema, "ODONTOLOGIA");
  assert.equal(movimentacao.quantidade.toString(), "5");
  assert.equal(movimentacao.saldoAnterior.toString(), "0");
  assert.equal(movimentacao.saldoPosterior.toString(), "5");
  assert.match(movimentacao.responsavel, /Diego/);
});

test("saída depois do saldo inicial funciona; outra área segue sem saldo, com mensagem acentuada", async () => {
  const { cliente, tx, estado } = criarClienteFake();
  const produto = await criarProduto(entradaProduto, contexto, cliente);

  const saida = await registrarSaidaEstoque({
    prisma: tx,
    areaSistema: "ODONTOLOGIA",
    usuario: contexto.usuario,
    entrada: { produtoId: produto.id, quantidade: 2 },
  });
  assert.equal(saida.estoque.saldoAtual.toString(), "3");
  assert.equal(estado.movimentacoes.length, 2);

  await assert.rejects(
    registrarSaidaEstoque({
      prisma: tx,
      areaSistema: "HARMONIZACAO",
      usuario: contexto.usuario,
      entrada: { produtoId: produto.id, quantidade: 1 },
    }),
    (erro) =>
      erro.codigo === "produto_estoque_nao_encontrado" &&
      erro.message === "Não existe saldo operacional para este produto na área ativa.",
  );
});

test("produto criado com estoque zero não gera movimentação nem saldo", async () => {
  const { cliente, estado } = criarClienteFake();

  await criarProduto({ ...entradaProduto, estoqueAtual: 0 }, contexto, cliente);

  assert.equal(estado.produtos.length, 1);
  assert.equal(estado.estoques.length, 0);
  assert.equal(estado.movimentacoes.length, 0);
});

test("estoque inicial sem contexto de área/usuário é recusado sem criar o produto", async () => {
  const { cliente, estado } = criarClienteFake();

  await assert.rejects(
    criarProduto(entradaProduto, {}, cliente),
    (erro) => erro.codigo === "estoque_inicial_sem_contexto",
  );
  assert.equal(estado.produtos.length, 0);
});

test("estoque inicial em categoria com lote/validade exige lote e validade, e entra no lote", async () => {
  const categoria = { controlaLote: true, controlaValidade: true };

  const semLote = criarClienteFake({ categoria });
  await assert.rejects(
    criarProduto({ ...entradaProduto, controlaValidade: true }, contexto, semLote.cliente),
    (erro) => erro.codigo === "estoque_inicial_sem_lote",
  );
  assert.equal(semLote.estado.produtos.length, 0);

  const semValidade = criarClienteFake({ categoria });
  await assert.rejects(
    criarProduto(
      { ...entradaProduto, controlaValidade: true, lote: "L1" },
      contexto,
      semValidade.cliente,
    ),
    (erro) => erro.codigo === "estoque_inicial_sem_validade",
  );
  assert.equal(semValidade.estado.produtos.length, 0);

  const completo = criarClienteFake({ categoria });
  await criarProduto(
    {
      ...entradaProduto,
      controlaValidade: true,
      lote: "L1",
      dataValidade: "2027-01-31",
    },
    contexto,
    completo.cliente,
  );
  assert.equal(completo.estado.lotes.length, 1);
  assert.equal(completo.estado.lotes[0].numeroLote, "L1");
  assert.equal(completo.estado.lotes[0].saldoAtual.toString(), "5");
  assert.equal(completo.estado.detalhesLote.length, 1);
  assert.equal(completo.estado.movimentacoes[0].numeroLote, "L1");
});

test("produto inativo não nasce com estoque", async () => {
  const { cliente, estado } = criarClienteFake();

  await assert.rejects(
    criarProduto({ ...entradaProduto, ativo: false }, contexto, cliente),
    (erro) => erro.codigo === "estoque_inicial_produto_inativo",
  );
  assert.equal(estado.produtos.length, 0);
});

test("duplicidade de categoria/unidade compara nome normalizado (trim, caixa, acentos)", () => {
  assert.equal(normalizarTextoComparacao("  Résina   Composta "), "resina composta");

  const categorias = [{ id: "1", nome: "Resina composta" }];
  assert.equal(encontrarNomeDuplicado("resina  composta", categorias)?.id, "1");
  assert.equal(encontrarNomeDuplicado(" RÉSINA COMPOSTA ", categorias)?.id, "1");
  assert.equal(encontrarNomeDuplicado("Resina fluida", categorias), null);
  // Edição do próprio registro não é duplicidade.
  assert.equal(
    encontrarNomeDuplicado("resina composta", categorias, { ignorarId: "1" }),
    null,
  );

  const unidades = [{ id: "1", nome: "Unidade", sigla: "UN" }];
  assert.equal(
    encontrarNomeDuplicado("un", unidades, { campo: "sigla" })?.id,
    "1",
  );
});

test("services de categoria/unidade checam duplicidade antes de gravar", async () => {
  const [categorias, unidades] = await Promise.all([
    readFile(new URL("../src/services/categorias-produtos.service.js", import.meta.url), "utf8"),
    readFile(new URL("../src/services/unidades-medida.service.js", import.meta.url), "utf8"),
  ]);

  assert.match(categorias, /garantirNomeCategoriaDisponivel/);
  assert.match(categorias, /categoria_produto_duplicada/);
  assert.match(unidades, /garantirUnidadeDisponivel/);
  assert.match(unidades, /unidade_medida_duplicada/);
  assert.match(unidades, /unidade_medida_sigla_duplicada/);
});

// ---------------------------------------------------------------- item 5
function nomeCasaFiltro(nome, filtro) {
  const condicoes = filtro.AND || [filtro];
  return condicoes.every((condicao) =>
    nome.toLowerCase().includes(condicao.nome.contains.toLowerCase()),
  );
}

test("busca por nome completo casa todos os termos, em qualquer ordem/espaçamento", () => {
  const filtro = filtroNomePorTermos("Mariana Costa Lima");
  assert.equal(nomeCasaFiltro("Mariana Costa Lima", filtro), true);
  assert.equal(nomeCasaFiltro("Mariana  Costa   Lima", filtro), true);
  assert.equal(nomeCasaFiltro("Lima, Mariana Costa", filtro), true);
  assert.equal(nomeCasaFiltro("Mariana Souza", filtro), false);

  assert.equal(nomeCasaFiltro("Mariana Costa Lima", filtroNomePorTermos("  Mariana   Lima ")), true);
  // Termo único mantém o comportamento anterior (contains insensitive).
  assert.deepEqual(filtroNomePorTermos("Mariana"), {
    nome: { contains: "Mariana", mode: "insensitive" },
  });
  assert.equal(filtroNomePorTermos("   "), null);
});

test("listagem de pacientes e do laboratório usam a busca por termos", async () => {
  const [pacientes, laboratorio] = await Promise.all([
    readFile(new URL("../src/controllers/paciente.controller.js", import.meta.url), "utf8"),
    readFile(
      new URL("../src/controllers/laboratorio-protese.controller.js", import.meta.url),
      "utf8",
    ),
  ]);

  assert.match(pacientes, /filtrarPorBuscaSemAcento\(pacientesEncontrados, pesquisa,/);
  assert.match(laboratorio, /filtrarPorBuscaSemAcento\(pedidos, request\.query\.busca,/);
});

// ---------------------------------------------------------------- item 6
test("data de calendário da ortodontia não volta um dia no fuso de Brasília", () => {
  const previsao = converterDataCalendario("2027-12-12");
  assert.equal(previsao.toISOString(), "2027-12-12T12:00:00.000Z");
  assert.equal(
    new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo" }).format(previsao),
    "12/12/2027",
  );

  const inicio = converterDataCalendario("2026-12-12");
  assert.equal(
    new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo" }).format(inicio),
    "12/12/2026",
  );
});

test("converterDataCalendario preserva instante com hora e recusa data inexistente", () => {
  assert.equal(
    converterDataCalendario("2026-12-12T15:30:00.000Z").toISOString(),
    "2026-12-12T15:30:00.000Z",
  );
  assert.equal(converterDataCalendario(null), null);
  assert.equal(converterDataCalendario(""), null);
  assert.throws(() => converterDataCalendario("2027-02-30"), /Data inválida/);
  assert.throws(() => converterDataCalendario("não é data"), /Data inválida/);
});
