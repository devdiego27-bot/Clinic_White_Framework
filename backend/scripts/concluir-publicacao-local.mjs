import "dotenv/config";

import fs from "node:fs/promises";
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

process.chdir(
  raizBackend,
);

const preparacaoId =
  String(
    process.env.PREPARACAO_ID ||
    "",
  ).trim();

if (
  !preparacaoId
) {
  console.error(
    JSON.stringify(
      {
        sucesso:
          false,

        erro: {
          codigo:
            "preparacao_nao_informada",

          mensagem:
            "A variável PREPARACAO_ID não foi informada.",
        },
      },
      null,
      2,
    ),
  );

  process.exit(
    1,
  );
}

function identificadorValido(
  valor,
) {
  return /^[a-z0-9][a-z0-9-]{5,149}$/i.test(
    valor,
  );
}

async function lerJson(
  arquivo,
) {
  const conteudo =
    await fs.readFile(
      arquivo,
      "utf8",
    );

  return JSON.parse(
    conteudo,
  );
}

async function verificarPreparacao() {
  if (
    !identificadorValido(
      preparacaoId,
    )
  ) {
    throw new Error(
      "O identificador da preparação é inválido.",
    );
  }

  const arquivoBackup =
    path.join(
      raizProjeto,
      ".ai-builder",
      "backups",
      preparacaoId,
      "backup.json",
    );

  let backup;

  try {
    backup =
      await lerJson(
        arquivoBackup,
      );
  } catch (error) {
    if (
      error?.code ===
      "ENOENT"
    ) {
      throw new Error(
        "O backup da preparação não foi encontrado.",
      );
    }

    throw error;
  }

  if (
    backup.desfeito ===
    true
  ) {
    console.log(
      JSON.stringify(
        {
          sucesso:
            false,

          erro: {
            codigo:
              "preparacao_ja_desfeita",

            mensagem:
              "Esta preparação já foi desfeita.",

            preparacaoId,
          },
        },
        null,
        2,
      ),
    );

    process.exit(
      1,
    );
  }

  if (
    backup.publicado ===
    true
  ) {
    console.log(
      JSON.stringify(
        {
          sucesso:
            true,

          jaPublicado:
            true,

          mensagem:
            "Esta preparação já está publicada. Nenhum arquivo do Prisma foi alterado.",

          preparacaoId,

          publicacaoId:
            backup.publicacaoId ??
            null,

          migration:
            backup.migration ??
            null,
        },
        null,
        2,
      ),
    );

    process.exit(
      0,
    );
  }

  return backup;
}

async function removerSomenteTemporariosPrisma() {
  const diretorioCliente =
    path.join(
      raizBackend,
      "node_modules",
      ".prisma",
      "client",
    );

  let arquivos;

  try {
    arquivos =
      await fs.readdir(
        diretorioCliente,
      );
  } catch (error) {
    if (
      error?.code ===
      "ENOENT"
    ) {
      return;
    }

    throw error;
  }

  for (
    const arquivo of
    arquivos
  ) {
    if (
      !arquivo.startsWith(
        "query_engine-windows.dll.node.tmp",
      )
    ) {
      continue;
    }

    await fs.rm(
      path.join(
        diretorioCliente,
        arquivo,
      ),
      {
        force:
          true,
      },
    );
  }
}

try {
  console.log(
    `Preparação: ${preparacaoId}`,
  );

  await verificarPreparacao();

  /*
   * Remove apenas arquivos temporários deixados por
   * tentativas incompletas. O mecanismo principal do
   * Prisma nunca é apagado por este script.
   */
  await removerSomenteTemporariosPrisma();

  const {
    concluirPublicacaoPreparada,
  } =
    await import(
      "../src/modules/construtor-ia/services/conclusao-publicacao.service.js"
    );

  const resultado =
    await concluirPublicacaoPreparada(
      preparacaoId,
      {
        confirmacao:
          `CONCLUIR ${preparacaoId}`,

        usuario: {
          id:
            "script-local",

          nome:
            "Administrador local",

          perfil:
            "ADMIN",
        },
      },
    );

  console.log(
    JSON.stringify(
      resultado,
      null,
      2,
    ),
  );
} catch (error) {
  console.error(
    JSON.stringify(
      {
        sucesso:
          false,

        erro: {
          nome:
            error?.name ||
            "Error",

          codigo:
            error?.codigo ||
            "erro_desconhecido",

          mensagem:
            error?.message ||
            "Erro desconhecido.",

          detalhes:
            error?.detalhes ||
            [],
        },
      },
      null,
      2,
    ),
  );

  process.exitCode =
    1;
}