import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import dotenv from "dotenv";
import { validarAcaoNoAmbiente, validarConfiguracaoProducao } from "../src/config/ambiente.js";

const raiz = path.resolve(
  path.dirname(
    fileURLToPath(import.meta.url),
  ),
  "..",
);

const arquivoEnvProducao =
  path.join(
    raiz,
    ".env.production",
  );

/*
 * Local:
 *   usa backend/.env.production se existir.
 *
 * Nuvem:
 *   Railway injeta as variaveis diretamente no processo.
 *
 * Nunca sobrescrever variaveis ja fornecidas pelo ambiente.
 */
if (
  existsSync(
    arquivoEnvProducao,
  )
) {
  dotenv.config({
    path:
      arquivoEnvProducao,

    override:
      false,

    quiet:
      true,
  });
}
const acao = process.argv[2];
if (!["migrate", "status", "bootstrap", "server"].includes(acao)) throw new Error("PRODUCAO_BLOQUEADA: acao desconhecida.");
const banco = validarConfiguracaoProducao(process.env);
validarAcaoNoAmbiente(acao === "bootstrap" ? "bootstrap" : "migrate deploy", process.env);
console.log(`AMBIENTE_PRODUCAO_VALIDADO ambiente=production host=${banco.host} database=${banco.database} schema=${banco.schema}`);

if (acao === "migrate" && process.env.CONFIRM_PRODUCTION_MIGRATION !== "APLICAR_MIGRATIONS_PRODUCAO") throw new Error("PRODUCAO_BLOQUEADA: defina CONFIRM_PRODUCTION_MIGRATION=APLICAR_MIGRATIONS_PRODUCAO para confirmar.");
if (acao === "bootstrap" && process.env.CONFIRM_PRODUCTION_BOOTSTRAP !== "CRIAR_ADMIN_PRODUCAO") throw new Error("PRODUCAO_BLOQUEADA: defina CONFIRM_PRODUCTION_BOOTSTRAP=CRIAR_ADMIN_PRODUCAO para confirmar.");

const executar = (argumentos) => new Promise((resolve, reject) => {
  const filho = spawn(process.execPath, argumentos, { cwd: raiz, env: process.env, stdio: "inherit", shell: false });
  filho.on("error", reject);
  filho.on("exit", (codigo) => codigo === 0 ? resolve() : reject(new Error(`Comando encerrou com codigo ${codigo}.`)));
});

if (acao === "status") await executar(["node_modules/prisma/build/index.js", "migrate", "status"]);
if (acao === "bootstrap") await executar(["scripts/bootstrap-producao.mjs"]);
if (acao === "server") await executar(["src/server.js"]);
if (acao === "migrate") {
  await executar(["node_modules/prisma/build/index.js", "migrate", "deploy"]);
  await executar(["node_modules/prisma/build/index.js", "migrate", "status"]);
}
