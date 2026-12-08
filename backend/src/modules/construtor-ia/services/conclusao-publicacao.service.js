import { randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  obterConfiguracaoConstrutorIa,
} from "./status.service.js";

import {
  desfazerPreparacaoPublicacao,
} from "./publicacao-preparada.service.js";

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

const raizFrontend =
  path.join(
    raizProjeto,
    "frontend",
  );

const raizAiBuilder =
  path.join(
    raizProjeto,
    ".ai-builder",
  );

const raizPreviews =
  path.join(
    raizAiBuilder,
    "previews",
  );

const raizBackups =
  path.join(
    raizAiBuilder,
    "backups",
  );

const raizPublicacoes =
  path.join(
    raizAiBuilder,
    "publicacoes",
  );

const raizLogs =
  path.join(
    raizAiBuilder,
    "logs",
  );

const raizLocks =
  path.join(
    raizAiBuilder,
    "locks",
  );

const caminhoMigrations =
  path.join(
    raizBackend,
    "prisma",
    "migrations",
  );

const caminhoPrismaCli =
  path.join(
    raizBackend,
    "node_modules",
    "prisma",
    "build",
    "index.js",
  );

const limiteSaidaComando =
  1_000_000;

let conclusaoEmAndamento =
  false;

export class ErroConclusaoPublicacao extends Error {
  constructor(
    mensagem,
    {
      status = 400,
      codigo = "erro_conclusao_publicacao",
      detalhes = [],
    } = {},
  ) {
    super(
      mensagem,
    );

    this.name =
      "ErroConclusaoPublicacao";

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
    !/^[a-z0-9][a-z0-9-]{5,149}$/i.test(
      identificador,
    )
  ) {
    throw new ErroConclusaoPublicacao(
      `O identificador de ${nome} é inválido.`,
      {
        codigo:
          `${nome}_id_invalido`,
      },
    );
  }

  return identificador;
}

function garantirCaminhoInterno(
  pastaBase,
  caminhoRelativo,
) {
  const base =
    path.resolve(
      pastaBase,
    );

  const destino =
    path.resolve(
      base,
      caminhoRelativo,
    );

  if (
    destino !== base &&
    !destino.startsWith(
      `${base}${path.sep}`,
    )
  ) {
    throw new ErroConclusaoPublicacao(
      "Foi bloqueado um caminho externo ao projeto.",
      {
        status:
          403,

        codigo:
          "caminho_externo_bloqueado",
      },
    );
  }

  return destino;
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
  {
    codigoNaoEncontrado,
    mensagemNaoEncontrado,
    codigoInvalido,
    mensagemInvalido,
  },
) {
  let conteudo;

  try {
    conteudo =
      await fs.readFile(
        caminho,
        "utf8",
      );
  } catch (error) {
    if (
      error.code ===
      "ENOENT"
    ) {
      throw new ErroConclusaoPublicacao(
        mensagemNaoEncontrado,
        {
          status:
            404,

          codigo:
            codigoNaoEncontrado,
        },
      );
    }

    throw error;
  }

  try {
    return JSON.parse(
      conteudo,
    );
  } catch {
    throw new ErroConclusaoPublicacao(
      mensagemInvalido,
      {
        status:
          500,

        codigo:
          codigoInvalido,
      },
    );
  }
}

async function escreverJsonAtomico(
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

  const temporario =
    `${caminho}.${process.pid}.${Date.now()}.tmp`;

  await fs.writeFile(
    temporario,
    `${JSON.stringify(
      dados,
      null,
      2,
    )}\n`,
    "utf8",
  );

  await fs.rename(
    temporario,
    caminho,
  );
}

function limitarSaida(
  atual,
  novoTrecho,
) {
  if (
    atual.length >=
    limiteSaidaComando
  ) {
    return atual;
  }

  const restante =
    limiteSaidaComando -
    atual.length;

  return (
    atual +
    String(
      novoTrecho,
    ).slice(
      0,
      restante,
    )
  );
}

