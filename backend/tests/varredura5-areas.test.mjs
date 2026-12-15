import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

import { executarComContextoArea } from "../src/lib/contexto-area-requisicao.js";
import {
  comSeloEscopoArea,
  deduplicarPorRotulo,
  inferirAreaInequivocaPorTexto,
  registroLegadoDeOutraArea,
  resolverEscopoArea,
} from "../src/lib/escopo-area.js";
import {
  escolherProfissionalPadrao,
  filtrarProfissionaisDaArea,
  profissionalAtendeArea,
  resolverProfissionalEfetivo,
  validarProfissionalDaArea,
} from "../src/lib/profissionais-area.js";
import { ajustarInventarioEstoque } from "../src/modules/estoque/handlers-movimentacao-estoque.js";
import { sanitizarDescricaoAuditoria } from "../src/utils/auditoria.js";
import {
  auditoriaVisivelNaArea,
  modulosAuditoriaDaArea,
} from "../src/controllers/auditoria.controller.js";
import { serializarPacienteArea } from "../src/controllers/paciente.controller.js";
import { garantirEstruturaReceituario } from "../src/services/seed-documentos-prescritor.js";

const ler = (caminho) => readFileSync(new URL(caminho, import.meta.url), "utf8");

// 1) Fornecedor/cadastros: vazio não vira Ambas; Ambas é consciente.
test("escopo: vazio/ausente nasce na área ativa; AMBAS e null explícito compartilham", () => {
  for (const entrada of [{}, { areaSistema: "" }, { areaSistema: "  " }]) {
    assert.equal(
      resolverEscopoArea({ entrada, areaAtiva: "ODONTOLOGIA", criacao: true }),
      "ODONTOLOGIA",
    );
  }
  assert.equal(
    resolverEscopoArea({ entrada: { areaSistema: "AMBAS" }, areaAtiva: "ODONTOLOGIA", criacao: true }),
    null,
  );
  // Varredura 12: null explícito é Ambas (a tela de modelos enviava
  // null e o modelo nascia só na área ativa).
  assert.equal(
    resolverEscopoArea({ entrada: { areaSistema: null }, areaAtiva: "ODONTOLOGIA", criacao: true }),
    null,
  );
  // Edição com vazio mantém o escopo atual (não vira Ambas).
  assert.equal(
    resolverEscopoArea({ entrada: { areaSistema: "" }, areaAtiva: "HARMONIZACAO", escopoAtual: "HARMONIZACAO", criacao: false }),
    "HARMONIZACAO",
  );
  assert.equal(
    resolverEscopoArea({ entrada: { areaSistema: "AMBAS" }, areaAtiva: "HARMONIZACAO", escopoAtual: "HARMONIZACAO", criacao: false }),
    null,
  );
});

test("selo de escopo devolve areaSistema, rótulo e origem", () => {
  assert.deepEqual(comSeloEscopoArea({ id: "1", areaSistema: null }, "ODONTOLOGIA"), {
    id: "1",
    areaSistema: null,
    areaSistemaRotulo: "Ambas",
    escopoArea: "AMBAS",
    origemEscopo: "AMBAS_OU_LEGADO",
    compartilhadoAmbas: true,
  });
  const selo = comSeloEscopoArea({ areaSistema: "ODONTOLOGIA" }, "ODONTOLOGIA");
  assert.equal(selo.areaSistemaRotulo, "Odontologia");
  assert.equal(selo.escopoArea, "AREA_ATIVA");
  assert.equal(selo.origemEscopo, "AREA_DEFINIDA");
});

test("dropdown sem duplicados: área ativa vence Ambas, mesmo nome/CNPJ uma vez", () => {
  const itens = [
    { id: "ambas", nomeFantasia: "Dental Sul", cpfCnpj: "123", areaSistema: null, ativo: true },
    { id: "odonto", nomeFantasia: "dental sul", cpfCnpj: "123", areaSistema: "ODONTOLOGIA", ativo: true },
    { id: "outro", nomeFantasia: "Harmoniza Store", cpfCnpj: "999", areaSistema: null, ativo: true },
  ];
  const dedup = deduplicarPorRotulo(itens, {
    chave: (f) => f.cpfCnpj || f.nomeFantasia,
    areaAtiva: "ODONTOLOGIA",
  });
  assert.deepEqual(dedup.map((i) => i.id), ["odonto", "outro"]);
});

