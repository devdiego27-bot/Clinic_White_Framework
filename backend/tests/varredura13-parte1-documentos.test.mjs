// Varredura 13 — parte 1/4 (Documentos/modelos/catálogo/rascunho):
// regressão nomeada por defeito do portão.
// 1) Prévia Odontologia estruturada com placeholder e Emitir PDF
//    desabilitado (só via rascunho).
// 2) Modelo receituário antigo com prévia genérica de declaração.
// 3) Catálogo de medicamentos vazio nas duas áreas.
// 4) Rascunho Harmonização sem restaurar/limpar; rascunho Odonto
//    rotulado "sem prescritor" com prescritor selecionado.
// 5) Declaração "compareceu à nesta data" (variável clínica).
// 6) Profissional recém-criado sem reload.
// Sem-prova: legado Prescritor legível + assinar, modelo editado
// refletindo na emissão, padrão editado não sobrescrito pelo seed.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import {
  DEFINICOES_DOCUMENTOS_PRESCRITOR,
  garantirModelosPadraoArea,
} from "../src/services/seed-documentos-prescritor.js";
import {
  CATALOGO_MEDICAMENTOS_PADRAO,
  garantirCatalogoMedicamentos,
} from "../src/services/seed-catalogo-medicamentos.js";
import {
  camposEstruturadosDaPrescricao,
  construirValoresAutomaticosDocumento,
  renderizarModeloDocumento,
  validarConteudoModeloClinico,
  variaveisNaoResolvidasDocumento,
} from "../src/services/documentos-modelo-renderizacao.service.js";
import {
  buscaDocumentoPorChaveEmissao,
  documentoExigePrescritor,
  montarPreviaDocumento,
  normalizarChaveEmissaoDocumento,
} from "../src/controllers/documentos-pacientes.controller.js";
import { anotarRascunhoSemPrescritor } from "../src/controllers/prescritor-odontologico.controller.js";
import { snapshotModeloDocumento } from "../src/services/prescritor-odontologico.service.js";

const ler = (caminho) => readFile(new URL(caminho, import.meta.url), "utf8");

const PACIENTE = {
  id: "pac-1",
  nome: "Paciente Teste",
  cpf: "000.000.000-00",
  dataNascimento: "1990-01-01",
  cidade: "Formosa",
  estado: "GO",
};
const PROFISSIONAL = {
  id: "prof-1",
  nome: "Dra. Teste",
  email: "dra@clinica.local",
  conselhoProfissional: "CRO",
  numeroRegistroProfissional: "12345",
  ufRegistroProfissional: "GO",
  especialidadeProfissional: "Cirurgiã-dentista",
};
const IDENTIDADE = {
  nome: "Clínica Teste",
  cidade: "Formosa",
  estado: "GO",
  subtituloArea: "Odontologia",
  linhaContato: "Formosa - GO",
  enderecoCompleto: "Formosa - GO",
};

function modeloDaDefinicao(chave) {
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
  };
}

const PRESCRICOES = {
  RECEITA: {
    tipo: "RECEITA",
    observacoes: "Retornar se houver dor.",
    itens: [
      {
        tipo: "MEDICAMENTO",
        ordem: 1,
        nome: "Dipirona monoidratada 500 mg",
        principioAtivo: "Dipirona monoidratada",
        concentracao: "500 mg",
        formaFarmaceutica: "Comprimido",
        apresentacao: "Embalagem com comprimidos",
        viaAdministracao: "Via oral",
        quantidade: "1 caixa",
        posologia: "1 comprimido de 6/6h por 3 dias",
      },
    ],
  },
  ATESTADO: {
    tipo: "ATESTADO",
    conteudoLivre: "Necessita repouso domiciliar.",
    observacoes: null,
    itens: [
      {
        tipo: "ATESTADO",
        ordem: 0,
        nome: "Afastamento de atividades",
        instrucoes: "3 dias a partir de hoje",
        observacoes: null,
      },
    ],
  },
  EXAME_CIRURGIA: {
    tipo: "EXAME_CIRURGIA",
    conteudoLivre: "Jejum de 8 horas.",
    observacoes: null,
    itens: [
      {
        tipo: "EXAME",
        ordem: 0,
        nome: "Radiografia panorâmica",
        instrucoes: "Avaliação pré-operatória",
        observacoes: null,
      },
    ],
  },
};

