import {
  PrismaClient,
} from "@prisma/client";

const contextoGlobal =
  globalThis;

const prisma =
  contextoGlobal
    .__marcellaErpPrisma ??
  new PrismaClient();

if (
  process.env.NODE_ENV !==
  "production"
) {
  contextoGlobal
    .__marcellaErpPrisma =
    prisma;
}

export async function desconectarPrisma() {
  try {
    await prisma.$disconnect();
  } catch (error) {
    console.error(
      "Não foi possível desconectar o Prisma:",
      error,
    );
  }
}

export default prisma;