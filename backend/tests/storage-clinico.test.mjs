import assert from "node:assert/strict";
import {
  afterEach,
  test,
} from "node:test";

import {
  baixarBufferStorage,
  garantirBucketClinico,
  montarReferenciaStorage,
  removerObjetoStorage,
  salvarBufferStorage,
  storageClinicoDisponivel,
} from "../src/lib/storage-clinico.js";

const ENV_KEYS = [
  "APP_ENV",
  "SUPABASE_URL",
  "SUPABASE_SECRET_KEY",
  "SUPABASE_SERVICE_ROLE_KEY",
  "SUPABASE_STORAGE_BUCKET_CLINICO",
];

const originalEnv =
  Object.fromEntries(
    ENV_KEYS.map(
      (key) => [
        key,
        process.env[key],
      ],
    ),
  );

const fetchOriginal =
  globalThis.fetch;

afterEach(
  () => {
    for (
      const key of ENV_KEYS
    ) {
      const valor =
        originalEnv[key];

      if (
        typeof valor ===
          "undefined"
      ) {
        delete process.env[key];
      }
      else {
        process.env[key] =
          valor;
      }
    }

    globalThis.fetch =
      fetchOriginal;
  },
);

function configurar({
  appEnv =
    "development",
} = {}) {
  process.env.APP_ENV =
    appEnv;

  process.env.SUPABASE_URL =
    "https://projetoexemplo.supabase.co";

  process.env.SUPABASE_SECRET_KEY =
    "chave-storage-teste-nao-real";

  process.env.SUPABASE_STORAGE_BUCKET_CLINICO =
    "marcellaerp-clinico";
}

test(
  "development sem credenciais mantÃƒÂ©m fallback local",
  () => {
    process.env.APP_ENV =
      "development";

    delete process.env
      .SUPABASE_URL;

    delete process.env
      .SUPABASE_SECRET_KEY;

    delete process.env
      .SUPABASE_SERVICE_ROLE_KEY;

    assert.equal(
      storageClinicoDisponivel(),
      false,
    );
  },
);

test(
  "production sem credenciais falha fechado",
  () => {
    process.env.APP_ENV =
      "production";

    delete process.env
      .SUPABASE_URL;

    delete process.env
      .SUPABASE_SECRET_KEY;

    delete process.env
      .SUPABASE_SERVICE_ROLE_KEY;

    assert.throws(
      () =>
        storageClinicoDisponivel(),
      /Storage clinico nao foi configurado/i,
    );
  },
);

test(
  "monta referencia privada sem expor chave",
  () => {
    configurar();

    assert.equal(
      montarReferenciaStorage(
        "odontologia/pacientes/1/fotos/a.jpg",
      ),
      "storage://marcellaerp-clinico/odontologia/pacientes/1/fotos/a.jpg",
    );
  },
);

test(
  "garante bucket privado e cria quando ausente",
  async () => {
    configurar({
      appEnv:
        "production",
    });

    const chamadas = [];

    globalThis.fetch =
      async (
        url,
        options = {},
      ) => {
        chamadas.push({
          url:
            String(
              url,
            ),
          options,
        });

        if (
          chamadas.length ===
            1
        ) {
          return new Response(
            JSON.stringify({
              message:
                "Bucket not found",
            }),
            {
              status:
                400,

              headers: {
                "content-type":
                  "application/json",
              },
            },
          );
        }

        return new Response(
          JSON.stringify({
            name:
              "marcellaerp-clinico",
          }),
          {
            status:
              200,

            headers: {
              "content-type":
                "application/json",
            },
          },
        );
      };

    const resultado =
      await garantirBucketClinico({
        criarSeAusente:
          true,
      });

    assert.equal(
      resultado.criado,
      true,
    );

    assert.equal(
      chamadas[1]
        .options
        .method,
      "POST",
    );

    const body =
      JSON.parse(
        chamadas[1]
          .options
          .body,
      );

    assert.equal(
      body.public,
      false,
    );

    assert.equal(
      body.id,
      "marcellaerp-clinico",
    );
  },
);

test(
  "upload download e remocao usam API privada autenticada",
  async () => {
    configurar({
      appEnv:
        "production",
    });

    const chamadas = [];

    globalThis.fetch =
      async (
        url,
        options = {},
      ) => {
        chamadas.push({
          url:
            String(
              url,
            ),
          options,
        });

        if (
          options.method ===
            "GET"
        ) {
          return new Response(
            Buffer.from(
              "arquivo",
            ),
            {
              status:
                200,
            },
          );
        }

        return new Response(
          JSON.stringify({
            ok:
              true,
          }),
          {
            status:
              200,

            headers: {
              "content-type":
                "application/json",
            },
          },
        );
      };

    const referencia =
      await salvarBufferStorage({
        caminho:
          "odontologia/pacientes/1/fotos/foto teste.jpg",

        conteudo:
          Buffer.from(
            "arquivo",
          ),

        mimeType:
          "image/jpeg",
      });

    assert.match(
      chamadas[0].url,
      /foto%20teste\.jpg$/,
    );

    assert.equal(
      chamadas[0]
        .options
        .headers
        .Authorization,
      "Bearer chave-storage-teste-nao-real",
    );

    const conteudo =
      await baixarBufferStorage(
        referencia,
      );

    assert.equal(
      conteudo.toString(
        "utf8",
      ),
      "arquivo",
    );

    await removerObjetoStorage(
      referencia,
    );

    const deleteCall =
      chamadas.find(
        (chamada) =>
          chamada.options
            .method ===
          "DELETE",
      );

    assert.ok(
      deleteCall,
    );

    assert.deepEqual(
      JSON.parse(
        deleteCall
          .options
          .body,
      ),
      {
        prefixes: [
          "odontologia/pacientes/1/fotos/foto teste.jpg",
        ],
      },
    );
  },
);
