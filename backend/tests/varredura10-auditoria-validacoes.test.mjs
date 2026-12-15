// Varredura 10 — Frente A: auditoria uma entrada por ação,
// validações de data/lote, paciente duplicado, receita da
// Harmonização e rascunho sem prescritor.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import {
  consolidarAuditoriaCriacaoRecente,
  reivindicarAuditoria,
} from "../src/utils/auditoria.js";
import {
  deveAuditarOperacaoGeral,
  identificarRotaAuditoria,
} from "../src/middlewares/auditoria-geral.middleware.js";
import {
  converterDataCalendario,
  validarDataNascimento,
} from "../src/utils/data-calendario.js";
import { validarValidadeLote } from "../src/modules/estoque/handlers-movimentacao-estoque.js";
import { pacientePareceDuplicado } from "../src/controllers/paciente.controller.js";
import {
  DEFINICOES_DOCUMENTOS_PRESCRITOR,
  garantirEstruturaDocumentoPrescritor,
} from "../src/services/seed-documentos-prescritor.js";
import { anotarRascunhoSemPrescritor } from "../src/controllers/prescritor-odontologico.controller.js";

const ler = (caminho) => readFile(new URL(caminho, import.meta.url), "utf8");

// ---------- Auditoria: uma entrada por ação ----------

test("reivindicação central: só a primeira auditoria da requisição grava", () => {
  const request = { usuario: { id: "u1" } };
  assert.equal(reivindicarAuditoria(request), true);
  // Middleware geral/clínica/manual disputando a mesma ação:
  assert.equal(reivindicarAuditoria(request), false);
  assert.equal(
    deveAuditarOperacaoGeral({ request, statusCode: 201 }),
    false,
  );
  const suprimida = { usuario: { id: "u1" }, auditoriaSuprimida: true };
  assert.equal(reivindicarAuditoria(suprimida), false);
});

test("criar+emitir recibo consolida numa entrada só", async () => {
  const entradas = [{
    id: "aud1",
    modulo: "RECIBOS",
    entidade: "ReciboPagamento",
    entidadeId: "rec1",
    acao: "CRIAR",
    usuarioId: "u1",
    descricao: "Recibo criado.",
    dadosNovos: { valor: 450 },
    createdAt: new Date(),
  }];
  const cliente = {
    auditoria: {
      findFirst: async () => entradas[0],
      update: async ({ data }) => Object.assign(entradas[0], data),
    },
  };
  const request = { usuario: { id: "u1" } };
  const consolidada = await consolidarAuditoriaCriacaoRecente({
    request,
    cliente,
    modulo: "RECIBOS",
    entidade: "ReciboPagamento",
    entidadeId: "rec1",
    acaoFinal: "EMITIR",
    descricao: "Recibo 12 emitido.",
    dadosNovos: { numero: 12 },
  });
  assert.ok(consolidada);
  assert.equal(entradas.length, 1);
  assert.equal(entradas[0].acao, "EMITIR");
  assert.equal(entradas[0].dadosNovos.consolidadaDeCriacao, true);
  assert.equal(entradas[0].dadosNovos.valor, 450);
});

test("rotas antes sem auditoria agora têm módulo próprio", () => {
  const casos = [
    ["/api/pacientes/p1/orcamentos", "ORCAMENTOS"],
    ["/api/pacientes/p1/contas-receber", "CONTAS_RECEBER"],
    ["/api/parcelas-receber/par1/pagamentos", "CONTAS_RECEBER"],
    ["/api/pagamentos-receber/pag1/estornar", "CONTAS_RECEBER"],
    ["/api/documentos-pacientes/paciente/p1", "DOCUMENTOS_PACIENTE"],
    ["/api/pacientes/p1/odontologia/prescricoes", "PRESCRICOES"],
    ["/api/evolucoes/e1/finalizar", "EVOLUCOES"],
    ["/api/evolucoes/e1/cancelar", "EVOLUCOES"],
    ["/api/recibos/r1/emitir", "RECIBOS"],
    ["/api/compras/c1/receber", "COMPRAS"],
    ["/api/produto-lote", "ESTOQUE_PRODUTOS"],
  ];
  for (const [caminho, modulo] of casos) {
    assert.equal(
      identificarRotaAuditoria(caminho)?.modulo,
      modulo,
      caminho,
    );
  }
});

