import assert from "node:assert/strict";
import { access, readFile, readdir, rm } from "node:fs/promises";
import test from "node:test";

// REGISTRO desligado para estes testes: modo single-tenant.
// Mesmo padrao de tests/multi-tenant.test.mjs - atribuir string vazia
// (em vez de `delete`): o dotenv, carregado na importacao do app, nao
// sobrescreve variaveis ja definidas. Sem isso, um backend/.env presente
// religaria o REGISTRO e as requisicoes sem Host de clinica falhariam
// com 404 de tenant antes da autenticacao.
process.env.REGISTRO_DATABASE_URL = "";

import { validarEspecificacaoModulo } from "../src/modules/construtor-ia/services/especificacao.service.js";
import { gerarModeloPrisma, gerarPaginaFrontend, gerarRotasBackend } from "../src/modules/construtor-ia/services/preview.service.js";
import { gerarServicoBackendCompleto } from "../src/modules/construtor-ia/services/gerador-crud-backend.service.js";
import { prepararDados } from "../src/modules/construtor-ia/runtime/crud-generico.js";
import { criarCrudGenerico } from "../src/modules/construtor-ia/runtime/crud-generico.js";
import { criarClienteMultiarea, registrarModeloAreaDireta } from "../src/lib/prisma-multiarea.js";
import { executarComContextoArea } from "../src/lib/contexto-area-requisicao.js";
import { executarHandlerModulo, limparHandlersModuloParaTestes, registrarHandlerModulo } from "../src/modules/construtor-ia/runtime/actions-registry.js";
import { homologarRollbackTemporario } from "../src/modules/construtor-ia/services/publicacao-preparada.service.js";
import { integrarModeloPrismaAoSchema } from "../src/modules/construtor-ia/services/prisma-relacoes.service.js";
import { gerarPreviewModulo } from "../src/modules/construtor-ia/services/preview.service.js";
import { prepararPublicacaoPreview } from "../src/modules/construtor-ia/services/publicacao-preparada.service.js";
import { desfazerPreparacaoPublicacao } from "../src/modules/construtor-ia/services/publicacao-preparada.service.js";
import { concluirPublicacaoPreparada, deveExecutarRollbackAutomaticoPreMigration } from "../src/modules/construtor-ia/services/conclusao-publicacao.service.js";
import { analisarIntegracaoRegistrosPublicados } from "../src/modules/construtor-ia/services/integracao-registros.service.js";

function spec(overrides = {}) {
  return {
    versao: "1.0",
    nome: "ModuloTeste",
    titulo: "Movimentações de Estoque",
    descricao: "Módulo temporário para validar o construtor.",
    rota: "modulo-teste",
    modelo: { nome: "RegistroTeste", tabela: "registros_teste", campos: [
      { nome: "descricao", rotulo: "Observações", tipo: "texto", obrigatorio: true, unico: false, exibirNaListagem: true, permitirFiltro: false, permitirPesquisa: true },
    ] },
    menu: { titulo: "Módulo teste", secao: "GESTAO", ordem: 900, icone: "FiGrid" },
    permissoes: { visualizar: ["ADMIN"], criar: ["ADMIN"], editar: ["ADMIN"], excluir: ["ADMIN"] },
    recursos: { listagem: true, cadastro: true, edicao: true, exclusao: true, filtros: true, paginacao: true, auditoria: true, exclusaoLogica: true },
    ...overrides,
  };
}

test("ModuleSpec CRUD 1.0 antigo continua valido", () => {
  const resultado = validarEspecificacaoModulo(spec());
  assert.equal(resultado.valida, true);
  assert.deepEqual(resultado.especificacao.acoes, []);
  assert.deepEqual(resultado.especificacao.multiArea, { modo: "GLOBAL" });
});