// ---------- Defeito 1: prévia = conteúdo real = PDF, emissão direta ----------

test("defeito 1: prévia estruturada Odontologia/Harmonização é o conteúdo real do modelo, igual à emissão", () => {
  const casos = [
    ["RECEITA", PRESCRICOES.RECEITA, /Dipirona monoidratada 500 mg/],
    ["ATESTADO", PRESCRICOES.ATESTADO, /Necessita repouso domiciliar\./],
    ["EXAME_CIRURGIA", PRESCRICOES.EXAME_CIRURGIA, /Radiografia panorâmica/],
    ["RECEITA_HARMONIZACAO", PRESCRICOES.RECEITA, /Dipirona monoidratada 500 mg/],
    ["ATESTADO_HARMONIZACAO", PRESCRICOES.ATESTADO, /Necessita repouso domiciliar\./],
    ["EXAME_HARMONIZACAO", PRESCRICOES.EXAME_CIRURGIA, /Radiografia panorâmica/],
  ];
  for (const [chave, prescricao, esperado] of casos) {
    const modelo = modeloDaDefinicao(chave);
    const campos = camposEstruturadosDaPrescricao(prescricao);
    const previa = montarPreviaDocumento({
      modelo,
      paciente: PACIENTE,
      profissional: PROFISSIONAL,
      camposAdicionais: campos,
      identidadeClinica: IDENTIDADE,
      codigo: "RX-TESTE",
    });
    // Emissão renderiza pelo mesmo serviço: conteúdo idêntico.
    const emitido = renderizarModeloDocumento({
      modelo,
      valoresAutomaticos: construirValoresAutomaticosDocumento({
        paciente: PACIENTE,
        profissional: PROFISSIONAL,
        codigo: "RX-TESTE",
        data: new Date(),
        identidadeClinica: IDENTIDADE,
      }),
      camposAdicionais: campos,
    });
    assert.match(previa.conteudoHtml, esperado, chave);
    assert.doesNotMatch(
      previa.conteudoHtml,
      /conteúdo preenchido no editor estruturado|placeholder/i,
      chave,
    );
    // Igualdade de conteúdo (data pode virar o dia entre chamadas).
    const normalizar = (html) =>
      html.replace(/\d{1,2} de [a-zç]+ de \d{4}/gi, "DATA");
    assert.equal(normalizar(previa.conteudoHtml), normalizar(emitido), chave);
    assert.deepEqual(previa.variaveisFaltantes, [], chave);
  }
});

test("defeito 1: declaração e termo emitem direto nas duas áreas com conteúdo real", () => {
  for (const chave of [
    "DECLARACAO_COMPARECIMENTO",
    "DECLARACAO_COMPARECIMENTO_HARMONIZACAO",
    "CONSENTIMENTO",
    "CONSENTIMENTO_HARMONIZACAO",
  ]) {
    const modelo = modeloDaDefinicao(chave);
    const previa = montarPreviaDocumento({
      modelo,
      paciente: PACIENTE,
      profissional: PROFISSIONAL,
      camposAdicionais: { "consentimento.procedimento": "Implante" },
      identidadeClinica: IDENTIDADE,
    });
    assert.match(previa.conteudoHtml, /Paciente Teste/, chave);
    assert.match(previa.conteudoHtml, /Clínica Teste/, chave);
    assert.deepEqual(previa.variaveisFaltantes, [], chave);
  }
});

