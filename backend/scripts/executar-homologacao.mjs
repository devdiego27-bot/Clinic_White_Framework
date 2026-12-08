import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";
import fs from "node:fs";
import dotenv from "dotenv";
import { validarAcaoNoAmbiente } from "../src/config/ambiente.js";

const raizBackend = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const arquivoAmbiente = path.join(raizBackend, ".env.homologacao");
const resultado = dotenv.config({ path: arquivoAmbiente, override: true, quiet: true });

function abortar(mensagem) {
  console.error(`HOMOLOGACAO_BLOQUEADA: ${mensagem}`);
  process.exit(2);
}

if (resultado.error) abortar("backend/.env.homologacao nao foi encontrado.");
if (process.env.APP_ENV !== "homologacao") abortar("APP_ENV deve ser homologacao.");
try { validarAcaoNoAmbiente("homologacao", process.env); } catch (error) { abortar(error.message); }
if (!process.env.DATABASE_URL) abortar("DATABASE_URL de homologacao nao foi configurada.");

let banco;
try {
  banco = new URL(process.env.DATABASE_URL);
} catch {
  abortar("DATABASE_URL de homologacao e invalida.");
}

const hostLocal = new Set(["localhost", "127.0.0.1", "::1"]);
if (banco.protocol !== "postgresql:" && banco.protocol !== "postgres:") abortar("o datasource deve ser PostgreSQL.");
if (!hostLocal.has(banco.hostname)) abortar("o host deve ser exclusivamente local.");
if ((banco.port || "5432") !== "5432") abortar("a porta deve ser 5432.");
if (banco.pathname.slice(1) !== "marcellaerp_homologacao") abortar("o database deve ser marcellaerp_homologacao.");
if (decodeURIComponent(banco.username) !== "marcellaerp_homologacao_user") abortar("use o usuario dedicado de homologacao.");
if (!banco.password || banco.password === "<SENHA_LOCAL>") abortar("configure a senha local no arquivo ignorado.");

const comandos = {
  migrate: [process.execPath, ["node_modules/prisma/build/index.js", "migrate", "deploy"]],
  status: [process.execPath, ["node_modules/prisma/build/index.js", "migrate", "status"]],
  validate: [process.execPath, ["node_modules/prisma/build/index.js", "validate"]],
  server: [process.execPath, ["src/server.js"]],
  seed: [process.execPath, ["scripts/seed-homologacao.mjs"]],
  test: [process.execPath, ["--test", "--test-concurrency=1", "tests/ambiente-producao.test.mjs", "tests/permissoes-individuais.test.mjs", "tests/seguranca-http.test.mjs", "tests/autenticacao-ambientes.test.mjs", "tests/financeiro-critico.test.mjs", "tests/construtor-ia-modulespec.test.mjs", "tests/estoque-handlers.test.mjs", "tests/estoque-alertas.test.mjs", "tests/consumo-procedimento.test.mjs", "tests/compras.test.mjs"]],
};
const acao = process.argv[2];
if (!comandos[acao]) abortar("acao de homologacao desconhecida.");

if (acao === "seed") {
  const arquivoE2e = path.resolve(raizBackend, "../e2e/.env");
  if (!fs.existsSync(arquivoE2e)) abortar("e2e/.env nao foi encontrado.");
  const credenciais = dotenv.parse(fs.readFileSync(arquivoE2e));
  process.env.ADMIN_NOME = credenciais.E2E_ADMIN_NOME;
  process.env.ADMIN_EMAIL = credenciais.E2E_ADMIN_EMAIL;
  process.env.ADMIN_SENHA = credenciais.E2E_ADMIN_SENHA;
  if (!process.env.ADMIN_NOME || !process.env.ADMIN_EMAIL || !process.env.ADMIN_SENHA) abortar("credenciais E2E minimas nao foram configuradas.");
}

console.log(`AMBIENTE_HOMOLOGACAO_VALIDADO host=${banco.hostname} port=${banco.port || "5432"} database=${banco.pathname.slice(1)} schema=${banco.searchParams.get("schema") || "public"}`);
const [programa, argumentos] = comandos[acao];
const filho = spawn(programa, argumentos, { cwd: raizBackend, env: process.env, stdio: "inherit", shell: false });
filho.on("error", (erro) => abortar(`nao foi possivel iniciar o comando: ${erro.code || erro.message}`));
filho.on("exit", (codigo, sinal) => process.exit(sinal ? 1 : (codigo ?? 1)));