// 2) Legado Ambas inequívoco não contamina a outra área.
test("inferência inequívoca: receituário odonto x termo harmonização x genérico", () => {
  assert.equal(inferirAreaInequivocaPorTexto("Receituário Odontológico"), "ODONTOLOGIA");
  assert.equal(inferirAreaInequivocaPorTexto("RECEITUARIO_ODONTOLOGICO"), "ODONTOLOGIA");
  assert.equal(inferirAreaInequivocaPorTexto("Termo de Harmonização Facial"), "HARMONIZACAO");
  assert.equal(inferirAreaInequivocaPorTexto("Termo de consentimento"), null);
  assert.equal(inferirAreaInequivocaPorTexto("Confirmação de consulta"), null);
  assert.equal(inferirAreaInequivocaPorTexto("Toxina botulínica 100U"), "HARMONIZACAO");

  const receituarioLegado = { nome: "Receituário Odontológico", areaSistema: null };
  assert.equal(registroLegadoDeOutraArea(receituarioLegado, "HARMONIZACAO"), true);
  assert.equal(registroLegadoDeOutraArea(receituarioLegado, "ODONTOLOGIA"), false);
  const termoLegado = { nome: "Termo de Harmonização", areaSistema: null };
  assert.equal(registroLegadoDeOutraArea(termoLegado, "ODONTOLOGIA"), true);
  // Genérico Ambas continua nas duas (com selo).
  assert.equal(registroLegadoDeOutraArea({ nome: "Recibo", areaSistema: null }, "ODONTOLOGIA"), false);
  // Área definida não é "legado": o filtro de escopo já cuida.
  assert.equal(registroLegadoDeOutraArea({ nome: "Recibo", areaSistema: "HARMONIZACAO" }, "ODONTOLOGIA"), false);
});

test("seed receituário corrige escopo legado para Odontologia", async () => {
  const atualizacoes = [];
  const cliente = {
    tipoDocumento: {
      async findFirst() { return { id: "tipo-1", areaSistema: null }; },
      async update(args) { atualizacoes.push(args); return { id: "tipo-1", areaSistema: "ODONTOLOGIA" }; },
    },
    modeloDocumento: {
      // Varredura 12: padrão completo já existente (nome+tipo), sem reparo.
      async findFirst() {
        return {
          id: "modelo-1",
          nome: "Receituário Odontológico Padrão",
          tipoDocumentoId: "tipo-1",
          areaSistema: "ODONTOLOGIA",
          ativo: true,
          deletedAt: null,
          versaoAtual: 2,
          conteudoHtml: "<p>{{clinica.subtitulo}}</p>",
        };
      },
      async update(args) { return { id: "modelo-1", ...args.data }; },
    },
  };
  await garantirEstruturaReceituario(cliente);
  assert.equal(atualizacoes.length, 1);
  assert.equal(atualizacoes[0].data.areaSistema, "ODONTOLOGIA");
});

// 3) Profissional de uma área não aparece na outra; padrão sem demo.
const profOdonto = { id: "p-odonto", nome: "Dra Odonto", perfil: "PROFISSIONAL", profissao: "DENTISTA", ativo: true, areasPermitidas: ["ODONTOLOGIA"] };
const profHarmo = { id: "p-harmo", nome: "Dra Harmo", perfil: "PROFISSIONAL", profissao: "HARMONIZADOR", ativo: true, areasPermitidas: ["HARMONIZACAO"] };
const adminDemo = { id: "demo", nome: "Demo", perfil: "ADMIN", profissao: "OUTRO", ativo: true, areasPermitidas: ["HARMONIZACAO", "ODONTOLOGIA"] };
const adminSemOdonto = { id: "adm", nome: "Admin", perfil: "ADMIN", profissao: "DENTISTA", ativo: true, areasPermitidas: ["HARMONIZACAO"] };