test("defeito 1: tela emite direto sem desvio pelo rascunho e sem botão desabilitado estruturado", async () => {
  const tela = await ler(
    "../../frontend/src/pages/PacienteDetalhes/DocumentosPaciente/index.tsx",
  );
  assert.doesNotMatch(tela, /salve o rascunho e emita na seção Rascunhos/i);
  assert.doesNotMatch(tela, /conteúdo preenchido no editor estruturado acima/);
  assert.match(tela, /emitirEstruturadoDireto/);
  assert.match(tela, /aoAlterar=\{setDadosEditorEstruturado\}/);
  // Botões de emissão não desabilitam mais pelo editor estruturado.
  assert.doesNotMatch(
    tela,
    /!modeloSelecionado \|\|\s*usaEditorEstruturadoServidor \|\|/,
  );
  const emissao = await ler(
    "../src/services/emissao-prescricao-odontologica.service.js",
  );
  assert.match(emissao, /renderizarModeloDocumento/);
  assert.doesNotMatch(emissao, /montarHtmlReceita|montarHtmlDocumentoPrescritor/);
});

// ---------- Defeito 2: modelo antigo genérico ----------

test("defeito 2: receituário antigo com declaração genérica é erro claro, nunca prévia silenciosa", () => {
  const modeloAntigo = {
    id: "modelo-antigo",
    nome: "Receituário antigo",
    versaoAtual: 3,
    conteudoHtml:
      "<h1>Título do documento</h1><p>Eu, {{paciente.nome}}, declaro que recebi todas as informações necessárias.</p>",
    parametros: ["paciente.nome"],
    tipoDocumento: {
      nome: "Receituário Odontológico",
      codigo: "RECEITUARIO_ODONTOLOGICO",
      categoriaDocumento: "Receita",
    },
  };
  assert.throws(
    () =>
      montarPreviaDocumento({
        modelo: modeloAntigo,
        paciente: PACIENTE,
        profissional: PROFISSIONAL,
        camposAdicionais: { "receituario.prescricao": "Dipirona 500 mg" },
        identidadeClinica: IDENTIDADE,
      }),
    (erro) =>
      erro.codigo === "MODELO_CLINICO_SEM_CAMPO_ESTRUTURADO" &&
      /\{\{receituario\.prescricao\}\}/.test(erro.message),
  );
  assert.throws(
    () => validarConteudoModeloClinico(modeloAntigo),
    /Nada foi emitido com texto de outro documento/,
  );
  // Categoria clínica sem código também não escapa.
  assert.throws(
    () =>
      validarConteudoModeloClinico({
        ...modeloAntigo,
        tipoDocumento: { nome: "Receita", codigo: null, categoriaDocumento: "Receita" },
      }),
    (erro) => erro.codigo === "MODELO_CLINICO_SEM_CAMPO_ESTRUTURADO",
  );
});

// ---------- Defeito 3: catálogo ----------

function corresponde(registro, where = {}) {
  return Object.entries(where).every(([campo, valor]) => {
    if (campo === "OR") return valor.some((cond) => corresponde(registro, cond));
    if (campo === "AND") return valor.every((cond) => corresponde(registro, cond));
    return registro[campo] === valor;
  });
}

function clienteFakeCatalogo(medicamentos = []) {
  let seq = 0;
  const estado = { medicamentos: [...medicamentos] };
  return {
    estado,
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
  };
}

