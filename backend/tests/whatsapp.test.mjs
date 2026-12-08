// Testes do módulo WhatsApp (framework multi-clínica).
// Não precisam de banco real: cobrem catálogo, resolução de módulos do
// tenant, mapeamento de rota do middleware, renderização de modelos e o
// status combinado da lista de confirmações.

import assert from "node:assert/strict";

import test from "node:test";

process.env.REGISTRO_DATABASE_URL = "";
process.env.NODE_ENV = "test";
process.env.JWT_SECRET =
  "teste-local-whatsapp-segredo-com-mais-de-32-caracteres";

import {
  MODULOS_BASE,
  MODULOS_OPCIONAIS,
  moduloValido,
  validarConjuntoModulos,
} from "../src/lib/catalogo-modulos.js";

import {
  resolverModulosTenant,
} from "../src/lib/registro.js";

import {
  moduloDaRota,
} from "../src/middlewares/modulo-tenant.middleware.js";

import {
  MODELOS_PADRAO_WHATSAPP,
  garantirModelosPadrao,
  montarVariaveisMensagem,
  obterStatusConfirmacao,
  renderizarModeloWhatsApp,
} from "../src/services/whatsapp.service.js";

test("catálogo: whatsapp é módulo opcional válido", () => {
  assert.ok(MODULOS_OPCIONAIS.includes("whatsapp"));
  assert.equal(moduloValido("whatsapp"), true);
  assert.equal(
    validarConjuntoModulos([...MODULOS_BASE, "whatsapp"]).valido,
    true,
  );
});

test("catálogo: whatsapp depende de agenda e pacientes", () => {
  const semAgenda = [...MODULOS_BASE, "whatsapp"].filter(
    (modulo) => modulo !== "agenda",
  );

  assert.equal(validarConjuntoModulos(semAgenda).valido, false);

  const semPacientes = [...MODULOS_BASE, "whatsapp"].filter(
    (modulo) => modulo !== "pacientes",
  );

  assert.equal(validarConjuntoModulos(semPacientes).valido, false);
});

test("middleware de módulo: /whatsapp mapeia para o catálogo", () => {
  assert.equal(moduloDaRota("/whatsapp"), "whatsapp");
  assert.equal(moduloDaRota("/whatsapp/modelos"), "whatsapp");
  assert.equal(moduloDaRota("/whatsapp/historico"), "whatsapp");
  // A rota antiga da agenda não muda de módulo (não é bloqueada por aqui).
  assert.equal(moduloDaRota("/agendamentos/123/whatsapp"), null);
  assert.equal(moduloDaRota("/agenda"), null);
});

test("resolverModulosTenant: sem linhas, todo o catálogo entra habilitado", () => {
  const resolvidos = resolverModulosTenant([]);

  assert.ok(resolvidos.includes("whatsapp"));
  assert.ok(resolvidos.includes("marketing"));
  assert.ok(resolvidos.includes("dashboard"));

  // Ordem estável: a do catálogo.
  assert.deepEqual(
    resolvidos,
    [...MODULOS_BASE, ...MODULOS_OPCIONAIS],
  );
});

test("resolverModulosTenant: linha com habilitado=false desliga e não ressuscita", () => {
  const resolvidos = resolverModulosTenant([
    { modulo: "whatsapp", habilitado: false },
    { modulo: "marketing", habilitado: true },
  ]);

  assert.ok(!resolvidos.includes("whatsapp"));
  assert.ok(resolvidos.includes("marketing"));
  // Módulo do catálogo sem linha continua habilitado por padrão.
  assert.ok(resolvidos.includes("estoque"));
});

test("modelos padrão: 4 modelos do sistema, um por tipo de agenda", () => {
  const tipos = MODELOS_PADRAO_WHATSAPP.map((modelo) => modelo.tipo).sort();

  assert.deepEqual(tipos, [
    "CANCELAMENTO",
    "CONFIRMACAO",
    "LEMBRETE",
    "REAGENDAMENTO",
  ]);

  assert.ok(
    MODELOS_PADRAO_WHATSAPP.every((modelo) => modelo.sistema === true),
  );

  assert.ok(
    MODELOS_PADRAO_WHATSAPP.every((modelo) =>
      modelo.conteudo.includes("{{primeiro_nome}}"),
    ),
  );
});