test("profissional: filtro por areasPermitidas + ativo, ADMIN sem área não entra", () => {
  const lista = [profOdonto, profHarmo, adminSemOdonto, { ...profOdonto, id: "inativo", ativo: false }];
  assert.deepEqual(
    filtrarProfissionaisDaArea(lista, "ODONTOLOGIA").map((p) => p.id),
    ["p-odonto"],
  );
  assert.equal(profissionalAtendeArea(adminSemOdonto, "ODONTOLOGIA"), false);
  assert.equal(profissionalAtendeArea(adminSemOdonto, "HARMONIZACAO"), true);
});

test("profissional padrão: responsável/agendamento vencem demo/OUTRO", () => {
  assert.equal(
    escolherProfissionalPadrao({ areaSistema: "ODONTOLOGIA", responsavelPaciente: profOdonto, usuarioLogado: adminDemo }).id,
    "p-odonto",
  );
  assert.equal(
    escolherProfissionalPadrao({ areaSistema: "HARMONIZACAO", doAgendamento: profHarmo, responsavelPaciente: profOdonto, usuarioLogado: adminDemo }).id,
    "p-harmo",
  );
  // Só demo logado: nenhum padrão (a tela pede a escolha).
  assert.equal(
    escolherProfissionalPadrao({ areaSistema: "ODONTOLOGIA", usuarioLogado: adminDemo }),
    null,
  );
  // Varredura 6: logado clínico também NÃO é presumido.
  assert.equal(
    escolherProfissionalPadrao({ areaSistema: "ODONTOLOGIA", usuarioLogado: profOdonto }),
    null,
  );
});

test("validar/resolver profissional no banco fake respeita a área", async () => {
  const usuarios = [profOdonto, profHarmo, adminDemo];
  const cliente = {
    usuario: {
      async findFirst({ where }) {
        return usuarios.find((u) => u.id === where.id && u.ativo) || null;
      },
    },
    paciente: {
      async findFirst() { return { responsavelAtendimento: profOdonto }; },
    },
    agendamento: {
      async findFirst() { return { profissional: profHarmo }; },
    },
  };
  await assert.rejects(
    validarProfissionalDaArea(cliente, "p-harmo", "ODONTOLOGIA"),
    /não atende nesta área/,
  );
  const resolvido = await resolverProfissionalEfetivo(cliente, {
    areaSistema: "ODONTOLOGIA",
    pacienteId: "pac-1",
    usuarioLogado: adminDemo,
  });
  assert.equal(resolvido.id, "p-odonto");
});

// 4) Paciente compartilhado explicado.
test("paciente compartilhado é explicado no payload", () => {
  const compartilhado = serializarPacienteArea(
    { id: "1", areasAtendimento: [{ areaSistema: "HARMONIZACAO" }, { areaSistema: "ODONTOLOGIA" }] },
    "ODONTOLOGIA",
  );
  assert.equal(compartilhado.pacienteCompartilhado, true);
  assert.match(compartilhado.escopoPacienteRotulo, /compartilhado/);
  const somente = serializarPacienteArea(
    { id: "2", areasAtendimento: [{ areaSistema: "ODONTOLOGIA" }] },
    "ODONTOLOGIA",
  );
  assert.equal(somente.pacienteCompartilhado, false);
  assert.match(somente.escopoPacienteRotulo, /somente de Odontologia/);
});

// 5) Auditoria por área, sem ID/hash visível.
test("auditoria: Laboratório/Ortodontia fora da Harmonização", () => {
  assert.equal(modulosAuditoriaDaArea("HARMONIZACAO").includes("LABORATORIO_PROTESE"), false);
  assert.equal(modulosAuditoriaDaArea("HARMONIZACAO").includes("ORTODONTIA"), false);
  assert.equal(modulosAuditoriaDaArea("ODONTOLOGIA").includes("ORTODONTIA"), true);
  assert.equal(auditoriaVisivelNaArea({ modulo: "ORTODONTIA" }, "HARMONIZACAO"), false);
  assert.equal(auditoriaVisivelNaArea({ modulo: "AGENDA", dadosNovos: { areaSistema: "ODONTOLOGIA" } }, "HARMONIZACAO"), false);
  assert.equal(auditoriaVisivelNaArea({ modulo: "AGENDA", dadosNovos: {} }, "HARMONIZACAO"), true);
});

