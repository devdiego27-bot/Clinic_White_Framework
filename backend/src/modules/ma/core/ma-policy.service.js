const HOSTS_LOCAIS =
  new Set([
    "127.0.0.1",
    "localhost",
    "::1",
  ]);

function flagAtiva(nome) {
  return [
    "true",
    "1",
    "yes",
    "sim",
  ].includes(
    String(
      process.env[nome] ?? "",
    )
      .trim()
      .toLowerCase(),
  );
}

function verificarUrlLocal(valor) {
  try {
    const url =
      new URL(valor);

    return HOSTS_LOCAIS.has(
      url.hostname,
    );
  } catch {
    return false;
  }
}

export function obterPoliticaMa() {
  const ollama =
    String(
      process.env.OLLAMA_BASE_URL ||
      "http://127.0.0.1:11434",
    );

  return Object.freeze({
    enabled:
      flagAtiva("MA_ENABLED"),

    actionsEnabled:
      flagAtiva(
        "MA_ACTIONS_ENABLED",
      ),

    voiceEnabled:
      flagAtiva(
        "MA_VOICE_ENABLED",
      ),

    externalProvidersEnabled:
      flagAtiva(
        "MA_EXTERNAL_PROVIDERS_ENABLED",
      ),

    providerLocal:
      verificarUrlLocal(ollama),

    acessoDiretoBanco:
      false,

    sql:
      false,

    shell:
      false,

    alterarPermissoes:
      false,
  });
}

export function validarPoliticaMa() {
  const politica =
    obterPoliticaMa();

  if (!politica.enabled) {
    const erro =
      new Error("MA_DESABILITADA");

    erro.statusCode = 503;

    throw erro;
  }

  if (
    politica.externalProvidersEnabled
  ) {
    const erro =
      new Error(
        "MA_PROVIDER_EXTERNO_BLOQUEADO",
      );

    erro.statusCode = 503;

    throw erro;
  }

  if (!politica.providerLocal) {
    const erro =
      new Error(
        "MA_PROVIDER_NAO_LOCAL",
      );

    erro.statusCode = 503;

    throw erro;
  }

  return politica;
}