test("defeito 3: seed do catálogo idempotente nas duas áreas, sem duplicar legado", async () => {
  const cliente = clienteFakeCatalogo([
    {
      id: "legado-1",
      chaveNormalizada: "odontologia-dipirona-500mg-comprimido",
      areaSistema: "ODONTOLOGIA",
      fonte: "CATALOGO_INICIAL_MARCELLAERP",
      nome: "Dipirona da clínica (editado)",
      ativo: true,
    },
  ]);
  await garantirCatalogoMedicamentos(cliente, "ODONTOLOGIA");
  await garantirCatalogoMedicamentos(cliente, "ODONTOLOGIA");
  await garantirCatalogoMedicamentos(cliente, "HARMONIZACAO");
  await garantirCatalogoMedicamentos(cliente, "HARMONIZACAO");
  for (const area of ["ODONTOLOGIA", "HARMONIZACAO"]) {
    const daArea = cliente.estado.medicamentos.filter(
      (m) => m.areaSistema === area && m.ativo,
    );
    assert.equal(daArea.length, CATALOGO_MEDICAMENTOS_PADRAO.length, area);
    for (const termo of [/dipirona/i, /paracetamol/i, /amoxicilina/i]) {
      assert.ok(
        daArea.some((m) => termo.test(m.nome) || termo.test(m.principioAtivo || "")),
        `${area} ${termo}`,
      );
    }
  }
  // Legado reconhecido pela chave: não duplicou nem sobrescreveu.
  const dipironas = cliente.estado.medicamentos.filter(
    (m) => m.chaveNormalizada === "odontologia-dipirona-500mg-comprimido",
  );
  assert.equal(dipironas.length, 1);
  assert.equal(dipironas[0].nome, "Dipirona da clínica (editado)");
});

test("defeito 3: busca em Documentos nas duas áreas e texto livre preservado (fonte)", async () => {
  const rotas = await ler("../src/routes/documentos-pacientes.routes.js");
  assert.match(rotas, /\/paciente\/:pacienteId\/medicamentos/);
  const controller = await ler(
    "../src/controllers/documentos-pacientes.controller.js",
  );
  assert.match(controller, /garantirCatalogoMedicamentos\(prisma, areaSistema\)/);
  const tela = await ler(
    "../../frontend/src/pages/PacienteDetalhes/DocumentosPaciente/index.tsx",
  );
  assert.match(tela, /buscarMedicamentosDocumentos/);
  assert.match(tela, /texto livre/);
});

// ---------- Defeito 4: rascunhos ----------

test("defeito 4: rascunho Odonto com prescritor na relação não é rotulado sem prescritor", () => {
  const comRelacao = anotarRascunhoSemPrescritor({
    status: "RASCUNHO",
    profissionalId: null,
    profissional: { id: "prof-1", nome: "Dra. Teste" },
  });
  assert.equal(comRelacao.semPrescritor, false);
  assert.equal(comRelacao.rascunhoSemPrescritor, false);
  const semNada = anotarRascunhoSemPrescritor({
    status: "RASCUNHO",
    profissionalId: null,
    profissional: null,
  });
  assert.equal(semNada.rascunhoSemPrescritor, true);
});

test("defeito 4: snapshot do rascunho guarda modelo/campos e preserva ao reabrir", () => {
  const gravado = snapshotModeloDocumento({
    modeloId: "modelo-1",
    camposAdicionais: { "campo.regiao_tratada": "Lábios", "clinica.nome": "" },
  });
  assert.equal(gravado.modeloId, "modelo-1");
  // Automática velha não viaja no rascunho.
  assert.deepEqual(gravado.camposAdicionais, { "campo.regiao_tratada": "Lábios" });
  const reaberto = snapshotModeloDocumento({}, gravado);
  assert.equal(reaberto.modeloId, "modelo-1");
  assert.deepEqual(reaberto.camposAdicionais, gravado.camposAdicionais);
});

