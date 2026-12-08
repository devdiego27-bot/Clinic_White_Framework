// Bootstrap do framework na subida do container (docker compose).
// Ordem:
//   1. espera o Postgres aceitar conexões;
//   2. migrate deploy do REGISTRO (prisma-registro/schema.prisma);
//   3. migrate deploy do banco principal (DATABASE_URL, modo single-tenant);
//   4. migrate deploy de todos os tenants ativos (melhor esforço: uma
//      clínica com falha é registrada no painel e não impede a subida).
// Depois disso o entrypoint inicia o servidor (node src/server.js).

import "dotenv/config";

import { execFile } from "node:child_process";
import { promisify } from "node:util";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { PrismaClient } from "@prisma/client";

import { executarMigrationsTodosTenants } from "../src/services/provisionamento.service.js";
import { desconectarRegistro } from "../src/lib/registro.js";
import { desconectarPrisma } from "../src/lib/prisma.js";

const executarArquivo = promisify(execFile);

const diretorioAtual = path.dirname(fileURLToPath(import.meta.url));
const caminhoCliPrisma = path.resolve(
  diretorioAtual,
  "../node_modules/prisma/build/index.js",
);

async function esperarPostgres() {
  const url = process.env.DATABASE_URL;

  if (!url) throw new Error("DATABASE_URL não configurada.");

  const tentativas = 30;

  for (let i = 1; i <= tentativas; i++) {
    const cliente = new PrismaClient({ datasourceUrl: url });

    try {
      await cliente.$queryRaw`SELECT 1`;
      await cliente.$disconnect();
      console.log("Postgres disponível.");
      return;
    } catch {
      await cliente.$disconnect().catch(() => {});
      console.log(`Aguardando Postgres (${i}/${tentativas})...`);
      await new Promise((resolve) => setTimeout(resolve, 2000));
    }
  }

  throw new Error("Postgres não respondeu após 60 segundos.");
}

async function migrateDeploy(schema, databaseUrl, rotulo) {
  console.log(`Migrations (${rotulo})...`);

  await executarArquivo(
    process.execPath,
    [caminhoCliPrisma, "migrate", "deploy", "--schema", schema],
    {
      env: { ...process.env, DATABASE_URL: databaseUrl },
      timeout: 5 * 60 * 1000,
      maxBuffer: 10 * 1024 * 1024,
    },
  );

  console.log(`Migrations (${rotulo}) aplicadas.`);
}

const schemaRegistro = path.resolve(
  diretorioAtual,
  "../prisma-registro/schema.prisma",
);
const schemaClinica = path.resolve(diretorioAtual, "../prisma/schema.prisma");

await esperarPostgres();

if (process.env.REGISTRO_DATABASE_URL) {
  await migrateDeploy(
    schemaRegistro,
    process.env.REGISTRO_DATABASE_URL,
    "REGISTRO",
  );
} else {
  console.log("REGISTRO_DATABASE_URL ausente: pulando migrations do REGISTRO.");
}

await migrateDeploy(schemaClinica, process.env.DATABASE_URL, "banco principal");

if (process.env.REGISTRO_DATABASE_URL) {
  try {
    const relatorio = await executarMigrationsTodosTenants();

    for (const item of relatorio) {
      console.log(`[migration tenant ${item.resultado}] ${item.slug}`);
    }
  } catch (error) {
    console.error(
      "Runner de migrations dos tenants falhou (a subida continua; ver painel):",
      error.message,
    );
  }
}

await desconectarRegistro();
await desconectarPrisma();
console.log("Bootstrap concluído.");
