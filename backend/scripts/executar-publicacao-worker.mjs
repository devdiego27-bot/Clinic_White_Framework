import "dotenv/config";

import {
  spawn,
} from "node:child_process";

import fs from "node:fs/promises";
import fsSync from "node:fs";
import path from "node:path";

import {
  fileURLToPath,
} from "node:url";

const arquivoAtual =
  fileURLToPath(
    import.meta.url,
  );

const diretorioScript =
  path.dirname(
    arquivoAtual,
  );

const raizBackend =
  path.resolve(
    diretorioScript,
    "..",
  );

const raizProjeto =
  path.resolve(
    raizBackend,
    "..",
  );

const raizExecucoes =
  path.join(
    raizProjeto,
    ".ai-builder",
    "execucoes-publicacao",
  );

const raizLogs =
  path.join(
    raizProjeto,
    ".ai-builder",
    "logs",
  );

process.chdir(
  raizBackend,
);

function obterArgumentos() {
  const argumentos = {};

  for (
    let indice = 2;
    indice < process.argv.length;
    indice += 2
  ) {
    const chave =
      process.argv[
        indice
      ];

    const valor =
      process.argv[
        indice + 1
      ];

    if (
      !chave?.startsWith(
        "--",
      )
    ) {
      continue;
    }

    argumentos[
      chave.slice(
        2,
      )
    ] =
      valor;
  }

  return argumentos;
}

function aguardar(
  milissegundos,
) {
  return new Promise(
    (
      resolver,
    ) => {
      setTimeout(
        resolver,
        milissegundos,
      );
    },
  );
}

function processoExiste(
  processoId,
) {
  if (
    !Number.isInteger(
      processoId,
    ) ||
    processoId <= 0
  ) {
    return false;
  }

  try {
    process.kill(
      processoId,
      0,
    );

    return true;
  } catch {
    return false;
  }
}

async function escreverJson(
  caminho,
  dados,
) {
  await fs.mkdir(
    path.dirname(
      caminho,
    ),
    {
      recursive:
        true,
    },
  );

  await fs.writeFile(
    caminho,
    `${JSON.stringify(
      dados,
      null,
      2,
    )}\n`,
    "utf8",
  );
}

async function lerJson(
  caminho,
) {
  const conteudo =
    await fs.readFile(
      caminho,
      "utf8",
    );

  return JSON.parse(
    conteudo,
  );
}

function serializarErro(
  error,
) {
  return {
    nome:
      error?.name ||
      "Error",

    codigo:
      error?.codigo ||
      "erro_publicacao_worker",

    mensagem:
      error?.message ||
      "A publicação automática falhou.",

    detalhes:
      Array.isArray(
        error?.detalhes,
      )
        ? error.detalhes
        : [],
  };
}

async function aguardarEncerramentoServidor(
  processoServidorId,
) {
  const limite =
    Date.now() +
    45_000;

  while (
    Date.now() <
    limite
  ) {
    if (
      !processoExiste(
        processoServidorId,
      )
    ) {
      await aguardar(
        1_000,
      );

      return;
    }

    await aguardar(
      500,
    );
  }

  throw new Error(
    "O backend não foi encerrado dentro do tempo esperado.",
  );
}

async function verificarHealth(
  porta,
) {
  const limite =
    Date.now() +
    45_000;

  while (
    Date.now() <
    limite
  ) {
    try {
      const resposta =
        await fetch(
          `http://127.0.0.1:${porta}/api/health`,
          {
            signal:
              AbortSignal.timeout(
                2_000,
              ),
          },
        );

      if (
        resposta.ok
      ) {
        return true;
      }
    } catch {
      // O backend ainda está iniciando.
    }

    await aguardar(
      1_000,
    );
  }

  return false;
}

async function iniciarBackend(
  execucaoId,
) {
  await fs.mkdir(
    raizLogs,
    {
      recursive:
        true,
    },
  );

  const caminhoLog =
    path.join(
      raizLogs,
      `backend-reinicio-${execucaoId}.log`,
    );

  const descritorLog =
    fsSync.openSync(
      caminhoLog,
      "a",
    );

  const processo =
    spawn(
      process.execPath,
      [
        "src/server.js",
      ],
      {
        cwd:
          raizBackend,

        env: {
          ...process.env,

          AI_BUILDER_RESTARTED:
            "true",

          AI_BUILDER_EXECUTION_ID:
            execucaoId,
        },

        detached:
          true,

        windowsHide:
          true,

        stdio: [
          "ignore",
          descritorLog,
          descritorLog,
        ],
      },
    );

  processo.unref();

  fsSync.closeSync(
    descritorLog,
  );

  const porta =
    Number(
      process.env.PORT,
    ) || 3333;

  const online =
    await verificarHealth(
      porta,
    );

  return {
    processoId:
      processo.pid,

    online,

    porta,

    log:
      path
        .relative(
          raizProjeto,
          caminhoLog,
        )
        .replaceAll(
          path.sep,
          "/",
        ),
  };
}