test("atestado emite com auditoria explícita própria", async () => {
  const fonte = await ler("../src/controllers/documentos-pacientes.controller.js");
  assert.match(fonte, /registrarAuditoria\(\{\s*\n\s*request,\s*\n\s*acao: "EMITIR",\s*\n\s*modulo: "DOCUMENTOS_PACIENTE"/);
});

// ---------- Validações de data ----------

test("nascimento ano 9999, futuro e idade implausível são recusados", () => {
  const hoje = new Date("2026-12-14T15:00:00.000Z");
  assert.throws(
    () => validarDataNascimento("9999-01-01", { hoje }),
    (erro) => erro.codigo === "DATA_NASCIMENTO_FUTURA",
  );
  assert.throws(
    () => validarDataNascimento("2027-01-01", { hoje }),
    (erro) => erro.codigo === "DATA_NASCIMENTO_FUTURA",
  );
  assert.throws(
    () => validarDataNascimento("1880-01-01", { hoje }),
    (erro) => erro.codigo === "DATA_NASCIMENTO_IMPLAUSIVEL",
  );
  assert.ok(validarDataNascimento("1990-05-10", { hoje }));
  assert.equal(validarDataNascimento(null, { hoje }), null);
});

test("ano absurdo em qualquer data de cadastro é recusado na conversão central", () => {
  assert.throws(
    () => converterDataCalendario("9999-12-31"),
    (erro) => erro.codigo === "DATA_IMPLAUSIVEL",
  );
  assert.throws(() => converterDataCalendario("1800-01-01"));
  assert.ok(converterDataCalendario("2027-06-30"));
});

// ---------- Lote vencido ----------

test("lote vencido bloqueia sem confirmação e entra confirmado", () => {
  assert.throws(
    () => validarValidadeLote(new Date("2020-01-01T12:00:00.000Z"), {}),
    (erro) => erro.codigo === "data_validade_vencida"
      && erro.requerConfirmacaoValidadeVencida === true,
  );
  assert.equal(
    validarValidadeLote(
      new Date("2020-01-01T12:00:00.000Z"),
      { confirmarValidadeVencida: true },
    ),
    true,
  );
  assert.equal(
    validarValidadeLote(new Date("2999-01-01T12:00:00.000Z"), {}),
    false,
  );
});

// ---------- Paciente duplicado ----------

test("duplicado é nome igual (sem acento) + telefone igual", () => {
  const existente = {
    nome: "José da Silva", telefone: "(61) 99999-0000", whatsapp: null,
  };
  assert.equal(pacientePareceDuplicado(
    { nome: "jose da silva", telefone: "61999990000" }, existente,
  ), true);
  // Homônimo com telefone diferente cadastra normal.
  assert.equal(pacientePareceDuplicado(
    { nome: "José da Silva", telefone: "(61) 98888-1111" }, existente,
  ), false);
  // Mesmo telefone, nome diferente (família) cadastra normal.
  assert.equal(pacientePareceDuplicado(
    { nome: "Maria da Silva", telefone: "61999990000" }, existente,
  ), false);
});

// ---------- Receita Harmonização + rascunho ----------

test("receita da Harmonização tem tipo e modelo próprios no seed", async () => {
  const definicao = DEFINICOES_DOCUMENTOS_PRESCRITOR.RECEITA_HARMONIZACAO;
  assert.ok(definicao);
  assert.equal(definicao.areaSistema, "HARMONIZACAO");
  assert.equal(definicao.codigo, "RECEITUARIO_HARMONIZACAO");
  assert.equal(definicao.dadosTipo.categoriaDocumento, "Receita");

  const criados = { tipos: [], modelos: [], versoes: [] };
  const cliente = {
    tipoDocumento: {
      findFirst: async () => null,
      create: async ({ data }) => {
        const tipo = { id: "tipo1", ...data };
        criados.tipos.push(tipo);
        return tipo;
      },
    },
    modeloDocumento: {
      findFirst: async () => null,
      create: async ({ data }) => {
        const modelo = { id: "modelo1", ...data };
        criados.modelos.push(modelo);
        return modelo;
      },
    },
    modeloDocumentoVersao: {
      create: async ({ data }) => { criados.versoes.push(data); return data; },
    },
    $transaction: async (fn) => fn(cliente),
  };
  const resultado = await garantirEstruturaDocumentoPrescritor(
    cliente, "RECEITA_HARMONIZACAO",
  );
  assert.equal(resultado.tipoId, "tipo1");
  assert.equal(criados.tipos[0].areaSistema, "HARMONIZACAO");
  assert.match(criados.modelos[0].conteudoHtml, /RECEITUÁRIO/);
  assert.ok(!criados.modelos[0].conteudoHtml.includes("ODONTOLÓGICO"));
});

test("rascunho sem prescritor fica marcado; com prescritor, sem aviso", () => {
  const sem = anotarRascunhoSemPrescritor({
    id: "p1", status: "RASCUNHO", profissionalId: null,
  });
  assert.equal(sem.semPrescritor, true);
  assert.equal(sem.rascunhoSemPrescritor, true);
  assert.match(sem.avisoPrescritor, /sem profissional prescritor/i);
  const com = anotarRascunhoSemPrescritor({
    id: "p2", status: "RASCUNHO", profissionalId: "u9",
  });
  assert.equal(com.semPrescritor, false);
  assert.equal(com.avisoPrescritor, null);
});