async function executarComando({
  etapa,
  comando,
  argumentos,
  diretorio,
  timeoutMs,
}) {
  const iniciadoEm =
    new Date()
      .toISOString();

  const inicio =
    Date.now();

  return new Promise(
    (
      resolve,
      reject,
    ) => {
      let stdout =
        "";

      let stderr =
        "";

      let encerradoPorTimeout =
        false;

      let finalizado =
        false;

      const processo =
        spawn(
          comando,
          argumentos,
          {
            cwd:
              diretorio,

            env: {
              ...process.env,

              NO_COLOR:
                "1",

              FORCE_COLOR:
                "0",
            },

            shell:
              false,

            windowsHide:
              true,
          },
        );

      const temporizador =
        setTimeout(
          () => {
            encerradoPorTimeout =
              true;

            processo.kill();
          },
          timeoutMs,
        );

      processo.stdout?.on(
        "data",
        (
          trecho,
        ) => {
          stdout =
            limitarSaida(
              stdout,
              trecho,
            );
        },
      );

      processo.stderr?.on(
        "data",
        (
          trecho,
        ) => {
          stderr =
            limitarSaida(
              stderr,
              trecho,
            );
        },
      );

      processo.on(
        "error",
        (
          error,
        ) => {
          if (
            finalizado
          ) {
            return;
          }

          finalizado =
            true;

          clearTimeout(
            temporizador,
          );

          reject(
            new ErroConclusaoPublicacao(
              `Não foi possível iniciar a etapa ${etapa}.`,
              {
                status:
                  500,

                codigo:
                  "falha_iniciar_comando",

                detalhes: [
                  {
                    etapa,

                    mensagem:
                      error.message,
                  },
                ],
              },
            ),
          );
        },
      );

      processo.on(
        "close",
        (
          codigoSaida,
          sinal,
        ) => {
          if (
            finalizado
          ) {
            return;
          }

          finalizado =
            true;

          clearTimeout(
            temporizador,
          );

          const resultado = {
            etapa,

            iniciadoEm,

            finalizadoEm:
              new Date()
                .toISOString(),

            duracaoMs:
              Date.now() -
              inicio,

            comando,

            argumentos,

            diretorio,

            codigoSaida,

            sinal:
              sinal ||
              null,

            timeout:
              encerradoPorTimeout,

            stdout,

            stderr,

            saidaTruncada:
              stdout.length >=
                limiteSaidaComando ||
              stderr.length >=
                limiteSaidaComando,
          };

          if (
            encerradoPorTimeout
          ) {
            reject(
              new ErroConclusaoPublicacao(
                `A etapa ${etapa} excedeu o tempo máximo permitido.`,
                {
                  status:
                    504,

                  codigo:
                    "timeout_comando",

                  detalhes: [
                    resultado,
                  ],
                },
              ),
            );

            return;
          }

          if (
            codigoSaida !==
            0
          ) {
            reject(
              new ErroConclusaoPublicacao(
                `A etapa ${etapa} falhou.`,
                {
                  status:
                    422,

                  codigo:
                    "comando_falhou",

                  detalhes: [
                    resultado,
                  ],
                },
              ),
            );

            return;
          }

          resolve(
            resultado,
          );
        },
      );
    },
  );
}

async function executarPrisma(
  etapa,
  argumentos,
  timeoutMs = 180_000,
) {
  if (
    !await caminhoExiste(
      caminhoPrismaCli,
    )
  ) {
    throw new ErroConclusaoPublicacao(
      "O Prisma CLI local não foi encontrado. Execute npm install no backend.",
      {
        status:
          500,

        codigo:
          "prisma_cli_nao_encontrado",
      },
    );
  }

  return executarComando({
    etapa,

    comando:
      process.execPath,

    argumentos: [
      caminhoPrismaCli,
      ...argumentos,
    ],

    diretorio:
      raizBackend,

    timeoutMs,
  });
}

function montarComandoBuildFrontend() {
  if (
    process.platform ===
    "win32"
  ) {
    return {
      comando:
        process.env.ComSpec ||
        "cmd.exe",

      argumentos: [
        "/d",
        "/s",
        "/c",
        "npm",
        "run",
        "build",
      ],
    };
  }

  return {
    comando:
      "npm",

    argumentos: [
      "run",
      "build",
    ],
  };
}

async function executarBuildFrontend() {
  const {
    comando,
    argumentos,
  } =
    montarComandoBuildFrontend();

  return executarComando({
    etapa:
      "COMPILAR_FRONTEND",

    comando,

    argumentos,

    diretorio:
      raizFrontend,

    timeoutMs:
      300_000,
  });
}

async function testarImportacaoBackend(
  etapa,
) {
  return executarComando({
    etapa,

    comando:
      process.execPath,

    argumentos: [
      "--input-type=module",
      "--eval",
      "await import('./src/app.js'); console.log('BACKEND_IMPORT_OK');",
    ],

    diretorio:
      raizBackend,

    timeoutMs:
      120_000,
  });
}

async function listarMigrations() {
  try {
    const entradas =
      await fs.readdir(
        caminhoMigrations,
        {
          withFileTypes:
            true,
        },
      );

    return entradas
      .filter(
        (
          entrada,
        ) =>
          entrada.isDirectory(),
      )
      .map(
        (
          entrada,
        ) =>
          entrada.name,
      )
      .sort();
  } catch (error) {
    if (
      error.code ===
      "ENOENT"
    ) {
      return [];
    }

    throw error;
  }
}

function criarNomeMigration(
  rota,
) {
  const nome =
    `adiciona_${String(
      rota,
    )
      .trim()
      .replaceAll(
        "-",
        "_",
      )}`;

  if (
    !/^[a-z][a-z0-9_]{1,79}$/.test(
      nome,
    )
  ) {
    throw new ErroConclusaoPublicacao(
      "Não foi possível criar um nome seguro para a migration.",
      {
        codigo:
          "nome_migration_invalido",
      },
    );
  }

  return nome;
}

async function adquirirLock(
  execucaoId,
) {
  await fs.mkdir(
    raizLocks,
    {
      recursive:
        true,
    },
  );

  const caminhoLock =
    path.join(
      raizLocks,
      "conclusao-publicacao.lock",
    );

  let manipulador;

  try {
    manipulador =
      await fs.open(
        caminhoLock,
        "wx",
      );
  } catch (error) {
    if (
      error.code ===
      "EEXIST"
    ) {
      throw new ErroConclusaoPublicacao(
        "Já existe uma conclusão de publicação em andamento.",
        {
          status:
            409,

          codigo:
            "conclusao_em_andamento",
        },
      );
    }

    throw error;
  }

  await manipulador.writeFile(
    `${JSON.stringify(
      {
        execucaoId,

        processoId:
          process.pid,

        criadoEm:
          new Date()
            .toISOString(),
      },
      null,
      2,
    )}\n`,
    "utf8",
  );

  return async () => {
    try {
      await manipulador.close();
    } finally {
      await fs.rm(
        caminhoLock,
        {
          force:
            true,
        },
      );
    }
  };
}

async function carregarPreparacao(
  preparacaoId,
) {
  const id =
    validarIdentificador(
      preparacaoId,
      "preparacao",
    );

  const pastaBackup =
    garantirCaminhoInterno(
      raizBackups,
      id,
    );

  const caminhoBackup =
    garantirCaminhoInterno(
      pastaBackup,
      "backup.json",
    );

  const backup =
    await lerJson(
      caminhoBackup,
      {
        codigoNaoEncontrado:
          "backup_nao_encontrado",

        mensagemNaoEncontrado:
          "O backup da preparação não foi encontrado.",

        codigoInvalido:
          "backup_invalido",

        mensagemInvalido:
          "O manifesto de backup está corrompido.",
      },
    );

  if (
    backup.desfeito ===
    true
  ) {
    throw new ErroConclusaoPublicacao(
      "Esta preparação já foi desfeita.",
      {
        status:
          409,

        codigo:
          "preparacao_ja_desfeita",
      },
    );
  }

  const previewId =
    validarIdentificador(
      backup.previewId,
      "preview",
    );

  const pastaPreview =
    garantirCaminhoInterno(
      raizPreviews,
      previewId,
    );

  const caminhoManifesto =
    garantirCaminhoInterno(
      pastaPreview,
      "manifest.json",
    );

  const caminhoEspecificacao =
    garantirCaminhoInterno(
      pastaPreview,
      "especificacao.json",
    );

  const manifesto =
    await lerJson(
      caminhoManifesto,
      {
        codigoNaoEncontrado:
          "preview_nao_encontrado",

        mensagemNaoEncontrado:
          "O manifesto do preview não foi encontrado.",

        codigoInvalido:
          "manifesto_preview_invalido",

        mensagemInvalido:
          "O manifesto do preview está corrompido.",
      },
    );

  const especificacao =
    await lerJson(
      caminhoEspecificacao,
      {
        codigoNaoEncontrado:
          "especificacao_nao_encontrada",

        mensagemNaoEncontrado:
          "A especificação do preview não foi encontrada.",

        codigoInvalido:
          "especificacao_invalida",

        mensagemInvalido:
          "A especificação do preview está corrompida.",
      },
    );

  if (
    manifesto.preparado !==
      true ||
    manifesto.preparacaoId !==
      id
  ) {
    throw new ErroConclusaoPublicacao(
      "O preview não corresponde à preparação informada.",
      {
        status:
          409,

        codigo:
          "preview_preparacao_incompativel",
      },
    );
  }

  if (
    manifesto.publicado ===
      true ||
    backup.publicado ===
      true
  ) {
    throw new ErroConclusaoPublicacao(
      "Esta preparação já foi publicada.",
      {
        status:
          409,

        codigo:
          "preparacao_ja_publicada",
      },
    );
  }

  const modulo = {
    nome:
      String(
        especificacao.nome ||
        "",
      ).trim(),

    titulo:
      String(
        especificacao.titulo ||
        especificacao.nome ||
        "",
      ).trim(),

    rota:
      String(
        especificacao.rota ||
        "",
      ).trim(),

    modelo:
      String(
        especificacao.modelo
          ?.nome ||
        "",
      ).trim(),

    tabela:
      String(
        especificacao.modelo
          ?.tabela ||
        "",
      ).trim(),
  };

  if (
    !/^[A-Z][A-Za-z0-9]*$/.test(
      modulo.nome,
    ) ||
    !/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(
      modulo.rota,
    ) ||
    !/^[A-Z][A-Za-z0-9]*$/.test(
      modulo.modelo,
    ) ||
    !/^[a-z][a-z0-9_]*$/.test(
      modulo.tabela,
    )
  ) {
    throw new ErroConclusaoPublicacao(
      "A especificação possui identificadores inválidos.",
      {
        status:
          422,

        codigo:
          "identificadores_especificacao_invalidos",
      },
    );
  }

  return {
    id,

    previewId,

    caminhoBackup,

    backup,

    caminhoManifesto,

    manifesto,

    especificacao,

    modulo,
  };
}

async function registrarFalha(
  preparacao,
  {
    execucaoId,
    etapaAtual,
    erro,
    bancoPodeTerSidoAlterado,
    caminhoLogRelativo,
  },
) {
  const manifestoAtualizado = {
    ...preparacao.manifesto,

    estadoPublicacao:
      "FALHA_CONCLUSAO",

    ultimaFalhaConclusao: {
      execucaoId,

      ocorridaEm:
        new Date()
          .toISOString(),

      etapa:
        etapaAtual,

      codigo:
        erro.codigo ||
        "erro_desconhecido",

      mensagem:
        erro.message,

      bancoPodeTerSidoAlterado,

      log:
        caminhoLogRelativo,
    },
  };

  try {
    await escreverJsonAtomico(
      preparacao.caminhoManifesto,
      manifestoAtualizado,
    );
  } catch {
    // A falha original continua sendo a principal.
  }
}

