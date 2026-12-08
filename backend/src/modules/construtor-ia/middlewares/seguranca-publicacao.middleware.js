import fs from "node:fs/promises";
import path from "node:path";

import {
  fileURLToPath,
} from "node:url";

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
  } catch (
    error
  ) {
    if (
      error.code ===
      "ENOENT"
    ) {
      return null;
    }

    throw error;
  }
}

export async function bloquearDesfazerPublicacaoMigrada(
  request,
  response,
  next,
) {
  try {
    const preparacaoId =
      String(
        request.params
          .preparacaoId ||
        "",
      ).trim();

    if (
      !/^[a-z0-9][a-z0-9-]{5,149}$/i.test(
        preparacaoId,
      )
    ) {
      return next();
    }

    const backup =
      await lerJsonOpcional(
        path.join(
          raizBackups,
          preparacaoId,
          "backup.json",
        ),
      );

    if (
      !backup
    ) {
      return next();
    }

    const previewId =
      String(
        backup.previewId ||
        "",
      ).trim();

    const manifesto =
      previewId
        ? await lerJsonOpcional(
            path.join(
              raizPreviews,
              previewId,
              "manifest.json",
            ),
          )
        : null;

    const estado =
      manifesto
        ?.estadoPublicacao ??
      null;

    const possuiMigration =
      Boolean(
        backup.migration ||
        manifesto?.migration,
      );

    const publicado =
      backup.publicado ===
        true ||
      manifesto?.publicado ===
        true ||
      manifesto?.bancoMigrado ===
        true ||
      manifesto?.moduloAtivado ===
        true ||
      possuiMigration ||
      estado ===
        "PUBLICADO" ||
      estado ===
        "PUBLICADO_RECUPERADO";

    if (
      !publicado
    ) {
      return next();
    }

    return response
      .status(409)
      .json({
        sucesso:
          false,

        desfazer:
          null,

        erro: {
          codigo:
            "publicacao_nao_pode_ser_desfeita_automaticamente",

          mensagem:
            "Esta preparação já possui publicação ou migration aplicada. A restauração automática foi bloqueada para evitar inconsistência entre o código e o banco.",

          detalhes: [
            {
              publicacaoId:
                backup.publicacaoId ??
                manifesto?.publicacaoId ??
                null,

              migration:
                backup.migration ??
                manifesto?.migration ??
                null,

              estadoPublicacao:
                estado,
            },
          ],
        },
      });
  } catch (
    error
  ) {
    return next(
      error,
    );
  }
}