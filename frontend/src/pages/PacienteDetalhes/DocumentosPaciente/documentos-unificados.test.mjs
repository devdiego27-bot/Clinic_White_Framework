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
  erroEhDocumentoJaEmitido,
  filtrarHistoricoDocumentos,
  impressaoDigitalEmissao,
  inserirOuAtualizarPorId,
  resolverChaveEmissao,
  respostaEhMaisRecente,
  mesclarPorId,
  montarCamposDocumento,
  parametrosPendentesDocumento,
  renderizarPreviaDocumento,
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

// Varredura 14 parte 2 — rascunho visível na hora, formulário não
// limpa ao salvar, profissional recém-criado sem Atualizar e retry
// de emissão sem duplicar (defeitos média/baixa do portão).
test("varredura14 média: rascunho salvo entra/atualiza na lista na hora, sem duplicar", () => {
  const antigo = { id: "r1", titulo: "Receita", status: "RASCUNHO" };
  const outro = { id: "r2", titulo: "Atestado", status: "RASCUNHO" };
  // Salvar novo: aparece já, no topo, sem esperar refetch/Atualizar.
  assert.deepEqual(
    inserirOuAtualizarPorId([outro], antigo).map((i) => i.id),
    ["r1", "r2"],
  );
  // Salvar de novo o mesmo: substitui pelo id, contagem não cresce.
  const atualizado = { ...antigo, titulo: "Receita revisada" };
  const lista = inserirOuAtualizarPorId([antigo, outro], atualizado);
  assert.equal(lista.length, 2);
  assert.equal(lista[0].titulo, "Receita revisada");
  // Emitir: o mesmo item vira EMITIDA e sai do filtro de rascunhos.
  const emitida = { ...antigo, status: "EMITIDA" };
  assert.equal(
    inserirOuAtualizarPorId(lista, emitida).filter(
      (i) => i.status === "RASCUNHO",
    ).length,
    1,
  );
});

