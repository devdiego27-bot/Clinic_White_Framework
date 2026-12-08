import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function testarPrisma() {
  console.log("Verificando models...");
  console.log("Paciente:", typeof prisma.paciente);
  console.log("Anamnese:", typeof prisma.anamnese);
  console.log(
    "EvolucaoClinica:",
    typeof prisma.evolucaoClinica,
  );

  console.log("");
  console.log("Consultando o banco de dados...");

  const quantidadePacientes =
    await prisma.paciente.count();

  const quantidadeAnamneses =
    await prisma.anamnese.count();

  const quantidadeEvolucoes =
    await prisma.evolucaoClinica.count();

  console.log(
    "Pacientes cadastrados:",
    quantidadePacientes,
  );

  console.log(
    "Anamneses cadastradas:",
    quantidadeAnamneses,
  );

  console.log(
    "Evoluções cadastradas:",
    quantidadeEvolucoes,
  );

  console.log("");
  console.log(
    "Prisma Client e banco estão funcionando corretamente.",
  );
}

testarPrisma()
  .catch((error) => {
    console.error("");
    console.error("Erro ao consultar o banco:");
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });