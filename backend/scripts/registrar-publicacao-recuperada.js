import "dotenv/config";

import {
  randomUUID,
} from "node:crypto";

import fs from "node:fs/promises";
import path from "node:path";

import {
  fileURLToPath,
} from "node:url";

import {
  PrismaClient,
} from "@prisma/client";

const arquivoAtual =
  fileURLToPath(
    import.meta.url,
  );

const diretorioAtual =
  path.dirname(
    arquivoAtual,
  );

const raizProjeto =
  path.resolve(
    diretorioAtual,
    "../..",
  );

const pastaConstrutorIa =
  path.join(
    raizProjeto,
    ".ai-builder",
  );

const pastaPreviews =
  path.join(
    pastaConstrutorIa,
    "previews",
  );

const pastaEspecificacoes =
  path.join(
    pastaConstrutorIa,
    "especificacoes",
  );

const pastaPublicacoes =
  path.join(
    pastaConstrutorIa,
    "publicacoes",
  );

const pastaBackups =
  path.join(
    pastaConstrutorIa,
    "backups",
  );

const prisma =
  new PrismaClient();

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

  const temporario =
    `${caminho}.${process.pid}.tmp`;

  await fs.writeFile(
    temporario,
    `${JSON.stringify(
      dados,
      null,
      2,
    )}\n`,
    "utf8",
  );

  await fs.rm(
    caminho,
    {
      force:
        true,
    },
  );

  await fs.rename(
    temporario,
    caminho,
  );
}

async function verificarArquivo(
  caminhoRelativo,
) {
  const caminhoCompleto =
    path.join(
      raizProjeto,
      caminhoRelativo,
    );

  if (
    !await caminhoExiste(
      caminhoCompleto,
    )
  ) {
    return {
      valido:
        false,

      caminho:
        caminhoRelativo,

      motivo:
        "Arquivo não encontrado.",
    };
  }

  const estatisticas =
    await fs.lstat(
      caminhoCompleto,
    );

  if (
    estatisticas.isSymbolicLink() ||
    !estatisticas.isFile()
  ) {
    return {
      valido:
        false,

      caminho:
        caminhoRelativo,

      motivo:
        "O destino não é um arquivo comum.",
    };
  }

  return {
    valido:
      true,

    caminho:
      caminhoRelativo,

    tamanhoBytes:
      estatisticas.size,
  };
}

async function verificarMarcadores(
  caminhoRelativo,
  marcadores,
  descricao,
) {
  const verificacaoArquivo =
    await verificarArquivo(
      caminhoRelativo,
    );

  if (
    !verificacaoArquivo.valido
  ) {
    return {
      ...verificacaoArquivo,
      descricao,
    };
  }

  const caminhoCompleto =
    path.join(
      raizProjeto,
      caminhoRelativo,
    );

  const conteudo =
    await fs.readFile(
      caminhoCompleto,
      "utf8",
    );

  const marcadoresAusentes =
    marcadores.filter(
      (
        marcador,
      ) =>
        !conteudo.includes(
          marcador,
        ),
    );

  return {
    valido:
      marcadoresAusentes.length ===
      0,

    caminho:
      caminhoRelativo,

    descricao,

    motivo:
      marcadoresAusentes.length ===
      0
        ? "Integração encontrada."
        : "A integração está incompleta.",

    marcadoresAusentes,
  };
}

async function localizarPreviewConvenios() {
  const itens =
    await fs.readdir(
      pastaPreviews,
      {
        withFileTypes:
          true,
      },
    );

  const candidatos =
    [];

  for (
    const item of itens
  ) {
    if (
      !item.isDirectory() ||
      item.name.startsWith(
        ".",
      )
    ) {
      continue;
    }

    const pastaPreview =
      path.join(
        pastaPreviews,
        item.name,
      );

    const caminhoEspecificacao =
      path.join(
        pastaPreview,
        "especificacao.json",
      );

    const caminhoManifesto =
      path.join(
        pastaPreview,
        "manifest.json",
      );

    if (
      !await caminhoExiste(
        caminhoEspecificacao,
      ) ||
      !await caminhoExiste(
        caminhoManifesto,
      )
    ) {
      continue;
    }

    try {
      const especificacao =
        await lerJson(
          caminhoEspecificacao,
        );

      if (
        String(
          especificacao.rota || "",
        ).toLowerCase() !==
        "convenios"
      ) {
        continue;
      }

      const estatisticas =
        await fs.stat(
          caminhoManifesto,
        );

      candidatos.push({
        previewId:
          item.name,

        pastaPreview,

        caminhoManifesto,

        data:
          estatisticas.mtimeMs,
      });
    } catch {
      /*
       * Ignora previews incompletos ou corrompidos.
       */
    }
  }

  if (
    candidatos.length ===
    0
  ) {
    throw new Error(
      "Nenhum preview válido de Convênios foi encontrado.",
    );
  }

  candidatos.sort(
    (
      primeiro,
      segundo,
    ) =>
      segundo.data -
      primeiro.data,
  );

  return candidatos[0];
}

