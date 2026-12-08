import {
  PrismaClient,
} from "@prisma/client";

const prisma =
  new PrismaClient();

async function executarTeste() {
  console.log("");
  console.log(
    "Verificando módulo de orçamentos...",
  );
  console.log("");

  console.log(
    "Orcamento:",
    typeof prisma.orcamento,
  );

  console.log(
    "OrcamentoItem:",
    typeof prisma.orcamentoItem,
  );

  console.log(
    "OrcamentoPontoAplicacao:",
    typeof prisma.orcamentoPontoAplicacao,
  );

  if (
    !prisma.orcamento ||
    !prisma.orcamentoItem ||
    !prisma.orcamentoPontoAplicacao
  ) {
    throw new Error(
      "Os models do orçamento não foram gerados corretamente.",
    );
  }

  const [
    orcamentos,
    itens,
    pontos,
  ] =
    await Promise.all([
      prisma.orcamento.count(),

      prisma.orcamentoItem.count(),

      prisma.orcamentoPontoAplicacao.count(),
    ]);

  console.log("");
  console.log(
    "Orçamentos cadastrados:",
    orcamentos,
  );

  console.log(
    "Itens cadastrados:",
    itens,
  );

  console.log(
    "Pontos cadastrados:",
    pontos,
  );

  console.log("");
  console.log(
    "Banco e Prisma Client funcionando corretamente.",
  );
}

executarTeste()
  .catch(
    (error) => {
      console.error(
        error,
      );

      process.exitCode = 1;
    },
  )
  .finally(
    async () => {
      await prisma.$disconnect();
    },
  );