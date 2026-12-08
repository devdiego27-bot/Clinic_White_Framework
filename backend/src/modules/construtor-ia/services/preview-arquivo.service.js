import fs from "node:fs/promises";
import path from "node:path";

import {
  fileURLToPath,
} from "node:url";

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

const limiteArquivoBytes =
  1024 * 1024;

export class ErroLeituraArquivoPreview extends Error {
  constructor(
    mensagem,
    {
      status = 400,
      codigo = "erro_leitura_preview",
    } = {},
  ) {
    super(
      mensagem,
    );

    this.name =
      "ErroLeituraArquivoPreview";

    this.status =
      status;

    this.codigo =
      codigo;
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
    throw new ErroLeituraArquivoPreview(
      "O identificador do preview é inválido.",
      {
        status:
          400,

        codigo:
          "preview_id_invalido",
      },
    );
  }

  return id;
}

function normalizarCaminhoArquivo(
  caminho,
) {
  const normalizado =
    String(
      caminho || "",
    )
      .trim()
      .replaceAll(
        "\\",
        "/",
      );

  if (!normalizado) {
    throw new ErroLeituraArquivoPreview(
      "Informe o caminho do arquivo.",
      {
        status:
          400,

        codigo:
          "caminho_nao_informado",
      },
    );
  }

  if (
    path.posix.isAbsolute(
      normalizado,
    )
  ) {
    throw new ErroLeituraArquivoPreview(
      "O caminho informado não é permitido.",
      {
        status:
          400,

        codigo:
          "caminho_absoluto_bloqueado",
      },
    );
  }

  const partes =
    normalizado.split(
      "/",
    );

  if (
    partes.some(
      (
        parte,
      ) =>
        !parte ||
        parte ===
          "." ||
        parte ===
          "..",
    )
  ) {
    throw new ErroLeituraArquivoPreview(
      "O caminho informado contém segmentos inválidos.",
      {
        status:
          400,

        codigo:
          "caminho_inseguro",
      },
    );
  }

  return normalizado;
}

function garantirCaminhoInterno(
  pastaPreview,
  caminhoRelativo,
) {
  const base =
    path.resolve(
      pastaPreview,
    );

  const destino =
    path.resolve(
      base,
      caminhoRelativo,
    );

  if (
    destino !==
      base &&
    !destino.startsWith(
      `${base}${path.sep}`,
    )
  ) {
    throw new ErroLeituraArquivoPreview(
      "Foi detectada uma tentativa de acessar um arquivo externo ao preview.",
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

function identificarLinguagem(
  caminhoArquivo,
) {
  const extensao =
    path
      .extname(
        caminhoArquivo,
      )
      .toLowerCase();

  const linguagens = {
    ".js":
      "javascript",

    ".mjs":
      "javascript",

    ".ts":
      "typescript",

    ".tsx":
      "typescript",

    ".json":
      "json",

    ".prisma":
      "prisma",

    ".css":
      "css",

    ".html":
      "html",

    ".md":
      "markdown",

    ".sql":
      "sql",
  };

  return (
    linguagens[
      extensao
    ] ||
    "texto"
  );
}

async function lerManifesto(
  pastaPreview,
) {
  const caminhoManifesto =
    garantirCaminhoInterno(
      pastaPreview,
      "manifest.json",
    );

  let conteudo;

  try {
    conteudo =
      await fs.readFile(
        caminhoManifesto,
        "utf8",
      );
  } catch (error) {
    if (
      error.code ===
      "ENOENT"
    ) {
      throw new ErroLeituraArquivoPreview(
        "O preview informado não foi encontrado.",
        {
          status:
            404,

          codigo:
            "preview_nao_encontrado",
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
    throw new ErroLeituraArquivoPreview(
      "O manifesto do preview está corrompido.",
      {
        status:
          500,

        codigo:
          "manifesto_invalido",
      },
    );
  }
}

function localizarArquivoManifesto(
  manifesto,
  caminho,
) {
  if (
    !Array.isArray(
      manifesto.arquivos,
    )
  ) {
    throw new ErroLeituraArquivoPreview(
      "O manifesto não possui uma lista válida de arquivos.",
      {
        status:
          500,

        codigo:
          "manifesto_sem_arquivos",
      },
    );
  }

  return manifesto
    .arquivos
    .find(
      (
        arquivo,
      ) =>
        arquivo?.caminho ===
        caminho,
    );
}

export async function lerArquivoPreview(
  previewId,
  caminhoInformado,
) {
  const id =
    validarPreviewId(
      previewId,
    );

  const caminho =
    normalizarCaminhoArquivo(
      caminhoInformado,
    );

  const pastaPreview =
    garantirCaminhoInterno(
      raizPreviews,
      id,
    );

  const manifesto =
    await lerManifesto(
      pastaPreview,
    );

  const arquivoManifesto =
    localizarArquivoManifesto(
      manifesto,
      caminho,
    );

  if (!arquivoManifesto) {
    throw new ErroLeituraArquivoPreview(
      "O arquivo informado não pertence a este preview.",
      {
        status:
          404,

        codigo:
          "arquivo_nao_encontrado_no_manifesto",
      },
    );
  }

  const caminhoCompleto =
    garantirCaminhoInterno(
      pastaPreview,
      caminho,
    );

  let estatisticas;

  try {
    estatisticas =
      await fs.lstat(
        caminhoCompleto,
      );
  } catch (error) {
    if (
      error.code ===
      "ENOENT"
    ) {
      throw new ErroLeituraArquivoPreview(
        "O arquivo do preview não foi encontrado.",
        {
          status:
            404,

          codigo:
            "arquivo_preview_nao_encontrado",
        },
      );
    }

    throw error;
  }

  if (
    estatisticas.isSymbolicLink()
  ) {
    throw new ErroLeituraArquivoPreview(
      "Links simbólicos não podem ser lidos pelo Construtor IA.",
      {
        status:
          403,

        codigo:
          "link_simbolico_bloqueado",
      },
    );
  }

  if (
    !estatisticas.isFile()
  ) {
    throw new ErroLeituraArquivoPreview(
      "O caminho informado não representa um arquivo.",
      {
        status:
          400,

        codigo:
          "caminho_nao_e_arquivo",
      },
    );
  }

  if (
    estatisticas.size >
    limiteArquivoBytes
  ) {
    throw new ErroLeituraArquivoPreview(
      "O arquivo ultrapassa o limite de 1 MB para visualização.",
      {
        status:
          413,

        codigo:
          "arquivo_muito_grande",
      },
    );
  }

  const conteudo =
    await fs.readFile(
      caminhoCompleto,
      "utf8",
    );

  return {
    previewId:
      id,

    caminho,

    destinoSugerido:
      arquivoManifesto
        .destinoSugerido ??
      null,

    tamanhoBytes:
      estatisticas.size,

    linguagem:
      identificarLinguagem(
        caminho,
      ),

    conteudo,
  };
}