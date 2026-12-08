import assert from "node:assert/strict";

import {
  randomUUID,
} from "node:crypto";

import {
  after,
  before,
  test,
} from "node:test";

import {
  autorizarAreas,
  autorizarPerfis,
} from "../src/middlewares/autenticacao.middleware.js";

import { normalizarCorPrincipal } from "../src/controllers/auth.controller.js";

// REGISTRO desligado para estes testes: modo single-tenant.
// Mesmo padrão de tests/multi-tenant.test.mjs — atribuir string vazia
// (em vez de `delete`): o dotenv, carregado na importação do app, não
// sobrescreve variáveis já definidas. Sem isso, um backend/.env presente
// religaria o REGISTRO e as requisições sem Host de clínica falhariam
// com 404 de tenant antes da autenticação.
process.env.REGISTRO_DATABASE_URL = "";

process.env.NODE_ENV =
  "test";

let server =
  null;

let baseUrl =
  "";

test("tema aceita somente HEX seguro e normaliza para maiusculas", () => {
  assert.equal(normalizarCorPrincipal(" #2563eb "), "#2563EB");
  for (const invalida of ["red", "rgb(0,0,0)", "var(--x)", "url(x)", "javascript:alert(1)", "#FFF"]) {
    assert.throws(() => normalizarCorPrincipal(invalida), /#RRGGBB/);
  }
});

function executarMiddleware(
  middleware,
  usuario,
) {
  let chamouNext =
    false;

  let status =
    200;

  let corpo =
    null;

  const request = {
    usuario,
  };

  const response = {
    status(
      novoStatus,
    ) {
      status =
        novoStatus;

      return this;
    },

    json(
      novoCorpo,
    ) {
      corpo =
        novoCorpo;

      return this;
    },
  };

  middleware(
    request,
    response,
    () => {
      chamouNext =
        true;
    },
  );

  return {
    chamouNext,
    status,
    corpo,
  };
}

before(
  async () => {
    const {
      default: app,
    } =
      await import(
        `../src/app.js?testeAuth=${Date.now()}`
      );

    server =
      app.listen(
        0,
        "127.0.0.1",
      );

    await new Promise(
      (
        resolve,
        reject,
      ) => {
        server.once(
          "listening",
          resolve,
        );

        server.once(
          "error",
          reject,
        );
      },
    );

    const endereco =
      server.address();

    baseUrl =
      `http://127.0.0.1:${endereco.port}`;
  },
);

after(
  async () => {
    if (!server) {
      return;
    }

    await new Promise(
      (
        resolve,
      ) => {
        server.close(
          resolve,
        );
      },
    );
  },
);

/*
 * LOGIN
 */

test(
  "login sem email e senha retorna 400",
  async () => {
    const response =
      await fetch(
        `${baseUrl}/api/auth/login`,
        {
          method:
            "POST",

          headers: {
            "Content-Type":
              "application/json",
          },

          body:
            JSON.stringify(
              {},
            ),
        },
      );

    assert.equal(
      response.status,
      400,
    );

    const corpo =
      await response.json();

    assert.equal(
      typeof corpo.erro,
      "string",
    );
  },
);

test(
  "login de usuario inexistente retorna 401 sem revelar existencia da conta",
  async () => {
    const email =
      `usuario-inexistente-${randomUUID()}@invalid.local`;

    const response =
      await fetch(
        `${baseUrl}/api/auth/login`,
        {
          method:
            "POST",

          headers: {
            "Content-Type":
              "application/json",
          },

          body:
            JSON.stringify({
              email,

              senha:
                "[REDACTED_TEST_PASSWORD]",
            }),
        },
      );

    assert.equal(
      response.status,
      401,
    );

    const corpo =
      await response.json();

    assert.equal(
      typeof corpo.erro,
      "string",
    );

    /*
     * O retorno nao deve incluir dados de usuario,
     * token ou hash.
     */
    assert.equal(
      corpo.usuario,
      undefined,
    );

    assert.equal(
      corpo.token,
      undefined,
    );

    assert.equal(
      corpo.senha,
      undefined,
    );
  },
);

/*
 * TOKEN
 */

test(
  "/auth/me sem token retorna 401",
  async () => {
    const response =
      await fetch(
        `${baseUrl}/api/auth/me`,
      );

    assert.equal(
      response.status,
      401,
    );

    const corpo =
      await response.json();

    assert.equal(
      typeof corpo.erro,
      "string",
    );
  },
);

test(
  "cabecalho Authorization sem Bearer valido retorna 401",
  async () => {
    const response =
      await fetch(
        `${baseUrl}/api/auth/me`,
        {
          headers: {
            Authorization:
              "Token valor-invalido",
          },
        },
      );

    assert.equal(
      response.status,
      401,
    );
  },
);

test(
  "Bearer sem token retorna 401",
  async () => {
    const response =
      await fetch(
        `${baseUrl}/api/auth/me`,
        {
          headers: {
            Authorization:
              "Bearer",
          },
        },
      );

    assert.equal(
      response.status,
      401,
    );
  },
);

test(
  "JWT estruturalmente invalido retorna 401",
  async () => {
    const response =
      await fetch(
        `${baseUrl}/api/auth/me`,
        {
          headers: {
            Authorization:
              "Bearer abc.def.ghi",
          },
        },
      );

    assert.equal(
      response.status,
      401,
    );
  },
);

/*
 * PERFIS
 */

test(
  "autorizarPerfis permite perfil incluido",
  () => {
    const middleware =
      autorizarPerfis(
        "ADMIN",
        "FINANCEIRO",
      );

    const resultado =
      executarMiddleware(
        middleware,
        {
          id:
            "admin-1",

          perfil:
            "ADMIN",
        },
      );

    assert.equal(
      resultado.chamouNext,
      true,
    );

    assert.equal(
      resultado.status,
      200,
    );
  },
);

test(
  "autorizarPerfis bloqueia perfil nao incluido",
  () => {
    const middleware =
      autorizarPerfis(
        "ADMIN",
        "FINANCEIRO",
      );

    const resultado =
      executarMiddleware(
        middleware,
        {
          id:
            "profissional-1",

          perfil:
            "PROFISSIONAL",
        },
      );

    assert.equal(
      resultado.chamouNext,
      false,
    );

    assert.equal(
      resultado.status,
      403,
    );
  },
);

test(
  "autorizarPerfis exige usuario autenticado",
  () => {
    const middleware =
      autorizarPerfis(
        "ADMIN",
      );

    const resultado =
      executarMiddleware(
        middleware,
        null,
      );

    assert.equal(
      resultado.chamouNext,
      false,
    );

    assert.equal(
      resultado.status,
      401,
    );
  },
);

/*
 * AREAS
 */

test(
  "usuario de Harmonizacao acessa Harmonizacao",
  () => {
    const middleware =
      autorizarAreas(
        "HARMONIZACAO",
      );

    const resultado =
      executarMiddleware(
        middleware,
        {
          id:
            "profissional-harmonizacao",

          perfil:
            "PROFISSIONAL",

          areasAcesso: [
            "HARMONIZACAO",
          ],
        },
      );

    assert.equal(
      resultado.chamouNext,
      true,
    );

    assert.equal(
      resultado.status,
      200,
    );
  },
);

test(
  "usuario exclusivo de Harmonizacao nao acessa Odontologia",
  () => {
    const middleware =
      autorizarAreas(
        "ODONTOLOGIA",
      );

    const resultado =
      executarMiddleware(
        middleware,
        {
          id:
            "profissional-harmonizacao",

          perfil:
            "PROFISSIONAL",

          areasAcesso: [
            "HARMONIZACAO",
          ],
        },
      );

    assert.equal(
      resultado.chamouNext,
      false,
    );

    assert.equal(
      resultado.status,
      403,
    );
  },
);

test(
  "usuario exclusivo de Odontologia acessa Odontologia",
  () => {
    const middleware =
      autorizarAreas(
        "ODONTOLOGIA",
      );

    const resultado =
      executarMiddleware(
        middleware,
        {
          id:
            "profissional-odontologia",

          perfil:
            "PROFISSIONAL",

          areasAcesso: [
            "ODONTOLOGIA",
          ],
        },
      );

    assert.equal(
      resultado.chamouNext,
      true,
    );
  },
);

test(
  "usuario multiarea pode acessar Harmonizacao e Odontologia",
  () => {
    const usuario = {
      id:
        "profissional-multiarea",

      perfil:
        "PROFISSIONAL",

      areasAcesso: [
        "HARMONIZACAO",
        "ODONTOLOGIA",
      ],
    };

    const harmonizacao =
      executarMiddleware(
        autorizarAreas(
          "HARMONIZACAO",
        ),
        usuario,
      );

    const odontologia =
      executarMiddleware(
        autorizarAreas(
          "ODONTOLOGIA",
        ),
        usuario,
      );

    assert.equal(
      harmonizacao.chamouNext,
      true,
    );

    assert.equal(
      odontologia.chamouNext,
      true,
    );
  },
);

test(
  "autorizarAreas exige usuario autenticado",
  () => {
    const middleware =
      autorizarAreas(
        "HARMONIZACAO",
      );

    const resultado =
      executarMiddleware(
        middleware,
        null,
      );

    assert.equal(
      resultado.chamouNext,
      false,
    );

    assert.equal(
      resultado.status,
      401,
    );
  },
);
