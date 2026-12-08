// Runner de migrations em todos os bancos (uso no deploy / manual).
// Uso:
//   REGISTRO_DATABASE_URL=... node scripts/executar-migrations-tenants.mjs
// Sai com código 1 se alguma clínica falhar (para o deploy saber).

import "dotenv/config";

import { executarMigrationsTodosTenants } from "../src/services/provisionamento.service.js";
import { desconectarRegistro } from "../src/lib/registro.js";
import { desconectarPrisma } from "../src/lib/prisma.js";

const relatorio = await executarMigrationsTodosTenants();

for (const item of relatorio) {
  console.log(`[${item.resultado}] ${item.slug}: ${item.detalhe}`);
}

const falhas = relatorio.filter((item) => item.resultado === "falhou");

await desconectarRegistro();
await desconectarPrisma();

if (falhas.length > 0) {
  console.error(`${falhas.length} clínica(s) com falha na migration.`);
  process.exit(1);
}

console.log("Migrations executadas em todos os tenants ativos.");