test("garantirModelosPadrao: semeia só com a tabela vazia", async () => {
  let criados = null;

  const prismaVazio = {
    modeloMensagemWhatsApp: {
      count: async () => 0,
      createMany: async ({ data }) => {
        criados = data;
        return { count: data.length };
      },
    },
  };

  assert.equal(await garantirModelosPadrao(prismaVazio), 4);
  assert.equal(criados.length, 4);

  const prismaComModelos = {
    modeloMensagemWhatsApp: {
      count: async () => 2,
      createMany: async () => {
        throw new Error("não deveria semear");
      },
    },
  };

  assert.equal(await garantirModelosPadrao(prismaComModelos), 0);
});

test("renderizarModeloWhatsApp: substitui variáveis e zera desconhecidas", () => {
  const texto = renderizarModeloWhatsApp(
    "Olá, {{primeiro_nome}}! Dia {{data}} às {{hora}} para {{procedimento}}. {{desconhecida}}",
    {
      primeiro_nome: "Ana",
      data: "Segunda-feira, 08 de dezembro de 2026",
      hora: "14:00",
      procedimento: "Limpeza",
    },
  );

  assert.equal(
    texto,
    "Olá, Ana! Dia Segunda-feira, 08 de dezembro de 2026 às 14:00 para Limpeza. ",
  );
});

test("montarVariaveisMensagem: preenche variáveis a partir do agendamento", () => {
  const variaveis = montarVariaveisMensagem({
    inicio: new Date("2026-12-09T14:30:00-03:00"),
    procedimento: "Harmonização facial",
    titulo: "Avaliação",
    sala: "Sala 2",
    paciente: { nome: "Ana Souza" },
    profissional: { nome: "Dra. Marcella" },
  });

  assert.equal(variaveis.primeiro_nome, "Ana");
  assert.equal(variaveis.nome, "Ana Souza");
  assert.equal(variaveis.hora, "14:30");
  assert.equal(variaveis.procedimento, "Harmonização facial");
  assert.equal(variaveis.profissional, "Dra. Marcella");
  assert.equal(variaveis.sala, "Sala 2");
  assert.ok(variaveis.data.includes("dezembro"));
  assert.ok(variaveis.clinica.length > 0);
});

test("montarVariaveisMensagem: nome da clínica pode ser sobrescrito (tenant)", () => {
  const variaveis = montarVariaveisMensagem(
    {
      inicio: new Date("2026-12-09T14:30:00-03:00"),
      paciente: { nome: "Ana Souza" },
    },
    { nomeClinica: "Clínica Sorriso" },
  );

  assert.equal(variaveis.clinica, "Clínica Sorriso");
});

test("obterStatusConfirmacao: combina status, envio e histórico", () => {
  const base = {
    status: "AGENDADO",
    confirmacaoEnviadaEm: null,
    lembreteEnviadoEm: null,
  };

  assert.equal(obterStatusConfirmacao(base, []), "pendente");

  assert.equal(
    obterStatusConfirmacao({ ...base, status: "CONFIRMADO" }, []),
    "confirmado",
  );

  assert.equal(
    obterStatusConfirmacao(
      { ...base, confirmacaoEnviadaEm: new Date() },
      [],
    ),
    "enviado",
  );

  assert.equal(
    obterStatusConfirmacao(base, [{ status: "FALHOU" }]),
    "falhou",
  );

  assert.equal(
    obterStatusConfirmacao(base, [{ status: "ENVIADO" }]),
    "enviado",
  );

  assert.equal(
    obterStatusConfirmacao({ ...base, status: "CANCELADO" }, []),
    "cancelado",
  );
});
