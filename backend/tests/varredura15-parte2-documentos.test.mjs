// Varredura 15 — parte 2 (Documentos prévia = PDF).
// Falha: atestado prévia sem finalidade/texto, receita
// Harmonização prévia sem posologia, termo prévia sem
// procedimento; PDF correto. Causa raiz: dois caminhos de
// montagem e dois renderizadores — a prova da varredura 13 era do
// renderizador do backend, mas a tela montava a própria cópia dos
// campos (texto composto sincronizado à mão, payload via efeito,
// campos do termo só da lista `parametros` gravada) e preenchia o
// modelo com função própria.
//
// Prova por CONTEÚDO (não por presença de tela): para os 5 tipos
// (atestado, receita, exames, declaração, termo) × 2 áreas, a
// prévia é montada pelas funções puras da tela
// (montarCamposDocumento + renderizarPreviaDocumento) a partir do
// estado estruturado como o usuário preenche, e o emitido pelo
// caminho de emissão do backend (camposEstruturadosDaPrescricao /
// campos do payload + renderizarModeloDocumento). Texto extraído
// dos dois lados é comparado campo a campo e como conjunto de
// linhas; o HTML também precisa ser idêntico com as mesmas
// variáveis automáticas (na tela só código/data diferem até emitir).
import assert from "node:assert/strict";
import test from "node:test";

import { DEFINICOES_DOCUMENTOS_PRESCRITOR } from "../src/services/seed-documentos-prescritor.js";
import {
  camposEstruturadosDaPrescricao,
  construirValoresAutomaticosDocumento,
  renderizarModeloDocumento,
  validarConteudoModeloClinico,
} from "../src/services/documentos-modelo-renderizacao.service.js";
import { montarPreviaDocumento } from "../src/controllers/documentos-pacientes.controller.js";
import {
  erroModeloClinicoSemCampo,
  montarCamposDocumento,
  parametrosPendentesDocumento,
  renderizarPreviaDocumento,
} from "../../frontend/src/pages/PacienteDetalhes/DocumentosPaciente/documentos-unificados.ts";

const PACIENTE = {
  id: "pac-1",
  nome: "Paciente Teste Varredura Quinze",
  cpf: "000.000.000-00",
  dataNascimento: "1990-01-01",
  cidade: "Formosa",
  estado: "GO",
};
const PROFISSIONAL = {
  id: "prof-1",
  nome: "Dra. Teste Quinze",
  email: "dra@clinica.local",
  conselhoProfissional: "CRO",
  numeroRegistroProfissional: "12345",
  ufRegistroProfissional: "GO",
  especialidadeProfissional: "Cirurgiã-dentista",
};
const IDENTIDADE = {
  nome: "Clínica Teste Quinze",
  cidade: "Formosa",
  estado: "GO",
  subtituloArea: "Odontologia e Harmonização",
  linhaContato: "Formosa - GO",
  enderecoCompleto: "Formosa - GO",
};
const VALORES_AUTOMATICOS = construirValoresAutomaticosDocumento({
  paciente: PACIENTE,
  profissional: PROFISSIONAL,
  codigo: "DOC-TESTE-15",
  data: new Date("2026-12-16T12:00:00-03:00"),
  identidadeClinica: IDENTIDADE,
});

function modeloDaDefinicao(chave, ajustes = {}) {
  const definicao = DEFINICOES_DOCUMENTOS_PRESCRITOR[chave];
  return {
    id: `modelo-${chave}`,
    nome: definicao.dadosModelo("tipo-1").nome,
    versaoAtual: 1,
    conteudoHtml: definicao.conteudoHtml,
    parametros: definicao.parametros,
    tipoDocumento: {
      nome: definicao.dadosTipo.nome,
      codigo: definicao.codigo,
      categoriaDocumento: definicao.dadosTipo.categoriaDocumento,
    },
    ...ajustes,
  };
}

function extrairLinhasTexto(html) {
  const texto = String(html)
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|h1|h2|hr)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'");
  return texto
    .split("\n")
    .map((linha) => linha.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .sort();
}