const argumentos =
  obterArgumentos();

const execucaoId =
  String(
    argumentos[
      "execucao-id"
    ] || "",
  ).trim();

const preparacaoId =
  String(
    argumentos[
      "preparacao-id"
    ] || "",
  ).trim();

const processoServidorId =
  Number(
    argumentos[
      "processo-servidor-id"
    ],
  );

let usuario =
  null;

try {
  if (
    argumentos.usuario
  ) {
    usuario =
      JSON.parse(
        Buffer.from(
          argumentos.usuario,
          "base64url",
        ).toString(
          "utf8",
        ),
      );
  }
} catch {
  usuario =
    null;
}

if (
  !/^[a-z0-9][a-z0-9-]{5,179}$/i.test(
    execucaoId,
  ) ||
  !/^[a-z0-9][a-z0-9-]{5,149}$/i.test(
    preparacaoId,
  )
) {
  process.exit(
    1,
  );
}

const arquivoExecucao =
  path.join(
    raizExecucoes,
    `${execucaoId}.json`,
  );

async function atualizarExecucao(
  alteracoes,
) {
  let atual = {};

  try {
    atual =
      await lerJson(
        arquivoExecucao,
      );
  } catch {
    atual = {
      versao:
        "1.0",

      execucaoId,

      preparacaoId,
    };
  }

  const atualizado = {
    ...atual,
    ...alteracoes,

    atualizadoEm:
      new Date()
        .toISOString(),
  };

  await escreverJson(
    arquivoExecucao,
    atualizado,
  );

  return atualizado;
}

let resultadoPublicacao =
  null;

let erroPublicacao =
  null;

try {
  await atualizarExecucao({
    estado:
      "AGUARDANDO_ENCERRAMENTO_BACKEND",

    processoWorkerId:
      process.pid,
  });

  await aguardar(
    1_500,
  );

  await aguardarEncerramentoServidor(
    processoServidorId,
  );

  await atualizarExecucao({
    estado:
      "EXECUTANDO_PUBLICACAO",

    backendEncerradoEm:
      new Date()
        .toISOString(),
  });

  const {
    concluirPublicacaoPreparada,
  } =
    await import(
      "../src/modules/construtor-ia/services/conclusao-publicacao.service.js"
    );

  resultadoPublicacao =
    await concluirPublicacaoPreparada(
      preparacaoId,
      {
        confirmacao:
          `CONCLUIR ${preparacaoId}`,

        usuario,
      },
    );

  await atualizarExecucao({
    estado:
      "REINICIANDO_BACKEND",

    publicacao:
      resultadoPublicacao
        .publicacao,
  });
} catch (
  error
) {
  erroPublicacao =
    serializarErro(
      error,
    );

  await atualizarExecucao({
    estado:
      "REINICIANDO_BACKEND_APOS_FALHA",

    erro:
      erroPublicacao,
  });
}

let reinicioBackend =
  null;

let erroReinicio =
  null;

try {
  if (
    processoExiste(
      processoServidorId,
    )
  ) {
    throw new Error(
      "O processo anterior do backend ainda está em execução.",
    );
  }

  reinicioBackend =
    await iniciarBackend(
      execucaoId,
    );

  if (
    !reinicioBackend.online
  ) {
    throw new Error(
      "O backend foi iniciado, mas não respondeu ao health check.",
    );
  }
} catch (
  error
) {
  erroReinicio =
    serializarErro(
      error,
    );
}

const finalizadoEm =
  new Date()
    .toISOString();

if (
  resultadoPublicacao &&
  !erroReinicio
) {
  await atualizarExecucao({
    estado:
      "PUBLICADO",

    sucesso:
      true,

    finalizadoEm,

    publicacao:
      resultadoPublicacao
        .publicacao,

    reinicioBackend,

    erro:
      null,
  });

  process.exit(
    0,
  );
}

if (
  resultadoPublicacao &&
  erroReinicio
) {
  await atualizarExecucao({
    estado:
      "PUBLICADO_REINICIO_FALHOU",

    sucesso:
      false,

    finalizadoEm,

    publicacao:
      resultadoPublicacao
        .publicacao,

    reinicioBackend,

    erro:
      erroReinicio,
  });

  process.exit(
    1,
  );
}

await atualizarExecucao({
  estado:
    erroReinicio
      ? "FALHA_REINICIO_BACKEND"
      : "FALHA",

  sucesso:
    false,

  finalizadoEm,

  publicacao:
    null,

  reinicioBackend,

  erro:
    erroPublicacao ??
    erroReinicio ?? {
      codigo:
        "erro_desconhecido",

      mensagem:
        "A publicação automática não foi concluída.",

      detalhes:
        [],
    },

  erroReinicio,
});

process.exit(
  1,
);