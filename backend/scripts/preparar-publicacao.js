import "dotenv/config";

import fs from "node:fs/promises";
import path from "node:path";

import {
  fileURLToPath,
} from "node:url";

import {
  prepararPublicacaoPreview,
} from "../src/modules/construtor-ia/services/publicacao-preparada.service.js";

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
  let itens;

  try {
    itens =
      await fs.readdir(
        pastaPreviews,
        {
          withFileTypes:
            true,
        },
      );
  } catch (error) {
    if (
      error.code ===
      "ENOENT"
    ) {
      throw new Error(
        "A pasta de previews não foi encontrada. Gere uma pré-visualização primeiro.",
      );
    }

    throw error;
  }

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
      "Nenhum preview foi encontrado. Gere uma pré-visualização primeiro.",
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

function obterArgumentosUsuario() {
  /*
   * process.argv contém:
   *
   * índice 0: caminho do node.exe;
   * índice 1: caminho deste script;
   * índice 2 em diante: argumentos informados pelo usuário.
   */
  return process.argv.slice(
    2,
  );
}

async function executar() {
  try {
    const argumentos =
      obterArgumentosUsuario();

    const confirmou =
      argumentos.includes(
        "--confirmar",
      );

    if (!confirmou) {
      throw new Error(
        "Use --confirmar para autorizar a preparação real dos arquivos.",
      );
    }

    const argumentosSemOpcoes =
      argumentos.filter(
        (
          argumento,
        ) =>
          argumento !==
          "--confirmar",
      );

    if (
      argumentosSemOpcoes.length >
      1
    ) {
      throw new Error(
        "Informe no máximo um identificador de preview.",
      );
    }

    const previewId =
      argumentosSemOpcoes[0] ||
      await localizarPreviewMaisRecente();

    console.log(
      `Preparando preview: ${previewId}`,
    );

    const resultado =
      await prepararPublicacaoPreview(
        previewId,
        {
          confirmacao:
            `PREPARAR ${previewId}`,

          usuario: {
            id:
              "script-local",

            nome:
              "Script local",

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
              error instanceof Error
                ? error.name
                : "Erro",

            codigo:
              error?.codigo ??
              "erro_desconhecido",

            mensagem:
              error instanceof Error
                ? error.message
                : "Ocorreu um erro desconhecido.",

            detalhes:
              error?.detalhes ??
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
}

void executar();