async function localizarMigrationConvenios() {
  const pastaMigrations =
    path.join(
      raizProjeto,
      "backend",
      "prisma",
      "migrations",
    );

  const itens =
    await fs.readdir(
      pastaMigrations,
      {
        withFileTypes:
          true,
      },
    );

  const candidatas =
    itens
      .filter(
        (
          item,
        ) =>
          item.isDirectory() &&
          item.name
            .toLowerCase()
            .includes(
              "convenios",
            ),
      )
      .sort(
        (
          primeiro,
          segundo,
        ) =>
          segundo.name.localeCompare(
            primeiro.name,
          ),
      );

  for (
    const candidata of candidatas
  ) {
    const caminhoRelativo =
      `backend/prisma/migrations/${candidata.name}/migration.sql`;

    if (
      await caminhoExiste(
        path.join(
          raizProjeto,
          caminhoRelativo,
        ),
      )
    ) {
      return {
        valido:
          true,

        nome:
          candidata.name,

        caminho:
          caminhoRelativo,
      };
    }
  }

  return {
    valido:
      false,

    nome:
      null,

    caminho:
      null,

    motivo:
      "A migration de Convênios não foi encontrada.",
  };
}

async function verificarBanco() {
  try {
    const total =
      await prisma
        .convenio
        .count();

    return {
      valido:
        true,

      tabela:
        "convenios",

      registros:
        total,

      motivo:
        "Tabela acessível pelo Prisma Client.",
    };
  } catch (error) {
    return {
      valido:
        false,

      tabela:
        "convenios",

      registros:
        null,

      motivo:
        error instanceof Error
          ? error.message
          : "Não foi possível consultar a tabela.",
    };
  }
}

