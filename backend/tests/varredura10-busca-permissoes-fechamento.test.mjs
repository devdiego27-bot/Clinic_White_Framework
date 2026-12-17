// Varredura 10 — Frente A: busca sem acento, permissões de papel
// menor por rota direta nas duas áreas, custo médio preservado e
// fechamento de repasse completo em integração local (fake).
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { Prisma } from "@prisma/client";

import { filtrarPorBuscaSemAcento } from "../src/utils/normalizacao-texto.js";
import {
  autorizarAcessoIndividualPorModulo,
  autorizarAcessoPorModulo,
} from "../src/middlewares/permissoes.middleware.js";
import {
  autorizarAreas,
  autorizarPerfis,
} from "../src/middlewares/autenticacao.middleware.js";
import { registrarConsumoProdutoEstoque } from "../src/modules/estoque/handlers-movimentacao-estoque.js";
import { fecharRepasseProfissional } from "../src/services/fechamento-repasse-profissional.service.js";

const ler = (caminho) => readFile(new URL(caminho, import.meta.url), "utf8");

// ---------- Busca sem acento ----------

test("busca sem acento dos dois lados, nome completo em qualquer ordem", () => {
  const registros = [
    { nome: "José da Silva", email: "jose@clinica.com" },
    { nome: "Maria Conceição", email: "maria@clinica.com" },
    { nome: "João Pedro", email: "joao@clinica.com" },
  ];
  assert.equal(
    filtrarPorBuscaSemAcento(registros, "jose", ["nome", "email"]).length, 1,
  );
  assert.equal(
    filtrarPorBuscaSemAcento(registros, "conceicao", ["nome"]).length, 1,
  );
  assert.equal(
    filtrarPorBuscaSemAcento(registros, "silva jose", ["nome"]).length, 1,
  );
  assert.equal(
    filtrarPorBuscaSemAcento(registros, "joão", ["nome"]).length, 1,
  );
});

test("listagens server-side não usam mais contains sensível a acento na busca", async () => {
  const arquivos = [
    "../src/controllers/usuarios.controller.js",
    "../src/controllers/categorias-financeiras.controller.js",
    "../src/controllers/modelos-documentos.controller.js",
    "../src/controllers/fornecedores.controller.js",
    "../src/controllers/auditoria.controller.js",
    "../src/controllers/financeiro.controller.js",
    "../src/controllers/orcamento.controller.js",
    "../src/controllers/contas-pagar.controller.js",
    "../src/services/convenios.service.js",
    "../src/services/prescritor-odontologico.service.js",
    "../src/services/consulta-producao-profissional.service.js",
  ];
  for (const arquivo of arquivos) {
    const fonte = await ler(arquivo);
    // Auditoria (varredura 17) usa busca precisa sem acento
    // própria (palavra/prefixo + valor exato), não substring.
    assert.ok(
      fonte.includes("filtrarPorBuscaSemAcento")
        || fonte.includes("registroCorrespondeBuscaAuditoria"),
      `${arquivo} sem filtro sem acento`,
    );
    assert.ok(
      !/contains:\s*(busca|termo)\b/.test(fonte),
      `${arquivo} ainda busca com contains sensível a acento`,
    );
  }
});

// ---------- Permissões de papel menor ----------

function executarMiddleware(middleware, { perfil, method, path, areasAcesso }) {
  let status = null;
  let passou = false;
  const request = {
    method,
    path,
    usuario: { id: "u1", perfil, modulosPermitidos: [], areasAcesso },
  };
  const response = {
    status(codigo) { status = codigo; return this; },
    json() { return this; },
  };
  middleware(request, response, () => { passou = true; });
  return passou ? 200 : status;
}

