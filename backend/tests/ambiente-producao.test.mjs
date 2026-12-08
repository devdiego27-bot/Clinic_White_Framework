import assert from "node:assert/strict";

import {
  test,
} from "node:test";

import {
  analisarDatabaseUrl,
  obterAmbiente,
  validarAcaoNoAmbiente,
  validarBancoProducao,
  validarConfiguracaoProducao,
} from "../src/config/ambiente.js";

import {
  mascararSegredos,
} from "../src/utils/log-seguro.js";

function envProducao(
  overrides = {},
) {
  return {
    APP_ENV:
      "production",

    NODE_ENV:
      "production",

    DATABASE_URL:
      "postgresql://postgres.novoprojetoproducao:senha@aws-0-ca-central-1.pooler.supabase.com:6543/postgres?schema=public",

    JWT_SECRET:
      "jwt-secret-producao-com-mais-de-32-caracteres",

    CORS_ORIGINS:
      "https://erp.exemplo.com",

    AI_BUILDER_ENABLED:
      "false",

    AI_BUILDER_EXECUTION_ENABLED:
      "false",

    ...overrides,
  };
}

test(
  "reconhece os tres ambientes oficiais",
  () => {
    assert.equal(
      obterAmbiente({
        APP_ENV:
          "development",
      }),
      "development",
    );

    assert.equal(
      obterAmbiente({
        APP_ENV:
          "homologacao",
      }),
      "homologacao",
    );

    assert.equal(
      obterAmbiente({
        APP_ENV:
          "production",
      }),
      "production",
    );
  },
);

test(
  "analisa DATABASE_URL sem expor senha",
  () => {
    const banco =
      analisarDatabaseUrl(
        "postgresql://usuario:segredo@db.exemplo.com:5432/app?schema=public",
      );

    assert.deepEqual(
      banco,
      {
        host:
          "db.exemplo.com",

        port:
          "5432",

        database:
          "app",

        usuario:
          "usuario",

        schema:
          "public",
      },
    );
  },
);

test(
  "production rejeita localhost",
  () => {
    assert.throws(
      () =>
        validarBancoProducao(
          envProducao({
            DATABASE_URL:
              "postgresql://usuario:senha@localhost:5432/postgres?schema=public",
          }),
        ),
      /localhost/i,
    );
  },
);

test(
  "production rejeita banco de homologacao",
  () => {
    assert.throws(
      () =>
        validarBancoProducao(
          envProducao({
            DATABASE_URL:
              "postgresql://usuario:senha@db.exemplo.com:5432/marcellaerp_homologacao?schema=public",
          }),
        ),
      /homologacao/i,
    );
  },
);

test(
  "production rejeita usuario de homologacao",
  () => {
    assert.throws(
      () =>
        validarBancoProducao(
          envProducao({
            DATABASE_URL:
              "postgresql://marcellaerp_homologacao_user:senha@db.exemplo.com:5432/postgres?schema=public",
          }),
        ),
      /usuario de homologacao/i,
    );
  },
);

test(
  "production rejeita Supabase development",
  () => {
    assert.throws(
      () =>
        validarBancoProducao(
          envProducao({
            DATABASE_URL:
              "postgresql://postgres.dwifmbblcsmmlhwgllhv:senha@aws-0-ca-central-1.pooler.supabase.com:6543/postgres?schema=public",
          }),
        ),
      /development\/legacy/i,
    );
  },
);

test(
  "production exige NODE_ENV production",
  () => {
    assert.throws(
      () =>
        validarConfiguracaoProducao(
          envProducao({
            NODE_ENV:
              "development",
          }),
        ),
      /NODE_ENV deve ser production/i,
    );
  },
);

test(
  "production exige JWT forte",
  () => {
    assert.throws(
      () =>
        validarConfiguracaoProducao(
          envProducao({
            JWT_SECRET:
              "curto",
          }),
        ),
      /JWT_SECRET/i,
    );
  },
);

test(
  "production rejeita CORS inseguro",
  () => {

    assert.throws(
      () =>
        validarConfiguracaoProducao(
          envProducao({
            CORS_ORIGINS:
              "*",
          }),
        ),
      /CORS_ORIGINS/i,
    );

    assert.throws(
      () =>
        validarConfiguracaoProducao(
          envProducao({
            CORS_ORIGINS:
              "http://erp.exemplo.com",
          }),
        ),
      /CORS_ORIGINS/i,
    );
  },
);

test(
  "production exige Construtor IA desabilitado",
  () => {
    assert.throws(
      () =>
        validarConfiguracaoProducao(
          envProducao({
            AI_BUILDER_ENABLED:
              "true",
          }),
        ),
      /Construtor IA/i,
    );
  },
);

test(
  "production aceita configuracao segura",
  () => {
    const banco =
      validarConfiguracaoProducao(
        envProducao(),
      );

    assert.equal(
      banco.database,
      "postgres",
    );
  },
);

for (
  const acao of [
    "migrate reset",
    "db push",
    "migrate dev",
    "seed-e2e",
    "e2e",
    "homologacao",
    "limpeza",
    "truncate",
    "reset-senha-teste",
  ]
) {

  test(
    `production bloqueia ${acao}`,
    () => {
      assert.throws(
        () =>
          validarAcaoNoAmbiente(
            acao,
            {
              APP_ENV:
                "production",
            },
          ),
        /PRODUCAO_BLOQUEADA/,
      );
    },
  );
}

test(
  "production permite migrate deploy",
  () => {
    assert.equal(
      validarAcaoNoAmbiente(
        "migrate deploy",
        {
          APP_ENV:
            "production",
        },
      ),
      "production",
    );
  },
);

test(
  "mascara DATABASE_URL senha token e bearer",
  () => {

    const protegido =
      mascararSegredos({
        DATABASE_URL:
          "postgresql://usuario:senha@db.exemplo.com/postgres",

        senha:
          "[REDACTED_TEST_PASSWORD]",

        token:
          "abc",

        cabecalho:
          "Bearer abc.def.ghi",
      });

    assert.equal(
      protegido.DATABASE_URL,
      "[REDACTED]",
    );

    assert.equal(
      protegido.senha,
      "[REDACTED]",
    );

    assert.equal(
      protegido.token,
      "[REDACTED]",
    );

    assert.equal(
      protegido.cabecalho,
      "Bearer [REDACTED]",
    );
  },
);