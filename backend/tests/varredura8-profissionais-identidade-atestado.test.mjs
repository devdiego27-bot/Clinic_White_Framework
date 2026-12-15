// Varredura 8 — frente A: profissionais vazios + atestado/cabeçalho.
//
// Defeitos que estes testes pegariam:
// 1) Lista de profissionais vazia nas duas áreas: legado com
//    areasPermitidas vazio era excluído pelo `has: area`, e o
//    profissional sem login sumia de validações/listagens.
// 2) Atestado falhava com "Tipo de documento ATESTADO_ODONTOLOGICO
//    não localizado": só o receituário tinha seed garantido.
// 3) Cabeçalho genérico "Sistema da clínica / Formosa - GO": nome
//    real do tenant perdia para nomeSistema genérico e a cidade era
//    presumida.

import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

import {
  comFlagsProfissional,
  profissionalAtendeArea,
  profissionalPodeSerPadrao,
  whereProfissionaisDaArea,
} from "../src/lib/profissionais-area.js";
import { listarProfissionaisClinica } from "../src/services/orcamento-unificado.service.js";
import { listarProfissionaisPrescritores } from "../src/services/prescritor-odontologico.service.js";
import {
  CODIGO_TIPO_ATESTADO_HARMONIZACAO,
  CODIGO_TIPO_ATESTADO_ODONTOLOGICO,
  DEFINICOES_DOCUMENTOS_PRESCRITOR,
  garantirEstruturasDocumentosClinica,
} from "../src/services/seed-documentos-prescritor.js";
import { resolverIdentidadeClinica } from "../src/utils/nome-sistema.js";
import { montarHtmlDocumentoPrescritor } from "../src/services/documentos-prescritor-odontologico.service.js";

const ler = (caminho) => readFileSync(new URL(caminho, import.meta.url), "utf8");

const dentistaSemLogin = {
  id: "dentista-1",
  nome: "Dra. Ana Souza",
  email: "ana@clinica.com",
  perfil: "PROFISSIONAL",
  profissao: "DENTISTA",
  ativo: true,
  acessoSistema: false,
  areasPermitidas: ["ODONTOLOGIA"],
};
const legadoSemAreas = {
  ...dentistaSemLogin,
  id: "legado-1",
  nome: "Dr. Legado Migrado",
  acessoSistema: true,
  areasPermitidas: [],
};
const harmonizadora = {
  id: "harm-1",
  nome: "Dra. Bia Harmonizadora",
  perfil: "PROFISSIONAL",
  profissao: "BIOMEDICO",
  ativo: true,
  acessoSistema: false,
  areasPermitidas: ["HARMONIZACAO"],
};

// ---------------------------------------------------------------------
// 1) Profissionais por área / sem login / legado
// ---------------------------------------------------------------------

test("profissional sem login aparece na própria área e não vaza para a outra", () => {
  assert.equal(profissionalAtendeArea(dentistaSemLogin, "ODONTOLOGIA"), true);
  assert.equal(profissionalAtendeArea(dentistaSemLogin, "HARMONIZACAO"), false);
  assert.equal(profissionalAtendeArea(harmonizadora, "HARMONIZACAO"), true);
  assert.equal(profissionalAtendeArea(harmonizadora, "ODONTOLOGIA"), false);
  assert.equal(comFlagsProfissional(dentistaSemLogin, "ODONTOLOGIA").semLogin, true);
});

test("legado com areasPermitidas vazio aparece nas DUAS áreas (não some)", () => {
  assert.equal(profissionalAtendeArea(legadoSemAreas, "ODONTOLOGIA"), true);
  assert.equal(profissionalAtendeArea(legadoSemAreas, "HARMONIZACAO"), true);
  assert.equal(
    profissionalAtendeArea({ ...legadoSemAreas, areasPermitidas: undefined }, "ODONTOLOGIA"),
    true,
  );
});

test("ADMIN sem a área gravada não é curinga; inativo e perfil administrativo fora", () => {
  const admin = { ...dentistaSemLogin, perfil: "ADMIN", profissao: "ADMINISTRADOR", areasPermitidas: ["HARMONIZACAO"] };
  assert.equal(profissionalAtendeArea(admin, "ODONTOLOGIA"), false);
  assert.equal(profissionalAtendeArea({ ...dentistaSemLogin, ativo: false }, "ODONTOLOGIA"), false);
  assert.equal(
    profissionalAtendeArea({ ...dentistaSemLogin, perfil: "RECEPCIONISTA" }, "ODONTOLOGIA"),
    false,
  );
});

