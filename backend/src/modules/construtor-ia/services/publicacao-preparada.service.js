import {
  createHash,
  randomUUID,
} from "node:crypto";

import fs from "node:fs/promises";
import path from "node:path";

import {
  fileURLToPath,
} from "node:url";

import {
  planejarPublicacaoPreview,
} from "./plano-publicacao.service.js";

import {
  obterConfiguracaoConstrutorIa,
} from "./status.service.js";

import {
  montarAlteracoesRegistrosPublicados,
} from "./integracao-registros.service.js";

import {
  integrarRelacoesInversasPrisma,
} from "./prisma-relacoes.service.js";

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
    "../../../../..",
  );

const raizPreviews =
  path.join(
    raizProjeto,
    ".ai-builder",
    "previews",
  );

const raizBackups =
  path.join(
    raizProjeto,
    ".ai-builder",
    "backups",
  );

const destinoSchemaPrisma =
  "backend/prisma/schema.prisma";

const destinosPermitidos = [
  ".ai-builder/especificacoes/",
  "backend/src/controllers/",
  "backend/src/routes/",
  "backend/src/services/",
  "frontend/src/pages/",
  "frontend/src/services/",
  "frontend/src/types/",
];

export class ErroPublicacaoPreparada extends Error {
  constructor(
    mensagem,
    {
      status = 400,
      codigo = "erro_publicacao_preparada",
      detalhes = [],
    } = {},
  ) {
    super(
      mensagem,
    );

    this.name =
      "ErroPublicacaoPreparada";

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
  {
    nome,
    codigo,
  },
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
    throw new ErroPublicacaoPreparada(
      `O identificador de ${nome} é inválido.`,
      {
        status:
          400,

        codigo,
      },
    );
  }

  return identificador;
}

function validarPreviewId(
  previewId,
) {
  return validarIdentificador(
    previewId,
    {
      nome:
        "preview",

      codigo:
        "preview_id_invalido",
    },
  );
}

function validarPreparacaoId(
  preparacaoId,
) {
  return validarIdentificador(
    preparacaoId,
    {
      nome:
        "preparação",

      codigo:
        "preparacao_id_invalido",
    },
  );
}

function normalizarCaminhoRelativo(
  caminhoInformado,
) {
  const caminho =
    String(
      caminhoInformado || "",
    )
      .trim()
      .replaceAll(
        "\\",
        "/",
      );

  if (
    !caminho ||
    path.posix.isAbsolute(
      caminho,
    )
  ) {
    throw new ErroPublicacaoPreparada(
      "Foi informado um caminho inválido.",
      {
        codigo:
          "caminho_invalido",
      },
    );
  }

  const partes =
    caminho.split(
      "/",
    );

  if (
    partes.some(
      (
        parte,
      ) =>
        !parte ||
        parte === "." ||
        parte === "..",
    )
  ) {
    throw new ErroPublicacaoPreparada(
      "O caminho informado contém segmentos inseguros.",
      {
        codigo:
          "caminho_inseguro",
      },
    );
  }

  return caminho;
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
    throw new ErroPublicacaoPreparada(
      "Foi detectada uma tentativa de acessar um caminho externo.",
      {
        status:
          403,

        codigo:
          "acesso_externo_bloqueado",
      },
    );
  }

  return destino;
}

