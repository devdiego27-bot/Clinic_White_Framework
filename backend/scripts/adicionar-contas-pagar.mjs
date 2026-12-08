import fs from "node:fs";
import path from "node:path";

const caminhoSchema = path.resolve(
  "prisma",
  "schema.prisma",
);

if (!fs.existsSync(caminhoSchema)) {
  console.error(
    `Schema Prisma não encontrado em: ${caminhoSchema}`,
  );

  process.exit(1);
}

const conteudoOriginal = fs.readFileSync(
  caminhoSchema,
  "utf8",
);

if (
  !/\benum\s+FormaPagamentoFinanceiro\s*\{/.test(
    conteudoOriginal,
  )
) {
  console.error(
    "O enum FormaPagamentoFinanceiro não foi encontrado no schema.prisma.",
  );

  process.exit(1);
}

const blocos = [
  {
    tipo: "enum",
    nome: "TipoCategoriaFinanceira",
    conteudo: `
enum TipoCategoriaFinanceira {
  RECEITA
  DESPESA
}
`,
  },

  {
    tipo: "enum",
    nome: "NaturezaCategoriaFinanceira",
    conteudo: `
enum NaturezaCategoriaFinanceira {
  FIXA
  VARIAVEL
  ESTOQUE
  IMPOSTO
  FOLHA
  INVESTIMENTO
  OUTRA
}
`,
  },

  {
    tipo: "enum",
    nome: "StatusContaPagar",
    conteudo: `
enum StatusContaPagar {
  PENDENTE
  PARCIAL
  PAGA
  ATRASADA
  CANCELADA
}
`,
  },

  {
    tipo: "enum",
    nome: "StatusParcelaPagar",
    conteudo: `
enum StatusParcelaPagar {
  PENDENTE
  PARCIAL
  PAGA
  ATRASADA
  CANCELADA
}
`,
  },

  {
    tipo: "enum",
    nome: "OrigemContaPagar",
    conteudo: `
enum OrigemContaPagar {
  MANUAL
  RECORRENTE
  ESTOQUE
  MANUTENCAO
  IMPOSTO
  FOLHA
  OUTRA
}
`,
  },

  {
    tipo: "enum",
    nome: "PeriodicidadeFinanceira",
    conteudo: `
enum PeriodicidadeFinanceira {
  NAO_RECORRENTE
  SEMANAL
  QUINZENAL
  MENSAL
  BIMESTRAL
  TRIMESTRAL
  SEMESTRAL
  ANUAL
}
`,
  },

  {
    tipo: "model",
    nome: "CategoriaFinanceira",
    conteudo: `
model CategoriaFinanceira {
  id String @id @default(cuid())

  nome      String
  descricao String? @db.Text

  tipo     TipoCategoriaFinanceira     @default(DESPESA)
  natureza NaturezaCategoriaFinanceira @default(VARIAVEL)

  categoriaPaiId String?

  categoriaPai CategoriaFinanceira? @relation(
    "SubcategoriasFinanceiras",
    fields: [categoriaPaiId],
    references: [id],
    onDelete: SetNull
  )

  subcategorias CategoriaFinanceira[] @relation(
    "SubcategoriasFinanceiras"
  )

  ativa Boolean @default(true)

  contasPagar ContaPagar[]

  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  @@index([nome])
  @@index([tipo])
  @@index([natureza])
  @@index([categoriaPaiId])
  @@index([ativa])
}
`,
  },

  {
    tipo: "model",
    nome: "Fornecedor",
    conteudo: `
model Fornecedor {
  id String @id @default(cuid())

  nomeFantasia String
  razaoSocial  String?

  cpfCnpj String? @unique

  telefone String?
  whatsapp String?
  email    String?

  cep         String?
  rua         String?
  numero      String?
  bairro      String?
  cidade      String?
  estado      String?
  complemento String?

  contatoResponsavel String?

  observacoes String? @db.Text

  ativo Boolean @default(true)

  contasPagar ContaPagar[]

  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  @@index([nomeFantasia])
  @@index([razaoSocial])
  @@index([ativo])
}
`,
  },

  {
    tipo: "model",
    nome: "ContaPagar",
    conteudo: `
model ContaPagar {
  id String @id @default(cuid())

  categoriaId String?
  categoria   CategoriaFinanceira? @relation(
    fields: [categoriaId],
    references: [id],
    onDelete: SetNull
  )

  fornecedorId String?
  fornecedor   Fornecedor? @relation(
    fields: [fornecedorId],
    references: [id],
    onDelete: SetNull
  )

  descricao String

  dataCompetencia DateTime @default(now())
  dataEmissao     DateTime?

  valorTotal Decimal @db.Decimal(12, 2)

  numeroParcelas Int @default(1)

  status StatusContaPagar @default(PENDENTE)

  origem        OrigemContaPagar       @default(MANUAL)
  periodicidade PeriodicidadeFinanceira @default(NAO_RECORRENTE)

  grupoRecorrenciaId String?

  numeroDocumento String?
  observacoes     String? @db.Text

  parcelas   ParcelaPagar[]
  pagamentos PagamentoPagar[]

  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  @@index([categoriaId])
  @@index([fornecedorId])
  @@index([dataCompetencia])
  @@index([status])
  @@index([origem])
  @@index([periodicidade])
  @@index([grupoRecorrenciaId])
}
`,
  },

  {
    tipo: "model",
    nome: "ParcelaPagar",
    conteudo: `
model ParcelaPagar {
  id String @id @default(cuid())

  contaPagarId String
  contaPagar   ContaPagar @relation(
    fields: [contaPagarId],
    references: [id],
    onDelete: Cascade
  )

  numero Int

  vencimento DateTime

  valor     Decimal @db.Decimal(12, 2)
  valorPago Decimal @default(0) @db.Decimal(12, 2)

  status StatusParcelaPagar @default(PENDENTE)

  dataQuitacao DateTime?

  observacoes String? @db.Text

  pagamentos PagamentoPagar[]

  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  @@unique([contaPagarId, numero])
  @@index([contaPagarId])
  @@index([vencimento])
  @@index([status])
  @@index([contaPagarId, vencimento])
}
`,
  },

  {
    tipo: "model",
    nome: "PagamentoPagar",
    conteudo: `
model PagamentoPagar {
  id String @id @default(cuid())

  contaPagarId String
  contaPagar   ContaPagar @relation(
    fields: [contaPagarId],
    references: [id],
    onDelete: Cascade
  )

  parcelaId String?
  parcela   ParcelaPagar? @relation(
    fields: [parcelaId],
    references: [id],
    onDelete: SetNull
  )

  dataPagamento DateTime @default(now())

  valor Decimal @db.Decimal(12, 2)

  formaPagamento FormaPagamentoFinanceiro

  numeroDocumento String?
  comprovanteUrl  String?

  observacoes String? @db.Text

  estornado Boolean @default(false)

  dataEstorno   DateTime?
  motivoEstorno String? @db.Text

  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  @@index([contaPagarId])
  @@index([parcelaId])
  @@index([dataPagamento])
  @@index([formaPagamento])
  @@index([estornado])
}
`,
  },
];

const pastaBackup = path.resolve(
  "backups",
);

fs.mkdirSync(
  pastaBackup,
  {
    recursive: true,
  },
);

const identificador = new Date()
  .toISOString()
  .replace(
    /[:.]/g,
    "-",
  );

const caminhoBackup = path.join(
  pastaBackup,
  `schema-antes-contas-pagar-${identificador}.prisma`,
);

fs.copyFileSync(
  caminhoSchema,
  caminhoBackup,
);

let conteudoAtualizado =
  conteudoOriginal.trimEnd();

const adicionados = [];
const existentes = [];

for (const bloco of blocos) {
  const expressao = new RegExp(
    `\\b${bloco.tipo}\\s+${bloco.nome}\\s*\\{`,
  );

  if (
    expressao.test(
      conteudoAtualizado,
    )
  ) {
    existentes.push(
      `${bloco.tipo} ${bloco.nome}`,
    );

    continue;
  }

  conteudoAtualizado +=
    `\n\n${bloco.conteudo.trim()}`;

  adicionados.push(
    `${bloco.tipo} ${bloco.nome}`,
  );
}

conteudoAtualizado += "\n";

fs.writeFileSync(
  caminhoSchema,
  conteudoAtualizado,
  "utf8",
);

console.log(
  "\n========================================",
);

console.log(
  "ESTRUTURA DE CONTAS A PAGAR",
);

console.log(
  "========================================",
);

console.log(
  `Backup criado em:\n${caminhoBackup}`,
);

if (adicionados.length > 0) {
  console.log(
    "\nBlocos adicionados:",
  );

  for (const item of adicionados) {
    console.log(
      `- ${item}`,
    );
  }
}

if (existentes.length > 0) {
  console.log(
    "\nBlocos que já existiam:",
  );

  for (const item of existentes) {
    console.log(
      `- ${item}`,
    );
  }
}

console.log(
  "\nScript concluído.",
);