// Varredura 12 — Frente 1/4 (backend modelos/documentos/auditoria):
// modelo Ambas, filtro de área único sem inferência por nome, seed
// completo nas duas áreas sem engolir erro nem sobrescrever edição,
// prévia com HTML do modelo escolhido, regra dura do prescritor via
// Documentos, título/snapshot sem "SEM PRESCRITOR", histórico sem
// "Modelo removido" e auditoria de baixa/devolução + rascunho.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import { criarClienteMultiarea } from "../src/lib/prisma-multiarea.js";
import { executarComContextoArea } from "../src/lib/contexto-area-requisicao.js";
import {
  DEFINICOES_DOCUMENTOS_PRESCRITOR,
  garantirModelosPadraoArea,
} from "../src/services/seed-documentos-prescritor.js";
import {
  documentoExigePrescritor,
  montarPreviaDocumento,
  nomeModeloDocumento,
  profissionalTemRegistroPrescritor,
} from "../src/controllers/documentos-pacientes.controller.js";
import { limparTituloSemPrescritor } from "../src/services/prescritor-odontologico.service.js";
import { auditoriaVisivelNaArea } from "../src/controllers/auditoria.controller.js";
import {
  montarDescricaoAuditoriaGeral,
  resumirEstoqueEvolucaoAuditoria,
} from "../src/middlewares/auditoria-geral.middleware.js";

const ler = (caminho) => readFile(new URL(caminho, import.meta.url), "utf8");

// ---------- Schema + migration Ambas ----------

test("schema: ModeloDocumento.areaSistema anulável sem default HARMONIZACAO", async () => {
  const schema = await ler("../prisma/schema.prisma");
  const bloco = schema.slice(schema.indexOf("model ModeloDocumento {"));
  assert.match(bloco, /areaSistema AreaSistema\?/);
  assert.doesNotMatch(
    bloco.slice(0, bloco.indexOf("@@map")),
    /areaSistema AreaSistema @default\(HARMONIZACAO\)/,
  );
});

test("migration varredura12: anulável, reparo por tipo/código, genérico vira Ambas, nada apagado", async () => {
  const sql = await ler(
    "../prisma/migrations/20261215_varredura12_modelo_ambas/migration.sql",
  );
  assert.match(sql, /ALTER COLUMN "areaSistema" DROP NOT NULL/);
  assert.match(sql, /ALTER COLUMN "areaSistema" DROP DEFAULT/);
  assert.match(sql, /t\."areaSistema" IS NOT NULL/); // área do tipo prova
  assert.match(sql, /%ODONTOLOG%/); // código inequívoco
  assert.match(sql, /SET "areaSistema" = NULL/); // genérico vira Ambas
  assert.doesNotMatch(sql, /DELETE FROM|DROP TABLE/i);
});

// ---------- Proxy multi-área: modelo ativa ou Ambas ----------

function clienteFakeMultiarea() {
  const chamadas = [];
  const delegate = (modelo) =>
    new Proxy(
      {},
      {
        get: (_alvo, operacao) => async (args) => {
          chamadas.push({ modelo, operacao: String(operacao), args });
          return operacao === "count" ? 1 : [];
        },
      },
    );
  return {
    chamadas,
    modeloDocumento: delegate("modeloDocumento"),
    modeloDocumentoVersao: delegate("modeloDocumentoVersao"),
    documentoEmitido: delegate("documentoEmitido"),
  };
}

test("proxy: modeloDocumento lista área ativa + Ambas (null), cria Ambas explícito", async () => {
  const fake = clienteFakeMultiarea();
  const prisma = criarClienteMultiarea(fake);
  await executarComContextoArea("ODONTOLOGIA", async () => {
    await prisma.modeloDocumento.findMany({ where: { ativo: true } });
    await prisma.modeloDocumento.create({
      data: { nome: "Termo compartilhado", areaSistema: null },
    });
    await prisma.modeloDocumento.create({ data: { nome: "Só odonto" } });
    await prisma.modeloDocumentoVersao.findMany({
      where: { modeloId: "m1" },
    });
  });
  const [lista, ambas, ativa, versoes] = fake.chamadas;
  assert.deepEqual(lista.args.where.AND, [
    { OR: [{ areaSistema: "ODONTOLOGIA" }, { areaSistema: null }] },
  ]);
  assert.equal(ambas.args.data.areaSistema, null);
  assert.equal(ativa.args.data.areaSistema, "ODONTOLOGIA");
  assert.deepEqual(versoes.args.where.AND, [
    {
      modelo: {
        OR: [{ areaSistema: "ODONTOLOGIA" }, { areaSistema: null }],
      },
    },
  ]);
});

