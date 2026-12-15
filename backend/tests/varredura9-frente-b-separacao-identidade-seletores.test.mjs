// Varredura 9 — Frente B: separação de áreas, identidade/registro
// profissional e seletores sem padrão indevido.
//
// Defeitos cobertos (um teste por defeito):
// 3) Bloqueio Odonto legado na agenda Harmonização; formas/modelos
//    Odonto/Ambas em Harmonização sem selo/filtro; placeholder de
//    harmonização no orçamento Odonto; origem da produção oferecendo
//    Harmonização em Odontologia.
// 4) Registro "Não informado" apesar de CRO/CRBM; cabeçalho parcial
//    (atestado/anamnese Harmonização sem subtítulo/responsável;
//    endereço/telefone/CNPJ sem prova quando cadastrados).
// 5) Forma do orçamento trocando sozinha (valor=nome colidia) e
//    opções sem área; fechamento pré-selecionando demo; prescritor
//    pré-selecionando o único profissional/logado.

import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

import {
  bloqueioDeOutraArea,
  comSeloEscopoArea,
  inferirAreaInequivocaPorTexto,
  registroLegadoDeOutraArea,
} from "../src/lib/escopo-area.js";
import { SELECAO_PROFISSIONAL_SELETOR } from "../src/lib/profissionais-area.js";
import { origensProducaoDaArea } from "../src/services/consulta-producao-profissional.service.js";
import { resolverIdentidadeClinica } from "../src/utils/nome-sistema.js";
import { montarRegistroProfissional } from "../src/utils/registro-profissional.js";
import {
  DEFINICOES_DOCUMENTOS_PRESCRITOR,
  garantirEstruturaDocumentoPrescritor,
} from "../src/services/seed-documentos-prescritor.js";
import { validarFormaPagamentoCadastrada } from "../src/services/orcamento-unificado.service.js";

const ler = (caminho) => readFileSync(new URL(caminho, import.meta.url), "utf8");

// --- 3) Separação ---------------------------------------------------

test("bloqueio legado 'Odonto' (areaSistema null) não entra na Harmonização", () => {
  const bloqueio = { titulo: "TESTE VARREDURA 4 Bloqueio Odonto", areaSistema: null };
  assert.equal(bloqueioDeOutraArea(bloqueio, "HARMONIZACAO"), true);
  assert.equal(bloqueioDeOutraArea(bloqueio, "ODONTOLOGIA"), false);
  assert.equal(inferirAreaInequivocaPorTexto("Pix Harmo"), "HARMONIZACAO");
});

test("bloqueio de profissional só da outra área não cruza; geral/Ambas ficam", () => {
  const dentista = { titulo: "Férias", areaSistema: null, profissional: { areasPermitidas: ["ODONTOLOGIA"] } };
  assert.equal(bloqueioDeOutraArea(dentista, "HARMONIZACAO"), true);
  assert.equal(bloqueioDeOutraArea({ titulo: "Feriado", areaSistema: null }, "HARMONIZACAO"), false);
  assert.equal(
    bloqueioDeOutraArea({ titulo: "Férias", areaSistema: null, profissional: { areasPermitidas: [] } }, "HARMONIZACAO"),
    false,
  );
  const agenda = ler("../src/controllers/agenda.controller.js");
  assert.match(agenda, /areasPermitidas: true/);
  assert.match(agenda, /bloqueioDeOutraArea\(bloqueio, obterAreaAtivaContexto\(\)\)/);
});

test("forma/modelo legado de outra área fora; Ambas genérico com selo", () => {
  assert.equal(
    registroLegadoDeOutraArea({ nome: "Pix Odonto TESTE", areaSistema: null }, "HARMONIZACAO"),
    true,
  );
  assert.equal(
    registroLegadoDeOutraArea({ nome: "Pix", areaSistema: null }, "HARMONIZACAO"),
    false,
  );
  const selo = comSeloEscopoArea({ nome: "Pix", areaSistema: null }, "HARMONIZACAO");
  assert.equal(selo.areaSistemaRotulo, "Ambas");
  assert.equal(selo.origemEscopo, "AMBAS_OU_LEGADO");
  const formas = ler("../src/services/formas-pagamento.service.js");
  assert.match(formas, /registroLegadoDeOutraArea\(item, obterAreaAtivaContexto\(\)\)/);
  const modelos = ler("../src/controllers/modelos-documentos.controller.js");
  // Varredura 12: inferência por nome não esconde mais modelo; filtro
  // único é o escopo gravado (área ativa ou Ambas) no backend.
  assert.doesNotMatch(modelos, /modeloDeOutraArea|inferirAreaInequivocaPorTexto/);
  assert.match(modelos, /garantirModelosPadraoArea/);
  assert.match(modelos, /areaSistema: true/);
});

