// Testes da conexão do WhatsApp Business (Cloud API da Meta).
// Não precisam de banco real nem de credencial da Meta: a criptografia é
// testada com chave de teste, e as chamadas à Cloud API vão para um
// servidor fake local (mesmo formato de resposta da Meta).

import assert from "node:assert/strict";

import { createServer } from "node:http";

import test from "node:test";

process.env.REGISTRO_DATABASE_URL = "";
process.env.NODE_ENV = "test";
process.env.JWT_SECRET =
  "teste-local-whatsapp-business-segredo-com-mais-de-32-caracteres";
process.env.META_TOKEN_ENCRYPTION_KEY =
  "chave-de-teste-whatsapp-business-nao-usar-em-producao";
process.env.WHATSAPP_APP_SECRET = "segredo-do-app-de-teste";

import {
  criptografarSegredo,
  descriptografarSegredo,
} from "../src/lib/criptografia-segredo.js";

import {
  configuracaoApiWhatsApp,
  enviarTemplateWhatsApp,
  enviarTextoWhatsApp,
  extrairParametrosTemplate,
  mapearErroMeta,
  salvarConfiguracaoWhatsApp,
  serializarConfiguracao,
  testarConexaoWhatsApp,
  verificarAssinaturaWebhook,
} from "../src/services/whatsapp-business.service.js";

import crypto from "node:crypto";

test("criptografia: token criptografado volta igual e muda a cada vez", () => {
  const token = "EAAJtoken-de-teste-1234567890";

  const a = criptografarSegredo(token);
  const b = criptografarSegredo(token);

  assert.ok(a.startsWith("v1."));
  assert.notEqual(a, b);
  assert.equal(descriptografarSegredo(a), token);
  assert.equal(descriptografarSegredo(b), token);
});

test("criptografia: segredo corrompido ou com outra chave não abre", () => {
  const cifrado = criptografarSegredo("token-secreto");

  assert.throws(
    () => descriptografarSegredo(cifrado.slice(0, -3) + "xxx"),
    /./,
  );

  process.env.META_TOKEN_ENCRYPTION_KEY = "outra-chave-totalmente-diferente";
  assert.throws(() => descriptografarSegredo(cifrado), /./);
  process.env.META_TOKEN_ENCRYPTION_KEY =
    "chave-de-teste-whatsapp-business-nao-usar-em-producao";
});

test("parâmetros do template: valores das variáveis, na ordem, sem repetir", () => {
  const conteudo =
    "Olá, {{primeiro_nome}}! Sua consulta é {{data}} às {{hora}} na {{clinica}}. Até {{data}}!";

  const variaveis = {
    primeiro_nome: "Maria",
    data: "10/12/2026",
    hora: "10:30",
    clinica: "Clínica Teste",
  };

  assert.deepEqual(extrairParametrosTemplate(conteudo, variaveis), [
    "Maria",
    "10/12/2026",
    "10:30",
    "Clínica Teste",
  ]);
});

test("parâmetros do template: variável sem valor vira string vazia", () => {
  assert.deepEqual(
    extrairParametrosTemplate("Olá, {{nome}}!", {}),
    [""],
  );

  assert.deepEqual(extrairParametrosTemplate("Sem variáveis.", {}), []);
});

test("erros da Meta: códigos viram mensagem que a recepção entende", () => {
  assert.match(
    mapearErroMeta(
      new Error("WHATSAPP_HTTP_401: Unauthorized (código 190)"),
    ),
    /Token do WhatsApp inválido ou expirado/,
  );

  assert.match(
    mapearErroMeta(
      new Error("WHATSAPP_HTTP_400: ... (código 131047)"),
    ),
    /Fora da janela de 24h/,
  );

  assert.match(
    mapearErroMeta(
      new Error("WHATSAPP_HTTP_400: ... (código 132001)"),
    ),
    /Template não encontrado ou não aprovado/,
  );

  assert.match(
    mapearErroMeta(
      new Error("WHATSAPP_HTTP_400: ... (código 132000)"),
    ),
    /outra quantidade de parâmetros/,
  );

  assert.match(
    mapearErroMeta(
      new Error("WHATSAPP_HTTP_400: ... (código 131030)"),
    ),
    /não registrado/,
  );
});

