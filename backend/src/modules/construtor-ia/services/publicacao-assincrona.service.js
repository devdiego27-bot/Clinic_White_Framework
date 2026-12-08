import {
  randomUUID,
} from "node:crypto";

import {
  spawn,
} from "node:child_process";

import fs from "node:fs/promises";
import path from "node:path";

import {
  fileURLToPath,
} from "node:url";

import {
  obterConfiguracaoConstrutorIa,
} from "./status.service.js";

const diretorioAtual =
  path.dirname(
    fileURLToPath(
      import.meta.url,
    ),
  );

const raizProjeto =
  path.resolve(
    diretorioAtual,
    "../../../../..",
  );

const raizBackend =
  path.join(
    raizProjeto,
    "backend",
  );

const raizBackups =
  path.join(
    raizProjeto,
    ".ai-builder",
    "backups",
  );

const raizExecucoes =
  path.join(
    raizProjeto,
    ".ai-builder",
    "execucoes-publicacao",
  );

const caminhoWorker =
  path.join(
    raizBackend,
    "scripts",
    "executar-publicacao-worker.mjs",
  );

const estadosFinais =
  new Set([
    "PUBLICADO",
    "PUBLICADO_REINICIO_FALHOU",
    "FALHA",
    "FALHA_REINICIO_BACKEND",
    "INTERROMPIDA",
  ]);

export class ErroPublicacaoAssincrona extends Error {
  constructor(
    mensagem,
    {
      status = 400,
      codigo =
        "erro_publicacao_assincrona",
      detalhes = [],
    } = {},
  ) {
    super(
      mensagem,
    );

    this.name =
      "ErroPublicacaoAssincrona";

    this.status =
      status;

    this.codigo =
      codigo;

    this.detalhes =
      detalhes;
  }
}

function validarIdentificador(
  valor,
  nome,
) {
  const identificador =
    String(
      valor || "",
    ).trim();

  if (
    !/^[a-z0-9][a-z0-9-]{5,179}$/i.test(
      identificador,
    )
  ) {
    throw new ErroPublicacaoAssincrona(
      `O identificador de ${nome} é inválido.`,
      {
        codigo:
          `${nome}_id_invalido`,
      },
    );
  }

  return identificador;
}

function caminhoExecucao(
  execucaoId,
) {
  return path.join(
    raizExecucoes,
    `${execucaoId}.json`,
  );
}