test("proxy: documento emitido aceita modelo Ambas na validação de área", async () => {
  const fake = clienteFakeMultiarea();
  const prisma = criarClienteMultiarea(fake);
  await executarComContextoArea("HARMONIZACAO", async () => {
    await prisma.documentoEmitido.create({
      data: { modeloId: "modelo-ambas", titulo: "Termo" },
    });
  });
  const contagem = fake.chamadas.find((c) => c.operacao === "count");
  assert.ok(contagem, "validou o modelo");
  assert.deepEqual(contagem.args.where.OR, [
    { areaSistema: "HARMONIZACAO" },
    { areaSistema: null },
  ]);
});

// ---------- Seed completo ----------

function corresponde(registro, where = {}) {
  return Object.entries(where).every(([campo, valor]) => {
    if (campo === "OR") return valor.some((cond) => corresponde(registro, cond));
    if (campo === "AND") return valor.every((cond) => corresponde(registro, cond));
    return registro[campo] === valor;
  });
}

function clienteFakeSeed({ tipos = [], modelos = [] } = {}) {
  let seq = 0;
  const estado = { tipos: [...tipos], modelos: [...modelos], versoes: [] };
  const colecao = (nome) => ({
    findFirst: async ({ where } = {}) =>
      estado[nome].find((r) => corresponde(r, where)) || null,
    create: async ({ data }) => {
      const registro = { id: `${nome}-${++seq}`, deletedAt: null, ...data };
      estado[nome].push(registro);
      return registro;
    },
    update: async ({ where, data }) => {
      const registro = estado[nome].find((r) => r.id === where.id);
      Object.assign(registro, data);
      return registro;
    },
  });
  estado.medicamentos = [];
  const cliente = {
    estado,
    tipoDocumento: colecao("tipos"),
    modeloDocumento: colecao("modelos"),
    modeloDocumentoVersao: colecao("versoes"),
    medicamentoCatalogo: {
      findMany: async ({ where } = {}) =>
        estado.medicamentos.filter((r) => corresponde(r, where)),
      upsert: async ({ where, update, create }) => {
        const existente = estado.medicamentos.find(
          (r) => r.chaveNormalizada === where.chaveNormalizada,
        );
        if (existente) return Object.assign(existente, update);
        const registro = { id: `med-${++seq}`, ...create };
        estado.medicamentos.push(registro);
        return registro;
      },
    },
    $transaction: async (cb) => cb(cliente),
  };
  return cliente;
}

const NOMES_PADRAO = {
  ODONTOLOGIA: [
    "Atestado Odontológico Padrão",
    "Receituário Odontológico Padrão",
    "Fórmula Odontológica Padrão",
    "Solicitação de Exames e Cirurgias Odontológicas Padrão",
    "Termo de Consentimento Odontológico Padrão",
    "Declaração de Comparecimento Odontológica Padrão",
    "Recibo de Pagamento Padrão",
  ],
  HARMONIZACAO: [
    "Atestado de Harmonização Facial Padrão",
    "Receituário de Harmonização Facial Padrão",
    "Solicitação de Exames de Harmonização Facial Padrão",
    "Termo de Consentimento de Harmonização Facial Padrão",
    "Declaração de Comparecimento de Harmonização Facial Padrão",
    "Recibo de Pagamento Padrão",
  ],
};

test("seed completo nas duas áreas, idempotente, sem duplicar", async () => {
  for (const area of ["ODONTOLOGIA", "HARMONIZACAO"]) {
    const cliente = clienteFakeSeed();
    await garantirModelosPadraoArea(cliente, area);
    await garantirModelosPadraoArea(cliente, area);
    const nomes = cliente.estado.modelos
      .filter((m) => m.areaSistema === area && m.ativo && !m.deletedAt)
      .map((m) => m.nome)
      .sort();
    assert.deepEqual(nomes, [...NOMES_PADRAO[area]].sort(), area);
    // Cada modelo padrão tem versão 1 registrada.
    assert.equal(cliente.estado.versoes.length, NOMES_PADRAO[area].length);
  }
});