test("auditoria: descrição sem cuid, uuid, hash completo ou id:", () => {
  const hash = "a".repeat(64);
  const texto = sanitizarDescricaoAuditoria(
    `Diego editou o documento cm123456789012345678901234 hash ${hash} id: abc123`,
    "cm123456789012345678901234",
  );
  assert.equal(texto.includes(hash), false);
  assert.equal(texto.includes("cm123456789012345678901234"), false);
  assert.equal(/id\s*:/i.test(texto), false);
});

// 6) Estoque: ajuste positivo completo e reconciliado.
function clienteEstoqueFake({ produto, estoque = null, lotes = [] }) {
  const estado = { estoque, lotes: [...lotes], movimentacoes: [], detalhes: [], seq: 0 };
  const tx = {
    async $executeRaw() {},
    produto: { async findFirst() { return produto; } },
    produtoEstoque: {
      async findFirst() { return estado.estoque; },
      async create({ data }) { estado.estoque = { id: "est-1", ...data }; return estado.estoque; },
      async update({ data }) { Object.assign(estado.estoque, data); return estado.estoque; },
    },
    produtoLote: {
      async findFirst({ where }) {
        return estado.lotes.find(
          (l) => l.produtoId === where.produtoId && l.areaSistema === where.areaSistema &&
            (where.numeroLote ? l.numeroLote === where.numeroLote : true) &&
            (where.ativo ? l.ativo : true) &&
            (where.saldoAtual?.gt !== undefined ? Number(l.saldoAtual) > 0 : true),
        ) || null;
      },
      async findMany({ where }) {
        return estado.lotes.filter(
          (l) => l.produtoId === where.produtoId && l.areaSistema === where.areaSistema &&
            (where.saldoAtual?.gt !== undefined ? Number(l.saldoAtual) > 0 : true) &&
            (where.ativo ? l.ativo : true),
        );
      },
      async create({ data }) {
        const lote = { id: `lote-${++estado.seq}`, ...data };
        estado.lotes.push(lote);
        return lote;
      },
      async update({ where, data }) {
        const lote = estado.lotes.find((l) => l.id === where.id);
        Object.assign(lote, data);
        return lote;
      },
    },
    movimentacaoEstoque: {
      async create({ data }) {
        const mov = { id: `mov-${++estado.seq}`, ...data };
        estado.movimentacoes.push(mov);
        return mov;
      },
    },
    movimentacaoEstoqueLote: {
      async create({ data }) {
        const detalhe = { id: `det-${++estado.seq}`, ...data };
        estado.detalhes.push(detalhe);
        return detalhe;
      },
    },
  };
  return { tx, estado };
}

const produtoValidade = {
  id: "prod-1", nome: "Toxina", areaSistema: "HARMONIZACAO", ativo: true,
  deletedAt: null, estoqueMinimo: 1, custoUnitario: 100,
  controlaValidade: true, lote: null, dataValidade: null,
  categoriaCadastro: { controlaLote: true, controlaValidade: true },
};
const usuario = { id: "u-1", nome: "Diego" };

test("ajuste positivo sem saldo prévio exige lote+validade e reconcilia", async () => {
  const { tx, estado } = clienteEstoqueFake({ produto: produtoValidade });
  // Sem lote: recusado (antes era 404 sem saldo ou lote genérico).
  await assert.rejects(
    ajustarInventarioEstoque({
      prisma: tx, areaSistema: "HARMONIZACAO", usuario,
      entrada: { produtoId: "prod-1", quantidadeFisica: 5, observacao: "contagem" },
    }),
    (erro) => erro.codigo === "numero_lote_obrigatorio",
  );
  // Com lote sem validade: recusado.
  await assert.rejects(
    ajustarInventarioEstoque({
      prisma: tx, areaSistema: "HARMONIZACAO", usuario,
      entrada: { produtoId: "prod-1", quantidadeFisica: 5, numeroLote: "L1", observacao: "contagem" },
    }),
    (erro) => erro.codigo === "data_validade_obrigatoria",
  );
  // Validade vencida: recusado.
  await assert.rejects(
    ajustarInventarioEstoque({
      prisma: tx, areaSistema: "HARMONIZACAO", usuario,
      entrada: { produtoId: "prod-1", quantidadeFisica: 5, numeroLote: "L1", dataValidade: "2020-01-01", observacao: "contagem" },
    }),
    (erro) => erro.codigo === "data_validade_vencida",
  );
  // Completo: saldo da área = soma dos lotes = físico.
  const resultado = await ajustarInventarioEstoque({
    prisma: tx, areaSistema: "HARMONIZACAO", usuario,
    entrada: { produtoId: "prod-1", quantidadeFisica: 5, numeroLote: "L1", dataValidade: "2028-01-31", observacao: "contagem" },
  });
  assert.equal(resultado.estoque.saldoAtual.toString(), "5");
  assert.equal(estado.lotes.length, 1);
  assert.equal(estado.lotes[0].saldoAtual.toString(), "5");
  assert.equal(resultado.movimentacao.tipoMovimentacao, "AJUSTE_POSITIVO");
  assert.equal(resultado.movimentacao.numeroLote, "L1");
  assert.match(resultado.movimentacao.responsavel, /^Diego/);
});

