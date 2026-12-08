import assert from "node:assert/strict";
import fs from "node:fs";

const fonte = fs.readFileSync(
  new URL(
    "../src/components/CadastroRapidoGlobal/index.tsx",
    import.meta.url,
  ),
  "utf8",
);

assert.doesNotMatch(
  fonte,
  /select\.labels/,
  "CadastroRapidoGlobal nao pode inferir cadastro pelo textContent integral do label/select.",
);

assert.match(
  fonte,
  /select\.dataset[\s\S]*?cadastroRapido/,
  "CadastroRapidoGlobal deve preservar suporte a declaracao explicita.",
);

console.log(
  "CADASTRO_RAPIDO_GLOBAL_SEM_FALSO_POSITIVO_OK",
);