async function executar() {
  const confirmou =
    process.argv
      .slice(2)
      .includes(
        "--confirmar",
      );

  if (!confirmou) {
    throw new Error(
      "Use --confirmar para registrar a publicação recuperada.",
    );
  }

  const preview =
    await localizarPreviewConvenios();

  const caminhoEspecificacaoOficial =
    path.join(
      pastaEspecificacoes,
      "convenios.json",
    );

  if (
    !await caminhoExiste(
      caminhoEspecificacaoOficial,
    )
  ) {
    throw new Error(
      "A especificação oficial de Convênios não foi encontrada.",
    );
  }

  const especificacao =
    await lerJson(
      caminhoEspecificacaoOficial,
    );

  const manifestoAnterior =
    await lerJson(
      preview.caminhoManifesto,
    );

  if (
    manifestoAnterior.publicado ===
      true &&
    manifestoAnterior.publicacaoId
  ) {
    console.log(
      JSON.stringify(
        {
          sucesso:
            true,

          jaRegistrada:
            true,

          publicacaoId:
            manifestoAnterior.publicacaoId,

          previewId:
            preview.previewId,
        },
        null,
        2,
      ),
    );

    return;
  }

  const arquivosObrigatorios = [
    "backend/prisma/schema.prisma",
    "backend/src/controllers/convenios.controller.js",
    "backend/src/routes/convenios.routes.js",
    "backend/src/services/convenios.service.js",
    "frontend/src/pages/Convenios/index.tsx",
    "frontend/src/pages/Convenios/convenios.css",
    "frontend/src/services/convenios.ts",
    "frontend/src/types/convenios.ts",
  ];

  const arquivos =
    [];

  for (
    const caminho of arquivosObrigatorios
  ) {
    arquivos.push(
      await verificarArquivo(
        caminho,
      ),
    );
  }

  const schema =
    await verificarMarcadores(
      "backend/prisma/schema.prisma",
      [
        "model Convenio",
        '@@map("convenios")',
      ],
      "Modelo Prisma",
    );

  const integracoes = [
    await verificarMarcadores(
      "backend/src/app.js",
      [
        './routes/convenios.routes.js',
        '"/api/convenios"',
      ],
      "Rota do backend",
    ),

    await verificarMarcadores(
      "frontend/src/App.tsx",
      [
        './pages/Convenios',
        'path="/convenios"',
      ],
      "Rota do frontend",
    ),

    await verificarMarcadores(
      "frontend/src/utils/permissoes.ts",
      [
        '"CONVENIOS"',
      ],
      "Permissão do frontend",
    ),

    await verificarMarcadores(
      "frontend/src/components/Sidebar.tsx",
      [
        'to="/convenios"',
      ],
      "Menu lateral",
    ),
  ];

  const migration =
    await localizarMigrationConvenios();

  const banco =
    await verificarBanco();

  const falhas = [
    ...arquivos.filter(
      (
        item,
      ) =>
        !item.valido,
    ),

    ...(schema.valido
      ? []
      : [
          schema,
        ]),

    ...integracoes.filter(
      (
        item,
      ) =>
        !item.valido,
    ),

    ...(migration.valido
      ? []
      : [
          migration,
        ]),

    ...(banco.valido
      ? []
      : [
          banco,
        ]),
  ];

  if (
    falhas.length >
    0
  ) {
    console.error(
      JSON.stringify(
        {
          sucesso:
            false,

          codigo:
            "publicacao_recuperada_incompleta",

          mensagem:
            "Existem verificações pendentes.",

          falhas,
        },
        null,
        2,
      ),
    );

    process.exitCode =
      1;

    return;
  }

  const publicadoEm =
    new Date()
      .toISOString();

  const publicacaoId =
    `convenios-${Date.now()}-${randomUUID().slice(
      0,
      8,
    )}`;

  const registro = {
    versao:
      "1.0",

    publicacaoId,

    previewId:
      preview.previewId,

    preparacaoId:
      null,

    publicadoEm,

    publicadoPor: {
      id:
        "script-local",

      nome:
        "Administrador local",

      perfil:
        "ADMIN",
    },

    modulo: {
      nome:
        especificacao.nome,

      titulo:
        especificacao.titulo,

      descricao:
        especificacao.descricao,

      rota:
        especificacao.rota,

      modelo:
        especificacao.modelo
          ?.nome,

      tabela:
        especificacao.modelo
          ?.tabela,
    },

    recuperacao: {
      recuperada:
        true,

      motivo:
        "A pasta de backups da preparação original não estava disponível após a mudança do projeto.",

      backupOriginalDisponivel:
        false,

      rollbackAutomaticoDisponivel:
        false,

      rollbackCodigoViaGit:
        true,
    },

    arquivos,

    schema,

    integracoes,

    migration,

    banco,

    estado:
      "PUBLICADO_RECUPERADO",
  };

  const pastaBackupRecuperacao =
    path.join(
      pastaBackups,
      `recuperacao-${publicacaoId}`,
    );

  await fs.mkdir(
    pastaBackupRecuperacao,
    {
      recursive:
        true,
    },
  );

  await escreverJson(
    path.join(
      pastaBackupRecuperacao,
      "manifesto-anterior.json",
    ),
    manifestoAnterior,
  );

  await escreverJson(
    path.join(
      pastaPublicacoes,
      `${publicacaoId}.json`,
    ),
    registro,
  );

  const manifestoAtualizado = {
    ...manifestoAnterior,

    publicado:
      true,

    publicacaoId,

    publicadoEm,

    publicadoPor:
      registro.publicadoPor,

    estadoPublicacao:
      "PUBLICADO_RECUPERADO",

    bancoMigrado:
      true,

    moduloAtivado:
      true,

    testesConcluidos:
      true,

    recuperada:
      true,

    backupOriginalDisponivel:
      false,
  };

  await escreverJson(
    preview.caminhoManifesto,
    manifestoAtualizado,
  );

  console.log(
    JSON.stringify(
      {
        sucesso:
          true,

        jaRegistrada:
          false,

        publicacao:
          registro,
      },
      null,
      2,
    ),
  );
}

try {
  await executar();
} catch (error) {
  console.error(
    JSON.stringify(
      {
        sucesso:
          false,

        codigo:
          "erro_publicacao_recuperada",

        mensagem:
          error instanceof Error
            ? error.message
            : "Ocorreu um erro desconhecido.",
      },
      null,
      2,
    ),
  );

  process.exitCode =
    1;
} finally {
  await prisma
    .$disconnect();
}