test("papel menor é recusado nas rotas sensíveis (middleware de módulo)", () => {
  const recusas = [
    // PROFISSIONAL não emite/cria recibo nem recebe parcela.
    ["PROFISSIONAL", "POST", "/recibos"],
    ["PROFISSIONAL", "POST", "/recibos/r1/emitir"],
    ["PROFISSIONAL", "POST", "/parcelas-receber/p1/pagamentos"],
    // RECEPCAO/FINANCEIRO não cancelam/finalizam evolução clínica.
    ["RECEPCAO", "POST", "/evolucoes/e1/cancelar"],
    ["FINANCEIRO", "POST", "/evolucoes/e1/finalizar"],
    // Ninguém abaixo de ADMIN exclui paciente.
    ["RECEPCAO", "DELETE", "/pacientes/p1"],
    ["PROFISSIONAL", "DELETE", "/pacientes/p1"],
    ["FINANCEIRO", "DELETE", "/pacientes/p1"],
  ];
  for (const [perfil, method, path] of recusas) {
    assert.equal(
      executarMiddleware(autorizarAcessoPorModulo, { perfil, method, path }),
      403,
      `${perfil} ${method} ${path}`,
    );
  }
  // E quem pode, passa (sem fechar a clínica).
  assert.equal(executarMiddleware(autorizarAcessoPorModulo, {
    perfil: "PROFISSIONAL", method: "POST", path: "/evolucoes/e1/cancelar",
  }), 200);
  assert.equal(executarMiddleware(autorizarAcessoPorModulo, {
    perfil: "RECEPCAO", method: "POST", path: "/recibos/r1/emitir",
  }), 200);
});

test("profissional sem módulo liberado é recusado na segunda barreira", () => {
  assert.equal(executarMiddleware(autorizarAcessoIndividualPorModulo, {
    perfil: "PROFISSIONAL", method: "GET", path: "/financeiro/contas-receber",
  }), 403);
  assert.equal(executarMiddleware(autorizarAcessoIndividualPorModulo, {
    perfil: "PROFISSIONAL", method: "GET", path: "/relatorios",
  }), 403);
});

test("guardas de rota própria recusam papel menor nas duas áreas", () => {
  // Compras: aprovar/cancelar/estornar só ADMIN (routes/compras).
  const soAdmin = autorizarPerfis("ADMIN");
  for (const perfil of ["RECEPCAO", "PROFISSIONAL", "FINANCEIRO"]) {
    assert.equal(
      executarMiddleware(soAdmin, { perfil, method: "POST", path: "/compras/c1/aprovar" }),
      403,
    );
  }
  assert.equal(
    executarMiddleware(soAdmin, { perfil: "ADMIN", method: "POST", path: "/compras/c1/aprovar" }),
    200,
  );
  // Área: quem só atende Harmonização não entra na Odontologia e vice-versa.
  const soOdonto = autorizarAreas("ODONTOLOGIA");
  const soHarm = autorizarAreas("HARMONIZACAO");
  assert.equal(executarMiddleware(soOdonto, {
    perfil: "PROFISSIONAL", method: "GET", path: "/x",
    areasAcesso: ["HARMONIZACAO"],
  }), 403);
  assert.equal(executarMiddleware(soHarm, {
    perfil: "PROFISSIONAL", method: "GET", path: "/x",
    areasAcesso: ["ODONTOLOGIA"],
  }), 403);
  assert.equal(executarMiddleware(soOdonto, {
    perfil: "PROFISSIONAL", method: "GET", path: "/x",
    areasAcesso: ["ODONTOLOGIA"],
  }), 200);
});

// ---------- Custo médio preservado ----------

