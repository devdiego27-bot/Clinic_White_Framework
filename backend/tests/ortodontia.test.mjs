// Testes do módulo Acompanhamento Ortodôntico (framework multi-clínica).
// Não precisam de banco real: cobrem catálogo, resolução de módulos do
// tenant, mapeamento de rota do middleware, validação zod dos payloads e
// as regras puras do service (próximo retorno, um tratamento em aberto por
// paciente, troca de tipo e finalização).

import assert from "node:assert/strict";

import test from "node:test";

process.env.REGISTRO_DATABASE_URL = "";
process.env.NODE_ENV = "test";
process.env.JWT_SECRET =
  "teste-local-ortodontia-segredo-com-mais-de-32-caracteres";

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
  esquemaAtualizarTratamento,
  esquemaCriarManutencao,
  esquemaCriarRetorno,
  esquemaCriarTratamento,
  esquemaCriarTrocaAlinhador,
} from "../src/controllers/ortodontia.controller.js";

import {
  calcularProximoRetorno,
  montarDadosRetorno,
  montarTituloRetorno,
  resolverFinalizadoEm,
  validarPacienteOdontologia,
  validarPodeCriarTratamento,
  validarTrocaAlinhadorPermitida,
  validarTrocaTipo,
  validarTratamentoNaoFinalizado,
} from "../src/services/ortodontia.service.js";

test("catálogo: ortodontia é módulo opcional válido", () => {
  assert.ok(MODULOS_OPCIONAIS.includes("ortodontia"));
  assert.equal(moduloValido("ortodontia"), true);
  assert.equal(
    validarConjuntoModulos([...MODULOS_BASE, "ortodontia"]).valido,
    true,
  );
});

test("catálogo: ortodontia depende de pacientes", () => {
  const semPacientes = [...MODULOS_BASE, "ortodontia"].filter(
    (modulo) => modulo !== "pacientes",
  );

  assert.equal(validarConjuntoModulos(semPacientes).valido, false);
});

test("middleware de módulo: /ortodontia mapeia para o catálogo", () => {
  assert.equal(moduloDaRota("/ortodontia"), "ortodontia");
  assert.equal(moduloDaRota("/ortodontia/123"), "ortodontia");
  assert.equal(moduloDaRota("/ortodontia/123/manutencoes"), "ortodontia");
  assert.equal(moduloDaRota("/ortodontia/123/alinhadores"), "ortodontia");
  assert.equal(moduloDaRota("/ortodontia/123/retorno"), "ortodontia");
  // Outras rotas não mudam de módulo.
  assert.equal(moduloDaRota("/pacientes/123/odontologia"), null);
  assert.equal(moduloDaRota("/agenda"), null);
});

test("resolverModulosTenant: sem linhas, ortodontia entra habilitada", () => {
  const resolvidos = resolverModulosTenant([]);

  assert.ok(resolvidos.includes("ortodontia"));
  assert.ok(resolvidos.includes("whatsapp"));
});

test("resolverModulosTenant: linha com habilitado=false desliga ortodontia", () => {
  const resolvidos = resolverModulosTenant([
    { modulo: "ortodontia", habilitado: false },
  ]);

  assert.ok(!resolvidos.includes("ortodontia"));
  assert.ok(resolvidos.includes("whatsapp"));
});

test("validação zod: payload válido de tratamento passa", () => {
  const resultado = esquemaCriarTratamento.safeParse({
    pacienteId: "pac-1",
    tipo: "ALINHADORES",
    dataInicio: "2026-12-09",
    profissionalId: "prof-1",
    previsaoAlta: "2027-12-09",
    observacoes: "Primeira fase.",
  });

  assert.equal(resultado.success, true);
});

test("validação zod: tipo e campos obrigatórios do tratamento", () => {
  assert.equal(
    esquemaCriarTratamento.safeParse({
      pacienteId: "pac-1",
      tipo: "APARELHO_REMOVIVEL",
      dataInicio: "2026-12-09",
    }).success,
    false,
  );

  assert.equal(
    esquemaCriarTratamento.safeParse({
      tipo: "APARELHO_FIXO",
      dataInicio: "2026-12-09",
    }).success,
    false,
  );

  assert.equal(
    esquemaCriarTratamento.safeParse({
      pacienteId: "pac-1",
      tipo: "APARELHO_FIXO",
      dataInicio: "data-invalida",
    }).success,
    false,
  );

  assert.equal(
    esquemaAtualizarTratamento.safeParse({ status: "EM_ANDAMENTO" })
      .success,
    false,
  );

  assert.equal(
    esquemaAtualizarTratamento.safeParse({ status: "FINALIZADO" }).success,
    true,
  );
});

test("validação zod: manutenção exige data e procedimento", () => {
  assert.equal(
    esquemaCriarManutencao.safeParse({
      data: "2027-01-09T10:00:00-03:00",
      procedimento: "Troca de arco",
    }).success,
    true,
  );

  assert.equal(
    esquemaCriarManutencao.safeParse({ data: "2027-01-09T10:00:00-03:00" })
      .success,
    false,
  );

  assert.equal(
    esquemaCriarManutencao.safeParse({
      data: "2027-01-09T10:00:00-03:00",
      procedimento: "Troca de arco",
      status: "CONCLUIDA",
    }).success,
    false,
  );
});

test("validação zod: troca de alinhador exige número inteiro maior que zero", () => {
  assert.equal(
    esquemaCriarTrocaAlinhador.safeParse({
      numero: 3,
      dataTroca: "2026-12-09",
    }).success,
    true,
  );

  assert.equal(
    esquemaCriarTrocaAlinhador.safeParse({
      numero: 0,
      dataTroca: "2026-12-09",
    }).success,
    false,
  );

  assert.equal(
    esquemaCriarTrocaAlinhador.safeParse({
      numero: 1.5,
      dataTroca: "2026-12-09",
    }).success,
    false,
  );

  assert.equal(
    esquemaCriarTrocaAlinhador.safeParse({ numero: 1 }).success,
    false,
  );
});

test("validação zod: retorno usa duração padrão de 30 minutos", () => {
  const resultado = esquemaCriarRetorno.safeParse({
    data: "2027-01-09T10:00:00-03:00",
  });

  assert.equal(resultado.success, true);
  assert.equal(resultado.data.duracaoMinutos, 30);

  assert.equal(
    esquemaCriarRetorno.safeParse({
      data: "2027-01-09T10:00:00-03:00",
      duracaoMinutos: 0,
    }).success,
    false,
  );
});

test("calcularProximoRetorno: menor manutenção AGENDADA futura", () => {
  const agora = new Date("2026-12-09T12:00:00-03:00");

  assert.equal(
    calcularProximoRetorno(
      [
        { data: "2027-02-01T10:00:00-03:00", status: "AGENDADA" },
        { data: "2027-01-10T10:00:00-03:00", status: "AGENDADA" },
        { data: "2026-12-20T10:00:00-03:00", status: "REALIZADA" },
        { data: "2026-12-01T10:00:00-03:00", status: "AGENDADA" },
        { data: "2026-12-15T10:00:00-03:00", status: "FALTOU" },
      ],
      agora,
    )?.toISOString(),
    new Date("2027-01-10T10:00:00-03:00").toISOString(),
  );

  assert.equal(calcularProximoRetorno([], agora), null);

  assert.equal(
    calcularProximoRetorno(
      [{ data: "2026-12-20T10:00:00-03:00", status: "REALIZADA" }],
      agora,
    ),
    null,
  );
});

test("validarPodeCriarTratamento: bloqueia segundo tratamento em aberto", () => {
  assert.throws(
    () => validarPodeCriarTratamento([{ status: "ATIVO" }]),
    /já possui um tratamento ortodôntico/,
  );

  assert.throws(
    () => validarPodeCriarTratamento([{ status: "PAUSADO" }]),
    /já possui um tratamento ortodôntico/,
  );

  assert.doesNotThrow(() =>
    validarPodeCriarTratamento([{ status: "FINALIZADO" }]),
  );

  assert.doesNotThrow(() => validarPodeCriarTratamento([]));
});

test("validarPacienteOdontologia: exige área de Odontologia quando classificado", () => {
  assert.throws(() => validarPacienteOdontologia(null), /não encontrado/);

  // Sem áreas, o paciente ainda não foi classificado: permitido.
  assert.doesNotThrow(() =>
    validarPacienteOdontologia({ areasAtendimento: [] }),
  );

  assert.doesNotThrow(() =>
    validarPacienteOdontologia({
      areasAtendimento: [{ areaSistema: "ODONTOLOGIA" }],
    }),
  );

  assert.throws(
    () =>
      validarPacienteOdontologia({
        areasAtendimento: [{ areaSistema: "HARMONIZACAO" }],
      }),
    /não está na área de Odontologia/,
  );
});

test("validarTrocaTipo: aparelho fixo com trocas de alinhador é bloqueado", () => {
  assert.throws(
    () => validarTrocaTipo("ALINHADORES", "APARELHO_FIXO", 2),
    /trocas de alinhador/,
  );

  assert.doesNotThrow(() =>
    validarTrocaTipo("ALINHADORES", "APARELHO_FIXO", 0),
  );

  assert.doesNotThrow(() =>
    validarTrocaTipo("ALINHADORES", "ALINHADORES", 2),
  );

  assert.doesNotThrow(() =>
    validarTrocaTipo("APARELHO_FIXO", "ALINHADORES", 0),
  );
});

test("resolverFinalizadoEm: finaliza com data e reabertura limpa", () => {
  const agora = new Date("2026-12-09T12:00:00-03:00");

  assert.equal(
    resolverFinalizadoEm("ATIVO", "FINALIZADO", agora),
    agora,
  );

  assert.equal(resolverFinalizadoEm("FINALIZADO", "ATIVO", agora), null);

  assert.equal(resolverFinalizadoEm("FINALIZADO", "PAUSADO", agora), null);

  assert.equal(resolverFinalizadoEm("ATIVO", "PAUSADO", agora), undefined);

  assert.equal(
    resolverFinalizadoEm("FINALIZADO", "FINALIZADO", agora),
    undefined,
  );
});

test("validarTrocaAlinhadorPermitida e validarTratamentoNaoFinalizado", () => {
  assert.throws(
    () => validarTrocaAlinhadorPermitida("APARELHO_FIXO"),
    /alinhadores/,
  );

  assert.doesNotThrow(() =>
    validarTrocaAlinhadorPermitida("ALINHADORES"),
  );

  assert.throws(
    () => validarTratamentoNaoFinalizado({ status: "FINALIZADO" }),
    /finalizado/,
  );

  assert.throws(
    () => validarTratamentoNaoFinalizado(null),
    /não encontrado/,
  );

  assert.doesNotThrow(() =>
    validarTratamentoNaoFinalizado({ status: "ATIVO" }),
  );
});

test("montarDadosRetorno: fim é início mais a duração", () => {
  const dados = montarDadosRetorno({
    data: "2027-01-09T10:00:00-03:00",
    duracaoMinutos: 45,
  });

  assert.equal(dados.inicio.toISOString(), "2027-01-09T13:00:00.000Z");
  assert.equal(dados.fim.toISOString(), "2027-01-09T13:45:00.000Z");
  assert.equal(dados.duracaoMinutos, 45);

  const padrao = montarDadosRetorno({ data: "2027-01-09T10:00:00-03:00" });

  assert.equal(padrao.duracaoMinutos, 30);
  assert.equal(padrao.fim.toISOString(), "2027-01-09T13:30:00.000Z");

  assert.throws(
    () => montarDadosRetorno({ data: "2027-01-09T10:00:00-03:00", duracaoMinutos: 0 }),
    /duração/,
  );

  assert.throws(
    () => montarDadosRetorno({ data: "data-invalida" }),
    /inválida/,
  );

  assert.equal(
    montarTituloRetorno("Ana Souza"),
    "Retorno ortodôntico — Ana Souza",
  );
});