test("placeholder do orçamento segue a área (sem harmonização em Odonto)", () => {
  const tela = ler(
    "../../frontend/src/pages/PacienteDetalhes/OrcamentosPaciente/index.tsx",
  );
  // Contrato novo (varredura 10): placeholder por área via
  // exemplosPorArea.tituloOrcamento(areaAtiva), nunca texto fixo de
  // uma área na tela compartilhada.
  assert.match(tela, /placeholder=\{exemplosPorArea\.tituloOrcamento\(areaAtiva\)\}/);
  assert.doesNotMatch(tela, /placeholder="Ex\.: Planejamento de harmonização facial"/);
  assert.doesNotMatch(tela, /placeholder="Ex\.: Plano de tratamento odontológico"/);
  const areaSistema = ler("../../frontend/src/utils/area-sistema.ts");
  assert.match(areaSistema, /tituloOrcamento:/);
  assert.match(areaSistema, /"Ex\.: Plano de tratamento odontológico"/);
  assert.match(areaSistema, /"Ex\.: Planejamento de harmonização facial"/);
});

test("origens da produção são da área ativa (sem Harmonização em Odonto)", () => {
  assert.deepEqual(origensProducaoDaArea("ODONTOLOGIA"), [
    "ODONTOLOGIA_EVOLUCAO",
    "ODONTOLOGIA_PLANO_ITEM",
    "MANUAL",
  ]);
  assert.deepEqual(origensProducaoDaArea("HARMONIZACAO"), [
    "HARMONIZACAO_EVOLUCAO",
    "MANUAL",
  ]);
});

// --- 4) Registro / identidade ----------------------------------------

test("registro CRO/CRBM do profissional escolhido, formato único", () => {
  assert.equal(
    montarRegistroProfissional({
      conselhoProfissional: "CRO",
      numeroRegistroProfissional: "12345",
      ufRegistroProfissional: "go",
    }),
    "CRO-GO 12345",
  );
  assert.equal(
    montarRegistroProfissional({
      conselhoProfissional: "CRBM",
      numeroRegistroProfissional: "6789",
      ufRegistroProfissional: "GO",
    }),
    "CRBM-GO 6789",
  );
  assert.equal(montarRegistroProfissional({}), "");
  // Seletor traz os campos do registro (preview não cai em vazio).
  assert.equal(SELECAO_PROFISSIONAL_SELETOR.conselhoProfissional, true);
  assert.equal(SELECAO_PROFISSIONAL_SELETOR.numeroRegistroProfissional, true);
});

test("identidade completa quando cadastrada; omitida sem cadastro", () => {
  const completa = resolverIdentidadeClinica({
    tenant: { nome: "Clínica Teste Varredura 9" },
    configuracaoClinica: {
      nomeClinica: "Clínica Teste Varredura 9",
      endereco: "Rua Exemplo, 100",
      telefone: "(62) 3000-0000",
      cnpj: "00.000.000/0001-00",
      cidade: "Cidade Exemplo",
      estado: "GO",
    },
    areaSistema: "HARMONIZACAO",
  });
  assert.equal(completa.nome, "Clínica Teste Varredura 9");
  assert.equal(completa.subtituloArea, "Harmonização Facial");
  assert.match(completa.linhaContato, /Rua Exemplo, 100/);
  assert.match(completa.linhaContato, /Telefone: \(62\) 3000-0000/);
  assert.match(completa.linhaContato, /CNPJ: 00\.000\.000\/0001-00/);

  const vazia = resolverIdentidadeClinica({
    tenant: { nome: "Clínica Teste Varredura 9" },
    configuracaoClinica: {},
    areaSistema: "ODONTOLOGIA",
  });
  assert.equal(vazia.linhaContato, null);
  assert.equal(vazia.subtituloArea, "Odontologia");
  assert.doesNotMatch(JSON.stringify(vazia), /Formosa|Sistema da clínica/);
});

test("modelo padrão de atestado tem subtítulo/contato e reparo idempotente", async () => {
  for (const chave of ["ATESTADO", "ATESTADO_HARMONIZACAO", "RECEITA"]) {
    const definicao = DEFINICOES_DOCUMENTOS_PRESCRITOR[chave];
    assert.match(definicao.conteudoHtml, /\{\{clinica\.subtitulo\}\}/);
    assert.match(definicao.conteudoHtml, /\{\{clinica\.linha_contato\}\}/);
    assert.match(definicao.conteudoHtml, /\{\{profissional\.registro\}\}/);
    assert.ok(definicao.parametros.includes("clinica.subtitulo"));
  }

  // Modelo padrão antigo (sem subtítulo) é reparado uma vez, com
  // nova versão; rodar de novo não cria outra versão.
  const tipo = { id: "tipo-1", codigo: "ATESTADO_HARMONIZACAO", areaSistema: "HARMONIZACAO", ativo: true, deletedAt: null };
  const modelo = {
    id: "modelo-1",
    nome: "Atestado de Harmonização Facial Padrão",
    areaSistema: "HARMONIZACAO",
    tipoDocumentoId: "tipo-1",
    conteudoHtml: "<h2>{{clinica.nome}}</h2>",
    parametros: ["clinica.nome"],
    versaoAtual: 1,
    ativo: true,
    deletedAt: null,
    cabecalhoHtml: null,
    rodapeHtml: null,
  };
  let versoesCriadas = 0;
  const cliente = {
    tipoDocumento: {
      findFirst: async () => tipo,
      update: async () => tipo,
    },
    modeloDocumento: {
      findFirst: async () => modelo,
      update: async ({ data }) => Object.assign(modelo, data),
    },
    modeloDocumentoVersao: {
      create: async () => { versoesCriadas += 1; },
    },
    $transaction: async (fn) => fn(cliente),
  };
  await garantirEstruturaDocumentoPrescritor(cliente, "ATESTADO_HARMONIZACAO");
  assert.match(modelo.conteudoHtml, /\{\{clinica\.subtitulo\}\}/);
  assert.equal(modelo.versaoAtual, 2);
  assert.equal(versoesCriadas, 1);
  await garantirEstruturaDocumentoPrescritor(cliente, "ATESTADO_HARMONIZACAO");
  assert.equal(modelo.versaoAtual, 2);
  assert.equal(versoesCriadas, 1);
});