test("baixa que zera o saldo preserva o custo médio (não zera)", async () => {
  const D = (valor) => new Prisma.Decimal(valor);
  const estado = {
    estoque: {
      id: "est1", produtoId: "p1", areaSistema: "HARMONIZACAO",
      saldoAtual: D("2.000"), custoMedio: D("10.0000"), estoqueMinimo: D("0"),
    },
    lote: {
      id: "lote1", produtoId: "p1", areaSistema: "HARMONIZACAO",
      numeroLote: "L1", dataValidade: new Date("2028-01-01T12:00:00.000Z"),
      saldoAtual: D("2.000"), custoUnitario: D("10.0000"), ativo: true,
      recebidoEm: new Date(),
    },
  };
  const cliente = {
    $executeRaw: async () => 1,
    produto: {
      findFirst: async () => ({
        id: "p1", nome: "Toxina", areaSistema: null,
        estoqueMinimo: D("0"), custoUnitario: D("10"),
        controlaValidade: true, lote: null, dataValidade: null,
        categoriaCadastro: { controlaLote: true, controlaValidade: true },
      }),
    },
    produtoEstoque: {
      findFirst: async () => estado.estoque,
      update: async ({ data }) => Object.assign(estado.estoque, data),
    },
    produtoLote: {
      findFirst: async () => estado.lote,
      findMany: async ({ where }) => (
        where.saldoAtual?.gt !== undefined
          ? (estado.lote.saldoAtual.greaterThan(0) ? [estado.lote] : [])
          : [estado.lote]
      ),
      update: async ({ data }) => Object.assign(estado.lote, data),
    },
    movimentacaoEstoque: {
      create: async ({ data }) => ({ id: "mov1", ...data }),
    },
    movimentacaoEstoqueLote: {
      create: async ({ data }) => ({ id: "det1", ...data }),
    },
  };
  const resultado = await registrarConsumoProdutoEstoque({
    prisma: cliente,
    areaSistema: "HARMONIZACAO",
    usuario: { id: "u1", nome: "Diego" },
    entrada: { produtoId: "p1", quantidade: "2.000", observacao: "Baixa total" },
  });
  assert.equal(resultado.estoque.saldoAtual.toFixed(3), "0.000");
  assert.equal(resultado.estoque.custoMedio.toFixed(4), "10.0000");
});

// ---------- Fechamento de repasse completo ----------

function cenarioFechamento() {
  const agora = new Date();
  const estado = {
    producoes: [
      {
        id: "prod1", pacienteId: "pac1", pacienteNome: "Ana",
        procedimentoId: "proc1", procedimentoNome: "Clareamento",
        produzidoEm: agora, liberadoEm: agora,
        valorCobrado: 450, valorRepasse: 135,
        valorCustosProfissionais: 0, valorRepasseLiquido: 135,
        statusRepasse: "LIBERADO", fechamentoRepasseId: null,
        origem: "ODONTOLOGIA_EVOLUCAO", origemRegistroId: "evo1",
        areaSistema: "ODONTOLOGIA", valorTabela: 500,
        tipoRepasseAplicado: "PERCENTUAL", percentualRepasseAplicado: 30,
        valorFixoRepasseAplicado: null,
        baseCalculoRepasseAplicada: "VALOR_COBRADO", valorBaseRepasse: 450,
        contaReceber: { id: "conta1", status: "PAGA", valorTotal: 450, pagamentos: [] },
      },
      {
        id: "prod2", pacienteId: "pac2", pacienteNome: "Bia",
        procedimentoId: "proc1", procedimentoNome: "Clareamento",
        produzidoEm: agora, liberadoEm: agora,
        valorCobrado: 100, valorRepasse: 30,
        valorCustosProfissionais: 10, valorRepasseLiquido: 20,
        statusRepasse: "LIBERADO", fechamentoRepasseId: null,
        origem: "ODONTOLOGIA_EVOLUCAO", origemRegistroId: "evo2",
        areaSistema: "ODONTOLOGIA", valorTabela: 100,
        tipoRepasseAplicado: "PERCENTUAL", percentualRepasseAplicado: 30,
        valorFixoRepasseAplicado: null,
        baseCalculoRepasseAplicada: "VALOR_COBRADO", valorBaseRepasse: 100,
        contaReceber: { id: "conta2", status: "PAGA", valorTotal: 100, pagamentos: [] },
      },
    ],
    fechamento: null,
    contaPagar: null,
  };
  const cliente = {
    $transaction: async (fn) => fn(cliente),
    usuario: {
      findFirst: async () => ({
        id: "prof1", nome: "Dra. Teste", email: "dra@clinica.com",
        profissao: "DENTISTA",
      }),
    },
    producaoProfissional: {
      findMany: async () => estado.producoes,
      updateMany: async ({ where, data }) => {
        let count = 0;
        for (const producao of estado.producoes) {
          if (where.id.in.includes(producao.id)
            && producao.statusRepasse === "LIBERADO"
            && !producao.fechamentoRepasseId) {
            Object.assign(producao, data);
            count += 1;
          }
        }
        return { count };
      },
    },
    fechamentoRepasseProfissional: {
      findFirst: async () => null,
      aggregate: async () => ({ _max: { numero: 0 } }),
      create: async ({ data }) => {
        estado.fechamento = { id: "fech1", contaPagarId: null, ...data };
        return estado.fechamento;
      },
      update: async ({ data }) => Object.assign(estado.fechamento, data),
      findUnique: async () => ({
        ...estado.fechamento,
        producoes: estado.producoes,
        contaPagar: estado.contaPagar,
      }),
    },
    categoriaFinanceira: {
      findFirst: async () => ({ id: "cat1" }),
      create: async ({ data }) => ({ id: "cat1", ...data }),
    },
    contaPagar: {
      create: async ({ data }) => {
        estado.contaPagar = {
          id: "cp1",
          ...data,
          parcelas: [{ id: "par1", ...data.parcelas.create }],
        };
        return estado.contaPagar;
      },
    },
  };
  return { estado, cliente };
}

