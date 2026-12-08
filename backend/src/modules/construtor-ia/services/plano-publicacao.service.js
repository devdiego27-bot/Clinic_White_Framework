import {
  createHash,
} from "node:crypto";

import fs from "node:fs/promises";
import path from "node:path";

import {
  fileURLToPath,
} from "node:url";

import {
  analisarIntegracaoRegistrosPublicados,
} from "./integracao-registros.service.js";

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

const destinosPermitidos = [
  ".ai-builder/especificacoes/",
  "backend/src/controllers/",
  "backend/src/routes/",
  "backend/src/services/",
  "frontend/src/pages/",
  "frontend/src/services/",
  "frontend/src/types/",
];

const destinoSchemaPrisma =
  "backend/prisma/schema.prisma";

export class ErroPlanoPublicacao extends Error {
  constructor(
    mensagem,
    {
      status = 400,
      codigo = "erro_plano_publicacao",
      detalhes = [],
    } = {},
  ) {
    super(
      mensagem,
    );

    this.name =
      "ErroPlanoPublicacao";

    this.status =
      status;

    this.codigo =
      codigo;

    this.detalhes =
      detalhes;
  }
}

function validarPreviewId(
  previewId,
) {
  const id =
    String(
      previewId || "",
    ).trim();

  if (
    !/^[a-z0-9][a-z0-9-]{5,119}$/i.test(
      id,
    )
  ) {
    throw new ErroPlanoPublicacao(
      "O identificador do preview é inválido.",
      {
        codigo:
          "preview_id_invalido",
      },
    );
  }

  return id;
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
    throw new ErroPlanoPublicacao(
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
    throw new ErroPlanoPublicacao(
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
    throw new ErroPlanoPublicacao(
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

function validarDestinoSugerido(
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
    throw new ErroPlanoPublicacao(
      `O destino ${destino} não está autorizado para publicação.`,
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
      throw new ErroPlanoPublicacao(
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
    throw new ErroPlanoPublicacao(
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

  const manifesto =
    await lerJson(
      path.join(
        pastaPreview,
        "manifest.json",
      ),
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
      path.join(
        pastaPreview,
        "especificacao.json",
      ),
      {
        codigoNaoEncontrado:
          "especificacao_nao_encontrada",

        mensagemNaoEncontrado:
          "A especificação do preview não foi encontrada.",

        codigoInvalido:
          "especificacao_corrompida",

        mensagemInvalido:
          "A especificação do preview está corrompida.",
      },
    );

  if (
    manifesto.previewId !==
    id
  ) {
    throw new ErroPlanoPublicacao(
      "O identificador do manifesto não corresponde ao preview.",
      {
        status:
          409,

        codigo:
          "manifesto_incompativel",
      },
    );
  }

  if (
    manifesto.publicado ===
    true
  ) {
    throw new ErroPlanoPublicacao(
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
    throw new ErroPlanoPublicacao(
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
    manifesto,
    especificacao,
  };
}

async function analisarArquivoNormal(
  pastaPreview,
  arquivo,
) {
  const caminhoOrigem =
    normalizarCaminhoRelativo(
      arquivo.caminho,
    );

  const destino =
    validarDestinoSugerido(
      arquivo.destinoSugerido,
    );

  const origemCompleta =
    garantirCaminhoInterno(
      pastaPreview,
      caminhoOrigem,
    );

  const destinoCompleto =
    garantirCaminhoInterno(
      raizProjeto,
      destino,
    );

  let conteudoOrigem;

  try {
    conteudoOrigem =
      await fs.readFile(
        origemCompleta,
      );
  } catch (error) {
    if (
      error.code ===
      "ENOENT"
    ) {
      return {
        tipo:
          "COPIAR_ARQUIVO",

        origem:
          caminhoOrigem,

        destino,

        status:
          "CONFLITO",

        motivo:
          "O arquivo não existe dentro do preview.",
      };
    }

    throw error;
  }

  if (
    !await caminhoExiste(
      destinoCompleto,
    )
  ) {
    return {
      tipo:
        "COPIAR_ARQUIVO",

      origem:
        caminhoOrigem,

      destino,

      status:
        "NOVO",

      hashOrigem:
        calcularHash(
          conteudoOrigem,
        ),

      motivo:
        "O arquivo ainda não existe no projeto.",
    };
  }

  const estatisticas =
    await fs.lstat(
      destinoCompleto,
    );

  if (
    estatisticas.isSymbolicLink() ||
    !estatisticas.isFile()
  ) {
    return {
      tipo:
        "COPIAR_ARQUIVO",

      origem:
        caminhoOrigem,

      destino,

      status:
        "CONFLITO",

      motivo:
        "O destino existe, mas não é um arquivo comum.",
    };
  }

  const conteudoDestino =
    await fs.readFile(
      destinoCompleto,
    );

  const hashOrigem =
    calcularHash(
      conteudoOrigem,
    );

  const hashDestino =
    calcularHash(
      conteudoDestino,
    );

  if (
    hashOrigem ===
    hashDestino
  ) {
    return {
      tipo:
        "COPIAR_ARQUIVO",

      origem:
        caminhoOrigem,

      destino,

      status:
        "IDENTICO",

      hashOrigem,

      hashDestino,

      motivo:
        "O arquivo já existe e possui o mesmo conteúdo.",
    };
  }

  return {
    tipo:
      "COPIAR_ARQUIVO",

    origem:
      caminhoOrigem,

    destino,

    status:
      "CONFLITO",

    hashOrigem,

    hashDestino,

    motivo:
      "Já existe um arquivo diferente neste destino.",
  };
}

async function analisarModeloPrisma(
  pastaPreview,
  arquivo,
  especificacao,
) {
  const origem =
    normalizarCaminhoRelativo(
      arquivo.caminho,
    );

  const origemCompleta =
    garantirCaminhoInterno(
      pastaPreview,
      origem,
    );

  const schemaCompleto =
    garantirCaminhoInterno(
      raizProjeto,
      destinoSchemaPrisma,
    );

  let fragmento;

  try {
    fragmento =
      await fs.readFile(
        origemCompleta,
        "utf8",
      );
  } catch (error) {
    if (
      error.code ===
      "ENOENT"
    ) {
      return {
        tipo:
          "ADICIONAR_MODELO_PRISMA",

        origem,

        destino:
          destinoSchemaPrisma,

        status:
          "CONFLITO",

        motivo:
          "O fragmento Prisma não foi encontrado no preview.",
      };
    }

    throw error;
  }

  if (
    !await caminhoExiste(
      schemaCompleto,
    )
  ) {
    return {
      tipo:
        "ADICIONAR_MODELO_PRISMA",

      origem,

      destino:
        destinoSchemaPrisma,

      status:
        "CONFLITO",

      motivo:
        "O schema.prisma principal não foi encontrado.",
    };
  }

  const schemaAtual =
    await fs.readFile(
      schemaCompleto,
      "utf8",
    );

  const nomeModelo =
    String(
      especificacao.modelo
        ?.nome ||
      "",
    );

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
    return {
      tipo:
        "ADICIONAR_MODELO_PRISMA",

      origem,

      destino:
        destinoSchemaPrisma,

      status:
        "CONFLITO",

      motivo:
        `O modelo Prisma ${nomeModelo} já existe no schema principal.`,
    };
  }

  return {
    tipo:
      "ADICIONAR_MODELO_PRISMA",

    origem,

    destino:
      destinoSchemaPrisma,

    status:
      "NOVO",

    hashOrigem:
      calcularHash(
        fragmento,
      ),

    motivo:
      `O modelo ${nomeModelo} será acrescentado ao schema.prisma.`,
  };
}

function montarResumo(
  operacoes,
) {
  const contar =
    (
      status,
    ) =>
      operacoes.filter(
        (
          operacao,
        ) =>
          operacao.status ===
          status,
      ).length;

  return {
    totalOperacoes:
      operacoes.length,

    novos:
      contar(
        "NOVO",
      ),

    identicos:
      contar(
        "IDENTICO",
      ),

    pendentesIntegracao:
      contar(
        "PENDENTE",
      ),

    jaIntegrados:
      contar(
        "JA_INTEGRADO",
      ),

    conflitos:
      contar(
        "CONFLITO",
      ),
  };
}

export async function planejarPublicacaoPreview(
  previewId,
) {
  const {
    id,
    pastaPreview,
    manifesto,
    especificacao,
  } =
    await carregarPreview(
      previewId,
    );

  const operacoesArquivos =
    [];

  for (
    const arquivo of manifesto
      .arquivos
  ) {
    if (
      !arquivo ||
      !arquivo.caminho ||
      !arquivo.destinoSugerido
    ) {
      continue;
    }

    if (
      arquivo.destinoSugerido ===
      destinoSchemaPrisma
    ) {
      operacoesArquivos.push(
        await analisarModeloPrisma(
          pastaPreview,
          arquivo,
          especificacao,
        ),
      );

      continue;
    }

    operacoesArquivos.push(
      await analisarArquivoNormal(
        pastaPreview,
        arquivo,
      ),
    );
  }

  let operacoesIntegracao;

  try {
    operacoesIntegracao =
      await analisarIntegracaoRegistrosPublicados(
        especificacao,
      );
  } catch (error) {
    throw new ErroPlanoPublicacao(
      error.message ||
      "Não foi possível analisar os registros centrais.",
      {
        status:
          error.status ||
          500,

        codigo:
          error.codigo ||
          "erro_analise_registros",

        detalhes:
          error.detalhes ||
          [],
      },
    );
  }

  const operacoes = [
    ...operacoesArquivos,
    ...operacoesIntegracao,
  ];

  const resumo =
    montarResumo(
      operacoes,
    );

  return {
    sucesso:
      true,

    plano: {
      previewId:
        id,

      criadoEm:
        new Date()
          .toISOString(),

      modulo: {
        nome:
          especificacao.nome,

        titulo:
          especificacao.titulo,

        rota:
          especificacao.rota,

        modelo:
          especificacao.modelo
            .nome,

        tabela:
          especificacao.modelo
            .tabela,
      },

      podePublicar:
        resumo.conflitos ===
        0,

      resumo,

      operacoes,
    },
  };
}