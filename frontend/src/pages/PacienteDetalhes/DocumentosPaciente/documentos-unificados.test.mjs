// Testes da unificação em Documentos do paciente (2026-12-15).
// Rodar: node --test src/pages/PacienteDetalhes/DocumentosPaciente/documentos-unificados.test.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  abaLegadaEhDocumentos,
  classeStatusDocumento,
  comporTextoExames,
  comporTextoReceita,
  erroModeloClinicoSemCampo,
  itensExameDoTextoComposto,
  itensReceitaDoTextoComposto,
  variaveisNaoResolvidasDocumento,
  contadoresHistorico,
  ehModeloClinicoPadrao,
  filtrarHistoricoDocumentos,
  mesclarPorId,
  nomeModeloHistorico,
  nomeProfissionalHistorico,
  prescritorComRegistroCompleto,
  rotuloModeloComArea,
  rotuloStatusDocumento,
  seloAreaModelo,
  temProximaPagina,
  tipoClinicoDoModelo,
} from "./documentos-unificados.ts";

const ler = (caminho) =>
  readFileSync(new URL(caminho, import.meta.url), "utf8");

test("tipo clínico vem do código/parâmetro, nunca do nome do modelo", () => {
  assert.equal(
    tipoClinicoDoModelo({
      parametros: [],
      tipoDocumento: { codigo: "ATESTADO_HARMONIZACAO" },
    }),
    "ATESTADO",
  );
  assert.equal(
    tipoClinicoDoModelo({ parametros: ["receituario.prescricao"] }),
    "RECEITA",
  );
  assert.equal(
    tipoClinicoDoModelo({ parametros: ["formula.composicao"] }),
    "FORMULA",
  );
  assert.equal(
    tipoClinicoDoModelo({ parametros: ["solicitacao.itens"] }),
    "EXAME_CIRURGIA",
  );
  // Modelo customizado (termo/contrato/consentimento) segue por modelo.
  assert.equal(
    tipoClinicoDoModelo({ parametros: ["campo.regiao_tratada"] }),
    null,
  );
  assert.equal(tipoClinicoDoModelo(null), null);
});

test("selo de área consistente: null = Ambas", () => {
  assert.equal(seloAreaModelo(null), "Ambas");
  assert.equal(seloAreaModelo(undefined), "Ambas");
  assert.equal(seloAreaModelo("AMBAS"), "Ambas");
  assert.equal(seloAreaModelo("ODONTOLOGIA"), "Odontologia");
  assert.equal(seloAreaModelo("HARMONIZACAO"), "Harmonização");
  assert.equal(rotuloModeloComArea("Atestado padrão", null), "Atestado padrão · Ambas");
});

test("regra dura do prescritor: conselho + número", () => {
  assert.equal(
    prescritorComRegistroCompleto({
      conselhoProfissional: "CRO",
      numeroRegistroProfissional: "12345",
    }),
    true,
  );
  assert.equal(
    prescritorComRegistroCompleto({ conselhoProfissional: "CRO" }),
    false,
  );
  assert.equal(
    prescritorComRegistroCompleto({
      conselhoProfissional: "CRO",
      numeroRegistroProfissional: "12345",
      registroCompleto: false,
    }),
    false,
  );
  assert.equal(prescritorComRegistroCompleto(null), false);
});

test("histórico: selo ASSINADO distinto, busca e contadores", () => {
  assert.equal(rotuloStatusDocumento("ASSINADO"), "Assinado");
  assert.equal(classeStatusDocumento("ASSINADO"), "assinado");
  assert.equal(rotuloStatusDocumento("EMITIDO"), "Emitido");
  const documentos = [
    {
      id: "1",
      titulo: "Receita",
      status: "ASSINADO",
      tipoDocumento: { nome: "Receituário" },
      profissional: { nome: "Dra. Ana" },
    },
    {
      id: "2",
      titulo: "Atestado de comparecimento",
      status: "EMITIDO",
      tipoDocumento: { nome: "Atestado" },
      profissional: { nome: "Dr. Bruno" },
    },
    {
      id: "3",
      titulo: "Termo",
      status: "CANCELADO",
      tipoDocumento: { nome: "Termo" },
    },
  ];
  const contadores = contadoresHistorico(documentos);
  assert.equal(contadores.total, 3);
  assert.equal(contadores.porStatus.ASSINADO, 1);
  assert.equal(contadores.porTipo.Atestado, 1);
  assert.deepEqual(
    filtrarHistoricoDocumentos(documentos, { busca: "comparecimento" }).map(
      (d) => d.id,
    ),
    ["2"],
  );
  assert.deepEqual(
    filtrarHistoricoDocumentos(documentos, { status: "ASSINADO" }).map(
      (d) => d.id,
    ),
    ["1"],
  );
  assert.deepEqual(
    filtrarHistoricoDocumentos(documentos, { tipo: "Termo" }).map((d) => d.id),
    ["3"],
  );
});

test("histórico nunca mostra Modelo removido nem SEM PRESCRITOR", () => {
  const modelos = [{ id: "m1", nome: "Atestado padrão" }];
  assert.equal(
    nomeModeloHistorico({ id: "d1", modeloId: "m1", modelo: null }, modelos),
    "Atestado padrão",
  );
  assert.notEqual(
    nomeModeloHistorico({ id: "d2", modeloId: "sumiu", modelo: null }, modelos),
    "Modelo removido",
  );
  assert.equal(
    nomeProfissionalHistorico({ id: "d1", profissional: null }, [
      { documentoEmitidoId: "d1", profissional: { nome: "Dra. Ana" } },
    ]),
    "Dra. Ana",
  );
  assert.equal(nomeProfissionalHistorico({ id: "d9" }, []), "Não informado");
});