// Prévia da tela × emitido do backend, campo a campo.
function conferirPreviaIgualEmitido({ modelo, camposTela, camposEmitidos, camposEsperados, rotulo }) {
  const previaHtml = renderizarPreviaDocumento({
    modelo,
    valoresAutomaticos: VALORES_AUTOMATICOS,
    camposAdicionais: camposTela,
  });
  const emitidoHtml = renderizarModeloDocumento({
    modelo,
    valoresAutomaticos: VALORES_AUTOMATICOS,
    camposAdicionais: camposEmitidos,
  });
  assert.equal(previaHtml, emitidoHtml, `${rotulo}: HTML prévia ≠ emitido`);
  const linhasPrevia = extrairLinhasTexto(previaHtml);
  const linhasEmitido = extrairLinhasTexto(emitidoHtml);
  assert.deepEqual(linhasPrevia, linhasEmitido, `${rotulo}: texto prévia ≠ emitido`);
  const textoPrevia = linhasPrevia.join("\n");
  const textoEmitido = linhasEmitido.join("\n");
  for (const campo of camposEsperados) {
    assert.ok(textoPrevia.includes(campo), `${rotulo}: prévia sem "${campo}"`);
    assert.ok(textoEmitido.includes(campo), `${rotulo}: emitido sem "${campo}"`);
  }
  assert.doesNotMatch(textoPrevia, /\{\{[a-z0-9_.-]+\}\}/i, `${rotulo}: marcador cru na prévia`);
  assert.doesNotMatch(textoEmitido, /\{\{[a-z0-9_.-]+\}\}/i, `${rotulo}: marcador cru no emitido`);
  return previaHtml;
}

const COMUNS = [
  "Paciente Teste Varredura Quinze",
  "Clínica Teste Quinze",
  "Dra. Teste Quinze",
  "CRO-GO 12345",
];

const ITEM_RECEITA = {
  nome: "Dipirona monoidratada 500 mg",
  nomeComercial: "Novalgina",
  principioAtivo: "Dipirona monoidratada",
  concentracao: "500 mg",
  formaFarmaceutica: "Comprimido",
  apresentacao: "Caixa com 20 comprimidos",
  fabricante: "Fabricante Teste",
  viaAdministracao: "Via oral",
  frequencia: "de 6/6 horas",
  duracao: "por 3 dias",
  quantidade: "1",
  unidade: "caixa",
  posologia: "Tomar 1 comprimido de 6/6h, com água, após as refeições",
  instrucoes: "Não usar em jejum",
  observacoes: "Suspender se houver alergia",
};
const CAMPOS_RECEITA = [
  ...COMUNS,
  "Dipirona monoidratada 500 mg",
  "Nome comercial: Novalgina",
  "Princípio ativo: Dipirona monoidratada",
  "Concentração: 500 mg",
  "Forma: Comprimido",
  "Apresentação: Caixa com 20 comprimidos",
  "Fabricante: Fabricante Teste",
  "Via: Via oral",
  "Frequência: de 6/6 horas",
  "Duração: por 3 dias",
  "Quantidade: 1 caixa",
  "Tomar 1 comprimido de 6/6h, com água, após as refeições",
  "Orientações: Não usar em jejum",
  "Observações: Suspender se houver alergia",
];

test("varredura15 receita Odontologia: prévia do payload do editor = emitido da prescrição persistida", () => {
  const modelo = modeloDaDefinicao("RECEITA");
  const payloadEditor = {
    tipo: "RECEITA",
    observacoes: "Retornar se houver dor.",
    itens: [{ tipo: "MEDICAMENTO", ordem: 1, ...ITEM_RECEITA }],
  };
  const camposTela = montarCamposDocumento({
    tipoClinico: "RECEITA",
    usaEditorEstruturadoServidor: true,
    dadosEditorEstruturado: payloadEditor,
    // Cópia velha inicializada ao selecionar o modelo: não compete.
    camposAdicionais: { "receituario.prescricao": "" },
    valoresAutomaticos: VALORES_AUTOMATICOS,
  });
  conferirPreviaIgualEmitido({
    modelo,
    camposTela,
    camposEmitidos: camposEstruturadosDaPrescricao(payloadEditor),
    camposEsperados: [...CAMPOS_RECEITA, "Observações gerais: Retornar se houver dor."],
    rotulo: "receita Odontologia",
  });
});