async function registrarMigrationAplicada(
  preparacao,
  migration,
) {
  const manifestoAtualizado = {
    ...preparacao.manifesto,
    bancoMigrado: true,
    migration,
  };

  const backupAtualizado = {
    ...preparacao.backup,
    bancoMigrado: true,
    migration,
    rollbackBancoAutomatico: false,
  };

  await escreverJsonAtomico(
    preparacao.caminhoManifesto,
    manifestoAtualizado,
  );

  await escreverJsonAtomico(
    preparacao.caminhoBackup,
    backupAtualizado,
  );

  preparacao.manifesto =
    manifestoAtualizado;

  preparacao.backup =
    backupAtualizado;
}

function falhaEpermEngineWindows(
  error,
) {
  const detalhes =
    Array.isArray(
      error?.detalhes,
    )
      ? error.detalhes
      : [];

  return process.platform ===
    "win32" &&
    detalhes.some(
      (
        detalhe,
      ) =>
        /EPERM[\s\S]*query_engine-windows\.dll\.node/i.test(
          `${detalhe?.stderr || ""}\n${detalhe?.stdout || ""}`,
        ),
    );
}

function aguardar(
  milissegundos,
) {
  return new Promise(
    (
      resolve,
    ) =>
      setTimeout(
        resolve,
        milissegundos,
      ),
  );
}

async function gerarPrismaClientComRetry(
  etapa,
) {
  const atrasos = [
    0,
    750,
    1_500,
  ];

  let ultimoErro;

  for (
    const atraso of
    atrasos
  ) {
    if (
      atraso >
      0
    ) {
      await aguardar(
        atraso,
      );
    }

    try {
      return await executarPrisma(
        etapa,
        [
          "generate",
          "--schema",
          "prisma/schema.prisma",
        ],
      );
    } catch (
      error
    ) {
      ultimoErro =
        error;

      if (
        !falhaEpermEngineWindows(
          error,
        )
      ) {
        throw error;
      }
    }
  }

  throw ultimoErro;
}

async function registrarManifestoRollbackAutomatico(
  preparacao,
  {
    execucaoId,
    etapaAtual,
    erro,
    caminhoLogRelativo,
    desfeitoEm,
  },
) {
  const manifestoRestaurado = await lerJson(
    preparacao.caminhoManifesto,
    {
      codigoNaoEncontrado: "preview_nao_encontrado_apos_rollback",
      mensagemNaoEncontrado: "O manifesto do preview nao foi encontrado apos o rollback.",
      codigoInvalido: "manifesto_preview_invalido_apos_rollback",
      mensagemInvalido: "O manifesto do preview ficou invalido apos o rollback.",
    },
  );

  await escreverJsonAtomico(
    preparacao.caminhoManifesto,
    {
      ...manifestoRestaurado,
      publicado: false,
      preparado: false,
      estadoPublicacao: "FALHA_CONCLUSAO_ROLLBACK",
      bancoMigrado: false,
      moduloAtivado: false,
      desfeito: true,
      rollbackAutomatico: true,
      ultimaFalhaConclusao: {
        execucaoId,
        ocorridaEm: new Date().toISOString(),
        etapa: etapaAtual,
        codigo: erro.codigo || "erro_desconhecido",
        mensagem: erro.message,
        bancoPodeTerSidoAlterado: false,
        rollbackAutomaticoConcluido: true,
        desfeitoEm,
        log: caminhoLogRelativo,
      },
    },
  );
}

export function deveExecutarRollbackAutomaticoPreMigration({
  preparacaoCarregada,
  bancoPodeTerSidoAlterado,
  bancoMigrado,
}) {
  return Boolean(preparacaoCarregada) && !bancoPodeTerSidoAlterado && bancoMigrado !== true;
}