test("itens estruturados da Harmonização compõem o parâmetro do modelo", () => {
  assert.match(
    comporTextoReceita([
      { nome: "Dipirona 500mg", posologia: "1 comp. de 6/6h", quantidade: "1 caixa" },
      { nome: "", posologia: "" },
    ]),
    /1\. Dipirona 500mg\nQuantidade: 1 caixa\n1 comp\. de 6\/6h/,
  );
  assert.equal(
    comporTextoExames([{ nome: "Hemograma", instrucoes: "jejum 8h" }]),
    "1. Exame: Hemograma — Instruções: jejum 8h",
  );
});

test("paginação sem teto silencioso e mescla sem duplicar", () => {
  assert.equal(temProximaPagina(1, 3, 100, 250), true);
  assert.equal(temProximaPagina(3, 3, 250, 250), false);
  assert.equal(temProximaPagina(1, undefined, 100, 250), true);
  assert.equal(temProximaPagina(1, undefined, 250, 250), false);
  assert.deepEqual(
    mesclarPorId([{ id: "a" }], [{ id: "a" }, { id: "b" }]).map((i) => i.id),
    ["a", "b"],
  );
});

test("link legado cai em Documentos", () => {
  assert.equal(abaLegadaEhDocumentos("receituario"), true);
  assert.equal(abaLegadaEhDocumentos("prescritor"), true);
  assert.equal(abaLegadaEhDocumentos("documentos"), true);
  assert.equal(abaLegadaEhDocumentos("financeiro"), false);
});

test("um lugar só: sem subaba Prescritor nem aba Receituário na ficha", () => {
  const odonto = ler("../OdontologiaPaciente/index.tsx");
  assert.doesNotMatch(odonto, /Prescritor clínico|abaReceituarioDocumentos/);
  assert.match(odonto, /DocumentosPaciente/);
  const harmonizacao = ler("../PacienteDetalhesHarmonizacao.tsx");
  assert.doesNotMatch(harmonizacao, />\s*Receituário\s*</);
  assert.doesNotMatch(harmonizacao, /foco="receituario"/);
  const documentos = ler("./index.tsx");
  // Frontend não refiltra modelo por área/nome/regex.
  assert.doesNotMatch(documentos, /PADRAO_RECEITUARIO|registroDaArea|registroLegado/);
  assert.match(documentos, /listarTodosModelosDocumentos/);
  assert.match(documentos, /EditorReceitaOdontologica/);
  assert.match(documentos, /EditorAtestadoOdontologico/);
  assert.doesNotMatch(documentos, /"Modelo removido"|"SEM PRESCRITOR"/);
});

test("modelos: sem refiltro de área e com campo de área do modelo", () => {
  const modelos = ler("../../ModelosDocumentos/index.tsx");
  assert.doesNotMatch(modelos, /registroDaArea|registroLegadoDaOutraArea/);
  assert.match(modelos, /listarTodosModelosDocumentos/);
  assert.match(modelos, /Área do modelo/);
  assert.match(modelos, /seloAreaModelo\(modelo\.areaSistema\)/);
});

test("modelo clínico padrão usa motor estruturado; customizado, o próprio HTML", () => {
  assert.equal(ehModeloClinicoPadrao({ nome: "Atestado Odontológico Padrão" }), true);
  assert.equal(ehModeloClinicoPadrao({ nome: "Atestado da clínica" }), false);
  assert.equal(ehModeloClinicoPadrao(null), false);
});


// Varredura 13 parte 1 — regressão nomeada por defeito (frontend).
test("defeito 2: modelo receituário antigo genérico é erro claro no front", () => {
  const erro = erroModeloClinicoSemCampo({
    nome: "Receituário antigo",
    conteudoHtml: "<p>declaro que recebi as informações</p>",
    parametros: [],
    tipoDocumento: { codigo: "RECEITUARIO_ODONTOLOGICO", categoriaDocumento: "Receita" },
  });
  assert.match(erro, /\{\{receituario\.prescricao\}\}/);
  assert.equal(
    erroModeloClinicoSemCampo({
      nome: "Receituário",
      conteudoHtml: "<div>{{receituario.prescricao}}</div>",
      parametros: [],
      tipoDocumento: { codigo: "RECEITUARIO_ODONTOLOGICO" },
    }),
    null,
  );
});

test("defeito 4: rascunho local antigo reconstrói itens do texto composto", () => {
  const receita = itensReceitaDoTextoComposto(
    "1. Dipirona 500 mg\nQuantidade: 1 caixa\n1 comprimido de 6/6h\n\n2. Amoxicilina 500 mg\n1 cápsula de 8/8h",
  );
  assert.equal(receita.length, 2);
  assert.match(receita[0].nome, /Dipirona/);
  assert.match(receita[0].posologia, /6\/6h/);
  const exames = itensExameDoTextoComposto(
    "1. Exame: Hemograma — Instruções: jejum 8h",
  );
  assert.deepEqual(exames, [{ nome: "Hemograma", instrucoes: "jejum 8h" }]);
});

test("defeito 5: variável clínica genérica é falta nomeada; real resolve", () => {
  const modelo = {
    conteudoHtml: "<p>compareceu à {{clinica.nome}}</p>",
    parametros: ["clinica.nome"],
  };
  assert.deepEqual(
    variaveisNaoResolvidasDocumento({
      modelo,
      valoresAutomaticos: { "clinica.nome": "Sistema da clínica" },
      camposAdicionais: {},
    }),
    ["clinica.nome"],
  );
  assert.deepEqual(
    variaveisNaoResolvidasDocumento({
      modelo,
      valoresAutomaticos: { "clinica.nome": "Clínica Teste" },
      camposAdicionais: { "clinica.nome": "" },
    }),
    [],
  );
});