test("fechamento de repasse completo: produções, conta a pagar e parcela exatos", async () => {
  const { estado, cliente } = cenarioFechamento();
  const hoje = new Date().toISOString().slice(0, 10);
  const resultado = await fecharRepasseProfissional({
    profissionalId: "prof1",
    dataInicio: hoje,
    dataFim: hoje,
    areaSistema: "ODONTOLOGIA",
    vencimento: "2027-01-15",
    usuario: { id: "admin1", nome: "Diego", perfil: "ADMIN" },
    cliente,
  });
  assert.equal(resultado.fechamento.numero, 1);
  assert.equal(resultado.fechamento.valorPagar, 155);
  assert.equal(estado.producoes.every(
    (producao) => producao.statusRepasse === "EM_FECHAMENTO"
      && producao.fechamentoRepasseId === "fech1",
  ), true);
  assert.ok(estado.contaPagar);
  assert.equal(Number(estado.contaPagar.valorTotal), 155);
  assert.equal(estado.contaPagar.parcelas.length, 1);
  assert.equal(Number(estado.contaPagar.parcelas[0].valor), 155);
  assert.equal(estado.fechamento.contaPagarId, "cp1");

  // Segundo fechamento no mesmo período: nada liberado, erro claro
  // (irreversível na prática: produção já em fechamento não reentra).
  await assert.rejects(
    fecharRepasseProfissional({
      profissionalId: "prof1",
      dataInicio: hoje,
      dataFim: hoje,
      areaSistema: "ODONTOLOGIA",
      usuario: { id: "admin1", nome: "Diego", perfil: "ADMIN" },
      cliente,
    }),
    (erro) => erro.codigo === "SEM_PRODUCOES_LIBERADAS",
  );
});

test("fechamento de repasse recusa papel menor", async () => {
  const { cliente } = cenarioFechamento();
  await assert.rejects(
    fecharRepasseProfissional({
      profissionalId: "prof1",
      dataInicio: "2026-12-01",
      dataFim: "2026-12-31",
      areaSistema: "ODONTOLOGIA",
      usuario: { id: "u2", nome: "Recepção", perfil: "RECEPCAO" },
      cliente,
    }),
    (erro) => erro.statusCode === 403 || erro.status === 403,
  );
});
