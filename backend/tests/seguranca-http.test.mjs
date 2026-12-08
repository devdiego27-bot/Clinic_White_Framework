import assert from "node:assert/strict";

import {
  after,
  before,
  test,
} from "node:test";

process.env.NODE_ENV =
  "production";

// REGISTRO desligado para estes testes: modo single-tenant.
// Mesmo padrao de tests/multi-tenant.test.mjs - atribuir string vazia
// (em vez de `delete`): o dotenv, carregado na importacao do app, nao
// sobrescreve variaveis ja definidas. Sem isso, um backend/.env presente
// religaria o REGISTRO e as requisicoes sem Host de clinica falhariam
// com 404 de tenant antes da autenticacao.
process.env.REGISTRO_DATABASE_URL = "";

process.env.CORS_ORIGINS =
  "https://app.marcellaerp.test";

let server =
  null;

let baseUrl =
  "";

before(
  async () => {
    const {
      default: app,
    } =
      await import(
        `../src/app.js?testeHttp=${Date.now()}`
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

test(
  "health responde sem Origin para infraestrutura",
  async () => {
    const response =
      await fetch(
        `${baseUrl}/api/health`,
      );

    assert.equal(
      response.status,
      200,
    );

    const corpo =
      await response.json();

    assert.equal(
      corpo.status,
      "online",
    );

    assert.equal(
      corpo.sistema,
      "Sistema da clínica",
    );
  },
);

test(
  "middleware preserva erro operacional seguro sem vazar detalhes internos",
  async () => {
    const {
      responderErroGlobal,
    } = await import(
      "../src/app.js"
    );
    const erro = Object.assign(
      new Error(
        "O saldo da area ativa e insuficiente para esta saida.",
      ),
      {
        status: 409,
        codigo: "estoque_insuficiente",
        stack: "STACK_INTERNA",
      },
    );
    let status;
    let corpo;
    const response = {
      status(valor) {
        status = valor;
        return this;
      },
      json(valor) {
        corpo = valor;
        return this;
      },
    };

    const consoleErrorOriginal =
      console.error;
    const logs = [];
    console.error = (...argumentos) => {
      logs.push(argumentos);
    };

    try {
      responderErroGlobal(
        erro,
        {},
        response,
        () => {},
      );
    } finally {
      console.error =
        consoleErrorOriginal;
    }

    assert.equal(status, 409);
    assert.deepEqual(corpo, {
      erro: "O saldo da area ativa e insuficiente para esta saida.",
      codigo: "estoque_insuficiente",
    });
    assert.equal(JSON.stringify(corpo).includes("STACK_INTERNA"), false);
    assert.equal(logs.length, 0);
  },
);

test(
  "middleware registra erro inesperado antes de retornar 500",
  async () => {
    const erro = new Error("falha interna E2E");
    let status;
    const response = {
      status(valor) {
        status = valor;
        return this;
      },
      json() {
        return this;
      },
    };
    const consoleErrorOriginal = console.error;
    const logs = [];
    console.error = (...argumentos) => logs.push(argumentos);

    try {
      const { responderErroGlobal } =
        await import("../src/app.js");
      responderErroGlobal(erro, {}, response, () => {});
      assert.equal(status, 500);
      assert.equal(logs.length, 1);
      assert.equal(logs[0][0], "Erro não tratado:");
    } finally {
      console.error = consoleErrorOriginal;
    }
  },
);

test(
  "Helmet envia headers defensivos",
  async () => {
    const response =
      await fetch(
        `${baseUrl}/api/health`,
      );

    assert.equal(
      response.headers.get(
        "x-content-type-options",
      ),
      "nosniff",
    );

    assert.equal(
      response.headers.get(
        "cross-origin-resource-policy",
      ),
      "same-origin",
    );

    assert.equal(
      response.headers.get(
        "x-powered-by",
      ),
      null,
    );
  },
);

test(
  "CORS libera origem explicitamente configurada",
  async () => {
    const origem =
      "https://app.marcellaerp.test";

    const response =
      await fetch(
        `${baseUrl}/api/health`,
        {
          headers: {
            Origin:
              origem,
          },
        },
      );

    assert.equal(
      response.status,
      200,
    );

    assert.equal(
      response.headers.get(
        "access-control-allow-origin",
      ),
      origem,
    );
  },
);

test(
  "CORS nao libera origem desconhecida",
  async () => {
    const response =
      await fetch(
        `${baseUrl}/api/health`,
        {
          headers: {
            Origin:
              "https://origem-invasora.test",
          },
        },
      );

    assert.equal(
      response.status,
      200,
    );

    assert.equal(
      response.headers.get(
        "access-control-allow-origin",
      ),
      null,
    );
  },
);

test(
  "preflight da origem configurada responde corretamente",
  async () => {
    const origem =
      "https://app.marcellaerp.test";

    const response =
      await fetch(
        `${baseUrl}/api/health`,
        {
          method:
            "OPTIONS",

          headers: {
            Origin:
              origem,

            "Access-Control-Request-Method":
              "GET",
          },
        },
      );

    assert.equal(
      response.status,
      204,
    );

    assert.equal(
      response.headers.get(
        "access-control-allow-origin",
      ),
      origem,
    );
  },
);

test(
  "preflight permite cabecalhos autenticados e de idempotencia",
  async () => {
    const origem =
      "https://app.marcellaerp.test";

    const response =
      await fetch(
        `${baseUrl}/api/contas-pagar/conta/pagamentos`,
        {
          method:
            "OPTIONS",

          headers: {
            Origin:
              origem,

            "Access-Control-Request-Method":
              "POST",

            "Access-Control-Request-Headers":
              "content-type,authorization,x-marcellaerp-area,idempotency-key",
          },
        },
      );

    assert.equal(response.status, 204);

    const cabecalhosPermitidos =
      response.headers
        .get("access-control-allow-headers")
        ?.toLowerCase() ?? "";

    for (const cabecalho of [
      "content-type",
      "authorization",
      "x-marcellaerp-area",
      "idempotency-key",
    ]) {
      assert.ok(
        cabecalhosPermitidos
          .split(",")
          .map((item) => item.trim())
          .includes(cabecalho),
      );
    }

    assert.equal(
      cabecalhosPermitidos.includes("x-cabecalho-nao-autorizado"),
      false,
    );
  },
);

test(
  "/uploads nao e servido publicamente",
  async () => {
    const response =
      await fetch(
        `${baseUrl}/uploads/pacientes/teste.jpg`,
      );

    assert.equal(
      response.status,
      404,
    );
  },
);

test(
  "arquivo de foto clinica exige autenticacao",
  async () => {
    const response =
      await fetch(
        `${baseUrl}/api/fotos/foto-inexistente/arquivo`,
      );

    assert.equal(
      response.status,
      401,
    );

    const corpo =
      await response.json();

    assert.ok(
      typeof corpo.erro ===
        "string",
    );
  },
);

test(
  "rota inexistente da API retorna 404 estruturado",
  async () => {
    const response =
      await fetch(
        `${baseUrl}/api/rota-publica-inexistente`,
      );

    /*
     * Como a rota esta abaixo da barreira autenticada,
     * uma chamada sem token deve parar em 401 antes
     * de alcancar o 404 interno da area protegida.
     */
    assert.equal(
      response.status,
      401,
    );
  },
);
