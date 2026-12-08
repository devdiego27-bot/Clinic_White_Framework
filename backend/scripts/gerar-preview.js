import "dotenv/config";

import fs from "node:fs/promises";
import path from "node:path";

import {
  gerarPreviewModulo,
} from "../src/modules/construtor-ia/services/preview.service.js";

const caminhoInformado =
  process.argv[2] ??
  "../.ai-builder/especificacoes/convenios.exemplo.json";

async function executar() {
  try {
    const caminhoCompleto =
      path.resolve(
        process.cwd(),
        caminhoInformado,
      );

    const conteudo =
      await fs.readFile(
        caminhoCompleto,
        "utf8",
      );

    const especificacao =
      JSON.parse(
        conteudo,
      );

    const resultado =
      await gerarPreviewModulo(
        especificacao,
        {
          usuario: {
            id:
              "teste-local",

            nome:
              "Teste local",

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
              error.name,

            codigo:
              error.codigo ??
              "erro_desconhecido",

            mensagem:
              error.message,

            detalhes:
              error.detalhes ??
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