import fs from "node:fs/promises";
import path from "node:path";

import {
  validarEspecificacaoModulo,
} from "../src/modules/construtor-ia/services/especificacao.service.js";

const caminhoInformado =
  process.argv[2];

if (!caminhoInformado) {
  console.error(
    "Informe o caminho do arquivo JSON que será validado.",
  );

  console.error(
    "Exemplo: node scripts/validar-especificacao.js ../.ai-builder/especificacoes/convenios.exemplo.json",
  );

  process.exit(
    1,
  );
}

const caminhoCompleto =
  path.resolve(
    process.cwd(),
    caminhoInformado,
  );

async function executar() {
  try {
    const conteudo =
      await fs.readFile(
        caminhoCompleto,
        "utf8",
      );

    let especificacao;

    try {
      especificacao =
        JSON.parse(
          conteudo,
        );
    } catch (error) {
      console.error(
        JSON.stringify(
          {
            sucesso:
              false,

            valida:
              false,

            especificacao:
              null,

            erros: [
              {
                caminho:
                  "arquivo",

                codigo:
                  "json_invalido",

                mensagem:
                  `O arquivo não contém um JSON válido: ${error.message}`,
              },
            ],
          },
          null,
          2,
        ),
      );

      process.exitCode =
        1;

      return;
    }

    const resultado =
      validarEspecificacaoModulo(
        especificacao,
      );

    console.log(
      JSON.stringify(
        resultado,
        null,
        2,
      ),
    );

    if (
      !resultado.valida
    ) {
      process.exitCode =
        1;
    }
  } catch (error) {
    console.error(
      JSON.stringify(
        {
          sucesso:
            false,

          valida:
            false,

          especificacao:
            null,

          erros: [
            {
              caminho:
                "arquivo",

              codigo:
                "falha_leitura",

              mensagem:
                error.message,
            },
          ],
        },
        null,
        2,
      ),
    );

    process.exitCode =
      1;
  }
}

executar();