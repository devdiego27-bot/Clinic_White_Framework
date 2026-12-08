import fs from "node:fs/promises";
import path from "node:path";

import {
  fileURLToPath,
} from "node:url";

import {
  planejarPublicacaoPreview,
} from "../src/modules/construtor-ia/services/plano-publicacao.service.js";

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

const pastaPreviews =
  path.join(
    raizProjeto,
    ".ai-builder",
    "previews",
  );

async function localizarPreviewMaisRecente() {
  const itens =
    await fs.readdir(
      pastaPreviews,
      {
        withFileTypes:
          true,
      },
    );

  const pastas =
    itens.filter(
      (
        item,
      ) =>
        item.isDirectory() &&
        !item.name.startsWith(
          ".",
        ),
    );

  if (
    pastas.length ===
    0
  ) {
    throw new Error(
      "Nenhum preview foi encontrado.",
    );
  }

  const candidatos =
    await Promise.all(
      pastas.map(
        async (
          pasta,
        ) => {
          const caminho =
            path.join(
              pastaPreviews,
              pasta.name,
            );

          const estatisticas =
            await fs.stat(
              caminho,
            );

          return {
            id:
              pasta.name,

            data:
              estatisticas.mtimeMs,
          };
        },
      ),
    );

  candidatos.sort(
    (
      primeiro,
      segundo,
    ) =>
      segundo.data -
      primeiro.data,
  );

  return candidatos[0].id;
}

async function executar() {
  try {
    const previewId =
      process.argv[2] ||
      await localizarPreviewMaisRecente();

    console.log(
      `Analisando preview: ${previewId}`,
    );

    const resultado =
      await planejarPublicacaoPreview(
        previewId,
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
              error.name,

            codigo:
              error.codigo ||
              "erro_desconhecido",

            mensagem:
              error.message,
          },
        },
        null,
        2,
      ),
    );

    process.exitCode =
      1;
  }
}

void executar();