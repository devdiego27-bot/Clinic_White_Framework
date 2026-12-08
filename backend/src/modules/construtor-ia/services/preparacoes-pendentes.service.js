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

const raizBackups =
  path.join(
    raizProjeto,
    ".ai-builder",
    "backups",
  );

const raizPreviews =
  path.join(
    raizProjeto,
    ".ai-builder",
    "previews",
  );

const raizPublicacoes =
  path.join(
    raizProjeto,
    ".ai-builder",
    "publicacoes",
  );

function identificadorValido(
  valor,
) {
  return (
    typeof valor ===
      "string" &&
    /^[a-z0-9][a-z0-9-]{5,149}$/i.test(
      valor,
    )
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

async function lerJsonOpcional(
  caminho,
) {
  try {
    const conteudo =
      await fs.readFile(
        caminho,
        "utf8",
      );

    return JSON.parse(
      conteudo,
    );
  } catch {
    return null;
  }
}

async function listarDiretorios(
  caminho,
) {
  try {
    const entradas =
      await fs.readdir(
        caminho,
        {
          withFileTypes:
            true,
        },
      );

    return entradas.filter(
      (
        entrada,
      ) =>
        entrada.isDirectory(),
    );
  } catch (error) {
    if (
      error?.code ===
      "ENOENT"
    ) {
      return [];
    }

    throw error;
  }
}

async function listarArquivosJson(
  caminho,
) {
  try {
    const entradas =
      await fs.readdir(
        caminho,
        {
          withFileTypes:
            true,
        },
      );

    return entradas.filter(
      (
        entrada,
      ) =>
        entrada.isFile() &&
        entrada.name
          .toLowerCase()
          .endsWith(
            ".json",
          ),
    );
  } catch (error) {
    if (
      error?.code ===
      "ENOENT"
    ) {
      return [];
    }

    throw error;
  }
}

async function carregarPublicacoesRegistradas() {
  const preparacoes =
    new Set();

  const previews =
    new Set();

  const arquivos =
    await listarArquivosJson(
      raizPublicacoes,
    );

  for (
    const arquivo of
    arquivos
  ) {
    const conteudo =
      await lerJsonOpcional(
        path.join(
          raizPublicacoes,
          arquivo.name,
        ),
      );

    const publicacao =
      conteudo?.publicacao ??
      conteudo;

    if (
      identificadorValido(
        publicacao
          ?.preparacaoId,
      )
    ) {
      preparacoes.add(
        publicacao.preparacaoId,
      );
    }

    if (
      identificadorValido(
        publicacao
          ?.previewId,
      )
    ) {
      previews.add(
        publicacao.previewId,
      );
    }
  }

  return {
    preparacoes,
    previews,
  };
}

function estadoPublicado(
  manifesto,
) {
  return (
    manifesto?.publicado ===
      true ||
    manifesto?.estadoPublicacao ===
      "PUBLICADO" ||
    manifesto?.estadoPublicacao ===
      "PUBLICADO_RECUPERADO"
  );
}

function criarModulo(
  resultado,
  manifesto,
) {
  const modulo =
    resultado?.modulo ??
    manifesto?.modulo;

  if (
    !modulo ||
    typeof modulo !==
      "object"
  ) {
    return null;
  }

  return {
    nome:
      String(
        modulo.nome ||
        "",
      ),

    titulo:
      String(
        modulo.titulo ||
        modulo.nome ||
        "Módulo sem título",
      ),

    rota:
      String(
        modulo.rota ||
        "",
      ),

    modelo:
      String(
        modulo.modelo ||
        "",
      ),

    tabela:
      String(
        modulo.tabela ||
        "",
      ),
  };
}

export async function listarPreparacoesPendentes() {
  const publicacoes =
    await carregarPublicacoesRegistradas();

  const diretorios =
    await listarDiretorios(
      raizBackups,
    );

  const itens =
    [];

  for (
    const diretorio of
    diretorios
  ) {
    const preparacaoId =
      diretorio.name;

    if (
      !identificadorValido(
        preparacaoId,
      )
    ) {
      continue;
    }

    const pastaBackup =
      path.join(
        raizBackups,
        preparacaoId,
      );

    const backup =
      await lerJsonOpcional(
        path.join(
          pastaBackup,
          "backup.json",
        ),
      );

    if (
      !backup ||
      backup.desfeito ===
        true ||
      backup.publicado ===
        true
    ) {
      continue;
    }

    const previewId =
      String(
        backup.previewId ||
        "",
      );

    if (
      !identificadorValido(
        previewId,
      )
    ) {
      continue;
    }

    if (
      publicacoes
        .preparacoes
        .has(
          preparacaoId,
        ) ||
      publicacoes
        .previews
        .has(
          previewId,
        )
    ) {
      continue;
    }

    const pastaPreview =
      path.join(
        raizPreviews,
        previewId,
      );

    const caminhoManifesto =
      path.join(
        pastaPreview,
        "manifest.json",
      );

    if (
      !await caminhoExiste(
        caminhoManifesto,
      )
    ) {
      continue;
    }

    const manifesto =
      await lerJsonOpcional(
        caminhoManifesto,
      );

    if (
      !manifesto ||
      estadoPublicado(
        manifesto,
      )
    ) {
      continue;
    }

    if (
      manifesto.preparado !==
        true ||
      manifesto.preparacaoId !==
        preparacaoId
    ) {
      continue;
    }

    const resultado =
      await lerJsonOpcional(
        path.join(
          pastaBackup,
          "resultado.json",
        ),
      );

    const modulo =
      criarModulo(
        resultado,
        manifesto,
      );

    if (
      !modulo
    ) {
      continue;
    }

    const bancoMigrado =
      manifesto.bancoMigrado ===
      true;

    itens.push({
      preparacaoId,

      previewId,

      criadoEm:
        backup.criadoEm ??
        null,

      preparadoEm:
        resultado?.preparadoEm ??
        manifesto.preparadoEm ??
        backup.criadoEm ??
        null,

      modulo,

      totalAlteracoes:
        Number(
          resultado?.totalAlteracoes ??
          backup.arquivos?.length ??
          0,
        ),

      proximaEtapa:
        resultado?.proximaEtapa ??
        "Concluir ou desfazer a preparação.",

      estadoPublicacao:
        manifesto.estadoPublicacao ??
        "ARQUIVOS_PREPARADOS",

      bancoMigrado,

      moduloAtivado:
        manifesto.moduloAtivado ===
        true,

      podeDesfazer:
        !bancoMigrado,

      ultimaFalhaConclusao:
        manifesto.ultimaFalhaConclusao ??
        null,
    });
  }

  itens.sort(
    (
      primeiro,
      segundo,
    ) => {
      const dataPrimeiro =
        new Date(
          primeiro.preparadoEm ||
          primeiro.criadoEm ||
          0,
        ).getTime();

      const dataSegundo =
        new Date(
          segundo.preparadoEm ||
          segundo.criadoEm ||
          0,
        ).getTime();

      return (
        dataSegundo -
        dataPrimeiro
      );
    },
  );

  return {
    sucesso:
      true,

    total:
      itens.length,

    itens,
  };
}