test("varredura14 média: tela guarda o rascunho salvo em edição e confirma junto à ação (fonte)", () => {
  const tela = ler("./index.tsx");
  // Pai usa a resposta do salvamento: lista imediata + continua em
  // edição (salvar de novo = PATCH do mesmo id) + confirmação.
  assert.match(tela, /function aoSalvarRascunhoEstruturado/);
  assert.match(tela, /inserirOuAtualizarPorId\(atuais, salva\)/);
  assert.match(tela, /setRascunhoEmEdicao\(salva\)/);
  assert.match(tela, /aoSalvar=\{aoSalvarRascunhoEstruturado\}/);
  // Não volta ao comportamento que limpava: zerar a edição ao
  // salvar nem chave do editor dependente do id do rascunho.
  assert.doesNotMatch(
    tela,
    /aoSalvar=\{\(\) => \{\s*setRascunhoEmEdicao\(null\)/,
  );
  assert.doesNotMatch(tela, /key=\{`\$\{rascunhoEmEdicao\?\.id/);
  assert.match(tela, /key=\{chaveEditorEstruturado\}/);
  // Confirmação junto à ação nas duas áreas: MensagemAcao no
  // editor estruturado (Odontologia) e no rodapé (modelo/local).
  assert.equal(
    (tela.match(/<MensagemAcao sucesso=\{mensagemSucessoDocumentos\} \/>/g) || [])
      .length,
    2,
  );
  assert.match(tela, /já visível na seção Rascunhos abaixo/);
  // Rascunho local (Harmonização/customizado): upsert por id, sem
  // limpar o formulário e sem modal de sucesso.
  assert.match(tela, /inserirOuAtualizarPorId\(rascunhosLocaisRef\.current, rascunho\)/);
  assert.doesNotMatch(tela, /title: "Rascunho salvo"/);
  const salvarLocal = tela.slice(
    tela.indexOf("function salvarRascunhoLocal"),
    tela.indexOf("function reabrirRascunhoLocal"),
  );
  assert.doesNotMatch(
    salvarLocal,
    /limparFormulario|setModeloId\(""\)|setTitulo\(""\)|setCamposAdicionais\(\{\}\)/,
  );
});

test("varredura14 média: nenhum editor limpa o formulário ao salvar; clique duplo não duplica (fonte)", () => {
  for (const editor of [
    "EditorReceitaOdontologica",
    "EditorFormulaOdontologica",
    "EditorExamesCirurgiasOdontologicos",
    "EditorAtestadoOdontologico",
  ]) {
    const fonte = ler(
      `../OdontologiaPaciente/PrescritorOdontologico/${editor}/index.tsx`,
    );
    // Guarda síncrona de salvamento nos 4 editores.
    assert.match(fonte, /salvandoRef\.current/, editor);
    // Salvar entrega a prescrição salva ao pai (id p/ atualizar).
    assert.match(fonte, /aoSalvar\?\.\(\s*resposta\.prescricao/, editor);
  }
  const receita = ler(
    "../OdontologiaPaciente/PrescritorOdontologico/EditorReceitaOdontologica/index.tsx",
  );
  // Receita era o editor que limpava ao salvar: não limpa mais
  // (limpar segue só no botão manual e ao cancelar/trocar modelo).
  const salvarReceita = receita.slice(
    receita.indexOf("async function salvarRascunho"),
    receita.indexOf("return (", receita.indexOf("async function salvarRascunho")),
  );
  assert.doesNotMatch(salvarReceita, /limparFormulario\(\)/);
});

test("varredura14 baixa: profissional recém-criado aparece ao abrir o seletor/trocar, sem Atualizar (fonte)", () => {
  const tela = ler("./index.tsx");
  // Refetch ao abrir o seletor, ao montar/trocar de área e ao
  // voltar o foco (carregarDados) — sem reload nem Atualizar.
  assert.match(tela, /onFocus=\{\(\) => void carregarProfissionais\(\)\}/);
  assert.match(tela, /void carregarProfissionais\(\);\n.*\[areaTela\]/s);
  // Resposta antiga não apaga a lista nova (profissional some).
  assert.match(tela, /sequenciaProfissionaisRef/);
  assert.match(tela, /sequenciaCargaRef/);
  assert.equal(respostaEhMaisRecente(3, 3), true);
  assert.equal(respostaEhMaisRecente(2, 3), false);
});

test("varredura14 retry: mesma emissão reusa a chave; conteúdo alterado gera outra", () => {
  const payload = {
    pacienteId: "pac-1",
    modeloId: "mod-1",
    titulo: "Declaração",
    camposAdicionais: { "campo.regiao": "Lábios", "campo.obs": "x" },
    profissionalId: "prof-1",
  };
  // Ordem das chaves não muda a impressão (retry idêntico).
  const reordenado = {
    profissionalId: "prof-1",
    camposAdicionais: { "campo.obs": "x", "campo.regiao": "Lábios" },
    titulo: "Declaração",
    modeloId: "mod-1",
    pacienteId: "pac-1",
  };
  assert.equal(
    impressaoDigitalEmissao(payload),
    impressaoDigitalEmissao(reordenado),
  );
  let geradas = 0;
  const gerar = () => `chave-${++geradas}`;
  const primeira = resolverChaveEmissao(
    null,
    impressaoDigitalEmissao(payload),
    gerar,
  );
  const retry = resolverChaveEmissao(
    primeira,
    impressaoDigitalEmissao(reordenado),
    gerar,
  );
  assert.equal(retry.chave, primeira.chave);
  assert.equal(geradas, 1);
  // Editou o conteúdo: emissão nova de propósito, chave nova.
  const alterado = { ...payload, titulo: "Declaração corrigida" };
  const nova = resolverChaveEmissao(
    primeira,
    impressaoDigitalEmissao(alterado),
    gerar,
  );
  assert.notEqual(nova.chave, primeira.chave);
});

test("varredura14 retry: emissão estruturada já emitida é reconhecida, cancelada não", () => {
  const erro409 = (codigo, status) => ({
    response: { status: 409, data: { codigo, detalhes: { status } } },
  });
  assert.equal(erroEhDocumentoJaEmitido(erro409("PRESCRICAO_JA_EMITIDA")), true);
  assert.equal(
    erroEhDocumentoJaEmitido(erro409("PRESCRICAO_NAO_EDITAVEL", "EMITIDA")),
    true,
  );
  assert.equal(
    erroEhDocumentoJaEmitido(erro409("PRESCRICAO_NAO_EDITAVEL", "CANCELADA")),
    false,
  );
  assert.equal(
    erroEhDocumentoJaEmitido({ response: { status: 500, data: {} } }),
    false,
  );
  assert.equal(erroEhDocumentoJaEmitido(new Error("rede")), false);
  const tela = ler("./index.tsx");
  // Os três caminhos de emissão tratam o já-emitido sem duplicar e
  // têm guarda síncrona contra clique duplo.
  assert.equal(
    (tela.match(/erroEhDocumentoJaEmitido\(erro/g) || []).length,
    3,
  );
  assert.match(tela, /emissaoEmAndamentoRef\.current\) return/);
  assert.match(tela, /chaveEmissao: chaveEmissaoPara\(/);
});

test("varredura15 prévia: campos derivados do estado vivo, cópia velha não compete", () => {
  // Receita Harmonização reaberta do rascunho: itens restaurados,
  // cópia composta velha sem posologia — a montagem deriva dos itens.
  const receita = montarCamposDocumento({
    tipoClinico: "RECEITA",
    usaEditorEstruturadoServidor: false,
    itensReceita: [
      {
        nome: "Dipirona 500 mg",
        quantidade: "1 caixa",
        viaAdministracao: "Via oral",
        frequencia: "de 6/6 horas",
        duracao: "por 3 dias",
        posologia: "Tomar 1 comprimido de 6/6h",
      },
    ],
    camposAdicionais: { "receituario.prescricao": "1. Dipirona 500 mg" },
    valoresAutomaticos: { "paciente.nome": "Paciente" },
  });
  assert.match(receita["receituario.prescricao"], /Tomar 1 comprimido de 6\/6h/);
  assert.match(receita["receituario.prescricao"], /Frequência: de 6\/6 horas/);
  assert.match(receita["receituario.prescricao"], /Duração: por 3 dias/);
  assert.match(receita["receituario.prescricao"], /Quantidade: 1 caixa/);

  // Atestado Odontologia: finalidade/texto do payload do editor
  // vencem as chaves vazias inicializadas ao selecionar o modelo.
  const atestado = montarCamposDocumento({
    tipoClinico: "ATESTADO",
    usaEditorEstruturadoServidor: true,
    dadosEditorEstruturado: {
      tipo: "ATESTADO",
      conteudoLivre: "Necessita repouso domiciliar.",
      itens: [
        { tipo: "ATESTADO", nome: "Afastamento de atividades", instrucoes: "3 dias" },
      ],
    },
    camposAdicionais: {
      "atestado.finalidade": "",
      "atestado.texto": "",
      "campo.regiao_tratada": "Face",
    },
    valoresAutomaticos: {},
  });
  assert.equal(atestado["atestado.finalidade"], "Afastamento de atividades");
  assert.equal(atestado["atestado.texto"], "Necessita repouso domiciliar.");
  assert.equal(atestado["campo.regiao_tratada"], "Face");

  // Rascunho antigo só com texto composto (sem itens) preserva o texto.
  const legado = montarCamposDocumento({
    tipoClinico: "RECEITA",
    usaEditorEstruturadoServidor: false,
    itensReceita: [{ nome: "", posologia: "", quantidade: "" }],
    camposAdicionais: { "receituario.prescricao": "1. Texto composto antigo" },
    valoresAutomaticos: {},
  });
  assert.equal(legado["receituario.prescricao"], "1. Texto composto antigo");
});

test("varredura15 prévia: termo pede procedimento pelo marcador do HTML, parametros velhos não escondem", () => {
  const modelo = {
    conteudoHtml: "<p>procedimento {{consentimento.procedimento}} de {{paciente.nome}}</p>",
    parametros: [],
  };
  assert.deepEqual(
    parametrosPendentesDocumento({
      modelo,
      valoresAutomaticos: { "paciente.nome": "Paciente" },
      tipoClinico: null,
    }),
    ["consentimento.procedimento"],
  );
  const previa = renderizarPreviaDocumento({
    modelo,
    valoresAutomaticos: { "paciente.nome": "Paciente Teste" },
    camposAdicionais: { "consentimento.procedimento": "Implante dentário" },
  });
  assert.match(previa, /Implante dentário/);
  assert.doesNotMatch(previa, /\{\{/);
});

test("varredura15 prévia: tela usa montagem e renderizador únicos, sem cópia sincronizada", () => {
  const tela = ler("./index.tsx");
  assert.match(tela, /montarCamposDocumento\(\{/);
  assert.match(tela, /renderizarPreviaDocumento\(\{/);
  assert.match(tela, /parametrosPendentesDocumento\(\{/);
  // Sem preenchimento próprio nem cópia do texto composto em
  // camposAdicionais (dois caminhos de montagem da falha).
  assert.doesNotMatch(tela, /function preencherConteudo/);
  assert.doesNotMatch(tela, /"receituario\.prescricao": comporTextoReceita/);
  assert.doesNotMatch(tela, /"solicitacao\.itens": comporTextoExames/);
  // Via/frequência/duração coletados na receita da Harmonização.
  assert.match(tela, /viaAdministracao: evento\.target\.value/);
  assert.match(tela, /frequencia: evento\.target\.value/);
  assert.match(tela, /duracao: evento\.target\.value/);
});
