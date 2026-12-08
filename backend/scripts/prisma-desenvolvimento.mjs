import "dotenv/config";
import { spawn } from "node:child_process";
import { obterAmbiente, validarAcaoNoAmbiente } from "../src/config/ambiente.js";

const acao = process.argv.slice(2).join(" ");
if (!["migrate dev", "migrate reset", "db push"].includes(acao)) throw new Error("Acao Prisma nao reconhecida.");
validarAcaoNoAmbiente(acao, process.env);
if (obterAmbiente(process.env) !== "development") throw new Error("Comandos Prisma de desenvolvimento exigem APP_ENV=development.");
const filho = spawn(process.execPath, ["node_modules/prisma/build/index.js", ...process.argv.slice(2)], { env: process.env, stdio: "inherit", shell: false });
filho.on("exit", (codigo) => process.exit(codigo ?? 1));