test("varredura15 receita Harmonização: posologia/frequência/duração/quantidade derivados dos itens, cópia velha ignorada", () => {
  const modelo = modeloDaDefinicao("RECEITA_HARMONIZACAO");
  const camposTela = montarCamposDocumento({
    tipoClinico: "RECEITA",
    usaEditorEstruturadoServidor: false,
    itensReceita: [ITEM_RECEITA],
    // Regressão exata da falha: cópia sincronizada velha, sem posologia.
    camposAdicionais: { "receituario.prescricao": "1. Dipirona monoidratada 500 mg" },
    valoresAutomaticos: VALORES_AUTOMATICOS,
  });
  conferirPreviaIgualEmitido({
    modelo,
    camposTela,
    // Emissão por modelo recebe os mesmos campos derivados da tela.
    camposEmitidos: camposTela,
    camposEsperados: CAMPOS_RECEITA,
    rotulo: "receita Harmonização",
  });
});

const ATESTADO = {
  finalidade: "Afastamento de atividades",
  periodo: "3 dias a partir de hoje",
  texto: "Necessita repouso domiciliar após o procedimento realizado.",
};
const CAMPOS_ATESTADO = [
  ...COMUNS,
  ATESTADO.texto,
  `Finalidade: ${ATESTADO.finalidade}`,
  `Período/afastamento: ${ATESTADO.periodo}`,
];

test("varredura15 atestado Odontologia: finalidade/texto/período do editor na prévia e no emitido", () => {
  const modelo = modeloDaDefinicao("ATESTADO");
  const payloadEditor = {
    tipo: "ATESTADO",
    conteudoLivre: ATESTADO.texto,
    observacoes: "Retorno em 7 dias.",
    itens: [
      {
        tipo: "ATESTADO",
        ordem: 0,
        nome: ATESTADO.finalidade,
        instrucoes: ATESTADO.periodo,
        observacoes: "Retorno em 7 dias.",
      },
    ],
  };
  const camposTela = montarCamposDocumento({
    tipoClinico: "ATESTADO",
    usaEditorEstruturadoServidor: true,
    dadosEditorEstruturado: payloadEditor,
    camposAdicionais: {
      "atestado.finalidade": "",
      "atestado.periodo": "",
      "atestado.texto": "",
    },
    valoresAutomaticos: VALORES_AUTOMATICOS,
  });
  conferirPreviaIgualEmitido({
    modelo,
    camposTela,
    camposEmitidos: camposEstruturadosDaPrescricao(payloadEditor),
    camposEsperados: [...CAMPOS_ATESTADO, "Observações: Retorno em 7 dias."],
    rotulo: "atestado Odontologia",
  });
});

test("varredura15 atestado Harmonização: finalidade/texto/período dos campos na prévia e no emitido", () => {
  const modelo = modeloDaDefinicao("ATESTADO_HARMONIZACAO");
  const camposTela = montarCamposDocumento({
    tipoClinico: "ATESTADO",
    usaEditorEstruturadoServidor: false,
    camposAdicionais: {
      "atestado.finalidade": ATESTADO.finalidade,
      "atestado.periodo": ATESTADO.periodo,
      "atestado.texto": ATESTADO.texto,
    },
    valoresAutomaticos: VALORES_AUTOMATICOS,
  });
  conferirPreviaIgualEmitido({
    modelo,
    camposTela,
    camposEmitidos: camposTela,
    camposEsperados: CAMPOS_ATESTADO,
    rotulo: "atestado Harmonização",
  });
});

const ITENS_EXAME = [
  { tipo: "EXAME", nome: "Radiografia panorâmica", instrucoes: "Avaliação pré-operatória", observacoes: "Trazer exame anterior" },
  { tipo: "CIRURGIA", nome: "Exodontia do dente 48", instrucoes: "Jejum de 8 horas", observacoes: "" },
];
const CAMPOS_EXAMES = [
  ...COMUNS,
  "1. Exame: Radiografia panorâmica",
  "Instruções: Avaliação pré-operatória",
  "Observações: Trazer exame anterior",
  "2. Procedimento cirúrgico: Exodontia do dente 48",
  "Instruções: Jejum de 8 horas",
];

