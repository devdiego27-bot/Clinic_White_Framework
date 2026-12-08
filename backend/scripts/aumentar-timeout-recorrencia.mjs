import fs from "node:fs";
import path from "node:path";

const caminhoController = path.resolve(
  "src",
  "controllers",
  "contas-pagar.controller.js",
);

if (!fs.existsSync(caminhoController)) {
  console.error(
    `Controller não encontrado: ${caminhoController}`,
  );

  process.exit(1);
}

const conteudoOriginal = fs.readFileSync(
  caminhoController,
  "utf8",
);

const inicioBloco = conteudoOriginal.indexOf(
  "const contasCriadas =",
);

if (inicioBloco === -1) {
  console.error(
    "O bloco de criação das contas recorrentes não foi encontrado.",
  );

  process.exit(1);
}

const fimBloco = conteudoOriginal.indexOf(
  "return response",
  inicioBloco,
);

if (fimBloco === -1) {
  console.error(
    "Não foi possível identificar o final do bloco de recorrência.",
  );

  process.exit(1);
}

const blocoAtual = conteudoOriginal.slice(
  inicioBloco,
  fimBloco,
);

if (
  /timeout\s*:\s*60000/.test(
    blocoAtual,
  )
) {
  console.log(
    "O timeout de recorrência já está configurado.",
  );

  process.exit(0);
}

const expressaoFechamento =
  /return resultado;\s*\r?\n\s*},\s*\r?\n\s*\);/;

if (
  !expressaoFechamento.test(
    blocoAtual,
  )
) {
  console.error(
    "O fechamento da transação não foi encontrado no formato esperado.",
  );

  process.exit(1);
}

const blocoCorrigido = blocoAtual.replace(
  expressaoFechamento,
  `return resultado;
        },
        {
          maxWait: 15000,
          timeout: 60000,
        },
      );`,
);

const conteudoCorrigido =
  conteudoOriginal.slice(
    0,
    inicioBloco,
  ) +
  blocoCorrigido +
  conteudoOriginal.slice(
    fimBloco,
  );

const pastaBackup = path.resolve(
  "backups",
);

fs.mkdirSync(
  pastaBackup,
  {
    recursive: true,
  },
);

const identificador = new Date()
  .toISOString()
  .replace(
    /[:.]/g,
    "-",
  );

const caminhoBackup = path.join(
  pastaBackup,
  `contas-pagar-antes-timeout-${identificador}.controller.js`,
);

fs.copyFileSync(
  caminhoController,
  caminhoBackup,
);

fs.writeFileSync(
  caminhoController,
  conteudoCorrigido,
  "utf8",
);

console.log(
  "\n========================================",
);

console.log(
  "TIMEOUT DA RECORRÊNCIA CORRIGIDO",
);

console.log(
  "========================================",
);

console.log(
  "Tempo máximo da transação: 60 segundos",
);

console.log(
  "Tempo máximo de espera: 15 segundos",
);

console.log(
  `\nBackup criado em:\n${caminhoBackup}`,
);