test("ModuleSpec 1.0 aceita modulo interno com menu ausente e rejeita menu nulo", () => {
  const semMenu = spec();
  delete semMenu.menu;

  const resultadoSemMenu = validarEspecificacaoModulo(semMenu);
  assert.equal(resultadoSemMenu.valida, true);
  assert.equal(resultadoSemMenu.especificacao.menu, undefined);

  const resultadoMenuNulo = validarEspecificacaoModulo(spec({ menu: null }));
  assert.equal(resultadoMenuNulo.valida, false);

  const prisma = gerarModeloPrisma(resultadoSemMenu.especificacao);
  const servico = gerarServicoBackendCompleto(resultadoSemMenu.especificacao);
  const rotas = gerarRotasBackend(resultadoSemMenu.especificacao);
  assert.match(prisma, /model RegistroTeste/);
  assert.match(servico, /criarCrudGenerico/);
  assert.match(rotas, /router\.get\([\s\S]*"\/"/);
});

test("endpoint real da tela aceita menu ausente e preserva menu normal", async () => {
  process.env.AI_BUILDER_ENABLED = "true";
  const [{ default: jwt }, { default: authConfig }, { default: prisma }, { default: app }] = await Promise.all([
    import("jsonwebtoken"),
    import("../src/config/auth.js"),
    import("../src/lib/prisma.js"),
    import(`../src/app.js?testeModuloInterno=${Date.now()}`),
  ]);
  const buscarUsuarioOriginal = prisma.usuario.findUnique;
  const buscarConfiguracaoOriginal = prisma.configuracaoClinica.findUnique;
  prisma.usuario.findUnique = async () => ({
    id: "admin-modulo-interno",
    nome: "Administrador de teste",
    email: "admin-modulo-interno@teste.local",
    perfil: "ADMIN",
    profissao: null,
    areaInicial: "HARMONIZACAO",
    areasPermitidas: ["HARMONIZACAO"],
    modulosPermitidos: [],
    ativo: true,
  });
  prisma.configuracaoClinica.findUnique = async () => ({
    id: "principal",
    modoClinica: "HARMONIZACAO",
    areasHabilitadas: ["HARMONIZACAO"],
  });

  const servidor = app.listen(0, "127.0.0.1");
  try {
    await new Promise((resolve, reject) => {
      servidor.once("listening", resolve);
      servidor.once("error", reject);
    });
    const endereco = servidor.address();
    const token = jwt.sign(
      { perfil: "ADMIN" },
      authConfig.jwtSecret,
      { subject: "admin-modulo-interno", issuer: "clinica-framework", audience: "clinica-framework-frontend", expiresIn: "5m" },
    );
    const validarNoEndpoint = async (especificacao) => {
      const resposta = await fetch(`http://127.0.0.1:${endereco.port}/api/construtor-ia/validar-especificacao`, {
        method: "POST",
        headers: {
          authorization: `Bearer ${token}`,
          "content-type": "application/json",
          "x-clinica-area": "HARMONIZACAO",
        },
        body: JSON.stringify({ especificacao }),
      });
      return { status: resposta.status, corpo: await resposta.json() };
    };

    const interno = spec();
    delete interno.menu;
    const respostaInterno = await validarNoEndpoint(interno);
    assert.equal(respostaInterno.status, 200);
    assert.equal(respostaInterno.corpo.valida, true);
    assert.equal(Object.hasOwn(respostaInterno.corpo.especificacao, "menu"), false);

    const respostaNormal = await validarNoEndpoint(spec());
    assert.equal(respostaNormal.status, 200);
    assert.equal(respostaNormal.corpo.valida, true);
    assert.equal(respostaNormal.corpo.especificacao.menu.titulo, "Módulo teste");
  } finally {
    await new Promise((resolve) => servidor.close(resolve));
    prisma.usuario.findUnique = buscarUsuarioOriginal;
    prisma.configuracaoClinica.findUnique = buscarConfiguracaoOriginal;
  }
});

test("modulo interno gera backend e rota sem artefatos ou registro de menu frontend", async () => {
  process.env.AI_BUILDER_ENABLED = "true";
  const sufixo = `${Date.now()}`;
  const entrada = spec({
    nome: `ModuloInterno${sufixo}`,
    titulo: "Módulo interno de teste",
    rota: `modulo-interno-${sufixo}`,
    modelo: {
      nome: `RegistroInterno${sufixo}`,
      tabela: `registros_internos_${sufixo}`,
      campos: [
        { nome: "descricao", rotulo: "Descrição", tipo: "texto", obrigatorio: true, unico: false, exibirNaListagem: true, permitirFiltro: false, permitirPesquisa: true },
      ],
    },
  });
  delete entrada.menu;
  const validada = validarEspecificacaoModulo(entrada);
  assert.equal(validada.valida, true);

  const integracoes = await analisarIntegracaoRegistrosPublicados(validada.especificacao);
  assert.deepEqual(integracoes.map((item) => item.tipo), ["REGISTRAR_ROTA_BACKEND"]);

  const raiz = new URL("../../", import.meta.url);
  const schema = new URL("../prisma/schema.prisma", import.meta.url);
  const rotasCentrais = new URL("../src/modules/construtor-ia/integracoes/rotas-publicadas.js", import.meta.url);
  const modulosCentrais = new URL("../../frontend/src/modules/modulos-publicados.tsx", import.meta.url);
  const schemaAntes = await readFile(schema);
  const rotasAntes = await readFile(rotasCentrais);
  const modulosAntes = await readFile(modulosCentrais);
  let previewId;
  let preparacaoId;
  let pastaPreview;
  let pastaBackup;

  try {
    const preview = await gerarPreviewModulo(entrada, { usuario: null });
    previewId = preview.preview.id;
    pastaPreview = new URL(`.ai-builder/previews/${previewId}/`, raiz);

    await access(new URL(`prisma/${entrada.modelo.nome}.prisma`, pastaPreview));
    await access(new URL(`backend/src/services/${entrada.rota}.service.js`, pastaPreview));
    await access(new URL(`backend/src/controllers/${entrada.rota}.controller.js`, pastaPreview));
    await access(new URL(`backend/src/routes/${entrada.rota}.routes.js`, pastaPreview));
    await assert.rejects(() => access(new URL(`frontend/src/services/${entrada.rota}.service.ts`, pastaPreview)), { code: "ENOENT" });
    await assert.rejects(() => access(new URL(`frontend/src/pages/${entrada.nome}/index.tsx`, pastaPreview)), { code: "ENOENT" });

    const preparacao = await prepararPublicacaoPreview(previewId, { confirmacao: `PREPARAR ${previewId}`, usuario: null });
    preparacaoId = preparacao.preparacaoId;
    pastaBackup = new URL(`.ai-builder/backups/${preparacaoId}/`, raiz);

    await access(new URL(`backend/src/services/${entrada.rota}.service.js`, raiz));
    await access(new URL(`backend/src/routes/${entrada.rota}.routes.js`, raiz));
    assert.notDeepEqual(await readFile(schema), schemaAntes);
    assert.notDeepEqual(await readFile(rotasCentrais), rotasAntes);
    assert.deepEqual(await readFile(modulosCentrais), modulosAntes);
    await assert.rejects(() => access(new URL(`frontend/src/pages/${entrada.nome}/index.tsx`, raiz)), { code: "ENOENT" });

    await desfazerPreparacaoPublicacao(preparacaoId, { confirmacao: `DESFAZER ${preparacaoId}`, usuario: null });
  } finally {
    if (pastaBackup && preparacaoId) {
      try {
        const backup = JSON.parse(await readFile(new URL("backup.json", pastaBackup), "utf8"));
        if (!backup.desfeito) {
          await desfazerPreparacaoPublicacao(preparacaoId, { confirmacao: `DESFAZER ${preparacaoId}`, usuario: null });
        }
      } catch {}
    }
    if (pastaPreview) await rm(pastaPreview, { recursive: true, force: true });
    if (pastaBackup) await rm(pastaBackup, { recursive: true, force: true });
  }

  assert.deepEqual(await readFile(schema), schemaAntes);
  assert.deepEqual(await readFile(rotasCentrais), rotasAntes);
  assert.deepEqual(await readFile(modulosCentrais), modulosAntes);
});

test("relacao, somente leitura, action e multi-area sao validados e gerados", () => {
  const entrada = spec({
    modelo: { nome: "RegistroTeste", tabela: "registros_teste", campos: [
      { nome: "produtoId", rotulo: "Produto", tipo: "relacao", obrigatorio: true, unico: false, exibirNaListagem: true, permitirFiltro: true, permitirPesquisa: true, relacao: { modelo: "Produto", campoValor: "id", campoRotulo: "nome", rota: "produtos" } },
      { nome: "custoTotal", rotulo: "Custo total", tipo: "moeda", obrigatorio: false, unico: false, exibirNaListagem: true, permitirFiltro: false, permitirPesquisa: false, somenteLeitura: true },
    ] },
    multiArea: { modo: "DIRETO" },
    acoes: [{ nome: "registrarEntrada", rotulo: "Registrar entrada", metodo: "POST", rota: "registrar-entrada", perfis: ["ADMIN", "RECEPCAO"], campos: [], handler: "registrarEntradaEstoque", transacional: true, visivelNoFrontend: true }],
  });
  const resultado = validarEspecificacaoModulo(entrada);
  assert.equal(resultado.valida, true);
  const prisma = gerarModeloPrisma(resultado.especificacao);
  assert.match(prisma, /produtoId String/);
  assert.match(prisma, /produto Produto @relation\("ConstrutorIa_RegistroTeste_produtoId", fields: \[produtoId\], references: \[id\]\)/);
  assert.match(prisma, /areaSistema AreaSistema/);
  const service = gerarServicoBackendCompleto(resultado.especificacao);
  assert.match(service, /somenteLeitura/);
  assert.match(service, /listarOpcoesRelacao/);
  const rotas = gerarRotasBackend(resultado.especificacao);
  assert.match(rotas, /autorizarPerfis\("ADMIN", "RECEPCAO"\)/);
  assert.match(rotas, /executarAcao\("registrarEntrada"\)/);
  const pagina = gerarPaginaFrontend(resultado.especificacao);
  assert.match(pagina, /Movimentações de Estoque/);
  assert.doesNotMatch(pagina, /"handler"/);
  assert.doesNotMatch(pagina, /"transacional"/);
  assert.match(gerarPaginaFrontend(validarEspecificacaoModulo(spec()).especificacao), /Observações/);
});

test("action preserva execucao no backend e projeta somente o contrato aceito no frontend", async () => {
  process.env.AI_BUILDER_ENABLED = "true";
  const sufixo = `${Date.now()}`;
  const entrada = spec({
    nome: `TesteActionFrontend${sufixo}`,
    rota: `teste-action-frontend-${sufixo}`,
    acoes: [{
      nome: "processar",
      rotulo: "Processar",
      metodo: "POST",
      rota: "processar",
      perfis: ["ADMIN"],
      campos: [],
      confirmacao: "Confirma o processamento?",
      handler: "processarActionFrontend",
      transacional: true,
      visivelNoFrontend: true,
    }],
  });
  const validada = validarEspecificacaoModulo(entrada);
  assert.equal(validada.valida, true);

  const pagina = gerarPaginaFrontend(validada.especificacao);
  assert.doesNotMatch(pagina, /"handler"/);
  assert.doesNotMatch(pagina, /"transacional"/);
  for (const propriedade of ["nome", "rotulo", "metodo", "rota", "perfis", "campos", "confirmacao", "visivelNoFrontend"]) {
    assert.match(pagina, new RegExp(`"${propriedade}"`));
  }

  const raiz = new URL("../../", import.meta.url);
  const resultado = await gerarPreviewModulo(entrada, { usuario: null });
  const pastaPreview = new URL(`.ai-builder/previews/${resultado.preview.id}/`, raiz);
  try {
    const controllerAcoes = await readFile(new URL(`backend/src/controllers/${entrada.rota}.actions.controller.js`, pastaPreview), "utf8");
    assert.match(controllerAcoes, /"handler": "processarActionFrontend"/);
    assert.match(controllerAcoes, /"transacional": true/);
    assert.match(controllerAcoes, /executarHandlerModulo\(acao\.handler/);
  } finally {
    await rm(pastaPreview, { recursive: true, force: true });
  }
});

test("schema integrado gera relacao inversa nomeada no Produto", async () => {
  const entrada = validarEspecificacaoModulo(spec({ modelo: { nome: "RegistroTeste", tabela: "registros_teste", campos: [
    { nome: "produtoId", rotulo: "Produto", tipo: "relacao", obrigatorio: true, unico: false, exibirNaListagem: true, permitirFiltro: true, permitirPesquisa: true, relacao: { modelo: "Produto", campoValor: "id", campoRotulo: "nome" } },
  ] } })).especificacao;
  const schema = await readFile(new URL("../prisma/schema.prisma", import.meta.url), "utf8");
  const integrado = integrarModeloPrismaAoSchema(schema, entrada, gerarModeloPrisma(entrada));
  assert.match(integrado, /construtorIaRegistroTesteProdutoId RegistroTeste\[\] @relation\("ConstrutorIa_RegistroTeste_produtoId"\)/);
});

test("backend descarta campos somente leitura enviados pelo cliente", () => {
  const dados = prepararDados([
    { nome: "descricao", rotulo: "Descrição", tipo: "texto", obrigatorio: true },
    { nome: "custoTotal", rotulo: "Custo total", tipo: "moeda", obrigatorio: false, somenteLeitura: true },
  ], { descricao: "válida", custoTotal: 999999 });
  assert.deepEqual(dados, { descricao: "válida" });
});

test("action segura executa somente handler registrado", async () => {
  limparHandlersModuloParaTestes();
  registrarHandlerModulo("acaoHomologacao", ({ entrada, prisma }) => ({ recebido: entrada.valor, prismaDisponivel: Boolean(prisma) }));
  const resultado = await executarHandlerModulo("acaoHomologacao", { entrada: { valor: "ok" } });
  assert.deepEqual(resultado, { recebido: "ok", prismaDisponivel: true });
  await assert.rejects(() => executarHandlerModulo("handlerInexistente", {}), /nao esta registrado/);
  limparHandlersModuloParaTestes();
});

test("indices compostos e Decimal nativo sao gerados na ordem declarada sem duplicar FK", () => {
  const resultado = validarEspecificacaoModulo(spec({
    modelo: {
      nome: "TesteSaldoArea",
      tabela: "teste_saldo_area",
      campos: [
        { nome: "produtoId", rotulo: "Produto", tipo: "relacao", obrigatorio: true, unico: false, exibirNaListagem: true, permitirFiltro: true, permitirPesquisa: false, relacao: { modelo: "Produto", campoValor: "id", campoRotulo: "nome" } },
        { nome: "saldoAtual", rotulo: "Saldo atual", tipo: "decimal", obrigatorio: true, unico: false, exibirNaListagem: true, permitirFiltro: false, permitirPesquisa: false, somenteLeitura: true, precisao: 14, escala: 3 },
      ],
      indices: [
        { campos: ["produtoId", "areaSistema"], unico: true },
        { campos: ["areaSistema"], unico: false },
        { campos: ["produtoId"], unico: false },
      ],
    },
    multiArea: { modo: "DIRETO" },
  }));
  assert.equal(resultado.valida, true);
  const prisma = gerarModeloPrisma(resultado.especificacao);
  assert.match(prisma, /saldoAtual Decimal @db\.Decimal\(14, 3\)/);
  assert.match(prisma, /@@unique\(\[produtoId, areaSistema\]\)/);
  assert.match(prisma, /@@index\(\[areaSistema\]\)/);
  assert.equal((prisma.match(/@@index\(\[produtoId\]\)/g) || []).length, 1);
  assert.ok(prisma.indexOf("@@unique([produtoId, areaSistema])") < prisma.indexOf("@@index([areaSistema])"));
});

test("indices invalidos, duplicados e areaSistema GLOBAL sao rejeitados", () => {
  const casos = [
    [{ campos: [], unico: false }],
    [{ campos: ["descricao", "descricao"], unico: false }],
    [{ campos: ["inexistente"], unico: false }],
    [{ campos: ["descricao"], unico: false }, { campos: ["descricao"], unico: true }],
    [{ campos: ["descricao", "updatedAt"], unico: true }, { campos: ["updatedAt", "descricao"], unico: true }],
    [{ campos: ["areaSistema"], unico: false }],
  ];
  for (const indices of casos) {
    const entrada = spec({ modelo: { ...spec().modelo, indices } });
    assert.equal(validarEspecificacaoModulo(entrada).valida, false);
  }
});

test("precisao e escala invalidas ou em tipo incompativel sao rejeitadas", () => {
  const campoBase = spec().modelo.campos[0];
  const casos = [
    { ...campoBase, tipo: "decimal", precisao: 14 },
    { ...campoBase, tipo: "decimal", precisao: 2, escala: 3 },
    { ...campoBase, tipo: "decimal", precisao: 0, escala: 0 },
    { ...campoBase, tipo: "texto", precisao: 14, escala: 3 },
  ];
  for (const campo of casos) {
    assert.equal(validarEspecificacaoModulo(spec({ modelo: { ...spec().modelo, campos: [campo] } })).valida, false);
  }
});

test("CRUD v1.0 sem indices nem precisao conserva Prisma anterior", () => {
  const resultado = validarEspecificacaoModulo(spec());
  assert.equal(resultado.valida, true);
  assert.deepEqual(resultado.especificacao.modelo.indices, []);
  assert.doesNotMatch(gerarModeloPrisma(resultado.especificacao), /@db\.Decimal|@@unique/);
});

test("delegate publicado DIRETO e protegido dinamicamente em todas as operacoes", async () => {
  const chamadas = [];
  const delegate = {};
  for (const operacao of ["create", "findMany", "findUnique", "update", "delete"]) {
    delegate[operacao] = async (argumentos) => { chamadas.push([operacao, argumentos]); return argumentos; };
  }
  const cliente = { testeSaldoArea: delegate };
  registrarModeloAreaDireta("testeSaldoArea");
  const protegido = criarClienteMultiarea(cliente);
  await executarComContextoArea("ODONTOLOGIA", async () => {
    await protegido.testeSaldoArea.create({ data: { areaSistema: "HARMONIZACAO", saldoAtual: 1 } });
    await protegido.testeSaldoArea.findMany({ where: { areaSistema: "HARMONIZACAO" } });
    await protegido.testeSaldoArea.findUnique({ where: { id: "1" } });
    await protegido.testeSaldoArea.update({ where: { id: "1" }, data: { areaSistema: "HARMONIZACAO" } });
    await protegido.testeSaldoArea.delete({ where: { id: "1" } });
  });
  assert.equal(chamadas[0][1].data.areaSistema, "ODONTOLOGIA");
  for (const [, argumentos] of chamadas.slice(1)) assert.equal(argumentos.where.areaSistema, "ODONTOLOGIA");
  assert.equal(chamadas[3][1].data.areaSistema, "ODONTOLOGIA");
});

test("action DIRETO usa area confiavel e a preserva em transacao", async () => {
  limparHandlersModuloParaTestes();
  registrarHandlerModulo("areaConfiavel", ({ entrada, areaSistema }) => ({ entrada, areaSistema }));
  const resultado = await executarComContextoArea("ODONTOLOGIA", () =>
    executarHandlerModulo("areaConfiavel", { entrada: { areaSistema: "HARMONIZACAO" }, areaSistema: "HARMONIZACAO" }, { exigeArea: true }),
  );
  assert.equal(resultado.areaSistema, "ODONTOLOGIA");
  assert.equal(resultado.entrada.areaSistema, "HARMONIZACAO");
  await assert.rejects(() => executarHandlerModulo("areaConfiavel", {}, { exigeArea: true }), (erro) => erro.codigo === "area_ativa_obrigatoria");
  limparHandlersModuloParaTestes();
});

test("transacao Prisma preserva contexto DIRETO e sobrescreve area do body", async () => {
  const chamadas = [];
  const transaction = {
    testeTransacional: {
      create: async (argumentos) => { chamadas.push(argumentos); return argumentos; },
    },
  };
  const cliente = {
    ...transaction,
    $transaction: async (callback) => callback(transaction),
  };
  registrarModeloAreaDireta("testeTransacional");
  const protegido = criarClienteMultiarea(cliente);
  await executarComContextoArea("HARMONIZACAO", () =>
    protegido.$transaction((tx) => tx.testeTransacional.create({ data: { areaSistema: "ODONTOLOGIA" } })),
  );
  assert.equal(chamadas[0].data.areaSistema, "HARMONIZACAO");
});

test("model GLOBAL nao recebe filtro multi-area", async () => {
  let recebido;
  const cliente = { modeloGlobalTeste: { findMany: async (argumentos) => { recebido = argumentos; return []; } } };
  const protegido = criarClienteMultiarea(cliente);
  await executarComContextoArea("ODONTOLOGIA", () => protegido.modeloGlobalTeste.findMany({ where: { ativo: true } }));
  assert.deepEqual(recebido, { where: { ativo: true } });
});

test("CRUD DIRETO registra delegate sem lista estatica por modulo", () => {
  assert.doesNotThrow(() => criarCrudGenerico({ titulo: "Teste", clientePrisma: "modeloPublicadoDepois", campos: [], multiArea: { modo: "DIRETO" } }));
});

test("falha controlada apos aplicacao restaura e remove arquivos temporarios", async () => {
  const resultado = await homologarRollbackTemporario(`modulespec-${Date.now()}`);
  assert.equal(resultado.codigoFalha, "falha_controlada_apos_inicio_aplicacao");
  assert.equal(resultado.rollbackSemErros, true);
  assert.equal(resultado.conteudoRestaurado, "antes\n");
  assert.equal(resultado.arquivoNovoRemovido, true);
});

test("preview relacional incompleta aborta antes dos registros centrais", async () => {
  process.env.AI_BUILDER_ENABLED = "true";
  const entrada = spec({
    nome: "TesteModuleSpecRelacional",
    titulo: "Teste ModuleSpec Relacional",
    rota: "teste-modulespec-relacional",
    modelo: { nome: "RegistroTesteModuleSpecRelacional", tabela: "teste_modulespec_relacional", campos: [
      { nome: "produtoId", rotulo: "Produto", tipo: "relacao", obrigatorio: true, unico: false, exibirNaListagem: true, permitirFiltro: true, permitirPesquisa: true, relacao: { modelo: "Produto", campoValor: "id", campoRotulo: "nome", rota: "produtos" } },
      { nome: "resultadoCalculado", rotulo: "Resultado calculado", tipo: "texto", obrigatorio: false, unico: false, exibirNaListagem: true, permitirFiltro: false, permitirPesquisa: false, somenteLeitura: true },
    ] },
    multiArea: { modo: "DIRETO" },
    acoes: [{ nome: "validarConfiguracao", rotulo: "Validar configuração", metodo: "POST", rota: "validar-configuracao", perfis: ["ADMIN"], campos: [], handler: "validarConfiguracaoTeste", transacional: false, visivelNoFrontend: true }],
  });
  const raiz = new URL("../../", import.meta.url);
  const backendCentral = new URL("../src/modules/construtor-ia/integracoes/rotas-publicadas.js", import.meta.url);
  const frontendCentral = new URL("../../frontend/src/modules/modulos-publicados.tsx", import.meta.url);
  const backendAntes = await readFile(backendCentral, "utf8");
  const frontendAntes = await readFile(frontendCentral, "utf8");
  const resultado = await gerarPreviewModulo(entrada, { usuario: null });
  const previewId = resultado.preview.id;
  const pastaPreview = new URL(`.ai-builder/previews/${previewId}/`, raiz);
  try {
    await rm(new URL("frontend/src/services/teste-modulespec-relacional.ts", pastaPreview), { force: true });
    await assert.rejects(
      () => prepararPublicacaoPreview(previewId, { confirmacao: `PREPARAR ${previewId}` }),
      (error) => error?.codigo === "arquivos_preview_ausentes",
    );
    assert.equal(await readFile(backendCentral, "utf8"), backendAntes);
    assert.equal(await readFile(frontendCentral, "utf8"), frontendAntes);
  } finally {
    await rm(pastaPreview, { recursive: true, force: true });
  }
});

test("relacao incompleta e perfil de action invalido sao rejeitados", () => {
  const relacao = spec({ modelo: { nome: "RegistroTeste", tabela: "registros_teste", campos: [
    { nome: "produtoId", rotulo: "Produto", tipo: "relacao", obrigatorio: true, unico: false, exibirNaListagem: true, permitirFiltro: true, permitirPesquisa: true },
  ] } });
  assert.equal(validarEspecificacaoModulo(relacao).valida, false);
  const acao = spec({ acoes: [{ nome: "acao", rotulo: "Ação", metodo: "POST", rota: "acao", perfis: ["SUPERUSER"], campos: [], handler: "acao" }] });
  assert.equal(validarEspecificacaoModulo(acao).valida, false);
});

test("publicacao ordena registros centrais por ultimo e valida preview incompleta", async () => {
  const fonte = await readFile(new URL("../src/modules/construtor-ia/services/publicacao-preparada.service.js", import.meta.url), "utf8");
  assert.match(fonte, /const alteracoesOrdenadas/);
  assert.match(fonte, /arquivos_preview_ausentes/);
  assert.match(fonte, /restaurarBackupInterno/);
});

test("recursos desabilitados removem CRUD sem remover actions autorizadas", () => {
  const entrada = validarEspecificacaoModulo(spec({
    recursos: { listagem: false, cadastro: false, edicao: false, exclusao: false, filtros: true, paginacao: true, auditoria: true, exclusaoLogica: true },
    acoes: [{ nome: "processar", rotulo: "Processar", metodo: "POST", rota: "processar", perfis: ["ADMIN"], campos: [], handler: "processar", transacional: true, visivelNoFrontend: true }],
  }));
  assert.equal(entrada.valida, true);
  const rotas = gerarRotasBackend(entrada.especificacao);
  assert.doesNotMatch(rotas, /router\.post\(\s*"\/",/);
  assert.doesNotMatch(rotas, /router\.put\(\s*"\/:id",/);
  assert.doesNotMatch(rotas, /router\.patch\(\s*"\/:id",/);
  assert.doesNotMatch(rotas, /router\.delete\(\s*"\/:id",/);
  assert.doesNotMatch(rotas, /router\.get\(\s*"\/",/);
  assert.doesNotMatch(rotas, /router\.get\(\s*"\/:id",/);
  assert.match(rotas, /router\.post\(\s*"\/acoes\/processar"/);
  assert.match(rotas, /autorizarPerfis\("ADMIN"\)/);
});

test("action relacional herda relacao do campo principal", () => {
  const resultado = validarEspecificacaoModulo(spec({
    modelo: { nome: "RegistroTeste", tabela: "registros_teste", campos: [
      { nome: "produtoId", rotulo: "Produto", tipo: "relacao", obrigatorio: true, unico: false, exibirNaListagem: true, permitirFiltro: true, permitirPesquisa: true, relacao: { modelo: "Produto", campoValor: "id", campoRotulo: "nome", rota: "produtos" } },
    ] },
    acoes: [{ nome: "processar", rotulo: "Processar", metodo: "POST", rota: "processar", perfis: ["ADMIN"], campos: [{ nome: "produtoId", rotulo: "Produto", tipo: "relacao", obrigatorio: true }], handler: "processar", transacional: true, visivelNoFrontend: true }],
  }));
  assert.equal(resultado.valida, true);
  assert.deepEqual(resultado.especificacao.acoes[0].campos[0].relacao, { modelo: "Produto", campoValor: "id", campoRotulo: "nome", rota: "produtos" });
  assert.match(gerarPaginaFrontend(resultado.especificacao), /"relacao": \{/);
  assert.match(gerarServicoBackendCompleto(resultado.especificacao), /camposRelacaoAcoes/);
});

test("action relacional explicita funciona e relacao irresolvivel falha", () => {
  const explicita = validarEspecificacaoModulo(spec({
    acoes: [{ nome: "processar", rotulo: "Processar", metodo: "POST", rota: "processar", perfis: ["ADMIN"], campos: [{ nome: "produtoId", rotulo: "Produto", tipo: "relacao", obrigatorio: true, relacao: { modelo: "Produto", campoValor: "id", campoRotulo: "nome", rota: "produtos" } }], handler: "processar", transacional: false, visivelNoFrontend: true }],
  }));
  assert.equal(explicita.valida, true);
  const irresolvivel = validarEspecificacaoModulo(spec({
    acoes: [{ nome: "processar", rotulo: "Processar", metodo: "POST", rota: "processar", perfis: ["ADMIN"], campos: [{ nome: "produtoId", rotulo: "Produto", tipo: "relacao", obrigatorio: true }], handler: "processar", transacional: false, visivelNoFrontend: true }],
  }));
  assert.equal(irresolvivel.valida, false);
  assert.match(irresolvivel.erros[0].mensagem, /nao pode ser resolvida/);
});

test("action selecao exige opcoes e frontend usa formulario com autocomplete", async () => {
  const invalida = validarEspecificacaoModulo(spec({
    acoes: [{ nome: "processar", rotulo: "Processar", metodo: "POST", rota: "processar", perfis: ["ADMIN"], campos: [{ nome: "situacao", rotulo: "Situação", tipo: "selecao", obrigatorio: true }], handler: "processar", transacional: false, visivelNoFrontend: true }],
  }));
  assert.equal(invalida.valida, false);
  const fonte = await readFile(new URL("../../frontend/src/components/ModuloCrudGenerico/index.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(fonte, /window\.prompt/);
  assert.match(fonte, /modulo-crud-modal/);
  assert.match(fonte, /CampoRelacaoAutocomplete/);
  assert.match(fonte, /campo\.obrigatorio/);
  assert.match(fonte, /campo\.opcoes/);
  assert.match(fonte, /relacoes\/\$\{campo\.nome\}\/opcoes/);
});

test("frontend generico tipa precisao e escala e distingue falha de conclusao", async () => {
  const componente = await readFile(new URL("../../frontend/src/components/ModuloCrudGenerico/index.tsx", import.meta.url), "utf8");
  const plano = await readFile(new URL("../../frontend/src/pages/ConstrutorIA/PlanoPublicacao.tsx", import.meta.url), "utf8");
  assert.match(componente, /precisao\?: number/);
  assert.match(componente, /escala\?: number/);
  assert.match(plano, /Publicação não concluída/);
  assert.match(plano, /Etapa que falhou/);
  assert.match(plano, /Rollback automático concluído/);
  assert.match(plano, /plano && !falhaConclusao/);
});

test("rollback automatico e restrito a falhas anteriores a alteracao do banco", () => {
  assert.equal(deveExecutarRollbackAutomaticoPreMigration({ preparacaoCarregada: {}, bancoPodeTerSidoAlterado: false, bancoMigrado: false }), true);
  assert.equal(deveExecutarRollbackAutomaticoPreMigration({ preparacaoCarregada: {}, bancoPodeTerSidoAlterado: true, bancoMigrado: false }), false);
  assert.equal(deveExecutarRollbackAutomaticoPreMigration({ preparacaoCarregada: {}, bancoPodeTerSidoAlterado: false, bancoMigrado: true }), false);
  assert.equal(deveExecutarRollbackAutomaticoPreMigration({ preparacaoCarregada: null, bancoPodeTerSidoAlterado: false, bancoMigrado: false }), false);
});

test("pipeline persiste migration antes do Prisma Client final e recuperacao nao reaplica banco", async () => {
  const fonte = await readFile(new URL("../src/modules/construtor-ia/services/conclusao-publicacao.service.js", import.meta.url), "utf8");
  const inicioConclusao = fonte.indexOf("export async function concluirPublicacaoPreparada");
  const inicioRecuperacao = fonte.indexOf("export async function recuperarPublicacaoMigrada");
  const conclusao = fonte.slice(inicioConclusao, inicioRecuperacao);
  const recuperacao = fonte.slice(inicioRecuperacao);

  assert.ok(conclusao.indexOf('"APLICAR_MIGRATION"') < conclusao.indexOf("registrarMigrationAplicada("));
  assert.ok(conclusao.indexOf("registrarMigrationAplicada(") < conclusao.indexOf('"GERAR_PRISMA_CLIENT_FINAL"'));
  assert.match(recuperacao, /verificarMigrationAplicadaNoBanco/);
  assert.match(recuperacao, /registrarMigrationAplicada/);
  assert.match(recuperacao, /gerarPrismaClientComRetry/);
  assert.doesNotMatch(recuperacao, /"migrate",\s*"dev"/);
  assert.doesNotMatch(recuperacao, /"migrate",\s*"deploy"/);
});

test("fluxo real faz rollback automatico quando build falha antes da migration", async () => {
  process.env.AI_BUILDER_ENABLED = "true";
  process.env.AI_BUILDER_EXECUTION_ENABLED = "true";
  process.env.AI_BUILDER_HOMOLOGATION_ENABLED = "true";

  const sufixo = `${Date.now()}`;
  const entrada = spec({
    nome: `HomologacaoRollback${sufixo}`,
    titulo: "Homologação rollback automático",
    descricao: "Módulo temporário para homologar rollback automático pré-migration.",
    rota: `homologacao-rollback-${sufixo}`,
    modelo: {
      nome: `HomologacaoRollback${sufixo}`,
      tabela: `homologacao_rollback_${sufixo}`,
      campos: [
        { nome: "valorDecimal", rotulo: "Valor decimal", tipo: "decimal", obrigatorio: true, unico: false, exibirNaListagem: true, permitirFiltro: false, permitirPesquisa: false, precisao: 14, escala: 3 },
      ],
      indices: [],
    },
    recursos: { listagem: true, cadastro: true, edicao: true, exclusao: true, filtros: true, paginacao: true, auditoria: true, exclusaoLogica: true },
  });

  const raiz = new URL("../../", import.meta.url);
  const schema = new URL("../prisma/schema.prisma", import.meta.url);
  const rotasCentrais = new URL("../src/modules/construtor-ia/integracoes/rotas-publicadas.js", import.meta.url);
  const modulosCentrais = new URL("../../frontend/src/modules/modulos-publicados.tsx", import.meta.url);
  const migrations = new URL("../prisma/migrations/", import.meta.url);
  const logs = new URL("../../.ai-builder/logs/", import.meta.url);
  const publicacoes = new URL("../../.ai-builder/publicacoes/", import.meta.url);
  const schemaAntes = await readFile(schema);
  const rotasAntes = await readFile(rotasCentrais);
  const modulosAntes = await readFile(modulosCentrais);
  const migrationsAntes = (await readdir(migrations)).sort();
  const logsAntes = new Set(await readdir(logs));
  const publicacoesAntes = (await readdir(publicacoes)).sort();

  let previewId;
  let preparacaoId;
  let pastaPreview;
  let pastaBackup;

  try {
    const preview = await gerarPreviewModulo(entrada, { usuario: null });
    previewId = preview.preview.id;
    pastaPreview = new URL(`.ai-builder/previews/${previewId}/`, raiz);
    const preparacao = await prepararPublicacaoPreview(previewId, { confirmacao: `PREPARAR ${previewId}`, usuario: null });
    preparacaoId = preparacao.preparacaoId;
    pastaBackup = new URL(`.ai-builder/backups/${preparacaoId}/`, raiz);

    await access(new URL(`backend/src/services/${entrada.rota}.service.js`, raiz));
    assert.notDeepEqual(await readFile(schema), schemaAntes);

    await assert.rejects(
      () => concluirPublicacaoPreparada(preparacaoId, {
        confirmacao: `CONCLUIR ${preparacaoId}`,
        usuario: null,
        homologacao: { falharEtapa: "COMPILAR_FRONTEND" },
      }),
      (erro) => {
        const detalhe = erro.detalhes?.find((item) => item?.rollbackAutomatico);
        assert.equal(detalhe?.etapa, "COMPILAR_FRONTEND");
        assert.equal(detalhe?.bancoPodeTerSidoAlterado, false);
        assert.equal(detalhe?.rollbackAutomatico?.concluido, true);
        return true;
      },
    );

    assert.deepEqual(await readFile(schema), schemaAntes);
    assert.deepEqual(await readFile(rotasCentrais), rotasAntes);
    assert.deepEqual(await readFile(modulosCentrais), modulosAntes);
    await assert.rejects(() => access(new URL(`backend/src/services/${entrada.rota}.service.js`, raiz)), { code: "ENOENT" });
    await assert.rejects(() => access(new URL(`frontend/src/pages/${entrada.nome}/index.tsx`, raiz)), { code: "ENOENT" });
    await assert.rejects(() => access(new URL(`.ai-builder/especificacoes/${entrada.rota}.json`, raiz)), { code: "ENOENT" });
    assert.deepEqual((await readdir(migrations)).sort(), migrationsAntes);
    assert.deepEqual((await readdir(publicacoes)).sort(), publicacoesAntes);

    const backup = JSON.parse(await readFile(new URL("backup.json", pastaBackup), "utf8"));
    const manifesto = JSON.parse(await readFile(new URL("manifest.json", pastaPreview), "utf8"));
    assert.equal(backup.desfeito, true);
    assert.equal(manifesto.publicado, false);
    assert.equal(manifesto.bancoMigrado, false);
    assert.equal(manifesto.moduloAtivado, false);
    assert.equal(manifesto.desfeito, true);
    assert.equal(manifesto.rollbackAutomatico, true);
    assert.equal(manifesto.estadoPublicacao, "FALHA_CONCLUSAO_ROLLBACK");
  } finally {
    if (pastaBackup) {
      try {
        const backup = JSON.parse(await readFile(new URL("backup.json", pastaBackup), "utf8"));
        if (!backup.desfeito && preparacaoId) {
          await desfazerPreparacaoPublicacao(preparacaoId, { confirmacao: `DESFAZER ${preparacaoId}`, usuario: null });
        }
      } catch {}
    }
    if (pastaPreview) await rm(pastaPreview, { recursive: true, force: true });
    if (pastaBackup) await rm(pastaBackup, { recursive: true, force: true });
    for (const arquivo of await readdir(logs)) {
      if (!logsAntes.has(arquivo) && arquivo.startsWith("conclusao-")) {
        await rm(new URL(arquivo, logs), { force: true });
      }
    }
    delete process.env.AI_BUILDER_HOMOLOGATION_ENABLED;
  }

  assert.deepEqual(await readFile(schema), schemaAntes);
  assert.deepEqual(await readFile(rotasCentrais), rotasAntes);
  assert.deepEqual(await readFile(modulosCentrais), modulosAntes);
  assert.deepEqual((await readdir(publicacoes)).sort(), publicacoesAntes);
});
