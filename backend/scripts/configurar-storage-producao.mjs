import path from "node:path";
import {
  fileURLToPath,
} from "node:url";

import dotenv from "dotenv";

import {
  garantirBucketClinico,
} from "../src/lib/storage-clinico.js";

const arquivoAtual =
  fileURLToPath(
    import.meta.url,
  );

const pastaScripts =
  path.dirname(
    arquivoAtual,
  );

const pastaBackend =
  path.resolve(
    pastaScripts,
    "..",
  );

dotenv.config({
  path:
    path.join(
      pastaBackend,
      ".env.production",
    ),

  override:
    true,
});

function falhar(
  mensagem,
) {
  throw new Error(
    `PRODUCAO_BLOQUEADA: ${mensagem}`,
  );
}

if (
  String(
    process.env.APP_ENV ||
    "",
  )
    .trim()
    .toLowerCase() !==
  "production"
) {
  falhar(
    "APP_ENV deve ser production.",
  );
}

if (
  String(
    process.env.NODE_ENV ||
    "",
  )
    .trim()
    .toLowerCase() !==
  "production"
) {
  falhar(
    "NODE_ENV deve ser production.",
  );
}

const supabaseUrl =
  String(
    process.env.SUPABASE_URL ||
    "",
  ).trim();

const databaseUrl =
  String(
    process.env.DATABASE_URL ||
    "",
  ).trim();

if (
  !supabaseUrl ||
  !databaseUrl
) {
  falhar(
    "SUPABASE_URL e DATABASE_URL sao obrigatorias.",
  );
}

let refStorage;

try {
  const url =
    new URL(
      supabaseUrl,
    );

  if (
    url.protocol !==
      "https:"
  ) {
    falhar(
      "SUPABASE_URL deve usar HTTPS.",
    );
  }

  refStorage =
    url.hostname
      .split(
        ".",
      )[0];
}
catch {
  falhar(
    "SUPABASE_URL invalida.",
  );
}

const refBanco =
  databaseUrl.match(
    /postgres\.([a-z0-9]+)(?=[:@])/i,
  )?.[1] ||
  databaseUrl.match(
    /([a-z0-9]{20})/i,
  )?.[1] ||
  null;

if (
  refBanco &&
  refStorage !==
    refBanco
) {
  falhar(
    "SUPABASE_URL e DATABASE_URL apontam para projetos diferentes.",
  );
}

if (
  supabaseUrl.includes(
    "dwifmbblcsmmlhwgllhv",
  ) ||
  databaseUrl.includes(
    "dwifmbblcsmmlhwgllhv",
  )
) {
  falhar(
    "Supabase development/legacy detectado.",
  );
}

const resultado =
  await garantirBucketClinico({
    criarSeAusente:
      true,
  });

console.log(
  "STORAGE_PRODUCAO_OK",
  {
    bucket:
      resultado.bucket,

    criado:
      resultado.criado,

    privado:
      resultado.privado,
  },
);