test("defeito 4: tela restaura itens do rascunho local e limpa após emitir (fonte)", async () => {
  const tela = await ler(
    "../../frontend/src/pages/PacienteDetalhes/DocumentosPaciente/index.tsx",
  );
  assert.match(tela, /itensReceita: itensReceita\.map/);
  assert.match(tela, /itensReceitaDoTextoComposto/);
  assert.match(tela, /limparFormularioAposEmissao/);
  assert.match(tela, /rascunhoLocalEmEdicaoId/);
  // Editores gravam o prescritor selecionado no rascunho.
  for (const editor of [
    "EditorReceitaOdontologica",
    "EditorFormulaOdontologica",
    "EditorExamesCirurgiasOdontologicos",
    "EditorAtestadoOdontologico",
  ]) {
    const fonte = await ler(
      `../../frontend/src/pages/PacienteDetalhes/OdontologiaPaciente/PrescritorOdontologico/${editor}/index.tsx`,
    );
    assert.match(fonte, /profissionalPrescritorId/, editor);
    assert.match(fonte, /aoAlterar/, editor);
  }
});

// ---------- Defeito 5: variável clínica ----------

test("defeito 5: declaração resolve a clínica ou avisa o que falta, nas duas áreas", () => {
  for (const chave of [
    "DECLARACAO_COMPARECIMENTO",
    "DECLARACAO_COMPARECIMENTO_HARMONIZACAO",
  ]) {
    const modelo = modeloDaDefinicao(chave);
    const comClinica = montarPreviaDocumento({
      modelo,
      paciente: PACIENTE,
      profissional: PROFISSIONAL,
      // Rascunho antigo com automática vazia não apaga a clínica.
      camposAdicionais: { "clinica.nome": "" },
      identidadeClinica: IDENTIDADE,
    });
    assert.match(comClinica.conteudoHtml, /compareceu à <strong>Clínica Teste<\/strong>/, chave);
    assert.doesNotMatch(comClinica.conteudoHtml, /compareceu à <strong><\/strong>/, chave);

    const semClinica = montarPreviaDocumento({
      modelo,
      paciente: PACIENTE,
      profissional: PROFISSIONAL,
      identidadeClinica: { nome: "Sistema da clínica" },
    });
    assert.ok(semClinica.variaveisFaltantes.includes("clinica.nome"), chave);
  }
  // Todas as variáveis dos modelos padrão resolvem com cadastro completo.
  for (const chave of Object.keys(DEFINICOES_DOCUMENTOS_PRESCRITOR)) {
    const modelo = modeloDaDefinicao(chave);
    const faltantes = variaveisNaoResolvidasDocumento({
      modelo,
      valoresAutomaticos: construirValoresAutomaticosDocumento({
        paciente: PACIENTE,
        profissional: PROFISSIONAL,
        codigo: "DOC-1",
        data: new Date(),
        identidadeClinica: IDENTIDADE,
      }),
      camposAdicionais: {
        "receituario.prescricao": "x",
        "formula.composicao": "x",
        "solicitacao.itens": "x",
        "atestado.texto": "x",
        "atestado.finalidade": "x",
        "consentimento.procedimento": "x",
      },
    });
    assert.deepEqual(faltantes, [], chave);
  }
});

// ---------- Defeito 6: profissional recém-criado ----------

test("defeito 6: profissionais recarregam com os dados da tela, sem reload (fonte)", async () => {
  const tela = await ler(
    "../../frontend/src/pages/PacienteDetalhes/DocumentosPaciente/index.tsx",
  );
  assert.match(tela, /async function carregarProfissionais\(\)/);
  assert.match(tela, /carregarProfissionais\(\),\s*\n\s*\]\);/);
});

// ---------- Sem-prova: legado, modelo editado, padrão editado ----------

test("sem-prova: modelo editado pela clínica reflete na emissão", () => {
  const modelo = modeloDaDefinicao("ATESTADO");
  modelo.conteudoHtml =
    "<h1>ATESTADO DA CLÍNICA EDITADO</h1><p>{{paciente.nome}}</p><div>{{atestado.texto}}</div><p>{{profissional.nome}} {{profissional.registro}}</p>";
  modelo.parametros = ["paciente.nome", "atestado.texto"];
  modelo.versaoAtual = 7;
  const previa = montarPreviaDocumento({
    modelo,
    paciente: PACIENTE,
    profissional: PROFISSIONAL,
    camposAdicionais: camposEstruturadosDaPrescricao(PRESCRICOES.ATESTADO),
    identidadeClinica: IDENTIDADE,
  });
  assert.match(previa.conteudoHtml, /ATESTADO DA CLÍNICA EDITADO/);
  assert.match(previa.conteudoHtml, /Necessita repouso domiciliar\./);
  assert.equal(previa.modeloVersao, 7);
});