test("varredura15 exames Odontologia: itens/instruções/orientações na prévia e no emitido", () => {
  const modelo = modeloDaDefinicao("EXAME_CIRURGIA");
  const payloadEditor = {
    tipo: "EXAME_CIRURGIA",
    conteudoLivre: "Comparecer com acompanhante.",
    observacoes: "Urgência relativa.",
    itens: ITENS_EXAME.map((item, ordem) => ({ ...item, ordem })),
  };
  const camposTela = montarCamposDocumento({
    tipoClinico: "EXAME_CIRURGIA",
    usaEditorEstruturadoServidor: true,
    dadosEditorEstruturado: payloadEditor,
    camposAdicionais: { "solicitacao.itens": "" },
    valoresAutomaticos: VALORES_AUTOMATICOS,
  });
  conferirPreviaIgualEmitido({
    modelo,
    camposTela,
    camposEmitidos: camposEstruturadosDaPrescricao(payloadEditor),
    camposEsperados: [
      ...CAMPOS_EXAMES,
      "Orientações gerais: Comparecer com acompanhante.",
      "Observações gerais: Urgência relativa.",
    ],
    rotulo: "exames Odontologia",
  });
});

test("varredura15 exames Harmonização: itens derivados na prévia e no emitido, cópia velha ignorada", () => {
  const modelo = modeloDaDefinicao("EXAME_HARMONIZACAO");
  const camposTela = montarCamposDocumento({
    tipoClinico: "EXAME_CIRURGIA",
    usaEditorEstruturadoServidor: false,
    itensExame: ITENS_EXAME,
    camposAdicionais: { "solicitacao.itens": "" },
    valoresAutomaticos: VALORES_AUTOMATICOS,
  });
  conferirPreviaIgualEmitido({
    modelo,
    camposTela,
    camposEmitidos: camposTela,
    camposEsperados: CAMPOS_EXAMES,
    rotulo: "exames Harmonização",
  });
});

for (const [chave, area] of [
  ["DECLARACAO_COMPARECIMENTO", "Odontologia"],
  ["DECLARACAO_COMPARECIMENTO_HARMONIZACAO", "Harmonização"],
]) {
  test(`varredura15 declaração ${area}: paciente/clínica/profissional/registro na prévia e no emitido`, () => {
    const modelo = modeloDaDefinicao(chave);
    const camposTela = montarCamposDocumento({
      tipoClinico: null,
      usaEditorEstruturadoServidor: false,
      camposAdicionais: {},
      valoresAutomaticos: VALORES_AUTOMATICOS,
    });
    conferirPreviaIgualEmitido({
      modelo,
      camposTela,
      camposEmitidos: camposTela,
      camposEsperados: COMUNS,
      rotulo: `declaração ${area}`,
    });
  });
}

for (const [chave, area] of [
  ["CONSENTIMENTO", "Odontologia"],
  ["CONSENTIMENTO_HARMONIZACAO", "Harmonização"],
]) {
  test(`varredura15 termo ${area}: procedimento na prévia e no emitido, mesmo com parametros gravados velhos`, () => {
    // Regressão da falha: lista de parâmetros gravada sem o campo —
    // a tela pede o procedimento pelo marcador do HTML do modelo.
    const modelo = modeloDaDefinicao(chave, { parametros: [] });
    assert.deepEqual(
      parametrosPendentesDocumento({
        modelo,
        valoresAutomaticos: VALORES_AUTOMATICOS,
        tipoClinico: null,
      }),
      ["consentimento.procedimento"],
    );
    const camposTela = montarCamposDocumento({
      tipoClinico: null,
      usaEditorEstruturadoServidor: false,
      camposAdicionais: {
        "consentimento.procedimento": "Implante dentário com enxerto ósseo",
      },
      valoresAutomaticos: VALORES_AUTOMATICOS,
    });
    conferirPreviaIgualEmitido({
      modelo,
      camposTela,
      camposEmitidos: camposTela,
      camposEsperados: [...COMUNS, "Implante dentário com enxerto ósseo"],
      rotulo: `termo ${area}`,
    });
  });
}

