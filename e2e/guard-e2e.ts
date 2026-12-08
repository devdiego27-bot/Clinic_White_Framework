import dotenv from "dotenv";
import path from "node:path";

import {
  fileURLToPath,
} from "node:url";

const arquivoAtual =
  fileURLToPath(
    import.meta.url,
  );

const diretorioAtual =
  path.dirname(
    arquivoAtual,
  );

dotenv.config({
  path:
    path.resolve(
      diretorioAtual,
      ".env",
    ),

  override:
    false,
});

const ambiente =
  String(
    process.env.APP_ENV || "",
  )
    .trim()
    .toLowerCase();

if (
  ambiente ===
  "production"
) {
  throw new Error(
    "E2E_BLOQUEADO: APP_ENV=production nunca pode executar Playwright.",
  );
}

const urls = [
  process.env
    .PLAYWRIGHT_BASE_URL,

  process.env
    .E2E_API_URL,
]
  .filter(Boolean);

for (
  const valor of urls
) {
  const url =
    new URL(
      valor,
    );

  if (
    ![
      "localhost",
      "127.0.0.1",
      "::1",
    ].includes(
      url.hostname,
    )
  ) {
    throw new Error(
      "E2E_BLOQUEADO: baseURL/API deve apontar exclusivamente para ambiente local.",
    );
  }
}

export const E2E_SEGURO =
  true;