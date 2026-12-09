import "dotenv/config";

import {
  desconectarPrisma,
} from "./lib/prisma.js";
import { desconectarRegistro } from "./lib/registro.js";
import { obterAmbiente, validarConfiguracaoProducao } from "./config/ambiente.js";

const ambiente = obterAmbiente(process.env);
if (ambiente === "production") validarConfiguracaoProducao(process.env);
const { default: app } = await import("./app.js");

const PORT =
  Number(
    process.env.PORT,
  ) || 3333;

const HOST =
  String(
    process.env.HOST ||
      "0.0.0.0",
  ).trim();

let encerrando =
  false;

const server =
  app.listen(
    PORT,
    HOST,
    () => {
      console.log("");
      console.log(
        "======================================",
      );
      console.log(
        " Framework multi-clinica iniciado com sucesso",
      );
      console.log(
        ` Ambiente: ${ambiente}`,
      );
      console.log(
        ` Porta: ${PORT}`,
      );
      console.log(
        "======================================",
      );
      console.log("");
    },
  );

server.on(
  "error",
  async (
    error,
  ) => {
    console.error(
      "Erro ao iniciar o servidor:",
      error,
    );

    if (
      error.code ===
      "EADDRINUSE"
    ) {
      console.error(
        `A porta ${PORT} já está sendo utilizada.`,
      );
    }

    await desconectarPrisma();

    await desconectarRegistro();

    process.exit(
      1,
    );
  },
);

function encerrarServidor(
  sinal,
  detalhes = null,
) {
  if (
    encerrando
  ) {
    return;
  }

  encerrando =
    true;

  console.log(
    `\nSinal ${sinal} recebido. Encerrando servidor...`,
  );

  if (
    detalhes
  ) {
    console.log(
      "Detalhes:",
      detalhes,
    );
  }

  const forcarEncerramento =
    setTimeout(
      async () => {
        console.error(
          "O encerramento normal excedeu o tempo máximo.",
        );

        server
          .closeAllConnections
          ?.();

        await desconectarPrisma();

    await desconectarRegistro();

        process.exit(
          1,
        );
      },
      15_000,
    );

  forcarEncerramento
    .unref();

  server.close(
    async () => {
      clearTimeout(
        forcarEncerramento,
      );

      await desconectarPrisma();

    await desconectarRegistro();

      console.log(
        "Servidor e Prisma encerrados corretamente.",
      );

      process.exit(
        0,
      );
    },
  );

  setTimeout(
    () => {
      server
        .closeIdleConnections
        ?.();
    },
    2_000,
  ).unref();

  setTimeout(
    () => {
      server
        .closeAllConnections
        ?.();
    },
    8_000,
  ).unref();
}

process.on(
  "SIGINT",
  () =>
    encerrarServidor(
      "SIGINT",
    ),
);

process.on(
  "SIGTERM",
  () =>
    encerrarServidor(
      "SIGTERM",
    ),
);

process.on(
  "construtor-ia:encerrar-para-publicacao",
  (
    detalhes,
  ) =>
    encerrarServidor(
      "PUBLICACAO_AUTOMATICA",
      detalhes,
    ),
);