test("seed: modelo customizado da clínica não substitui nem é sobrescrito; padrão editado idem", async () => {
  const cliente = clienteFakeSeed();
  await garantirModelosPadraoArea(cliente, "ODONTOLOGIA");
  const atestado = cliente.estado.modelos.find(
    (m) => m.nome === "Atestado Odontológico Padrão",
  );
  // Clínica editou o padrão (versão 2, conteúdo próprio).
  atestado.conteudoHtml = "<p>ATESTADO DA CLÍNICA {{atestado.texto}}</p>";
  atestado.versaoAtual = 2;
  // E tem modelo customizado do mesmo tipo.
  cliente.estado.modelos.push({
    id: "custom-1",
    nome: "Atestado da Dra. Marcella",
    tipoDocumentoId: atestado.tipoDocumentoId,
    areaSistema: "ODONTOLOGIA",
    conteudoHtml: "<p>custom</p>",
    ativo: true,
    deletedAt: null,
    versaoAtual: 1,
  });
  await garantirModelosPadraoArea(cliente, "ODONTOLOGIA");
  const depois = cliente.estado.modelos.filter(
    (m) => m.nome === "Atestado Odontológico Padrão",
  );
  assert.equal(depois.length, 1, "não duplicou o padrão");
  assert.match(depois[0].conteudoHtml, /ATESTADO DA CLÍNICA/);
  assert.equal(depois[0].versaoAtual, 2, "edição da clínica preservada");
});

test("seed: falha vira erro visível com código, nunca lista vazia silenciosa", async () => {
  const cliente = clienteFakeSeed();
  cliente.tipoDocumento.findFirst = async () => {
    throw new Error("banco fora do ar");
  };
  await assert.rejects(
    () => garantirModelosPadraoArea(cliente, "HARMONIZACAO"),
    (erro) => erro.codigo === "SEED_MODELOS_PADRAO_FALHOU" && erro.status === 500,
  );
  for (const arquivo of [
    "../src/controllers/modelos-documentos.controller.js",
    "../src/controllers/documentos-pacientes.controller.js",
  ]) {
    const fonte = await ler(arquivo);
    assert.doesNotMatch(fonte, /garantir\w+\([^)]*\)\.catch\(\(\) => null\)/s, arquivo);
    assert.match(fonte, /garantirModelosPadraoArea/, arquivo);
  }
});

test("definições padrão: consentimento/declaração/exames com textos aprovados", () => {
  const consentimento = DEFINICOES_DOCUMENTOS_PRESCRITOR.CONSENTIMENTO;
  assert.match(consentimento.conteudoHtml, /TERMO DE CONSENTIMENTO LIVRE E ESCLARECIDO/);
  assert.match(consentimento.conteudoHtml, /\{\{consentimento\.procedimento\}\}/);
  assert.equal(consentimento.dadosModelo("t").exigeAssinaturaPaciente, true);
  const declaracao =
    DEFINICOES_DOCUMENTOS_PRESCRITOR.DECLARACAO_COMPARECIMENTO_HARMONIZACAO;
  assert.match(declaracao.conteudoHtml, /DECLARAÇÃO DE COMPARECIMENTO/);
  assert.match(declaracao.conteudoHtml, /compareceu à/);
  assert.doesNotMatch(declaracao.conteudoHtml, /afastamento/i);
  const exames = DEFINICOES_DOCUMENTOS_PRESCRITOR.EXAME_HARMONIZACAO;
  assert.match(exames.conteudoHtml, /\{\{solicitacao\.itens\}\}/);
});

// ---------- Filtro único / área explícita (fonte) ----------

test("controllers de modelos/documentos: sem inferência por nome escondendo modelo", async () => {
  for (const arquivo of [
    "../src/controllers/modelos-documentos.controller.js",
    "../src/controllers/documentos-pacientes.controller.js",
  ]) {
    const fonte = await ler(arquivo);
    assert.doesNotMatch(fonte, /inferirAreaInequivocaPorTexto|registroLegadoDeOutraArea|modeloDeOutraArea/, arquivo);
  }
  const modelos = await ler("../src/controllers/modelos-documentos.controller.js");
  assert.match(modelos, /resolverEscopoArea/); // área gravada explicitamente
  assert.match(modelos, /LIMITE_MAXIMO_MODELOS = 1000/); // sem teto silencioso de 100
  assert.match(modelos, /limiteMaximo/);
});

// ---------- Prévia do modelo escolhido ----------

