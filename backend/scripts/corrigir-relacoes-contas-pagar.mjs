import fs from "node:fs";
import path from "node:path";

const caminhoSchema = path.resolve(
  "prisma",
  "schema.prisma",
);

if (!fs.existsSync(caminhoSchema)) {
  console.error(
    `Schema não encontrado: ${caminhoSchema}`,
  );

  process.exit(1);
}

const conteudoOriginal = fs.readFileSync(
  caminhoSchema,
  "utf8",
);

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
  `schema-antes-correcao-relacoes-${identificador}.prisma`,
);

fs.copyFileSync(
  caminhoSchema,
  caminhoBackup,
);

const modelosCorrigidos = {
  CategoriaFinanceira: `
model CategoriaFinanceira {
  id String @id @default(cuid())

  nome      String
  descricao String? @db.Text

  tipo     TipoCategoriaFinanceira     @default(DESPESA)
  natureza NaturezaCategoriaFinanceira @default(VARIAVEL)

  categoriaPaiId String?

  categoriaPai CategoriaFinanceira?  @relation("SubcategoriasFinanceiras", fields: [categoriaPaiId], references: [id], onDelete: SetNull)
  subcategorias CategoriaFinanceira[] @relation("SubcategoriasFinanceiras")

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

  Fornecedor: `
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

  ContaPagar: `
model ContaPagar {
  id String @id @default(cuid())

  categoriaId String?
  categoria   CategoriaFinanceira? @relation(fields: [categoriaId], references: [id], onDelete: SetNull)

  fornecedorId String?
  fornecedor   Fornecedor? @relation(fields: [fornecedorId], references: [id], onDelete: SetNull)

  descricao String

  dataCompetencia DateTime @default(now())
  dataEmissao     DateTime?

  valorTotal Decimal @db.Decimal(12, 2)

  numeroParcelas Int @default(1)

  status StatusContaPagar @default(PENDENTE)

  origem        OrigemContaPagar        @default(MANUAL)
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

  ParcelaPagar: `
model ParcelaPagar {
  id String @id @default(cuid())

  contaPagarId String
  contaPagar   ContaPagar @relation(fields: [contaPagarId], references: [id], onDelete: Cascade)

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

  PagamentoPagar: `
model PagamentoPagar {
  id String @id @default(cuid())

  contaPagarId String
  contaPagar   ContaPagar @relation(fields: [contaPagarId], references: [id], onDelete: Cascade)

  parcelaId String?
  parcela   ParcelaPagar? @relation(fields: [parcelaId], references: [id], onDelete: SetNull)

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
};

function substituirModelo(
  conteudo,
  nomeModelo,
  novoModelo,
) {
  const expressao = new RegExp(
    `model\\s+${nomeModelo}\\s*\\{[\\s\\S]*?\\n\\}`,
  );

  if (!expressao.test(conteudo)) {
    throw new Error(
      `O modelo ${nomeModelo} não foi encontrado no schema.prisma.`,
    );
  }

  return conteudo.replace(
    expressao,
    novoModelo.trim(),
  );
}

let conteudoCorrigido =
  conteudoOriginal;

for (const [
  nomeModelo,
  novoModelo,
] of Object.entries(
  modelosCorrigidos,
)) {
  conteudoCorrigido =
    substituirModelo(
      conteudoCorrigido,
      nomeModelo,
      novoModelo,
    );

  console.log(
    `Modelo corrigido: ${nomeModelo}`,
  );
}

fs.writeFileSync(
  caminhoSchema,
  `${conteudoCorrigido.trimEnd()}\n`,
  "utf8",
);

console.log(
  "\n========================================",
);

console.log(
  "RELAÇÕES CORRIGIDAS",
);

console.log(
  "========================================",
);

console.log(
  `Backup criado em:\n${caminhoBackup}`,
);

console.log(
  "\nAgora execute:",
);

console.log(
  "npx prisma format",
);

console.log(
  "npx prisma validate",
);