test("nome demo/teste não exclui da lista; só nunca vira padrão", () => {
  const teste = { ...dentistaSemLogin, nome: "Profissional Teste", email: "teste@clinica.com" };
  assert.equal(profissionalAtendeArea(teste, "ODONTOLOGIA"), true);
  assert.equal(profissionalPodeSerPadrao(teste, "ODONTOLOGIA"), false);
  assert.equal(profissionalPodeSerPadrao(dentistaSemLogin, "ODONTOLOGIA"), true);
});

test("where dos seletores: área OU legado vazio, sem filtrar acessoSistema", () => {
  const where = whereProfissionaisDaArea("ODONTOLOGIA");
  assert.deepEqual(where.OR, [
    { areasPermitidas: { has: "ODONTOLOGIA" } },
    { areasPermitidas: { isEmpty: true } },
  ]);
  assert.equal(where.ativo, true);
  assert.deepEqual(where.perfil, { in: ["ADMIN", "PROFISSIONAL"] });
  assert.equal("acessoSistema" in where, false);
});

test("listarProfissionaisClinica devolve sem login e legado com flags", async () => {
  const cliente = {
    usuario: {
      findMany: async ({ where }) => {
        // O where precisa carregar a regra (senão o banco esconde).
        assert.ok(where.OR.some((item) => item.areasPermitidas?.isEmpty === true));
        return [dentistaSemLogin, legadoSemAreas, harmonizadora];
      },
    },
  };
  const odonto = await listarProfissionaisClinica(cliente, { areaSistema: "ODONTOLOGIA" });
  assert.deepEqual(odonto.map((item) => item.id), ["dentista-1", "legado-1"]);
  assert.equal(odonto[0].semLogin, true);
  const harm = await listarProfissionaisClinica(cliente, { areaSistema: "HARMONIZACAO" });
  assert.deepEqual(harm.map((item) => item.id), ["legado-1", "harm-1"]);
});

test("prescritores: dentista sem login selecionável, registro incompleto sinalizado", async () => {
  const cliente = {
    usuario: {
      findMany: async ({ where }) => {
        assert.equal(where.profissao, "DENTISTA");
        assert.ok(where.OR.some((item) => item.areasPermitidas?.isEmpty === true));
        assert.equal("acessoSistema" in where, false);
        return [
          {
            ...dentistaSemLogin,
            conselhoProfissional: "CRO",
            numeroRegistroProfissional: "12345",
            ufRegistroProfissional: "GO",
          },
          { ...legadoSemAreas, conselhoProfissional: null, numeroRegistroProfissional: null },
        ];
      },
    },
  };
  const lista = await listarProfissionaisPrescritores(cliente);
  assert.equal(lista.length, 2);
  assert.equal(lista[0].semLogin, true);
  assert.equal(lista[0].registroCompleto, true);
  assert.equal(lista[1].registroCompleto, false);
});

// ---------------------------------------------------------------------
// 2) Seed de tipos/modelos (atestado das duas áreas)
// ---------------------------------------------------------------------

function clienteFakeDocumentos(tiposIniciais = []) {
  const tipos = [...tiposIniciais];
  const modelos = [];
  const versoes = [];
  const medicamentos = [];
  let sequencia = 0;
  const cliente = {
    tipoDocumento: {
      // Varredura 12: seed também procura por nome/OR (recibo).
      findFirst: async ({ where }) =>
        tipos.find((item) =>
          where.OR
            ? where.OR.some(
                (cond) =>
                  (cond.codigo && item.codigo === cond.codigo) ||
                  (cond.nome && item.nome === cond.nome),
              )
            : item.codigo === where.codigo,
        ) || null,
      create: async ({ data }) => {
        const criado = { id: `tipo-${++sequencia}`, ativo: true, deletedAt: null, ...data };
        tipos.push(criado);
        return criado;
      },
      update: async ({ where, data }) => {
        const tipo = tipos.find((item) => item.id === where.id);
        Object.assign(tipo, data);
        return tipo;
      },
    },
    modeloDocumento: {
      // Varredura 12: padrão identificado por nome padrão + tipo.
      findFirst: async ({ where }) =>
        modelos.find(
          (item) =>
            (where.nome === undefined || item.nome === where.nome) &&
            (where.tipoDocumentoId === undefined ||
              item.tipoDocumentoId === where.tipoDocumentoId) &&
            (where.OR
              ? where.OR.some((cond) => item.areaSistema === cond.areaSistema)
              : where.areaSistema === undefined ||
                item.areaSistema === where.areaSistema),
        ) || null,
      update: async ({ where, data }) => {
        const modelo = modelos.find((item) => item.id === where.id);
        Object.assign(modelo, data);
        return modelo;
      },
      create: async ({ data }) => {
        const criado = { id: `modelo-${++sequencia}`, ativo: true, deletedAt: null, ...data };
        modelos.push(criado);
        return criado;
      },
    },
    modeloDocumentoVersao: {
      create: async ({ data }) => {
        versoes.push(data);
        return data;
      },
    },
    medicamentoCatalogo: {
      findMany: async ({ where } = {}) =>
        medicamentos.filter(
          (item) =>
            (where.areaSistema === undefined ||
              item.areaSistema === where.areaSistema) &&
            (where.fonte === undefined || item.fonte === where.fonte),
        ),
      upsert: async ({ where, update, create }) => {
        const existente = medicamentos.find(
          (item) => item.chaveNormalizada === where.chaveNormalizada,
        );
        if (existente) return Object.assign(existente, update);
        const criado = { id: `med-${++sequencia}`, ...create };
        medicamentos.push(criado);
        return criado;
      },
    },
    $transaction: async (fn) => fn(cliente),
  };
  return { cliente, tipos, modelos, versoes, medicamentos };
}

