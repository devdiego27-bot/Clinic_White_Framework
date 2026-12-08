const AMBIENTES = new Set([
  "development",
  "homologacao",
  "production",
]);

export const PROJECT_REF_DESENVOLVIMENTO =
  "dwifmbblcsmmlhwgllhv";

export const ACOES_PROIBIDAS_PRODUCAO =
  new Set([
    "migrate reset",
    "db push",
    "migrate dev",
    "seed-e2e",
    "e2e",
    "homologacao",
    "limpeza",
    "truncate",
    "reset-senha-teste",
  ]);

export function obterAmbiente(
  env = process.env,
) {
  const ambiente = String(
    env.APP_ENV || "development",
  )
    .trim()
    .toLowerCase();

  if (!AMBIENTES.has(ambiente)) {
    throw new Error(
      "APP_ENV deve ser development, homologacao ou production.",
    );
  }

  return ambiente;
}

export function analisarDatabaseUrl(valor) {
  if (!valor) {
    throw new Error(
      "DATABASE_URL nao foi configurada.",
    );
  }

  let url;

  try {
    url = new URL(valor);
  } catch {
    throw new Error(
      "DATABASE_URL e invalida.",
    );
  }

  if (
    ![
      "postgres:",
      "postgresql:",
    ].includes(url.protocol)
  ) {
    throw new Error(
      "DATABASE_URL deve apontar para PostgreSQL.",
    );
  }

  return {
    host: url.hostname,

    port:
      url.port ||
      "5432",

    database:
      decodeURIComponent(
        url.pathname.slice(1),
      ),

    usuario:
      decodeURIComponent(
        url.username,
      ),

    schema:
      url.searchParams.get("schema") ||
      "public",
  };
}

export function validarBancoProducao(
  env = process.env,
) {
  if (
    obterAmbiente(env) !==
    "production"
  ) {
    throw new Error(
      "APP_ENV deve ser production.",
    );
  }

  const banco =
    analisarDatabaseUrl(
      env.DATABASE_URL,
    );

  if (
    [
      "localhost",
      "127.0.0.1",
      "::1",
    ].includes(banco.host)
  ) {
    throw new Error(
      "PRODUCAO_BLOQUEADA: localhost nao e permitido.",
    );
  }

  if (
    banco.database ===
    "marcellaerp_homologacao"
  ) {
    throw new Error(
      "PRODUCAO_BLOQUEADA: banco de homologacao nao e permitido.",
    );
  }

  if (
    banco.usuario ===
    "marcellaerp_homologacao_user"
  ) {
    throw new Error(
      "PRODUCAO_BLOQUEADA: usuario de homologacao nao e permitido.",
    );
  }

  const urlCompleta =
    String(
      env.DATABASE_URL || "",
    );

  if (
    `${banco.host} ${urlCompleta}`.includes(
      PROJECT_REF_DESENVOLVIMENTO,
    )
  ) {
    throw new Error(
      "PRODUCAO_BLOQUEADA: Supabase development/legacy nao e permitido.",
    );
  }

  return banco;
}

export function validarAcaoNoAmbiente(
  acao,
  env = process.env,
) {
  const ambiente =
    obterAmbiente(env);

  if (
    ambiente ===
      "production" &&
    ACOES_PROIBIDAS_PRODUCAO.has(
      acao,
    )
  ) {
    throw new Error(
      `PRODUCAO_BLOQUEADA: a acao '${acao}' e proibida.`,
    );
  }

  return ambiente;
}

export function validarConfiguracaoProducao(
  env = process.env,
) {
  const banco =
    validarBancoProducao(env);

  const nodeEnv =
    String(
      env.NODE_ENV || "",
    )
      .trim()
      .toLowerCase();

  if (
    nodeEnv !==
    "production"
  ) {
    throw new Error(
      "PRODUCAO_BLOQUEADA: NODE_ENV deve ser production.",
    );
  }

  const jwt =
    String(
      env.JWT_SECRET || "",
    );

  if (
    jwt.length <
    32
  ) {
    throw new Error(
      "PRODUCAO_BLOQUEADA: JWT_SECRET exclusivo com ao menos 32 caracteres e obrigatorio.",
    );
  }

  const origens =
    String(
      env.CORS_ORIGINS || "",
    )
      .split(",")
      .map(
        (item) =>
          item.trim(),
      )
      .filter(Boolean);

  if (
    !origens.length ||
    origens.some(
      (origem) =>
        origem === "*" ||
        !/^https:\/\//i.test(
          origem,
        ),
    )
  ) {
    throw new Error(
      "PRODUCAO_BLOQUEADA: CORS_ORIGINS deve conter apenas origens HTTPS explicitas.",
    );
  }

  if (
    String(
      env.AI_BUILDER_ENABLED,
    ).toLowerCase() ===
      "true" ||
    String(
      env.AI_BUILDER_EXECUTION_ENABLED,
    ).toLowerCase() ===
      "true"
  ) {
    throw new Error(
      "PRODUCAO_BLOQUEADA: Construtor IA deve permanecer desabilitado.",
    );
  }

  return banco;
}