function validarDestino(
  destinoInformado,
) {
  const destino =
    normalizarCaminhoRelativo(
      destinoInformado,
    );

  if (
    destino ===
    destinoSchemaPrisma
  ) {
    return destino;
  }

  const permitido =
    destinosPermitidos.some(
      (
        prefixo,
      ) =>
        destino.startsWith(
          prefixo,
        ),
    );

  if (!permitido) {
    throw new ErroPublicacaoPreparada(
      `O destino ${destino} não está autorizado.`,
      {
        status:
          403,

        codigo:
          "destino_nao_autorizado",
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

function calcularHash(
  conteudo,
) {
  return createHash(
    "sha256",
  )
    .update(
      conteudo,
    )
    .digest(
      "hex",
    );
}

async function lerJson(
  caminho,
  {
    statusNaoEncontrado = 404,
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
      throw new ErroPublicacaoPreparada(
        mensagemNaoEncontrado,
        {
          status:
            statusNaoEncontrado,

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
    throw new ErroPublicacaoPreparada(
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

async function carregarPreview(
  previewId,
) {
  const id =
    validarPreviewId(
      previewId,
    );

  const pastaPreview =
    garantirCaminhoInterno(
      raizPreviews,
      id,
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
          "O preview informado não foi encontrado.",

        codigoInvalido:
          "manifesto_invalido",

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
    manifesto.previewId !== id
  ) {
    throw new ErroPublicacaoPreparada(
      "O manifesto não corresponde ao preview informado.",
      {
        status:
          409,

        codigo:
          "manifesto_incompativel",
      },
    );
  }

  if (
    manifesto.preparado === true
  ) {
    throw new ErroPublicacaoPreparada(
      "Este preview já teve os arquivos preparados.",
      {
        status:
          409,

        codigo:
          "preview_ja_preparado",

        detalhes: [
          {
            preparacaoId:
              manifesto.preparacaoId ??
              null,
          },
        ],
      },
    );
  }

  if (
    manifesto.publicado === true
  ) {
    throw new ErroPublicacaoPreparada(
      "Este preview já foi publicado.",
      {
        status:
          409,

        codigo:
          "preview_ja_publicado",
      },
    );
  }

  if (
    !Array.isArray(
      manifesto.arquivos,
    )
  ) {
    throw new ErroPublicacaoPreparada(
      "O manifesto não possui uma lista válida de arquivos.",
      {
        status:
          500,

        codigo:
          "manifesto_sem_arquivos",
      },
    );
  }

  return {
    id,
    pastaPreview,
    caminhoManifesto,
    manifesto,
    especificacao,
  };
}

function criarMarcadorModelo(
  nomeModelo,
) {
  return {
    inicio:
      `// CONSTRUTOR_IA_MODELO_${nomeModelo}_INICIO`,

    fim:
      `// CONSTRUTOR_IA_MODELO_${nomeModelo}_FIM`,
  };
}

async function montarAlteracoes(
  {
    pastaPreview,
    caminhoManifesto,
    manifesto,
    especificacao,
  },
) {
  const alteracoes =
    [];

  for (
    const arquivo of manifesto.arquivos
  ) {
    if (
      !arquivo ||
      typeof arquivo.caminho !==
        "string" ||
      typeof arquivo.destinoSugerido !==
        "string"
    ) {
      continue;
    }

    const origemRelativa =
      normalizarCaminhoRelativo(
        arquivo.caminho,
      );

    const destinoRelativo =
      validarDestino(
        arquivo.destinoSugerido,
      );

    const origemCompleta =
      garantirCaminhoInterno(
        pastaPreview,
        origemRelativa,
      );

    if (!(await caminhoExiste(origemCompleta))) {
      throw new ErroPublicacaoPreparada(
        "A preview esta incompleta e nao pode ser integrada.",
        {
          status: 422,
          codigo: "arquivos_preview_ausentes",
          detalhes: [{ caminho: origemRelativa }],
        },
      );
    }

    const destinoCompleto =
      garantirCaminhoInterno(
        raizProjeto,
        destinoRelativo,
      );

    if (
      destinoRelativo ===
      destinoSchemaPrisma
    ) {
      const fragmento =
        await fs.readFile(
          origemCompleta,
          "utf8",
        );

      const schemaAtual =
        await fs.readFile(
          destinoCompleto,
          "utf8",
        );

      const nomeModelo =
        String(
          especificacao.modelo
            ?.nome ||
          "",
        );

      if (!nomeModelo) {
        throw new ErroPublicacaoPreparada(
          "O nome do modelo Prisma não foi informado.",
          {
            codigo:
              "modelo_prisma_invalido",
          },
        );
      }

      const expressaoModelo =
        new RegExp(
          `(^|\\n)\\s*model\\s+${nomeModelo}\\s*\\{`,
          "m",
        );

      if (
        expressaoModelo.test(
          schemaAtual,
        )
      ) {
        throw new ErroPublicacaoPreparada(
          `O modelo Prisma ${nomeModelo} já existe no schema principal.`,
          {
            status:
              409,

            codigo:
              "modelo_prisma_ja_existe",
          },
        );
      }

      const marcador =
        criarMarcadorModelo(
          nomeModelo,
        );

      const schemaComRelacoesInversas =
        integrarRelacoesInversasPrisma(
          schemaAtual,
          especificacao,
        );

      const novoSchema =
        `${schemaComRelacoesInversas.trimEnd()}\n\n` +
        `${marcador.inicio}\n` +
        `${fragmento.trim()}\n` +
        `${marcador.fim}\n`;

          let alteracoesIntegracao;

  try {
    alteracoesIntegracao =
      await montarAlteracoesRegistrosPublicados(
        especificacao,
      );
  } catch (error) {
    throw new ErroPublicacaoPreparada(
      error.message ||
      "Não foi possível integrar o módulo aos registros centrais.",
      {
        status:
          error.status ||
          500,

        codigo:
          error.codigo ||
          "erro_integracao_registros",

        detalhes:
          error.detalhes ||
          [],
      },
    );
  }

  alteracoes.push(
    ...alteracoesIntegracao,
  );

      alteracoes.push({
        tipo:
          "ATUALIZAR_ARQUIVO",

        origemRelativa,

        destinoRelativo,

        destinoCompleto,

        conteudo:
          Buffer.from(
            novoSchema,
            "utf8",
          ),

        motivo:
          `Adicionar o modelo Prisma ${nomeModelo}.`,
      });

      continue;
    }

    const conteudoOrigem =
      await fs.readFile(
        origemCompleta,
      );

    if (
      await caminhoExiste(
        destinoCompleto,
      )
    ) {
      const conteudoDestino =
        await fs.readFile(
          destinoCompleto,
        );

      if (
        calcularHash(
          conteudoOrigem,
        ) !==
        calcularHash(
          conteudoDestino,
        )
      ) {
        throw new ErroPublicacaoPreparada(
          `Já existe um arquivo diferente em ${destinoRelativo}.`,
          {
            status:
              409,

            codigo:
              "arquivo_destino_conflitante",

            detalhes: [
              {
                destino:
                  destinoRelativo,
              },
            ],
          },
        );
      }

      alteracoes.push({
        tipo:
          "MANTER_IDENTICO",

        origemRelativa,

        destinoRelativo,

        destinoCompleto,

        conteudo:
          conteudoOrigem,

        motivo:
          "O arquivo já existe com conteúdo idêntico.",
      });

      continue;
    }

    alteracoes.push({
      tipo:
        "CRIAR_ARQUIVO",

      origemRelativa,

      destinoRelativo,

      destinoCompleto,

      conteudo:
        conteudoOrigem,

      motivo:
        "Criar arquivo aprovado pelo preview.",
    });
  }

  alteracoes.push({
    tipo:
      "ATUALIZAR_MANIFESTO",

    origemRelativa:
      "manifest.json",

    destinoRelativo:
      path
        .relative(
          raizProjeto,
          caminhoManifesto,
        )
        .replaceAll(
          path.sep,
          "/",
        ),

    destinoCompleto:
      caminhoManifesto,

    conteudo:
      null,

    motivo:
      "Registrar o estado da preparação.",
  });

  return alteracoes;
}

function removerDuplicados(
  alteracoes,
) {
  const mapa =
    new Map();

  for (
    const alteracao of alteracoes
  ) {
    mapa.set(
      alteracao.destinoRelativo,
      alteracao,
    );
  }

  return [
    ...mapa.values(),
  ];
}

async function criarBackup(
  {
    preparacaoId,
    previewId,
    alteracoes,
    usuario,
  },
) {
  const pastaBackup =
    garantirCaminhoInterno(
      raizBackups,
      preparacaoId,
    );

  const pastaArquivos =
    garantirCaminhoInterno(
      pastaBackup,
      "arquivos",
    );

  await fs.mkdir(
    pastaArquivos,
    {
      recursive:
        true,
    },
  );

  const registros =
    [];

  for (
    const alteracao of removerDuplicados(
      alteracoes,
    )
  ) {
    const existe =
      await caminhoExiste(
        alteracao.destinoCompleto,
      );

    const registro = {
      destinoRelativo:
        alteracao.destinoRelativo,

      existia:
        existe,

      backupRelativo:
        null,

      hashAnterior:
        null,
    };

    if (existe) {
      const estatisticas =
        await fs.lstat(
          alteracao.destinoCompleto,
        );

      if (
        estatisticas.isSymbolicLink() ||
        !estatisticas.isFile()
      ) {
        throw new ErroPublicacaoPreparada(
          `O destino ${alteracao.destinoRelativo} não é um arquivo comum.`,
          {
            status:
              409,

            codigo:
              "destino_invalido_para_backup",
          },
        );
      }

      const backupRelativo =
        `arquivos/${alteracao.destinoRelativo}`;

      const backupCompleto =
        garantirCaminhoInterno(
          pastaBackup,
          backupRelativo,
        );

      await fs.mkdir(
        path.dirname(
          backupCompleto,
        ),
        {
          recursive:
            true,
        },
      );

      await fs.copyFile(
        alteracao.destinoCompleto,
        backupCompleto,
      );

      const conteudoAnterior =
        await fs.readFile(
          alteracao.destinoCompleto,
        );

      registro.backupRelativo =
        backupRelativo;

      registro.hashAnterior =
        calcularHash(
          conteudoAnterior,
        );
    }

    registros.push(
      registro,
    );
  }

  const manifestoBackup = {
    versao:
      "1.0",

    preparacaoId,

    previewId,

    criadoEm:
      new Date()
        .toISOString(),

    criadoPor:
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

    desfeito:
      false,

    arquivos:
      registros,
  };

  await escreverJson(
    path.join(
      pastaBackup,
      "backup.json",
    ),
    manifestoBackup,
  );

  return {
    pastaBackup,
    manifestoBackup,
  };
}

async function restaurarBackupInterno(
  pastaBackup,
  manifestoBackup,
) {
  const arquivos =
    Array.isArray(
      manifestoBackup.arquivos,
    )
      ? [
          ...manifestoBackup.arquivos,
        ].reverse()
      : [];

  const erros =
    [];

  for (
    const arquivo of arquivos
  ) {
    try {
      const destinoRelativo =
        normalizarCaminhoRelativo(
          arquivo.destinoRelativo,
        );

      const destinoCompleto =
        garantirCaminhoInterno(
          raizProjeto,
          destinoRelativo,
        );

      if (
        arquivo.existia
      ) {
        const backupRelativo =
          normalizarCaminhoRelativo(
            arquivo.backupRelativo,
          );

        const backupCompleto =
          garantirCaminhoInterno(
            pastaBackup,
            backupRelativo,
          );

        await fs.mkdir(
          path.dirname(
            destinoCompleto,
          ),
          {
            recursive:
              true,
          },
        );

        await fs.copyFile(
          backupCompleto,
          destinoCompleto,
        );
      } else {
        await fs.rm(
          destinoCompleto,
          {
            force:
              true,
          },
        );
      }
    } catch (error) {
      erros.push({
        destino:
          arquivo.destinoRelativo,

        mensagem:
          error.message,
      });
    }
  }

  return erros;
}

async function aplicarAlteracoes(
  alteracoes,
  {
    manifestoAtualizado,
  },
) {
  const executadas =
    [];

  const registrosCentrais = new Set([
    "backend/src/modules/construtor-ia/integracoes/rotas-publicadas.js",
    "frontend/src/modules/modulos-publicados.tsx",
  ]);
  const alteracoesOrdenadas = [...alteracoes].sort((a, b) =>
    Number(registrosCentrais.has(a.destinoRelativo)) - Number(registrosCentrais.has(b.destinoRelativo)),
  );

  for (
    const alteracao of alteracoesOrdenadas
  ) {
    if (
      alteracao.tipo ===
      "MANTER_IDENTICO"
    ) {
      executadas.push({
        tipo:
          alteracao.tipo,

        destino:
          alteracao.destinoRelativo,

        resultado:
          "MANTIDO",
      });

      continue;
    }

    await fs.mkdir(
      path.dirname(
        alteracao.destinoCompleto,
      ),
      {
        recursive:
          true,
      },
    );

    if (
      alteracao.tipo ===
      "ATUALIZAR_MANIFESTO"
    ) {
      await escreverJson(
        alteracao.destinoCompleto,
        manifestoAtualizado,
      );
    } else {
      await fs.writeFile(
        alteracao.destinoCompleto,
        alteracao.conteudo,
      );
    }

    executadas.push({
      tipo:
        alteracao.tipo,

      destino:
        alteracao.destinoRelativo,

      resultado:
        "APLICADO",
    });
  }

  return executadas;
}

export async function prepararPublicacaoPreview(
  previewId,
  {
    confirmacao,
    usuario =
      null,
  } = {},
) {
  const configuracao =
    obterConfiguracaoConstrutorIa();

  if (
    !configuracao.ativo
  ) {
    throw new ErroPublicacaoPreparada(
      "O Construtor IA está desativado.",
      {
        status:
          503,

        codigo:
          "construtor_desativado",
      },
    );
  }

  const id =
    validarPreviewId(
      previewId,
    );

  const confirmacaoEsperada =
    `PREPARAR ${id}`;

  if (
    String(
      confirmacao || "",
    ).trim() !==
    confirmacaoEsperada
  ) {
    throw new ErroPublicacaoPreparada(
      `Digite exatamente: ${confirmacaoEsperada}`,
      {
        status:
          400,

        codigo:
          "confirmacao_invalida",
      },
    );
  }

  const preview =
    await carregarPreview(
      id,
    );

  const arquivosAusentes = [];
  for (const arquivo of preview.manifesto.arquivos) {
    const origem = garantirCaminhoInterno(preview.pastaPreview, normalizarCaminhoRelativo(arquivo.caminho));
    if (!(await caminhoExiste(origem))) arquivosAusentes.push({ caminho: arquivo.caminho });
  }
  if (arquivosAusentes.length > 0) {
    throw new ErroPublicacaoPreparada(
      "A preview esta incompleta e nao pode ser integrada.",
      { status: 422, codigo: "arquivos_preview_ausentes", detalhes: arquivosAusentes },
    );
  }

  const plano =
    await planejarPublicacaoPreview(
      id,
    );

  if (
    !plano.plano
      .podePublicar
  ) {
    throw new ErroPublicacaoPreparada(
      "A publicação não pode ser preparada porque existem conflitos.",
      {
        status:
          409,

        codigo:
          "plano_com_conflitos",

        detalhes:
          plano.plano
            .operacoes
            .filter(
              (
                operacao,
              ) =>
                operacao.status ===
                "CONFLITO",
            ),
      },
    );
  }

  const alteracoes =
    await montarAlteracoes(
      preview,
    );

  const destinosPlanejados = new Set(alteracoes.map((alteracao) => alteracao.destinoRelativo));
  const destinosObrigatorios = [
    `backend/src/services/${preview.especificacao.rota}.service.js`,
    `backend/src/controllers/${preview.especificacao.rota}.controller.js`,
    `backend/src/routes/${preview.especificacao.rota}.routes.js`,
    ...(preview.especificacao.menu
      ? [
          `frontend/src/services/${preview.especificacao.rota}.ts`,
          `frontend/src/pages/${preview.especificacao.nome}/index.tsx`,
        ]
      : []),
  ];
  const ausentes = destinosObrigatorios.filter((destino) => !destinosPlanejados.has(destino));
  if (ausentes.length > 0) {
    throw new ErroPublicacaoPreparada(
      "A preview esta incompleta e nao pode ser integrada.",
      { codigo: "arquivos_preview_ausentes", detalhes: ausentes.map((destino) => ({ destino })) },
    );
  }

  const preparacaoId =
    `${preview.especificacao.rota}-` +
    `${Date.now()}-` +
    `${randomUUID().slice(
      0,
      8,
    )}`;

  const {
    pastaBackup,
    manifestoBackup,
  } =
    await criarBackup({
      preparacaoId,
      previewId:
        id,
      alteracoes,
      usuario,
    });

  const preparadoEm =
    new Date()
      .toISOString();

  const manifestoAtualizado = {
    ...preview.manifesto,

    preparado:
      true,

    preparacaoId,

    preparadoEm,

    preparadoPor:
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

    estadoPublicacao:
      "ARQUIVOS_PREPARADOS",

    publicado:
      false,

    bancoMigrado:
      false,

    moduloAtivado:
      false,
  };

  let executadas =
    [];

  try {
    executadas =
      await aplicarAlteracoes(
        alteracoes,
        {
          manifestoAtualizado,
        },
      );

    const resultado = {
      versao:
        "1.0",

      sucesso:
        true,

      preparacaoId,

      previewId:
        id,

      preparadoEm,

      modulo: {
        nome:
          preview.especificacao
            .nome,

        titulo:
          preview.especificacao
            .titulo,

        rota:
          preview.especificacao
            .rota,

        modelo:
          preview.especificacao
            .modelo
            .nome,

        tabela:
          preview.especificacao
            .modelo
            .tabela,
      },

      totalAlteracoes:
        executadas.length,

      alteracoes:
        executadas,

      proximaEtapa:
  "Validar Prisma, criar e aplicar a migration, executar os testes e concluir a publicação.",
    };

    await escreverJson(
      path.join(
        pastaBackup,
        "resultado.json",
      ),
      resultado,
    );

    return resultado;
  } catch (error) {
      if (
    manifestoBackup.publicado ===
    true
  ) {
    throw new ErroPublicacaoPreparada(
      "Esta preparação já foi publicada e possui uma migration aplicada. O desfazer automático foi bloqueado para evitar inconsistência entre o código e o banco.",
      {
        status:
          409,

        codigo:
          "publicacao_nao_pode_ser_desfeita_automaticamente",

        detalhes: [
          {
            publicacaoId:
              manifestoBackup.publicacaoId ??
              null,

            migration:
              manifestoBackup.migration ??
              null,
          },
        ],
      },
    );
  }
    const errosRestauracao =
      await restaurarBackupInterno(
        pastaBackup,
        manifestoBackup,
      );

    throw new ErroPublicacaoPreparada(
      errosRestauracao.length > 0
        ? "A preparação falhou e alguns arquivos não puderam ser restaurados."
        : "A preparação falhou. Todas as alterações foram restauradas.",
      {
        status:
          500,

        codigo:
          errosRestauracao.length >
          0
            ? "falha_com_restauracao_incompleta"
            : "falha_preparacao_restaurada",

        detalhes: [
          {
            erroOriginal:
              error.message,
          },

          ...errosRestauracao,
        ],
      },
    );
  }
}

export async function desfazerPreparacaoPublicacao(
  preparacaoId,
  {
    confirmacao,
    usuario =
      null,
  } = {},
) {
  const id =
    validarPreparacaoId(
      preparacaoId,
    );

  const confirmacaoEsperada =
    `DESFAZER ${id}`;

  if (
    String(
      confirmacao || "",
    ).trim() !==
    confirmacaoEsperada
  ) {
    throw new ErroPublicacaoPreparada(
      `Digite exatamente: ${confirmacaoEsperada}`,
      {
        status:
          400,

        codigo:
          "confirmacao_desfazer_invalida",
      },
    );
  }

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

  const manifestoBackup =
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
          "O arquivo de backup está corrompido.",
      },
    );

  if (
    manifestoBackup.desfeito ===
    true
  ) {
    throw new ErroPublicacaoPreparada(
      "Esta preparação já foi desfeita.",
      {
        status:
          409,

        codigo:
          "preparacao_ja_desfeita",
      },
    );
  }

  const erros =
    await restaurarBackupInterno(
      pastaBackup,
      manifestoBackup,
    );

  if (
    erros.length >
    0
  ) {
    throw new ErroPublicacaoPreparada(
      "Não foi possível restaurar todos os arquivos.",
      {
        status:
          500,

        codigo:
          "restauracao_incompleta",

        detalhes:
          erros,
      },
    );
  }

  const desfeitoEm =
    new Date()
      .toISOString();

  const backupAtualizado = {
    ...manifestoBackup,

    desfeito:
      true,

    desfeitoEm,

    desfeitoPor:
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
  };

  await escreverJson(
    caminhoBackup,
    backupAtualizado,
  );

  return {
    sucesso:
      true,

    preparacaoId:
      id,

    previewId:
      manifestoBackup.previewId,

    desfeitoEm,

    mensagem:
      "A preparação foi desfeita e os arquivos anteriores foram restaurados.",
  };
}

export async function homologarRollbackTemporario(identificador) {
  const id = validarIdentificador(identificador, { nome: "homologacao", codigo: "homologacao_id_invalido" });
  const baseRelativa = `.ai-builder/homologacoes/${id}`;
  const arquivoExistenteRelativo = `${baseRelativa}/existente.txt`;
  const arquivoNovoRelativo = `${baseRelativa}/novo.txt`;
  const arquivoExistente = garantirCaminhoInterno(raizProjeto, arquivoExistenteRelativo);
  const arquivoNovo = garantirCaminhoInterno(raizProjeto, arquivoNovoRelativo);
  const pastaBase = garantirCaminhoInterno(raizProjeto, baseRelativa);
  await fs.mkdir(pastaBase, { recursive: true });
  await fs.writeFile(arquivoExistente, "antes\n", "utf8");
  const alteracoes = [
    { tipo: "ATUALIZAR_ARQUIVO", destinoRelativo: arquivoExistenteRelativo, destinoCompleto: arquivoExistente, conteudo: Buffer.from("depois\n") },
    { tipo: "CRIAR_ARQUIVO", destinoRelativo: arquivoNovoRelativo, destinoCompleto: arquivoNovo, conteudo: Buffer.from("novo\n") },
  ];
  const pastaBackup = garantirCaminhoInterno(raizBackups, `homologacao-${id}`);
  let manifestoBackup;
  try {
    ({ manifestoBackup } = await criarBackup({ preparacaoId: `homologacao-${id}`, previewId: id, alteracoes, usuario: null }));
    await aplicarAlteracoes(alteracoes, { manifestoAtualizado: {} });
    throw new Error("falha_controlada_apos_inicio_aplicacao");
  } catch (error) {
    if (!manifestoBackup) throw error;
    const erros = await restaurarBackupInterno(pastaBackup, manifestoBackup);
    const conteudoRestaurado = await fs.readFile(arquivoExistente, "utf8");
    const novoExiste = await caminhoExiste(arquivoNovo);
    return { codigoFalha: error.message, rollbackSemErros: erros.length === 0, conteudoRestaurado, arquivoNovoRemovido: !novoExiste };
  } finally {
    await fs.rm(pastaBase, { recursive: true, force: true });
    await fs.rm(pastaBackup, { recursive: true, force: true });
  }
}
