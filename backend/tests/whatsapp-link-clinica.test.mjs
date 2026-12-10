// Testes do link wa.me + QR da própria clínica (número de
// atendimento). Funções puras — não precisam de banco nem de
// credencial da Meta. O QR só codifica o link wa.me: não é login por
// QR nem sessão do WhatsApp Web.

import assert from "node:assert/strict";

import test from "node:test";

import {
  formatarNumeroWhatsapp,
  montarLinkWaMe,
  normalizarNumeroWhatsapp,
  serializarLinkClinica,
} from "../src/lib/whatsapp-link-clinica.js";

test("normalizar: aceita formatado, com +55, com 0055 e só dígitos", () => {
  assert.equal(
    normalizarNumeroWhatsapp("(61) 99999-8888"),
    "5561999998888",
  );
  assert.equal(
    normalizarNumeroWhatsapp("+55 61 99999-8888"),
    "5561999998888",
  );
  assert.equal(
    normalizarNumeroWhatsapp("5561999998888"),
    "5561999998888",
  );
  assert.equal(normalizarNumeroWhatsapp("61999998888"), "5561999998888");
  assert.equal(
    normalizarNumeroWhatsapp("005561999998888"),
    "5561999998888",
  );
  // Fixo (8 dígitos): 12 no total.
  assert.equal(
    normalizarNumeroWhatsapp("(61) 3333-4444"),
    "556133334444",
  );
});

test("normalizar: rejeita número curto, sem DDD e DDD inválido", () => {
  assert.throws(
    () => normalizarNumeroWhatsapp("9999-8888"),
    /Número inválido/,
  );
  assert.throws(() => normalizarNumeroWhatsapp(""), /Informe o número/);
  assert.throws(() => normalizarNumeroWhatsapp("abc"), /Informe o número/);
  assert.throws(
    () => normalizarNumeroWhatsapp("(00) 99999-8888"),
    /Número inválido/,
  );
  assert.throws(
    () => normalizarNumeroWhatsapp("55619999"),
    /Número inválido/,
  );
  assert.throws(
    () => normalizarNumeroWhatsapp("55619999988881234"),
    /Número inválido/,
  );
});

test("montarLinkWaMe: link sem mensagem e com mensagem codificada", () => {
  assert.equal(
    montarLinkWaMe("5561999998888"),
    "https://wa.me/5561999998888",
  );
  assert.equal(
    montarLinkWaMe("5561999998888", "  "),
    "https://wa.me/5561999998888",
  );
  assert.equal(
    montarLinkWaMe("5561999998888", "Olá! Vim pelo site."),
    "https://wa.me/5561999998888?text=Ol%C3%A1!%20Vim%20pelo%20site.",
  );
});

test("formatar: celular com 9 dígitos e fixo com 8", () => {
  assert.equal(
    formatarNumeroWhatsapp("5561999998888"),
    "(61) 99999-8888",
  );
  assert.equal(
    formatarNumeroWhatsapp("556133334444"),
    "(61) 3333-4444",
  );
});

test("serializar: sem registro devolve tudo nulo; com registro, o link", () => {
  assert.deepEqual(serializarLinkClinica(null), {
    numero: null,
    numeroFormatado: null,
    mensagemInicial: null,
    link: null,
  });

  assert.deepEqual(
    serializarLinkClinica({
      numeroContato: "5561999998888",
      mensagemInicial: "Olá! Quero agendar.",
    }),
    {
      numero: "5561999998888",
      numeroFormatado: "(61) 99999-8888",
      mensagemInicial: "Olá! Quero agendar.",
      link: "https://wa.me/5561999998888?text=Ol%C3%A1!%20Quero%20agendar.",
    },
  );

  assert.deepEqual(
    serializarLinkClinica({ numeroContato: "556133334444" }),
    {
      numero: "556133334444",
      numeroFormatado: "(61) 3333-4444",
      mensagemInicial: null,
      link: "https://wa.me/556133334444",
    },
  );
});