function clienteFakeSeedCompleto() {
  let seq = 0;
  const estado = { tipos: [], modelos: [], versoes: [], medicamentos: [] };
  const colecao = (nome) => ({
    findFirst: async ({ where } = {}) =>
      estado[nome].find((r) => corresponde(r, where)) || null,
    findMany: async ({ where } = {}) =>
      estado[nome].filter((r) => corresponde(r, where)),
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
    upsert: async ({ where, update, create }) => {
      const existente = estado[nome].find(
        (r) => r.chaveNormalizada === where.chaveNormalizada,
      );
      if (existente) return Object.assign(existente, update);
      const registro = { id: `${nome}-${++seq}`, ...create };
      estado[nome].push(registro);
      return registro;
    },
  });
  const cliente = {
    estado,
    tipoDocumento: colecao("tipos"),
    modeloDocumento: colecao("modelos"),
    modeloDocumentoVersao: colecao("versoes"),
    medicamentoCatalogo: colecao("medicamentos"),
    $transaction: async (cb) => cb(cliente),
  };
  return cliente;
}

test("sem-prova: padrão editado não é sobrescrito; padrão antigo genérico é reparado; catálogo entra no seed da área", async () => {
  const cliente = clienteFakeSeedCompleto();
  await garantirModelosPadraoArea(cliente, "ODONTOLOGIA");
  // Catálogo da área semeado junto (clínica existente).
  assert.equal(
    cliente.estado.medicamentos.filter((m) => m.areaSistema === "ODONTOLOGIA")
      .length,
    CATALOGO_MEDICAMENTOS_PADRAO.length,
  );
  const receituario = cliente.estado.modelos.find(
    (m) => m.nome === "Receituário Odontológico Padrão",
  );
  // Clínica editou o padrão (versão 2): seed não sobrescreve.
  receituario.conteudoHtml =
    "<h1>RECEITA DA CLÍNICA</h1><div>{{receituario.prescricao}}</div>";
  receituario.versaoAtual = 2;
  await garantirModelosPadraoArea(cliente, "ODONTOLOGIA");
  assert.match(receituario.conteudoHtml, /RECEITA DA CLÍNICA/);
  assert.equal(receituario.versaoAtual, 2);

  // Padrão antigo nunca editado com texto genérico: reparado.
  const cliente2 = clienteFakeSeedCompleto();
  await garantirModelosPadraoArea(cliente2, "HARMONIZACAO");
  const antigo = cliente2.estado.modelos.find(
    (m) => m.nome === "Receituário de Harmonização Facial Padrão",
  );
  antigo.conteudoHtml = "<p>declaro que recebi as informações</p>";
  antigo.versaoAtual = 1;
  await garantirModelosPadraoArea(cliente2, "HARMONIZACAO");
  assert.match(antigo.conteudoHtml, /\{\{receituario\.prescricao\}\}/);
});