test("campo adicional não sobrescreve registro automático do documento", () => {
  // Varredura 13: a renderização única mora no serviço; a ordem
  // (automática vence campo adicional) segue a mesma.
  const controller = ler(
    "../src/services/documentos-modelo-renderizacao.service.js",
  );
  assert.match(controller, /\.\.\.adicionais, \.\.\.valoresAutomaticos/);
  assert.match(controller, /"clinica\.subtitulo"/);
  assert.match(controller, /"clinica\.linha_contato"/);
  const preview = ler(
    "../../frontend/src/pages/PacienteDetalhes/DocumentosPaciente/index.tsx",
  );
  assert.doesNotMatch(preview, /"profissional\.registro": "Não informado"/);
  assert.match(preview, /montarRegistroProfissional\(responsavelValido\)/);
});

test("anamnese Harmonização com subtítulo, contato e responsável", () => {
  const pdf = ler(
    "../../frontend/src/pages/PacienteDetalhes/AnamnesePaciente/gerar-pdf-anamnese.ts",
  );
  assert.match(pdf, /Harmonização Facial/);
  assert.match(pdf, /identidadeClinica\?\.linhaContato/);
  assert.match(pdf, /Profissional responsável/);
  assert.match(pdf, /registroProfissional/);
});

// --- 5) Seletores ------------------------------------------------------

test("forma do orçamento por ID resolve a forma exata (sem trocar V8/V6)", async () => {
  const formas = [
    { id: "forma-v6", nome: "Pix TESTE VARREDURA 6", tipo: "PIX", areaSistema: null },
    { id: "forma-v8", nome: "Pix TESTE VARREDURA 8", tipo: "PIX", areaSistema: "HARMONIZACAO" },
    { id: "forma-v8-odonto", nome: "Pix TESTE VARREDURA 8", tipo: "PIX", areaSistema: "ODONTOLOGIA" },
  ];
  const cliente = {
    formaPagamento: { findMany: async () => formas },
  };
  const escolhida = await validarFormaPagamentoCadastrada(cliente, "forma-v8", {
    areaSistema: "HARMONIZACAO",
  });
  assert.equal(escolhida.id, "forma-v8");
  assert.equal(escolhida.nome, "Pix TESTE VARREDURA 8");
  await assert.rejects(
    validarFormaPagamentoCadastrada(cliente, "forma-v8-odonto", {
      areaSistema: "HARMONIZACAO",
    }),
    /somente de Odontologia/,
  );
  const tela = ler(
    "../../frontend/src/pages/PacienteDetalhes/OrcamentosPaciente/index.tsx",
  );
  assert.match(tela, /value=\{forma\.id\}/);
  assert.match(tela, /rotuloFormaComArea\(forma\.nome, forma\.areaSistema\)/);
});

test("fechamento de repasse sem pré-seleção e demo por último", () => {
  const tela = ler(
    "../../frontend/src/pages/ProducaoRepasse/FechamentosRepasseAdmin.tsx",
  );
  assert.match(tela, /rotuloVazio="Selecione o profissional"/);
  assert.match(tela, /\[areaAtiva\]/);
  const servico = ler("../src/services/consulta-producao-profissional.service.js");
  assert.match(servico, /ehProfissionalDemo/);
  assert.match(servico, /profissionaisOrdenados/);
});

test("prescritor sem padrão do único/logado na tela e na emissão", () => {
  const tela = ler(
    "../../frontend/src/pages/PacienteDetalhes/DocumentosPaciente/index.tsx",
  );
  assert.doesNotMatch(tela, /comRegistro\.length === 1/);
  assert.match(tela, /Selecione o profissional prescritor antes de emitir/);
  const emissao = ler("../src/services/emissao-prescricao-odontologica.service.js");
  assert.doesNotMatch(emissao, /registrados\.length ===\s*\n?\s*1\) \{\s*\n?\s*return registrados\[0\]/);
  assert.match(emissao, /SELECAO_PROFISSIONAL_OBRIGATORIA/);
  const contexto = ler("../src/services/prescritor-odontologico.service.js");
  assert.doesNotMatch(contexto, /profissionalIdInformado \|\| usuario\?\.id/);
});