test("clínica nova/migrada sem tipos: seed cria atestado das duas áreas e demais", async () => {
  const { cliente, tipos, modelos, versoes } = clienteFakeDocumentos();
  await garantirEstruturasDocumentosClinica(cliente);
  const codigos = tipos.map((item) => item.codigo);
  for (const codigo of [
    "RECEITUARIO_ODONTOLOGICO",
    "FORMULA_ODONTOLOGICA",
    "SOLICITACAO_EXAMES_CIRURGIAS_ODONTOLOGICAS",
    CODIGO_TIPO_ATESTADO_ODONTOLOGICO,
    CODIGO_TIPO_ATESTADO_HARMONIZACAO,
    // Varredura 10: receita da Harmonização entrou no seed.
    "RECEITUARIO_HARMONIZACAO",
    // Varredura 12: seed completo nas duas áreas (exames Harmonização,
    // consentimento e declaração nas duas, recibo).
    "SOLICITACAO_EXAMES_HARMONIZACAO",
    "TERMO_CONSENTIMENTO_ODONTOLOGICO",
    "TERMO_CONSENTIMENTO_HARMONIZACAO",
    "DECLARACAO_COMPARECIMENTO_ODONTOLOGICA",
    "DECLARACAO_COMPARECIMENTO_HARMONIZACAO",
    "RECIBO_PAGAMENTO",
  ]) {
    assert.ok(codigos.includes(codigo), `tipo ${codigo} deveria existir`);
  }
  // 11 definições padrão + recibo nas duas áreas (varredura 12).
  assert.equal(modelos.length, 13);
  assert.equal(versoes.length, 13);
  const atestadoOdonto = tipos.find((item) => item.codigo === CODIGO_TIPO_ATESTADO_ODONTOLOGICO);
  assert.equal(atestadoOdonto.areaSistema, "ODONTOLOGIA");
  const atestadoHarm = tipos.find((item) => item.codigo === CODIGO_TIPO_ATESTADO_HARMONIZACAO);
  assert.equal(atestadoHarm.areaSistema, "HARMONIZACAO");
});

test("seed é idempotente: segunda execução não duplica tipo nem modelo", async () => {
  const { cliente, tipos, modelos } = clienteFakeDocumentos();
  await garantirEstruturasDocumentosClinica(cliente);
  await garantirEstruturasDocumentosClinica(cliente);
  assert.equal(tipos.length, 12);
  assert.equal(modelos.length, 13);
});

test("tipo legado inativo/excluído/sem área é reativado e corrigido pelo código", async () => {
  const { cliente, tipos } = clienteFakeDocumentos([
    {
      id: "tipo-legado",
      codigo: CODIGO_TIPO_ATESTADO_ODONTOLOGICO,
      areaSistema: null,
      ativo: false,
      deletedAt: new Date(),
    },
  ]);
  await garantirEstruturasDocumentosClinica(cliente);
  const atestado = tipos.find((item) => item.codigo === CODIGO_TIPO_ATESTADO_ODONTOLOGICO);
  assert.equal(atestado.id, "tipo-legado");
  assert.equal(atestado.areaSistema, "ODONTOLOGIA");
  assert.equal(atestado.ativo, true);
  assert.equal(atestado.deletedAt, null);
});

test("definições cobrem atestado nas duas áreas com modelo padrão", () => {
  assert.equal(DEFINICOES_DOCUMENTOS_PRESCRITOR.ATESTADO.areaSistema, "ODONTOLOGIA");
  assert.equal(DEFINICOES_DOCUMENTOS_PRESCRITOR.ATESTADO_HARMONIZACAO.areaSistema, "HARMONIZACAO");
});