test("sem-prova: legado do Prescritor continua legível e assinável no histórico único (fonte)", async () => {
  const tela = await ler(
    "../../frontend/src/pages/PacienteDetalhes/DocumentosPaciente/index.tsx",
  );
  assert.match(tela, /documentosHistorico/);
  assert.match(tela, /assinarDocumentoHistorico/);
  assert.match(tela, /abrirVisualizacao\(documento\.titulo, documento\.conteudoHtml\)/);
  const assinatura = await ler(
    "../src/controllers/assinatura-local-documentos.controller.js",
  );
  assert.match(assinatura, /prescricaoOdontologica/);
  assert.match(assinatura, /ASSINADA/);
  // Prescritor obrigatório preservado, inclusive exames.
  assert.equal(
    documentoExigePrescritor({
      tipoDocumento: {
        codigo: "SOLICITACAO_EXAMES_HARMONIZACAO",
        categoriaDocumento: "Exame",
      },
    }),
    true,
  );
  assert.equal(
    documentoExigePrescritor({
      tipoDocumento: {
        codigo: "DECLARACAO_COMPARECIMENTO_HARMONIZACAO",
        categoriaDocumento: "Comprovante",
      },
    }),
    false,
  );
});

// ---------- Varredura 14 parte 2: retry de emissão sem duplicar ----------

test("varredura14 retry: chave de emissão válida normaliza; inválida não vira idempotência", () => {
  assert.equal(
    normalizarChaveEmissaoDocumento(" 550e8400-e29b-41d4-a716-446655440000 "),
    "550e8400-e29b-41d4-a716-446655440000",
  );
  assert.equal(normalizarChaveEmissaoDocumento(""), null);
  assert.equal(normalizarChaveEmissaoDocumento(null), null);
  assert.equal(normalizarChaveEmissaoDocumento("curta"), null);
  assert.equal(normalizarChaveEmissaoDocumento("chave com espaco e 'aspas'"), null);
});

test("varredura14 retry: busca por chave só reaproveita documento emitido/assinado do paciente", () => {
  const busca = buscaDocumentoPorChaveEmissao("pac-1", "chave-emissao-1");
  assert.equal(busca.pacienteId, "pac-1");
  // Cancelado não é reaproveitado: retry após cancelamento emite novo.
  assert.deepEqual(busca.status, { in: ["EMITIDO", "ASSINADO"] });
  assert.deepEqual(busca.dadosSnapshot, {
    path: ["chaveEmissao"],
    equals: "chave-emissao-1",
  });
});

test("varredura14 retry: emissão por modelo devolve o já emitido antes de criar outro (fonte)", async () => {
  const controller = await ler(
    "../src/controllers/documentos-pacientes.controller.js",
  );
  const emitir = controller.slice(
    controller.indexOf("export async function emitirDocumentoPaciente"),
    controller.indexOf("export async function buscarMedicamentosDocumentos"),
  );
  // Lookup pela chave acontece antes do create e retorna jaEmitido.
  assert.ok(
    emitir.indexOf("buscaDocumentoPorChaveEmissao") <
      emitir.indexOf("prisma.documentoEmitido.create"),
  );
  assert.match(emitir, /jaEmitido: true/);
  // A chave é gravada no snapshot para o próximo retry encontrar.
  assert.match(emitir, /\.\.\.\(chaveEmissao \? \{ chaveEmissao \} : \{\}\)/);
});

test("varredura14 retry: emissão estruturada repetida barra 409 sem segundo documento (contrato)", async () => {
  const emissao = await ler(
    "../src/services/emissao-prescricao-odontologica.service.js",
  );
  // Só rascunho emite; já emitida é 409 nomeado que o front trata.
  assert.match(emissao, /PRESCRICAO_JA_EMITIDA/);
  assert.match(emissao, /PRESCRICAO_JA_PROCESSADA/);
  // Transação confere estado RASCUNHO/sem documento e o updateMany
  // condicional exige exatamente 1 linha — retry não cria outro.
  assert.match(emissao, /documentoEmitidoId:\s*\n?\s*null/);
  assert.match(emissao, /atualizacao\.count !==\s*\n?\s*1/);
  const prescritor = await ler(
    "../src/services/prescritor-odontologico.service.js",
  );
  // PATCH do retry sobre prescrição já emitida também barra 409
  // com o status nos detalhes (front reconhece "já emitido").
  assert.match(prescritor, /PRESCRICAO_NAO_EDITAVEL/);
});
