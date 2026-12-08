import {
  PrismaClient,
} from "@prisma/client";

const prisma =
  new PrismaClient();

const categoriasPrincipais = [
  {
    nome:
      "Aluguel e ocupação",

    descricao:
      "Aluguel, condomínio e despesas relacionadas ao imóvel.",

    tipo:
      "DESPESA",

    natureza:
      "FIXA",
  },

  {
    nome:
      "Energia elétrica",

    tipo:
      "DESPESA",

    natureza:
      "FIXA",
  },

  {
    nome:
      "Água e saneamento",

    tipo:
      "DESPESA",

    natureza:
      "FIXA",
  },

  {
    nome:
      "Internet e telefonia",

    tipo:
      "DESPESA",

    natureza:
      "FIXA",
  },

  {
    nome:
      "Contabilidade",

    tipo:
      "DESPESA",

    natureza:
      "FIXA",
  },

  {
    nome:
      "Sistemas e assinaturas",

    tipo:
      "DESPESA",

    natureza:
      "FIXA",
  },

  {
    nome:
      "Marketing e publicidade",

    tipo:
      "DESPESA",

    natureza:
      "VARIAVEL",
  },

  {
    nome:
      "Manutenção",

    tipo:
      "DESPESA",

    natureza:
      "VARIAVEL",
  },

  {
    nome:
      "Limpeza e conservação",

    tipo:
      "DESPESA",

    natureza:
      "VARIAVEL",
  },

  {
    nome:
      "Materiais de escritório",

    tipo:
      "DESPESA",

    natureza:
      "VARIAVEL",
  },

  {
    nome:
      "Taxas bancárias e operacionais",

    tipo:
      "DESPESA",

    natureza:
      "VARIAVEL",
  },

  {
    nome:
      "Cursos e treinamentos",

    tipo:
      "DESPESA",

    natureza:
      "VARIAVEL",
  },

  {
    nome:
      "Compra de materiais e produtos",

    descricao:
      "Compras destinadas ao estoque da clínica.",

    tipo:
      "DESPESA",

    natureza:
      "ESTOQUE",
  },

  {
    nome:
      "Impostos e tributos",

    tipo:
      "DESPESA",

    natureza:
      "IMPOSTO",
  },

  {
    nome:
      "Salários e folha de pagamento",

    tipo:
      "DESPESA",

    natureza:
      "FOLHA",
  },

  {
    nome:
      "Equipamentos",

    tipo:
      "DESPESA",

    natureza:
      "INVESTIMENTO",
  },

  {
    nome:
      "Móveis e estrutura",

    tipo:
      "DESPESA",

    natureza:
      "INVESTIMENTO",
  },

  {
    nome:
      "Outras despesas",

    tipo:
      "DESPESA",

    natureza:
      "OUTRA",
  },

  {
    nome:
      "Procedimentos",

    tipo:
      "RECEITA",

    natureza:
      "VARIAVEL",
  },

  {
    nome:
      "Outras receitas",

    tipo:
      "RECEITA",

    natureza:
      "OUTRA",
  },
];

async function executar() {
  console.log(
    "\nCriando categorias financeiras iniciais...\n",
  );

  let criadas =
    0;

  let existentes =
    0;

  for (
    const categoria of categoriasPrincipais
  ) {
    const categoriaExistente =
      await prisma.categoriaFinanceira.findFirst({
        where: {
          nome: {
            equals:
              categoria.nome,

            mode:
              "insensitive",
          },

          tipo:
            categoria.tipo,

          categoriaPaiId:
            null,
        },

        select: {
          id: true,
        },
      });

    if (
      categoriaExistente
    ) {
      existentes +=
        1;

      console.log(
        `Já existente: ${categoria.nome}`,
      );

      continue;
    }

    await prisma.categoriaFinanceira.create({
      data: {
        nome:
          categoria.nome,

        descricao:
          categoria.descricao ||
          null,

        tipo:
          categoria.tipo,

        natureza:
          categoria.natureza,

        ativa:
          true,
      },
    });

    criadas +=
      1;

    console.log(
      `Criada: ${categoria.nome}`,
    );
  }

  console.log(
    "\n========================================",
  );

  console.log(
    "CATEGORIAS FINANCEIRAS",
  );

  console.log(
    "========================================",
  );

  console.table({
    criadas,
    existentes,

    total:
      criadas +
      existentes,
  });
}

try {
  await executar();
} catch (error) {
  console.error(
    "\nErro ao criar categorias financeiras:",
    error,
  );

  process.exitCode =
    1;
} finally {
  await prisma.$disconnect();
}