test("prévia: HTML é o do modelo de atestado selecionado, nunca declaração genérica", () => {
  const modeloAtestado = {
    id: "m-atestado",
    nome: "Atestado Odontológico Padrão",
    versaoAtual: 1,
    parametros: ["paciente.nome", "atestado.texto", "atestado.periodo"],
    conteudoHtml:
      "<h1>ATESTADO ODONTOLÓGICO</h1><p>{{paciente.nome}}</p><div>{{atestado.texto}}</div><p>{{atestado.periodo}}</p>",
    tipoDocumento: { nome: "Atestado Odontológico", codigo: "ATESTADO_ODONTOLOGICO" },
  };
  const previa = montarPreviaDocumento({
    modelo: modeloAtestado,
    paciente: { nome: "Paciente Teste", cpf: "000" },
    profissional: { nome: "Dra. Teste", conselhoProfissional: "CRO", numeroRegistroProfissional: "123" },
    camposAdicionais: { "atestado.texto": "Necessita repouso." },
  });
  assert.match(previa.conteudoHtml, /ATESTADO ODONTOLÓGICO/);
  assert.match(previa.conteudoHtml, /Necessita repouso\./);
  assert.doesNotMatch(previa.conteudoHtml, /compareceu|COMPARECIMENTO/i);
  assert.equal(previa.modeloNome, "Atestado Odontológico Padrão");
  // Período do atestado é opcional (varredura 13): vazio omite,
  // não bloqueia nem fica marcador no documento.
  assert.deepEqual(previa.camposFaltantes, []);
  assert.doesNotMatch(previa.conteudoHtml, /\{\{atestado\.periodo\}\}/);
});

// ---------- Regra dura do prescritor via Documentos ----------

test("receita/atestado exigem prescritor com conselho+número; declaração não", () => {
  assert.equal(
    documentoExigePrescritor({ tipoDocumento: { codigo: "ATESTADO_HARMONIZACAO", categoriaDocumento: "Atestado" } }),
    true,
  );
  assert.equal(
    documentoExigePrescritor({ tipoDocumento: { codigo: "RECEITUARIO_ODONTOLOGICO", categoriaDocumento: "Receita" } }),
    true,
  );
  assert.equal(
    documentoExigePrescritor({ tipoDocumento: { codigo: "DECLARACAO_COMPARECIMENTO_ODONTOLOGICA", categoriaDocumento: "Comprovante" } }),
    false,
  );
  assert.equal(
    profissionalTemRegistroPrescritor({ conselhoProfissional: "CRO", numeroRegistroProfissional: "123" }),
    true,
  );
  assert.equal(
    profissionalTemRegistroPrescritor({ conselhoProfissional: "CRO", numeroRegistroProfissional: "" }),
    false,
  );
  assert.equal(profissionalTemRegistroPrescritor(null), false);
});

// ---------- Título/snapshot e histórico ----------

test("título com prescritor selecionado nunca salva SEM PRESCRITOR", () => {
  const profissional = { id: "p1", nome: "Dra. Teste" };
  assert.equal(
    limparTituloSemPrescritor("Receita — SEM PRESCRITOR", profissional),
    "Receita",
  );
  assert.equal(limparTituloSemPrescritor("SEM PRESCRITOR", profissional), null);
  assert.equal(
    limparTituloSemPrescritor("Receita — SEM PRESCRITOR", null),
    "Receita — SEM PRESCRITOR",
  );
});

test("histórico: nome do modelo vem do snapshot, sem Modelo removido", () => {
  assert.equal(
    nomeModeloDocumento({
      modelo: null,
      dadosSnapshot: { modeloNome: "Atestado Odontológico Padrão" },
    }),
    "Atestado Odontológico Padrão",
  );
  assert.equal(
    nomeModeloDocumento({
      modelo: null,
      dadosSnapshot: {
        emissaoPrescricaoOdontologica: {
          documento: { modeloNome: "Receituário Odontológico Padrão" },
        },
      },
    }),
    "Receituário Odontológico Padrão",
  );
  assert.equal(
    nomeModeloDocumento({ modelo: { nome: "Atual" }, dadosSnapshot: {} }),
    "Atual",
  );
});

test("cancelar/assinar documento sincroniza prescrição (fonte)", async () => {
  const documentos = await ler("../src/controllers/documentos-pacientes.controller.js");
  assert.match(documentos, /prescricaoOdontologica\.updateMany/);
  assert.match(documentos, /status: "CANCELADA"/);
  const a1 = await ler("../src/controllers/assinatura-digital-documentos.controller.js");
  assert.match(a1, /prescricaoOdontologica\.updateMany/);
  assert.match(a1, /status: "ASSINADA"/);
});