export async function concluirPublicacaoPreparada(
  preparacaoId,
  {
    confirmacao,
    usuario = null,
    homologacao = null,
  } = {},
) {
  const configuracao =
    obterConfiguracaoConstrutorIa();

  if (
    !configuracao.ativo
  ) {
    throw new ErroConclusaoPublicacao(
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
    throw new ErroConclusaoPublicacao(
      "A execução de comandos do Construtor IA está desativada no backend.",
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

  const etapasFalhaHomologacaoPermitidas = new Set([
    "VALIDAR_PRISMA",
    "GERAR_PRISMA_CLIENT_PRE_MIGRATION",
    "TESTAR_BACKEND_PRE_MIGRATION",
    "COMPILAR_FRONTEND",
  ]);

  const etapaFalhaHomologacao =
    process.env.AI_BUILDER_HOMOLOGATION_ENABLED === "true" &&
    etapasFalhaHomologacaoPermitidas.has(homologacao?.falharEtapa)
      ? homologacao.falharEtapa
      : null;

  const confirmacaoEsperada =
    `CONCLUIR ${id}`;

  if (
    String(
      confirmacao ||
      "",
    ).trim() !==
    confirmacaoEsperada
  ) {
    throw new ErroConclusaoPublicacao(
      `Digite exatamente: ${confirmacaoEsperada}`,
      {
        codigo:
          "confirmacao_conclusao_invalida",
      },
    );
  }

  if (
    conclusaoEmAndamento
  ) {
    throw new ErroConclusaoPublicacao(
      "Já existe uma conclusão de publicação em andamento neste processo.",
      {
        status:
          409,

        codigo:
          "conclusao_em_andamento",
      },
    );
  }

  conclusaoEmAndamento =
    true;

  const execucaoId =
    `conclusao-${Date.now()}-${randomUUID().slice(
      0,
      8,
    )}`;

  const caminhoLog =
    path.join(
      raizLogs,
      `${execucaoId}.json`,
    );

  const caminhoLogRelativo =
    path
      .relative(
        raizProjeto,
        caminhoLog,
      )
      .replaceAll(
        path.sep,
        "/",
      );

  const log = {
    versao:
      "1.0",

    execucaoId,

    preparacaoId:
      id,

    iniciadoEm:
      new Date()
        .toISOString(),

    finalizadoEm:
      null,

    sucesso:
      false,

    etapaAtual:
      "INICIALIZANDO",

    comandos:
      [],

    erro:
      null,
  };

  let liberarLock =
    null;

  let preparacao =
    null;

  let bancoPodeTerSidoAlterado =
    false;

  try {
    liberarLock =
      await adquirirLock(
        execucaoId,
      );

    preparacao =
      await carregarPreparacao(
        id,
      );

    const migrationNome =
      criarNomeMigration(
        preparacao.modulo.rota,
      );

    const executar =
      async (
        etapa,
        tarefa,
      ) => {
        log.etapaAtual =
          etapa;

        await escreverJsonAtomico(
          caminhoLog,
          log,
        );

        if (etapaFalhaHomologacao) {
          if (etapa === etapaFalhaHomologacao) {
            throw new ErroConclusaoPublicacao(
              `Falha controlada de homologacao na etapa ${etapa}.`,
              {
                status: 500,
                codigo: "falha_controlada_homologacao",
                detalhes: [{ etapa }],
              },
            );
          }

          const resultadoHomologacao = {
            etapa,
            iniciadoEm: new Date().toISOString(),
            finalizadoEm: new Date().toISOString(),
            duracaoMs: 0,
            comando: "HOMOLOGACAO_CONTROLADA",
            argumentos: [],
            diretorio: raizProjeto,
            codigoSaida: 0,
            sinal: null,
            timeout: false,
            stdout: "ETAPA_SIMULADA_COM_SUCESSO\n",
            stderr: "",
            saidaTruncada: false,
          };

          log.comandos.push(resultadoHomologacao);
          await escreverJsonAtomico(caminhoLog, log);
          return resultadoHomologacao;
        }

        const resultado =
          await tarefa();

        log.comandos.push(
          resultado,
        );

        await escreverJsonAtomico(
          caminhoLog,
          log,
        );

        return resultado;
      };

    await executar(
      "VALIDAR_PRISMA",
      () =>
        executarPrisma(
          "VALIDAR_PRISMA",
          [
            "validate",
            "--schema",
            "prisma/schema.prisma",
          ],
        ),
    );

    await executar(
      "GERAR_PRISMA_CLIENT_PRE_MIGRATION",
      () =>
        gerarPrismaClientComRetry(
          "GERAR_PRISMA_CLIENT_PRE_MIGRATION",
        ),
    );

    await executar(
      "TESTAR_BACKEND_PRE_MIGRATION",
      () =>
        testarImportacaoBackend(
          "TESTAR_BACKEND_PRE_MIGRATION",
        ),
    );

    await executar(
      "COMPILAR_FRONTEND",
      executarBuildFrontend,
    );

    const migrationsAntes =
      await listarMigrations();

    /*
     * O migrate dev pode aplicar migrations pendentes
     * antes de criar a nova migration.
     */
    bancoPodeTerSidoAlterado =
      true;

    await executar(
      "CRIAR_MIGRATION",
      () =>
        executarPrisma(
          "CRIAR_MIGRATION",
          [
            "migrate",
            "dev",
            "--schema",
            "prisma/schema.prisma",
            "--name",
            migrationNome,
            "--create-only",
          ],
          300_000,
        ),
    );

    const migrationsDepois =
      await listarMigrations();

    const migrationsCriadas =
      migrationsDepois.filter(
        (
          migration,
        ) =>
          !migrationsAntes.includes(
            migration,
          ),
      );

    if (
      migrationsCriadas.length !==
      1
    ) {
      throw new ErroConclusaoPublicacao(
        migrationsCriadas.length ===
        0
          ? "O Prisma não criou uma nova migration para o módulo."
          : "Mais de uma migration foi criada inesperadamente.",
        {
          status:
            409,

          codigo:
            "quantidade_migrations_invalida",

          detalhes: [
            {
              migrationsCriadas,
            },
          ],
        },
      );
    }

    await executar(
      "APLICAR_MIGRATION",
      () =>
        executarPrisma(
          "APLICAR_MIGRATION",
          [
            "migrate",
            "deploy",
            "--schema",
            "prisma/schema.prisma",
          ],
          300_000,
        ),
    );

    const migration = {
      nome:
        migrationsCriadas[0],

      caminho:
        `backend/prisma/migrations/${migrationsCriadas[0]}/migration.sql`,
    };

    await registrarMigrationAplicada(
      preparacao,
      migration,
    );

    await executar(
      "GERAR_PRISMA_CLIENT_FINAL",
      () =>
        gerarPrismaClientComRetry(
          "GERAR_PRISMA_CLIENT_FINAL",
        ),
    );

    await executar(
      "VERIFICAR_STATUS_MIGRATIONS",
      () =>
        executarPrisma(
          "VERIFICAR_STATUS_MIGRATIONS",
          [
            "migrate",
            "status",
            "--schema",
            "prisma/schema.prisma",
          ],
          180_000,
        ),
    );

    await executar(
      "TESTAR_BACKEND_FINAL",
      () =>
        testarImportacaoBackend(
          "TESTAR_BACKEND_FINAL",
        ),
    );

    const publicadoEm =
      new Date()
        .toISOString();

    const publicacaoId =
      `${preparacao.modulo.rota}-${Date.now()}-${randomUUID().slice(
        0,
        8,
      )}`;

    const publicacao = {
      versao:
        "1.0",

      publicacaoId,

      previewId:
        preparacao.previewId,

      preparacaoId:
        preparacao.id,

      execucaoId,

      publicadoEm,

      publicadoPor:
        usuario
          ? {
              id:
                usuario.id,

              nome:
                usuario.nome,

              perfil:
                usuario.perfil,
            }
          : null,

      modulo:
        preparacao.modulo,

      migration,

      validacoes: {
        prisma:
          true,

        prismaClient:
          true,

        backend:
          true,

        frontend:
          true,

        migrationAplicada:
          true,

        migrationsSincronizadas:
          true,
      },

      log:
        caminhoLogRelativo,

      rollback: {
        arquivosViaBackup:
          true,

        bancoAutomatico:
          false,

        observacao:
          "Após a migration ser aplicada, o banco não é revertido automaticamente.",
      },

      estado:
        "PUBLICADO",
    };

    const manifestoAtualizado = {
      ...preparacao.manifesto,

      publicado:
        true,

      publicacaoId,

      publicadoEm,

      publicadoPor:
        publicacao.publicadoPor,

      estadoPublicacao:
        "PUBLICADO",

      bancoMigrado:
        true,

      moduloAtivado:
        true,

      migration,

      ultimaFalhaConclusao:
        null,
    };

    const backupAtualizado = {
      ...preparacao.backup,

      publicado:
        true,

      publicacaoId,

      publicadoEm,

      migration,

      rollbackBancoAutomatico:
        false,
    };

    await escreverJsonAtomico(
      path.join(
        raizPublicacoes,
        `${publicacaoId}.json`,
      ),
      publicacao,
    );

    await escreverJsonAtomico(
      preparacao.caminhoManifesto,
      manifestoAtualizado,
    );

    await escreverJsonAtomico(
      preparacao.caminhoBackup,
      backupAtualizado,
    );

    log.sucesso =
      true;

    log.etapaAtual =
      "PUBLICADO";

    log.finalizadoEm =
      publicadoEm;

    log.publicacaoId =
      publicacaoId;

    await escreverJsonAtomico(
      caminhoLog,
      log,
    );

    return {
      sucesso:
        true,

      publicacao,
    };
  } catch (error) {
    const erroNormalizado =
      error instanceof
      ErroConclusaoPublicacao
        ? error
        : new ErroConclusaoPublicacao(
            error.message ||
            "A conclusão da publicação falhou.",
            {
              status:
                500,

              codigo:
                "falha_conclusao_publicacao",
            },
          );

    log.sucesso =
      false;

    log.finalizadoEm =
      new Date()
        .toISOString();

    log.erro = {
      codigo:
        erroNormalizado.codigo,

      mensagem:
        erroNormalizado.message,

      detalhes:
        erroNormalizado.detalhes,

      bancoPodeTerSidoAlterado,
    };

    try {
      await escreverJsonAtomico(
        caminhoLog,
        log,
      );
    } catch {
      // O erro principal continua sendo o da publicação.
    }

    if (
      preparacao
    ) {
      await registrarFalha(
        preparacao,
        {
          execucaoId,

          etapaAtual:
            log.etapaAtual,

          erro:
            erroNormalizado,

          bancoPodeTerSidoAlterado,

          caminhoLogRelativo,
        },
      );
    }

    const bancoJaMigrado = preparacao?.manifesto?.bancoMigrado === true;

    let rollbackAutomatico = {
      executado: false,
      concluido: false,
      motivo: bancoPodeTerSidoAlterado || bancoJaMigrado
        ? "O banco pode ter sido alterado; o rollback cego de arquivos foi bloqueado."
        : "A preparacao nao foi carregada.",
    };

    if (deveExecutarRollbackAutomaticoPreMigration({
      preparacaoCarregada: preparacao,
      bancoPodeTerSidoAlterado,
      bancoMigrado: bancoJaMigrado,
    })) {
      rollbackAutomatico = {
        executado: true,
        concluido: false,
        motivo: null,
      };

      try {
        const resultadoRollback = await desfazerPreparacaoPublicacao(
          id,
          {
            confirmacao: `DESFAZER ${id}`,
            usuario,
          },
        );

        await registrarManifestoRollbackAutomatico(
          preparacao,
          {
            execucaoId,
            etapaAtual: log.etapaAtual,
            erro: erroNormalizado,
            caminhoLogRelativo,
            desfeitoEm: resultadoRollback.desfeitoEm,
          },
        );

        rollbackAutomatico = {
          executado: true,
          concluido: true,
          desfeitoEm: resultadoRollback.desfeitoEm,
          motivo: null,
        };
      } catch (erroRollback) {
        rollbackAutomatico = {
          executado: true,
          concluido: false,
          motivo: erroRollback.message || "Falha desconhecida no rollback automatico.",
        };
      }
    }

    log.erro.rollbackAutomatico = rollbackAutomatico;

    try {
      await escreverJsonAtomico(caminhoLog, log);
    } catch {
      // O erro principal continua sendo o da publicacao.
    }

    throw new ErroConclusaoPublicacao(
      erroNormalizado.message,
      {
        status:
          erroNormalizado.status,

        codigo:
          erroNormalizado.codigo,

        detalhes: [
          ...erroNormalizado.detalhes,

          {
            execucaoId,

            etapa:
              log.etapaAtual,

            log:
              caminhoLogRelativo,

            bancoPodeTerSidoAlterado,

            rollbackAutomatico,
          },
        ],
      },
    );
  } finally {
    if (
      liberarLock
    ) {
      await liberarLock();
    }

    conclusaoEmAndamento =
      false;
  }
}

async function verificarMigrationAplicadaNoBanco(
  migrationNome,
) {
  if (
    !/^\d{14}_[a-z][a-z0-9_]{1,79}$/.test(
      migrationNome,
    )
  ) {
    throw new ErroConclusaoPublicacao(
      "O nome da migration informada para recuperacao e invalido.",
      {
        codigo:
          "migration_recuperacao_invalida",
      },
    );
  }

  const codigo = `
import "dotenv/config";
import { PrismaClient } from "@prisma/client";
const prisma = new PrismaClient();
try {
  const registros = await prisma.$queryRawUnsafe(${JSON.stringify(
    `SELECT migration_name, finished_at, rolled_back_at, applied_steps_count FROM "_prisma_migrations" WHERE migration_name = '${migrationNome}'`,
  )});
  const aplicada = registros.length === 1 && registros[0].finished_at && !registros[0].rolled_back_at && Number(registros[0].applied_steps_count) > 0;
  console.log("MIGRATION_APLICADA=" + (aplicada ? "SIM" : "NAO"));
} finally {
  await prisma.$disconnect();
}`;

  const resultado =
    await executarComando({
      etapa:
        "RECONCILIAR_MIGRATION_APLICADA",
      comando:
        process.execPath,
      argumentos: [
        "--input-type=module",
        "--eval",
        codigo,
      ],
      diretorio:
        raizBackend,
      timeoutMs:
        120_000,
    });

  if (
    !resultado.stdout.includes(
      "MIGRATION_APLICADA=SIM",
    )
  ) {
    throw new ErroConclusaoPublicacao(
      "A migration nao consta como aplicada no banco; a recuperacao foi interrompida.",
      {
        status:
          409,
        codigo:
          "migration_nao_aplicada",
        detalhes: [
          resultado,
        ],
      },
    );
  }

  return resultado;
}

export async function recuperarPublicacaoMigrada(
  preparacaoId,
  {
    confirmacao,
    migrationNome,
    usuario = null,
  } = {},
) {
  const configuracao =
    obterConfiguracaoConstrutorIa();

  if (
    !configuracao.ativo ||
    process.env.AI_BUILDER_EXECUTION_ENABLED !==
      "true"
  ) {
    throw new ErroConclusaoPublicacao(
      "A recuperacao de publicacao esta desativada no backend.",
      {
        status:
          503,
        codigo:
          "recuperacao_publicacao_desativada",
      },
    );
  }

  const id =
    validarIdentificador(
      preparacaoId,
      "preparacao",
    );

  if (
    String(
      confirmacao ||
      "",
    ).trim() !==
    `RECUPERAR ${id}`
  ) {
    throw new ErroConclusaoPublicacao(
      `Digite exatamente: RECUPERAR ${id}`,
      {
        codigo:
          "confirmacao_recuperacao_invalida",
      },
    );
  }

  if (
    conclusaoEmAndamento
  ) {
    throw new ErroConclusaoPublicacao(
      "Ja existe uma conclusao de publicacao em andamento neste processo.",
      {
        status:
          409,
        codigo:
          "conclusao_em_andamento",
      },
    );
  }

  conclusaoEmAndamento =
    true;

  const execucaoId =
    `recuperacao-${Date.now()}-${randomUUID().slice(0, 8)}`;
  const caminhoLog =
    path.join(
      raizLogs,
      `${execucaoId}.json`,
    );
  const caminhoLogRelativo =
    path.relative(
      raizProjeto,
      caminhoLog,
    ).replaceAll(
      path.sep,
      "/",
    );
  const log = {
    versao: "1.0",
    execucaoId,
    preparacaoId: id,
    tipo: "RECUPERACAO_POS_MIGRATION",
    iniciadoEm: new Date().toISOString(),
    finalizadoEm: null,
    sucesso: false,
    etapaAtual: "INICIALIZANDO",
    comandos: [],
    erro: null,
  };

  let liberarLock =
    null;
  let preparacao =
    null;

  try {
    liberarLock =
      await adquirirLock(
        execucaoId,
      );
    preparacao =
      await carregarPreparacao(
        id,
      );

    const migration = {
      nome:
        String(
          migrationNome ||
          "",
        ).trim(),
      caminho:
        `backend/prisma/migrations/${String(migrationNome || "").trim()}/migration.sql`,
    };

    if (
      !await caminhoExiste(
        path.join(
          raizProjeto,
          migration.caminho,
        ),
      )
    ) {
      throw new ErroConclusaoPublicacao(
        "A migration da recuperacao nao existe no projeto.",
        {
          status: 404,
          codigo: "migration_recuperacao_nao_encontrada",
        },
      );
    }

    const executar =
      async (
        etapa,
        tarefa,
      ) => {
        log.etapaAtual =
          etapa;
        await escreverJsonAtomico(
          caminhoLog,
          log,
        );
        const resultado =
          await tarefa();
        log.comandos.push(
          resultado,
        );
        await escreverJsonAtomico(
          caminhoLog,
          log,
        );
        return resultado;
      };

    await executar(
      "RECONCILIAR_MIGRATION_APLICADA",
      () =>
        verificarMigrationAplicadaNoBanco(
          migration.nome,
        ),
    );

    await registrarMigrationAplicada(
      preparacao,
      migration,
    );

    await executar(
      "VALIDAR_PRISMA_POS_MIGRATION",
      () =>
        executarPrisma(
          "VALIDAR_PRISMA_POS_MIGRATION",
          [
            "validate",
            "--schema",
            "prisma/schema.prisma",
          ],
        ),
    );
    await executar(
      "GERAR_PRISMA_CLIENT_FINAL",
      () =>
        gerarPrismaClientComRetry(
          "GERAR_PRISMA_CLIENT_FINAL",
        ),
    );
    await executar(
      "VERIFICAR_STATUS_MIGRATIONS",
      () =>
        executarPrisma(
          "VERIFICAR_STATUS_MIGRATIONS",
          [
            "migrate",
            "status",
            "--schema",
            "prisma/schema.prisma",
          ],
          180_000,
        ),
    );
    await executar(
      "TESTAR_BACKEND_FINAL",
      () =>
        testarImportacaoBackend(
          "TESTAR_BACKEND_FINAL",
        ),
    );
    await executar(
      "COMPILAR_FRONTEND_FINAL",
      executarBuildFrontend,
    );

    const publicadoEm =
      new Date().toISOString();
    const publicacaoId =
      `${preparacao.modulo.rota}-${Date.now()}-${randomUUID().slice(0, 8)}`;
    const publicacao = {
      versao: "1.0",
      publicacaoId,
      previewId: preparacao.previewId,
      preparacaoId: preparacao.id,
      execucaoId,
      publicadoEm,
      publicadoPor: usuario
        ? {
            id: usuario.id,
            nome: usuario.nome,
            perfil: usuario.perfil,
          }
        : null,
      modulo: preparacao.modulo,
      migration,
      recuperacao: {
        posMigration: true,
        migrationReutilizada: true,
      },
      validacoes: {
        prisma: true,
        prismaClient: true,
        backend: true,
        frontend: true,
        migrationAplicada: true,
        migrationsSincronizadas: true,
      },
      log: caminhoLogRelativo,
      rollback: {
        arquivosViaBackup: true,
        bancoAutomatico: false,
        observacao: "A migration ja aplicada nao e revertida automaticamente.",
      },
      estado: "PUBLICADO_RECUPERADO",
    };
    const manifestoAtualizado = {
      ...preparacao.manifesto,
      publicado: true,
      publicacaoId,
      publicadoEm,
      publicadoPor: publicacao.publicadoPor,
      estadoPublicacao: "PUBLICADO_RECUPERADO",
      bancoMigrado: true,
      moduloAtivado: true,
      desfeito: false,
      migration,
      ultimaFalhaConclusao: null,
    };
    const backupAtualizado = {
      ...preparacao.backup,
      publicado: true,
      publicacaoId,
      publicadoEm,
      bancoMigrado: true,
      migration,
      rollbackBancoAutomatico: false,
    };

    await escreverJsonAtomico(
      path.join(
        raizPublicacoes,
        `${publicacaoId}.json`,
      ),
      publicacao,
    );
    await escreverJsonAtomico(
      preparacao.caminhoManifesto,
      manifestoAtualizado,
    );
    await escreverJsonAtomico(
      preparacao.caminhoBackup,
      backupAtualizado,
    );

    log.sucesso = true;
    log.etapaAtual = "PUBLICADO_RECUPERADO";
    log.finalizadoEm = publicadoEm;
    log.publicacaoId = publicacaoId;
    await escreverJsonAtomico(
      caminhoLog,
      log,
    );

    return {
      sucesso: true,
      publicacao,
    };
  } catch (
    error
  ) {
    const erroNormalizado =
      error instanceof ErroConclusaoPublicacao
        ? error
        : new ErroConclusaoPublicacao(
            error.message || "A recuperacao da publicacao falhou.",
            {
              status: 500,
              codigo: "falha_recuperacao_publicacao",
            },
          );
    log.sucesso = false;
    log.finalizadoEm = new Date().toISOString();
    log.erro = {
      codigo: erroNormalizado.codigo,
      mensagem: erroNormalizado.message,
      detalhes: erroNormalizado.detalhes,
      bancoPodeTerSidoAlterado: true,
    };
    try {
      await escreverJsonAtomico(
        caminhoLog,
        log,
      );
      if (
        preparacao
      ) {
        await registrarFalha(
          preparacao,
          {
            execucaoId,
            etapaAtual: log.etapaAtual,
            erro: erroNormalizado,
            bancoPodeTerSidoAlterado: true,
            caminhoLogRelativo,
          },
        );
      }
    } catch {
      // A falha original continua sendo a principal.
    }
    throw erroNormalizado;
  } finally {
    if (
      liberarLock
    ) {
      await liberarLock();
    }
    conclusaoEmAndamento = false;
  }
}