// ---------------------------------------------------------------------
// 3) Identidade da clínica (sem genérico, sem Formosa presumido)
// ---------------------------------------------------------------------

test("nome real do tenant vence nomeSistema genérico", () => {
  const identidade = resolverIdentidadeClinica({
    tenant: { nome: "Clínica Exemplo Real", nomeSistema: "Sistema da clínica" },
    configuracaoClinica: { nomeSistema: "Sistema da clínica" },
    areaSistema: "ODONTOLOGIA",
  });
  assert.equal(identidade.nome, "Clínica Exemplo Real");
  assert.equal(identidade.subtituloArea, "Odontologia");
  assert.equal(identidade.linhaContato, null);
});

test("tema vence tenant; marca antiga não é nome; sem nome real cai no genérico", () => {
  assert.equal(
    resolverIdentidadeClinica({
      tenant: { nome: "Tenant", tema: { nomeExibicao: "Nome do Tema" } },
    }).nome,
    "Nome do Tema",
  );
  assert.equal(
    resolverIdentidadeClinica({ tenant: { nomeSistema: "Marcella ERP" } }).nome,
    "Sistema da clínica",
  );
  assert.equal(resolverIdentidadeClinica({}).nome, "Sistema da clínica");
});

test("contato só com dado real: sem cadastro, nada de Formosa", () => {
  const semCadastro = resolverIdentidadeClinica({
    tenant: { nome: "Clínica Exemplo Real" },
    areaSistema: "HARMONIZACAO",
  });
  assert.equal(semCadastro.linhaContato, null);
  assert.equal(semCadastro.cidade, null);
  assert.equal(semCadastro.subtituloArea, "Harmonização Facial");

  const completa = resolverIdentidadeClinica({
    tenant: { nome: "Clínica Exemplo Real" },
    configuracaoClinica: {
      endereco: "Rua Exemplo, 100",
      cidade: "Cidade Exemplo",
      estado: "uf",
      telefone: "(61) 90000-0000",
      cnpj: "00.000.000/0001-00",
    },
  });
  assert.match(completa.linhaContato, /Rua Exemplo, 100/);
  assert.match(completa.linhaContato, /Cidade Exemplo - UF/);
  assert.match(completa.linhaContato, /CNPJ: 00\.000\.000\/0001-00/);
  assert.doesNotMatch(completa.linhaContato, /Formosa/);
});

test("HTML do atestado: nome real + subtítulo, sem Formosa nem genérico", () => {
  const identidade = resolverIdentidadeClinica({
    tenant: { nome: "Clínica Exemplo Real", nomeSistema: "Sistema da clínica" },
    areaSistema: "ODONTOLOGIA",
  });
  const html = montarHtmlDocumentoPrescritor({
    prescricao: {
      tipo: "ATESTADO",
      conteudoLivre: "Atesto o atendimento realizado.",
      observacoes: null,
      itens: [{ tipo: "ATESTADO", nome: "Atendimento", instrucoes: "1 dia" }],
      paciente: { nome: "Paciente Exemplo" },
    },
    profissional: {
      nome: "Dra. Ana Souza",
      conselhoProfissional: "CRO",
      numeroRegistroProfissional: "12345",
      ufRegistroProfissional: "GO",
    },
    codigoVerificacao: "ABC123",
    emitidaEm: new Date("2026-12-14T12:00:00Z"),
    nomeClinica: identidade.nome,
    identidadeClinica: identidade,
  });
  assert.match(html, /Clínica Exemplo Real/);
  assert.match(html, /Odontologia/);
  assert.doesNotMatch(html, /Formosa/);
  assert.doesNotMatch(html, /Sistema da clínica/);
});

test("geradores backend do prescritor/documentos sem cidade presumida", () => {
  for (const arquivo of [
    "../src/services/documentos-prescritor-odontologico.service.js",
    "../src/services/emissao-prescricao-odontologica.service.js",
    "../src/controllers/documentos-pacientes.controller.js",
    "../src/controllers/assinatura-digital-documentos.controller.js",
  ]) {
    assert.doesNotMatch(ler(arquivo), /["'`]Formosa/, arquivo);
  }
});

test("migration varredura 8: identidade + backfill de áreas idempotente", () => {
  const sql = ler(
    "../prisma/migrations/20261214_varredura8_profissionais_identidade_atestado/migration.sql",
  );
  for (const coluna of ["nomeClinica", "endereco", "telefone", "cnpj", "cidade", "estado"]) {
    assert.match(sql, new RegExp(`"${coluna}"`), coluna);
  }
  assert.match(sql, /IF NOT EXISTS/);
  assert.match(sql, /ODONTOLOGIA/);
  assert.match(sql, /HARMONIZACAO/);
});
