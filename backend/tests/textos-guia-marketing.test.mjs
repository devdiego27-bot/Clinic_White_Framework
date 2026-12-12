// Itens 13/14/18/20: textos/acentuação, auditoria em linguagem da
// clínica, prévia de modelo WhatsApp e checklist Meta (validação de
// formato + teste de conexão com a Graph API mockada, sem token real
// e sem salvar nada).

import assert from "node:assert/strict";
import test from "node:test";

process.env.NODE_ENV = "test";
process.env.DATABASE_URL =
  process.env.DATABASE_URL ||
  "postgresql://teste:teste@localhost:5432/teste";
process.env.REGISTRO_DATABASE_URL =
  process.env.REGISTRO_DATABASE_URL || process.env.DATABASE_URL;

const {
  formatarRotuloClinica,
  formatarValorClinica,
} = await import("../../frontend/src/utils/rotulos-clinica.ts");

const {
  traduzirDescricaoAuditoria,
  traduzirEntidadeAuditoria,
  traduzirValorAuditoria,
  campoAuditoriaVisivel,
} = await import(
  "../../frontend/src/pages/Auditoria/traducao-auditoria.ts"
);

const { resolverPreviaModelo } = await import(
  "../../frontend/src/pages/WhatsApp/previa-modelo.ts"
);

const { validarIdContaAnuncios, validarTokenMeta } = await import(
  "../../frontend/src/pages/Marketing/validacao-conexao-meta.ts"
);

const { validarFormatoConexaoMeta, testarConexaoMeta } = await import(
  "../src/services/marketing-meta.service.js"
);

test("acentuação: código interno vira rótulo da clínica", () => {
  assert.equal(formatarRotuloClinica("HARMONIZACAO"), "Harmonização");
  assert.equal(formatarRotuloClinica("CLASSIFICACAO"), "Classificação");
  assert.equal(formatarRotuloClinica("ACOES"), "Ações");
  assert.equal(formatarRotuloClinica("classificacaoPaciente"), "Classificação paciente");
  assert.equal(formatarValorClinica("LABORATORIO_PROTESE"), "Laboratório de prótese");
  assert.equal(formatarValorClinica("Maria Silva"), "Maria Silva");
});

test("auditoria: descrição técnica vira frase da clínica, sem API/ID", () => {
  const texto = traduzirDescricaoAuditoria({
    acao: "EDITAR",
    modulo: "AGENDA",
    entidade: "agendamentos",
    descricao:
      "Ana executou PATCH em /agendamentos/123e4567-e89b-12d3-a456-426614174000.",
    usuarioNome: "Ana",
  });
  assert.equal(texto, "Ana editou agendamento em agenda.");
  assert.ok(!/PATCH|\/agendamentos|123e4567/.test(texto));
  assert.equal(traduzirEntidadeAuditoria("orcamentos"), "orçamento");
  assert.equal(traduzirEntidadeAuditoria("/api/x"), null);
  assert.equal(campoAuditoriaVisivel("pacienteId"), false);
  assert.equal(campoAuditoriaVisivel("tokenCriptografado"), false);
  assert.equal(campoAuditoriaVisivel("telefone"), true);
  assert.equal(
    traduzirValorAuditoria("123e4567-e89b-12d3-a456-426614174000"),
    "Registro vinculado",
  );
  assert.equal(traduzirValorAuditoria("HARMONIZACAO"), "Harmonização");
  // Descrição já legível é mantida.
  assert.equal(
    traduzirDescricaoAuditoria({
      acao: "CRIAR",
      modulo: "PACIENTES",
      entidade: "pacientes",
      descricao: "Paciente Maria cadastrada.",
      usuarioNome: "Ana",
    }),
    "Paciente Maria cadastrada.",
  );
});

test("whatsapp: prévia resolve variáveis com exemplo e com dados reais", () => {
  assert.equal(
    resolverPreviaModelo("Olá, {{primeiro_nome}}! {{data}} às {{hora}} {{desconhecida}}"),
    "Olá, Maria! segunda-feira, 15 de dezembro às 14:30 ",
  );
  assert.equal(
    resolverPreviaModelo("Oi {{nome}}, {{procedimento}} com {{profissional}}", {
      nome: "João Pedro",
      procedimento: "limpeza",
      profissional: "Dr. Carlos",
    }),
    "Oi João Pedro, limpeza com Dr. Carlos",
  );
});

test("meta: validação de formato de cada campo antes de salvar", () => {
  assert.equal(validarIdContaAnuncios("123456789012345").ok, true);
  assert.equal(validarIdContaAnuncios("act_123456789012345").ok, true);
  assert.equal(validarIdContaAnuncios("minha conta").ok, false);
  assert.equal(validarIdContaAnuncios("123").ok, false);
  assert.equal(validarTokenMeta("x".repeat(40)).ok, true);
  assert.equal(validarTokenMeta("token com espaco aqui mesmo").ok, false);
  assert.equal(validarTokenMeta("curto").ok, false);

  assert.deepEqual(
    validarFormatoConexaoMeta({
      adAccountId: "act_123456789012345",
      token: "x".repeat(40),
    }).contaId,
    "123456789012345",
  );
  assert.throws(
    () => validarFormatoConexaoMeta({ adAccountId: "abc", token: "x".repeat(40) }),
    /só números/,
  );
  assert.throws(
    () =>
      validarFormatoConexaoMeta({
        adAccountId: "123456789012345",
        token: "token com espaco",
      }),
    /espaços/,
  );
});

test("meta: teste de conexão com mock — sucesso não salva, erro é claro", async () => {
  const fetchOriginal = globalThis.fetch;
  try {
    globalThis.fetch = async (url, opcoes) => {
      assert.match(String(url), /act_123456789012345/);
      assert.ok(opcoes.headers.Authorization.startsWith("Bearer "));
      return {
        ok: true,
        text: async () =>
          JSON.stringify({
            id: "act_123456789012345",
            name: "Conta da Clínica",
            currency: "BRL",
            timezone_name: "America/Sao_Paulo",
          }),
      };
    };
    const resultado = await testarConexaoMeta({
      adAccountId: "123456789012345",
      token: "x".repeat(40),
    });
    assert.equal(resultado.ok, true);
    assert.equal(resultado.conta.nomeConta, "Conta da Clínica");

    // Token inválido (código 190 da Meta)
    globalThis.fetch = async () => ({
      ok: false,
      status: 400,
      text: async () =>
        JSON.stringify({ error: { code: 190, message: "Invalid OAuth" } }),
    });
    await assert.rejects(
      testarConexaoMeta({
        adAccountId: "123456789012345",
        token: "x".repeat(40),
      }),
      /Token da Meta expirado ou inválido/,
    );

    // Conta inexistente (código 100)
    globalThis.fetch = async () => ({
      ok: false,
      status: 400,
      text: async () =>
        JSON.stringify({ error: { code: 100, message: "Object does not exist" } }),
    });
    await assert.rejects(
      testarConexaoMeta({
        adAccountId: "123456789012345",
        token: "x".repeat(40),
      }),
      /não encontrou essa conta de anúncios/,
    );

    // Sem rede
    globalThis.fetch = async () => {
      throw new TypeError("fetch failed");
    };
    await assert.rejects(
      testarConexaoMeta({
        adAccountId: "123456789012345",
        token: "x".repeat(40),
      }),
      /Não foi possível falar com a Meta/,
    );
  } finally {
    globalThis.fetch = fetchOriginal;
  }
});
