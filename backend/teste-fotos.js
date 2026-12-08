import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function executarTeste() {
  console.log("");
  console.log("Verificando módulo de fotos...");
  console.log(
    "FotoPaciente:",
    typeof prisma.fotoPaciente,
  );

  if (!prisma.fotoPaciente) {
    throw new Error(
      "O model FotoPaciente não está disponível.",
    );
  }

  const quantidade =
    await prisma.fotoPaciente.count();

  console.log(
    "Fotos cadastradas:",
    quantidade,
  );

  console.log("");
  console.log(
    "Banco e Prisma Client funcionando.",
  );
}

executarTeste()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });