// Testes do modelo da clínica no painel do dono + controle de acesso
// (assinatura / vitalício). Regras puras, sem banco de dados:
//   - lib/acesso-tenant.js: regra única de acesso (estado efetivo);
//   - lib/configuracao-clinica.js: validação de modo/áreas/nome.
// A integração com banco real (endpoints do painel, bloqueio de verdade
// e reflexo na clínica) é coberta por
// validacao-local/fluxo-modelo-painel-dono.mjs.

import assert from "node:assert/strict";

import test from "node:test";

import {
  acessoTenantPermitido,
  estadoAcessoTenant,
  rotuloEstadoAcesso,
} from "../src/lib/acesso-tenant.js";

import {
  AREAS_POR_MODO,
  normalizarModoClinica,
  normalizarNomeSistema,
} from "../src/lib/configuracao-clinica.js";

const AGORA = new Date("2026-12-09T12:00:00.000Z");

const base = (sobreposicao = {}) => ({
  status: "ATIVO",
  modeloAcesso: "VITALICIO",
  assinaturaInicio: null,
  assinaturaFim: null,
  ...sobreposicao,
});

test("acesso: vitalício nunca é bloqueado", () => {
  const estado = estadoAcessoTenant(base(), AGORA);

  assert.equal(estado.estado, "VITALICIO");
  assert.equal(estado.erro, undefined);
  assert.equal(acessoTenantPermitido(base(), AGORA), true);
});

test("acesso: assinatura com período vigente é permitida", () => {
  const tenant = base({
    modeloAcesso: "ASSINATURA",
    assinaturaInicio: "2026-12-01T00:00:00.000Z",
    assinaturaFim: "2027-03-09T00:00:00.000Z",
  });

  const estado = estadoAcessoTenant(tenant, AGORA);

  assert.equal(estado.estado, "ASSINATURA_ATIVA");
  assert.equal(acessoTenantPermitido(tenant, AGORA), true);
  assert.equal(
    rotuloEstadoAcesso(estado),
    "Assinatura ativa até 09/03/2027",
  );
});

test("acesso: assinatura expirada é bloqueada com erro distinto", () => {
  const tenant = base({
    modeloAcesso: "ASSINATURA",
    assinaturaInicio: "2026-10-01T00:00:00.000Z",
    assinaturaFim: "2026-12-08T00:00:00.000Z",
  });

  const estado = estadoAcessoTenant(tenant, AGORA);

  assert.equal(estado.estado, "ASSINATURA_EXPIRADA");
  assert.equal(estado.erro, "assinatura_expirada");
  assert.equal(acessoTenantPermitido(tenant, AGORA), false);
  assert.equal(rotuloEstadoAcesso(estado), "Assinatura expirada");
});

test("acesso: assinatura sem período válido fica suspensa", () => {
  const semDatas = estadoAcessoTenant(
    base({ modeloAcesso: "ASSINATURA" }),
    AGORA,
  );

  assert.equal(semDatas.estado, "ASSINATURA_INATIVA");
  assert.equal(semDatas.erro, "assinatura_inativa");

  const futura = estadoAcessoTenant(
    base({
      modeloAcesso: "ASSINATURA",
      assinaturaInicio: "2027-01-01T00:00:00.000Z",
      assinaturaFim: "2027-03-09T00:00:00.000Z",
    }),
    AGORA,
  );

  assert.equal(futura.estado, "ASSINATURA_INATIVA");
  assert.equal(futura.erro, "assinatura_inativa");
  assert.equal(
    rotuloEstadoAcesso(futura),
    "Assinatura sem período válido",
  );
});

test("acesso: suspensão manual continua bloqueando (tenant_inativo)", () => {
  for (const status of ["SUSPENSO", "DESATIVADO"]) {
    const estado = estadoAcessoTenant(base({ status }), AGORA);

    assert.equal(estado.erro, "tenant_inativo");
    assert.equal(acessoTenantPermitido(base({ status }), AGORA), false);
  }

  assert.equal(
    rotuloEstadoAcesso({ estado: "SUSPENSO" }),
    "Suspenso",
  );
});

test("acesso: suspensão manual tem prioridade sobre a assinatura", () => {
  const tenant = base({
    status: "SUSPENSO",
    modeloAcesso: "ASSINATURA",
    assinaturaInicio: "2026-12-01T00:00:00.000Z",
    assinaturaFim: "2026-12-08T00:00:00.000Z",
  });

  const estado = estadoAcessoTenant(tenant, AGORA);

  assert.equal(estado.estado, "SUSPENSO");
  assert.equal(estado.erro, "tenant_inativo");
});

test("acesso: PROVISIONANDO não é bloqueado", () => {
  const estado = estadoAcessoTenant(
    base({ status: "PROVISIONANDO" }),
    AGORA,
  );

  assert.equal(estado.estado, "PROVISIONANDO");
  assert.equal(estado.erro, undefined);
});

test("modelo: modo deriva as áreas habilitadas", () => {
  assert.deepEqual(AREAS_POR_MODO.HARMONIZACAO, ["HARMONIZACAO"]);
  assert.deepEqual(AREAS_POR_MODO.ODONTOLOGIA, ["ODONTOLOGIA"]);
  assert.deepEqual(AREAS_POR_MODO.AMBOS, ["HARMONIZACAO", "ODONTOLOGIA"]);

  assert.equal(normalizarModoClinica("odontologia"), "ODONTOLOGIA");
  assert.equal(normalizarModoClinica(" ambos "), "AMBOS");
  assert.equal(normalizarModoClinica("INVALIDO"), null);
  assert.equal(normalizarModoClinica(""), null);
});

test("modelo: nome do sistema precisa de 2 a 80 caracteres", () => {
  assert.equal(normalizarNomeSistema("  Clínica Teste  "), "Clínica Teste");
  assert.equal(normalizarNomeSistema(undefined), undefined);
  assert.throws(
    () => normalizarNomeSistema("A"),
    /NOME_SISTEMA_INVALIDO/,
  );
  assert.throws(
    () => normalizarNomeSistema("x".repeat(81)),
    /NOME_SISTEMA_LONGO/,
  );
});