// ---------- Auditoria ----------

test("auditoria: legado sem área da outra área não vaza; genérico fica", () => {
  const legadoOdonto = {
    modulo: "DOCUMENTOS_PACIENTE",
    descricao: "Atestado Odontológico emitido para Paciente.",
    dadosNovos: {},
  };
  assert.equal(auditoriaVisivelNaArea(legadoOdonto, "HARMONIZACAO"), false);
  assert.equal(auditoriaVisivelNaArea(legadoOdonto, "ODONTOLOGIA"), true);
  const generico = {
    modulo: "DOCUMENTOS_PACIENTE",
    descricao: "Declaração de comparecimento emitida para Paciente.",
    dadosNovos: {},
  };
  assert.equal(auditoriaVisivelNaArea(generico, "HARMONIZACAO"), true);
  assert.equal(auditoriaVisivelNaArea(generico, "ODONTOLOGIA"), true);
});

test("auditoria: baixa e devolução da evolução com produto e quantidade", () => {
  const baixa = montarDescricaoAuditoriaGeral({
    caminho: "/api/evolucoes/evo-1/finalizar",
    metodo: "POST",
    usuarioNome: "Diego",
    corpoResposta: {
      titulo: "Clareamento",
      baixaEstoque: {
        itens: [{ produtoNome: "Gel clareador", quantidade: "2.000" }],
        pendencias: [
          {
            produtoNome: "Barreira gengival",
            quantidadeBaixada: "0.000",
            quantidadeFaltante: "1.000",
          },
        ],
      },
    },
    corpoRequisicao: {},
  });
  assert.match(baixa.descricao, /Baixa de estoque: Gel clareador × 2/);
  assert.match(baixa.descricao, /Pendência de estoque: Barreira gengival/);
  assert.equal(baixa.dadosResumo.baixaEstoqueItens[0].produtoNome, "Gel clareador");

  const devolucao = resumirEstoqueEvolucaoAuditoria({
    cancelamento: {
      estoqueEstornado: true,
      itensDevolvidos: [{ produtoNome: "Gel clareador", quantidade: "2" }],
    },
  });
  assert.match(devolucao.detalhe, /Devolução ao estoque: Gel clareador × 2/);
});

test("auditoria: rascunho de receita tem entrada nomeada com paciente", () => {
  const montada = montarDescricaoAuditoriaGeral({
    caminho: "/api/pacientes/pac-1/odontologia/prescricoes",
    metodo: "POST",
    usuarioNome: "Diego",
    corpoResposta: {
      prescricao: {
        tipo: "RECEITA",
        status: "RASCUNHO",
        titulo: "Receita",
        profissionalId: "prof-1",
        paciente: { nome: "Paciente Teste" },
        profissional: { nome: "Dra. Teste" },
      },
    },
    corpoRequisicao: { tipo: "RECEITA" },
  });
  assert.equal(montada.modulo, "PRESCRICOES");
  assert.equal(montada.entidade, "receita");
  assert.match(montada.descricao, /salvou rascunho de receita para Paciente Teste/);
  assert.equal(montada.dadosResumo.statusPrescricao, "RASCUNHO");
});

test("modelo Ambas pela tela: null explícito e 'AMBAS' viram Ambas, nunca área ativa", async () => {
  const { resolverEscopoArea } = await import("../src/lib/escopo-area.js");
  assert.equal(
    resolverEscopoArea({ entrada: { areaSistema: null }, areaAtiva: "ODONTOLOGIA", criacao: true }),
    null,
  );
  assert.equal(
    resolverEscopoArea({ entrada: { areaSistema: "AMBAS" }, areaAtiva: "HARMONIZACAO", criacao: true }),
    null,
  );
  assert.equal(
    resolverEscopoArea({ entrada: {}, areaAtiva: "ODONTOLOGIA", criacao: true }),
    "ODONTOLOGIA",
  );
  const tela = await ler("../../frontend/src/pages/ModelosDocumentos/index.tsx");
  assert.doesNotMatch(tela, /"AMBAS" \? null/);
});

test("auditoria de estoque resolve nome do produto pelo produtoId", async () => {
  const evolucao = await ler("../src/controllers/evolucao.controller.js");
  assert.match(evolucao, /itensEstoqueComNome/);
  assert.match(evolucao, /cliente\.produto\.findMany/);
  assert.match(evolucao, /nomes\.get\(produtoId\)/);
});