test("ajuste reconcilia soma dos lotes divergente com a contagem física", async () => {
  const { tx, estado } = clienteEstoqueFake({
    produto: produtoValidade,
    estoque: { id: "est-1", produtoId: "prod-1", areaSistema: "HARMONIZACAO", saldoAtual: 10, custoMedio: 100, estoqueMinimo: 1 },
    lotes: [{
      id: "lote-a", produtoId: "prod-1", areaSistema: "HARMONIZACAO",
      numeroLote: "LA", dataValidade: new Date("2028-01-31T12:00:00Z"),
      saldoAtual: 12, custoUnitario: 100, ativo: true, recebidoEm: new Date(),
    }],
  });
  // Físico 11: área +1, lotes -1 -> tudo 11.
  const resultado = await ajustarInventarioEstoque({
    prisma: tx, areaSistema: "HARMONIZACAO", usuario,
    entrada: { produtoId: "prod-1", quantidadeFisica: 11, observacao: "contagem" },
  });
  assert.equal(resultado.estoque.saldoAtual.toString(), "11");
  const somaLotes = estado.lotes.reduce((t, l) => t + Number(l.saldoAtual), 0);
  assert.equal(somaLotes, 11);
});

// 6b) Produto sem estoque inicial manual (regra no código-fonte).
test("produto nasce sem estoque inicial manual; legado preservado", () => {
  const fonte = ler("../src/services/produtos.service.js");
  assert.match(fonte, /estoque_inicial_manual_nao_permitido/);
  assert.match(fonte, /Produto novo nasce sem estoque/);
});

// 7) Agenda: bloqueio novo na área ativa; sala/equipamento validados.
test("agenda: bloqueio sem escolha nasce na área ativa, não Ambas", () => {
  const fonte = ler("../src/controllers/agenda.controller.js");
  assert.match(fonte, /function escopoBloqueioNovo\(\) \{\s*return obterAreaAtivaContexto\(\);/);
  assert.match(fonte, /SALA_OUTRA_AREA/);
  assert.match(fonte, /EQUIPAMENTO_OUTRA_AREA/);
  assert.match(fonte, /PACIENTE_FORA_DA_AREA/);
});

// Ordem recentes + contadores rotulados no CRUD genérico.
test("crud genérico: recentes primeiro, selo e contadores", async () => {
  const { criarCrudGenerico } = await import(
    "../src/modules/construtor-ia/runtime/crud-generico.js"
  );
  assert.equal(typeof criarCrudGenerico, "function");
  const fonte = ler("../src/modules/construtor-ia/runtime/crud-generico.js");
  assert.match(fonte, /recentesPrimeiro/);
  assert.match(fonte, /comSeloEscopoArea/);
  assert.match(fonte, /contadores/);
  assert.match(fonte, /deduplicarPorRotulo/);
});

// Contexto de área continua obrigatório e isolado.
test("contexto de área isola a requisição", async () => {
  const { obterAreaAtivaContexto } = await import(
    "../src/lib/contexto-area-requisicao.js"
  );
  await executarComContextoArea("ODONTOLOGIA", async () => {
    assert.equal(obterAreaAtivaContexto(), "ODONTOLOGIA");
  });
});