test("configuração da API: padrões e override por ambiente", () => {
  delete process.env.WHATSAPP_API_BASE_URL;
  delete process.env.WHATSAPP_API_VERSION;

  const padrao = configuracaoApiWhatsApp();

  assert.equal(padrao.baseUrl, "https://graph.facebook.com");
  assert.equal(padrao.versao, "v21.0");
  assert.equal(padrao.appSecretAmbiente, "segredo-do-app-de-teste");

  process.env.WHATSAPP_API_BASE_URL = "http://127.0.0.1:9999/";
  process.env.WHATSAPP_API_VERSION = "v99.0";

  const custom = configuracaoApiWhatsApp();

  assert.equal(custom.baseUrl, "http://127.0.0.1:9999");
  assert.equal(custom.versao, "v99.0");

  delete process.env.WHATSAPP_API_BASE_URL;
  delete process.env.WHATSAPP_API_VERSION;
});

test("serializar configuração: nunca devolve o token", () => {
  const serializada = serializarConfiguracao({
    status: "CONECTADO",
    phoneNumberId: "123456789",
    nomeExibicao: "Clínica Teste",
    tokenCriptografado: "v1.segredo",
    appSecretCriptografado: "v1.segredo",
    verifyToken: "verify-abc",
    ultimoErro: null,
    ultimaVerificacao: new Date(),
    updatedAt: new Date(),
  });

  assert.equal(serializada.conectado, true);
  assert.equal(serializada.phoneNumberId, "123456789");
  assert.equal(serializada.temToken, true);
  assert.equal("tokenCriptografado" in serializada, false);
  assert.equal("token" in serializada, false);
  assert.equal(serializada.verifyToken, "verify-abc");
});

test("salvar configuração: valida Phone Number ID e token", async () => {
  const prismaFalso = {
    whatsAppConfiguracao: {
      upsert: async ({ create }) => ({
        ...create,
        updatedAt: new Date(),
      }),
    },
  };

  await assert.rejects(
    () => salvarConfiguracaoWhatsApp(prismaFalso, {
      phoneNumberId: "abc",
      token: "EAAJtoken-de-teste-1234567890",
    }),
    /Phone Number ID/,
  );

  await assert.rejects(
    () => salvarConfiguracaoWhatsApp(prismaFalso, {
      phoneNumberId: "123456789",
      token: "curto",
    }),
    /token de acesso permanente/,
  );

  const salva = await salvarConfiguracaoWhatsApp(prismaFalso, {
    phoneNumberId: "123456789",
    token: "EAAJtoken-de-teste-1234567890",
    nomeExibicao: "Clínica Teste",
  });

  assert.equal(salva.phoneNumberId, "123456789");
  assert.equal(salva.status, "DESCONECTADO");
  assert.equal(salva.temToken, true);
  assert.ok(salva.verifyToken, "verify token gerado quando não informado");
  assert.equal("tokenCriptografado" in salva, false);
});

test("webhook: assinatura HMAC-SHA256 válida passa, inválida falha", () => {
  const corpo = Buffer.from(
    JSON.stringify({ object: "whatsapp_business_account" }),
    "utf8",
  );

  const assinaturaValida =
    "sha256=" +
    crypto
      .createHmac("sha256", "segredo-do-app-de-teste")
      .update(corpo)
      .digest("hex");

  assert.equal(
    verificarAssinaturaWebhook(corpo, assinaturaValida, {}),
    true,
  );

  assert.equal(
    verificarAssinaturaWebhook(corpo, "sha256=0000", {}),
    false,
  );

  assert.equal(
    verificarAssinaturaWebhook(corpo, null, {}),
    false,
  );

  assert.equal(
    verificarAssinaturaWebhook(corpo, "sem-prefixo", {}),
    false,
  );
});