test("varredura15 fórmula Odontologia: composição/modo de uso na prévia e no emitido", () => {
  const modelo = modeloDaDefinicao("FORMULA");
  const payloadEditor = {
    tipo: "FORMULA",
    conteudoLivre: "Clorexidina 0,12% — 250 ml",
    observacoes: "Manipular em farmácia de manipulação.",
    itens: [
      {
        tipo: "FORMULA",
        ordem: 0,
        nome: "Enxaguante bucal manipulado",
        instrucoes: "Bochechar 15 ml por 30 segundos, 2x ao dia",
        observacoes: "Manipular em farmácia de manipulação.",
      },
    ],
  };
  const camposTela = montarCamposDocumento({
    tipoClinico: "FORMULA",
    usaEditorEstruturadoServidor: true,
    dadosEditorEstruturado: payloadEditor,
    camposAdicionais: { "formula.composicao": "" },
    valoresAutomaticos: VALORES_AUTOMATICOS,
  });
  conferirPreviaIgualEmitido({
    modelo,
    camposTela,
    camposEmitidos: camposEstruturadosDaPrescricao(payloadEditor),
    camposEsperados: [
      ...COMUNS,
      "Enxaguante bucal manipulado",
      "Clorexidina 0,12% — 250 ml",
      "Modo de usar: Bochechar 15 ml por 30 segundos, 2x ao dia",
    ],
    rotulo: "fórmula Odontologia",
  });
});

test("varredura15 prévia do backend compõe prescrição estruturada e ignora cópia velha", () => {
  const modelo = modeloDaDefinicao("ATESTADO");
  const prescricao = {
    tipo: "ATESTADO",
    conteudoLivre: ATESTADO.texto,
    observacoes: null,
    itens: [
      { tipo: "ATESTADO", ordem: 0, nome: ATESTADO.finalidade, instrucoes: ATESTADO.periodo },
    ],
  };
  const previa = montarPreviaDocumento({
    modelo,
    paciente: PACIENTE,
    profissional: PROFISSIONAL,
    camposAdicionais: { "atestado.finalidade": "", "atestado.texto": "" },
    prescricaoEstruturada: prescricao,
    identidadeClinica: IDENTIDADE,
    data: new Date("2026-12-16T12:00:00-03:00"),
    codigo: "DOC-TESTE-15",
  });
  const emitido = renderizarModeloDocumento({
    modelo,
    valoresAutomaticos: VALORES_AUTOMATICOS,
    camposAdicionais: camposEstruturadosDaPrescricao(prescricao),
  });
  assert.equal(previa.conteudoHtml, emitido);
  assert.deepEqual(previa.variaveisFaltantes, []);
});

test("varredura15 modelo editado reflete na prévia e no emitido; campo sem marcador entra identificado nos dois", () => {
  const base = modeloDaDefinicao("CONSENTIMENTO_HARMONIZACAO");
  const modelo = {
    ...base,
    conteudoHtml: base.conteudoHtml.replace(
      "</div>",
      "<p>Texto próprio da clínica editado no modelo.</p></div>",
    ),
  };
  const camposTela = montarCamposDocumento({
    tipoClinico: null,
    usaEditorEstruturadoServidor: false,
    camposAdicionais: {
      "consentimento.procedimento": "Toxina botulínica",
      "campo.regiao_tratada": "Terço superior da face",
    },
    valoresAutomaticos: VALORES_AUTOMATICOS,
  });
  conferirPreviaIgualEmitido({
    modelo,
    camposTela,
    camposEmitidos: camposTela,
    camposEsperados: [
      ...COMUNS,
      "Toxina botulínica",
      "Texto próprio da clínica editado no modelo.",
      "Texto informado:",
      "Campo — Regiao Tratada: Terço superior da face",
    ],
    rotulo: "termo editado Harmonização",
  });
});

test("varredura15 modelo legado sem marcador segue erro claro na tela e no backend, nunca genérico", () => {
  for (const chave of ["ATESTADO", "ATESTADO_HARMONIZACAO", "RECEITA", "RECEITA_HARMONIZACAO"]) {
    const modelo = modeloDaDefinicao(chave, {
      conteudoHtml: "<p>Declaro que o paciente compareceu à clínica.</p>",
      parametros: [],
    });
    assert.match(
      erroModeloClinicoSemCampo(modelo) || "",
      /não tem o campo|sem conteúdo/,
      chave,
    );
    assert.throws(
      () => validarConteudoModeloClinico(modelo),
      (erro) => erro.codigo === "MODELO_CLINICO_SEM_CAMPO_ESTRUTURADO" && erro.status === 422,
      chave,
    );
  }
});