async function caminhoExiste(
  caminho,
) {
  try {
    await fs.access(
      caminho,
    );

    return true;
  } catch {
    return false;
  }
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

async function carregarBackup(
  preparacaoId,
) {
  const arquivo =
    path.join(
      raizBackups,
      preparacaoId,
      "backup.json",
    );

  if (
    !await caminhoExiste(
      arquivo,
    )
  ) {
    throw new ErroPublicacaoAssincrona(
      "O backup da preparação não foi encontrado.",
      {
        status:
          404,

        codigo:
          "backup_nao_encontrado",
      },
    );
  }

  let backup;

  try {
    backup =
      await lerJson(
        arquivo,
      );
  } catch {
    throw new ErroPublicacaoAssincrona(
      "O backup da preparação está corrompido.",
      {
        status:
          500,

        codigo:
          "backup_invalido",
      },
    );
  }

  if (
    backup.desfeito ===
    true
  ) {
    throw new ErroPublicacaoAssincrona(
      "Esta preparação já foi desfeita.",
      {
        status:
          409,

        codigo:
          "preparacao_ja_desfeita",
      },
    );
  }

  if (
    backup.publicado ===
    true
  ) {
    throw new ErroPublicacaoAssincrona(
      "Esta preparação já foi publicada.",
      {
        status:
          409,

        codigo:
          "preparacao_ja_publicada",

        detalhes: [
          {
            publicacaoId:
              backup.publicacaoId ??
              null,

            migration:
              backup.migration ??
              null,
          },
        ],
      },
    );
  }

  return backup;
}

async function verificarExecucaoAtiva(
  preparacaoId,
) {
  await fs.mkdir(
    raizExecucoes,
    {
      recursive:
        true,
    },
  );

  const arquivos =
    await fs.readdir(
      raizExecucoes,
      {
        withFileTypes:
          true,
      },
    );

  for (
    const arquivo of
    arquivos
  ) {
    if (
      !arquivo.isFile() ||
      !arquivo.name.endsWith(
        ".json",
      )
    ) {
      continue;
    }

    const caminho =
      path.join(
        raizExecucoes,
        arquivo.name,
      );

    let execucao;

    try {
      execucao =
        await lerJson(
          caminho,
        );
    } catch {
      continue;
    }

    if (
      execucao.preparacaoId !==
      preparacaoId
    ) {
      continue;
    }

    if (
      estadosFinais.has(
        execucao.estado,
      )
    ) {
      continue;
    }

    if (
      processoExiste(
        Number(
          execucao.processoWorkerId,
        ),
      )
    ) {
      throw new ErroPublicacaoAssincrona(
        "Esta preparação já possui uma publicação em andamento.",
        {
          status:
            409,

          codigo:
            "publicacao_ja_em_andamento",

          detalhes: [
            {
              execucaoId:
                execucao.execucaoId,

              estado:
                execucao.estado,
            },
          ],
        },
      );
    }

    await escreverJson(
      caminho,
      {
        ...execucao,

        estado:
          "INTERROMPIDA",

        sucesso:
          false,

        finalizadoEm:
          new Date()
            .toISOString(),

        atualizadoEm:
          new Date()
            .toISOString(),

        erro: {
          codigo:
            "worker_interrompido",

          mensagem:
            "O processo anterior de publicação não está mais em execução.",
        },
      },
    );
  }
}

export async function iniciarPublicacaoAssincrona(
  preparacaoId,
  {
    confirmacao,
    usuario = null,
    processoServidorId =
      process.pid,
  } = {},
) {
  const configuracao =
    obterConfiguracaoConstrutorIa();

  if (
    !configuracao.ativo
  ) {
    throw new ErroPublicacaoAssincrona(
      "O Construtor IA está desativado.",
      {
        status:
          503,

        codigo:
          "construtor_desativado",
      },
    );
  }

  if (
    process.env
      .AI_BUILDER_EXECUTION_ENABLED !==
    "true"
  ) {
    throw new ErroPublicacaoAssincrona(
      "A execução de comandos do Construtor IA está desativada.",
      {
        status:
          503,

        codigo:
          "execucao_comandos_desativada",
      },
    );
  }

  const id =
    validarIdentificador(
      preparacaoId,
      "preparacao",
    );

  const confirmacaoEsperada =
    `CONCLUIR ${id}`;

  if (
    String(
      confirmacao || "",
    ).trim() !==
    confirmacaoEsperada
  ) {
    throw new ErroPublicacaoAssincrona(
      `Digite exatamente: ${confirmacaoEsperada}`,
      {
        codigo:
          "confirmacao_conclusao_invalida",
      },
    );
  }

  await carregarBackup(
    id,
  );

  await verificarExecucaoAtiva(
    id,
  );

  if (
    !await caminhoExiste(
      caminhoWorker,
    )
  ) {
    throw new ErroPublicacaoAssincrona(
      "O worker de publicação não foi encontrado.",
      {
        status:
          500,

        codigo:
          "worker_nao_encontrado",
      },
    );
  }

  const execucaoId =
    `publicacao-${Date.now()}-${randomUUID().slice(
      0,
      8,
    )}`;

  const iniciadoEm =
    new Date()
      .toISOString();

  const usuarioSeguro =
    usuario
      ? {
          id:
            usuario.id,

          nome:
            usuario.nome,

          perfil:
            usuario.perfil,
        }
      : null;

  const execucao = {
    versao:
      "1.0",

    execucaoId,

    preparacaoId:
      id,

    estado:
      "AGUARDANDO_ENCERRAMENTO_BACKEND",

    sucesso:
      null,

    iniciadoEm,

    atualizadoEm:
      iniciadoEm,

    finalizadoEm:
      null,

    processoServidorId:
      Number(
        processoServidorId,
      ),

    processoWorkerId:
      null,

    usuario:
      usuarioSeguro,

    publicacao:
      null,

    reinicioBackend:
      null,

    erro:
      null,
  };

  const arquivoExecucao =
    caminhoExecucao(
      execucaoId,
    );

  await escreverJson(
    arquivoExecucao,
    execucao,
  );

  const usuarioCodificado =
    Buffer.from(
      JSON.stringify(
        usuarioSeguro,
      ),
      "utf8",
    ).toString(
      "base64url",
    );

  const worker =
    spawn(
      process.execPath,
      [
        caminhoWorker,
        "--execucao-id",
        execucaoId,
        "--preparacao-id",
        id,
        "--processo-servidor-id",
        String(
          processoServidorId,
        ),
        "--usuario",
        usuarioCodificado,
      ],
      {
        cwd:
          raizBackend,

        env: {
          ...process.env,

          AI_BUILDER_WORKER:
            "true",
        },

        detached:
          true,

        windowsHide:
          true,

        stdio:
          "ignore",
      },
    );

  worker.unref();

  const execucaoAtualizada = {
    ...execucao,

    processoWorkerId:
      worker.pid,

    atualizadoEm:
      new Date()
        .toISOString(),
  };

  await escreverJson(
    arquivoExecucao,
    execucaoAtualizada,
  );

  return {
    sucesso:
      true,

    execucao:
      execucaoAtualizada,

    mensagem:
      "A publicação automática foi iniciada. O backend será reiniciado durante o processo.",
  };
}

export async function consultarExecucaoPublicacao(
  execucaoId,
) {
  const id =
    validarIdentificador(
      execucaoId,
      "execucao",
    );

  const arquivo =
    caminhoExecucao(
      id,
    );

  if (
    !await caminhoExiste(
      arquivo,
    )
  ) {
    throw new ErroPublicacaoAssincrona(
      "A execução de publicação não foi encontrada.",
      {
        status:
          404,

        codigo:
          "execucao_nao_encontrada",
      },
    );
  }

  let execucao;

  try {
    execucao =
      await lerJson(
        arquivo,
      );
  } catch {
    throw new ErroPublicacaoAssincrona(
      "O registro da execução está corrompido.",
      {
        status:
          500,

        codigo:
          "execucao_invalida",
      },
    );
  }

  return {
    sucesso:
      true,

    execucao,
  };
}