test("webhook: sem segredo do app, nenhuma assinatura é aceita", () => {
  delete process.env.WHATSAPP_APP_SECRET;

  const corpo = Buffer.from("{}", "utf8");

  assert.equal(
    verificarAssinaturaWebhook(corpo, "sha256=qualquer", {}),
    false,
  );

  process.env.WHATSAPP_APP_SECRET = "segredo-do-app-de-teste";
});

// Servidor fake da Cloud API (mesmo formato da Meta) para testar o
// cliente HTTP: GET do número, POST de template/texto e erro 131047.
test("Cloud API (mock): testar, enviar template e texto; erro fora da janela", async (t) => {
  const requisicoes = [];

  const servidor = createServer((req, res) => {
    let corpo = "";

    req.on("data", (chunk) => {
      corpo += chunk;
    });

    req.on("end", () => {
      requisicoes.push({
        metodo: req.method,
        url: req.url,
        auth: req.headers.authorization,
        corpo: corpo ? JSON.parse(corpo) : null,
      });

      if (req.method === "GET" && req.url.includes("/123456789")) {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({
          id: "123456789",
          verified_name: "Clínica Teste",
          display_phone_number: "+55 61 99999-0000",
        }));

        return;
      }

      if (req.method === "POST" && req.url.includes("/messages")) {
        const dados = corpo ? JSON.parse(corpo) : {};

        if (dados.type === "template" && dados.template.name === "fora_da_janela") {
          res.writeHead(400, { "Content-Type": "application/json" });
          res.end(JSON.stringify({
            error: {
              message: "24h window expired",
              type: "OAuthException",
              code: 131047,
            },
          }));

          return;
        }

        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({
          messaging_product: "whatsapp",
          contacts: [{ input: dados.to, wa_id: dados.to }],
          messages: [{ id: "wamid.TESTE123" }],
        }));

        return;
      }

      res.writeHead(404, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: { message: "Não encontrado", code: 404 } }));
    });
  });

  await new Promise((resolve) => servidor.listen(0, "127.0.0.1", resolve));

  t.after(() => servidor.close());

  const porta = servidor.address().port;

  process.env.WHATSAPP_API_BASE_URL = `http://127.0.0.1:${porta}`;
  process.env.WHATSAPP_API_VERSION = "v21.0";

  const numero = await testarConexaoWhatsApp({
    phoneNumberId: "123456789",
    token: "EAAJtoken-de-teste",
  });

  assert.equal(numero.displayName, "Clínica Teste");
  assert.equal(
    requisicoes[0].auth,
    "Bearer EAAJtoken-de-teste",
  );

  const idTemplate = await enviarTemplateWhatsApp({
    phoneNumberId: "123456789",
    token: "EAAJtoken-de-teste",
    telefone: "5561999998888",
    templateNome: "confirmacao_consulta",
    idioma: "pt_BR",
    parametros: ["Maria", "10/12/2026", "10:30"],
  });

  assert.equal(idTemplate, "wamid.TESTE123");

  const chamadaTemplate = requisicoes.find(
    (item) => item.corpo?.type === "template",
  );

  assert.equal(chamadaTemplate.corpo.template.name, "confirmacao_consulta");
  assert.equal(chamadaTemplate.corpo.template.language.code, "pt_BR");
  assert.deepEqual(
    chamadaTemplate.corpo.template.components[0].parameters.map(
      (parametro) => parametro.text,
    ),
    ["Maria", "10/12/2026", "10:30"],
  );

  const idTexto = await enviarTextoWhatsApp({
    phoneNumberId: "123456789",
    token: "EAAJtoken-de-teste",
    telefone: "5561999998888",
    texto: "Olá, Maria!",
  });

  assert.equal(idTexto, "wamid.TESTE123");

  await assert.rejects(
    () => enviarTemplateWhatsApp({
      phoneNumberId: "123456789",
      token: "EAAJtoken-de-teste",
      telefone: "5561999998888",
      templateNome: "fora_da_janela",
      idioma: "pt_BR",
      parametros: [],
    }),
    /WHATSAPP_HTTP_400.*131047/,
  );

  delete process.env.WHATSAPP_API_BASE_URL;
  delete process.env.WHATSAPP_API_VERSION;
});
