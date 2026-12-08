import fs from "node:fs";
import path from "node:path";

const caminhoSchema =
  path.resolve(
    "prisma",
    "schema.prisma",
  );

if (
  !fs.existsSync(
    caminhoSchema,
  )
) {
  console.error(
    `Schema não encontrado: ${caminhoSchema}`,
  );

  process.exit(1);
}

const conteudoAtual =
  fs.readFileSync(
    caminhoSchema,
    "utf8",
  );

if (
  /\bmodel\s+Auditoria\s*\{/.test(
    conteudoAtual,
  )
) {
  console.log(
    "O modelo Auditoria já existe no schema.prisma.",
  );

  process.exit(0);
}

const modeloAuditoria = `

model Auditoria {
  id             String   @id @default(cuid())
  usuarioId      String?
  usuarioNome    String?
  usuarioEmail   String?
  usuarioPerfil  String?

  acao           String
  modulo         String
  entidade       String?
  entidadeId     String?
  descricao      String

  dadosAnteriores Json?
  dadosNovos      Json?

  metodoHttp     String?
  rota           String?
  ip             String?
  userAgent      String?

  createdAt      DateTime @default(now())

  @@index([createdAt])
  @@index([usuarioId, createdAt])
  @@index([modulo, createdAt])
  @@index([acao, createdAt])
  @@index([entidade, entidadeId])
  @@map("auditorias")
}
`;

const pastaBackup =
  path.resolve(
    "backups",
  );

fs.mkdirSync(
  pastaBackup,
  {
    recursive:
      true,
  },
);

const identificador =
  new Date()
    .toISOString()
    .replace(
      /[:.]/g,
      "-",
    );

const caminhoBackup =
  path.join(
    pastaBackup,
    `schema-antes-auditoria-${identificador}.prisma`,
  );

fs.copyFileSync(
  caminhoSchema,
  caminhoBackup,
);

const conteudoNovo =
  `${conteudoAtual.trimEnd()}${modeloAuditoria}\n`;

fs.writeFileSync(
  caminhoSchema,
  conteudoNovo,
  "utf8",
);

console.log(
  "Modelo Auditoria adicionado ao schema.prisma.",
);

console.log(
  `Backup criado em: ${caminhoBackup}`,
);