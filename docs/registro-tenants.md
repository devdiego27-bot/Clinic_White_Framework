# Registro de Tenants (REGISTRO) — Schema do Banco Central

Banco PostgreSQL separado, só com metadados do framework. **Nunca guarda dados
de pacientes, agendamentos, orçamentos ou financeiro de nenhuma clínica.**

## Decisão documentada: onde mora o tema da clínica

**Decisão da Fase 1: o tema mora no REGISTRO.** Motivos:
- O frontend precisa do tema (cor, logo, fontes, nome) antes mesmo do login,
  só com o domínio — e o banco da clínica só deveria ser tocado depois de
  resolver o tenant; buscar o tema no REGISTRO, junto com a resolução do
  domínio, evita uma conexão extra.
- O painel do Diego edita tema de qualquer clínica sem abrir o banco dela.
- O `ConfiguracaoClinica` do banco da clínica continua existindo para as
  configurações operacionais da clínica (modo, áreas habilitadas), mas o
  `nomeSistema` passa a ser espelho do REGISTRO (sincronizado no provisionamento
  e quando o Diego edita o nome).

## Modelos (Prisma — banco REGISTRO)

```prisma
model Tenant {
  id          String   @id @default(cuid())
  slug        String   @unique // ex.: "clinica-sorriso"
  nome        String   // nome da clínica
  nomeSistema String   // nome exibido no sistema (ex.: "Clínica Sorriso")
  status      StatusTenant @default(PROVISIONANDO)
  databaseUrl String   // conexão do banco da clínica (segredo: via secret store, não em texto puro aqui)
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt

  dominios  Dominio[]
  tema      Tema?
  modulos   TenantModulo[]
  logs      ProvisionamentoLog[]
}

enum StatusTenant {
  PROVISIONANDO
  ATIVO
  SUSPENSO
  DESATIVADO
}

model Dominio {
  id        String      @id @default(cuid())
  tenantId  String
  tenant    Tenant      @relation(fields: [tenantId], references: [id], onDelete: Cascade)
  host      String      @unique // ex.: "clinica-sorriso.exemplo.com" ou "www.clinicasorriso.com.br"
  tipo      TipoDominio // SUBDOMINIO | PERSONALIZADO
  principal Boolean     @default(false)

  @@index([host])
}

enum TipoDominio {
  SUBDOMINIO
  PERSONALIZADO
}

model Tema {
  id             String @id @default(cuid())
  tenantId       String @unique
  tenant         Tenant @relation(fields: [tenantId], references: [id], onDelete: Cascade)
  corPrimaria    String @default("#C6A96B")
  corFundo       String @default("#0F0F0F")
  corTexto       String @default("#F8F6F2")
  fonteTitulo    String @default("Montserrat")
  fonteTexto     String @default("Inter")
  logoUrl        String?
  nomeExibicao   String? // ex.: "Dm | Soluções Digitais" — quando vazio, usa Tenant.nomeSistema
}

model TenantModulo {
  id        String @id @default(cuid())
  tenantId  String
  tenant    Tenant @relation(fields: [tenantId], references: [id], onDelete: Cascade)
  modulo    String // slug do catálogo abaixo
  habilitado Boolean @default(true)

  @@unique([tenantId, modulo])
}

model UsuarioPainel {
  id    String @id @default(cuid())
  nome  String
  email String @unique
  senha String // bcrypt
  ativo Boolean @default(true)
}

model ProvisionamentoLog {
  id        String   @id @default(cuid())
  tenantId  String?
  tenant    Tenant?  @relation(fields: [tenantId], references: [id], onDelete: SetNull)
  etapa     String   // ex.: "criar_banco", "migrate_deploy", "criar_admin"
  status    String   // "ok" | "erro"
  detalhe   String?  @db.Text
  createdAt DateTime @default(now())
}
```

## Catálogo de módulos (slugs)

Base (sempre habilitados): `dashboard`, `pacientes`, `agenda`, `confirmacoes`,
`prontuario`, `orcamentos`, `financeiro`, `usuarios`, `auditoria`,
`configuracao-clinica`, `procedimentos` (base desde a Fase 2: `orcamentos`
depende dele, então uma clínica sem procedimentos não conseguiria orçar).

Opcionais (liga/desliga por clínica): `producao-repasse`,
`relatorios-gerenciais`, `marketing`, `dashboard-pacientes`,
`dashboard-financeiro`, `estoque`, `lotes-estoque`, `movimentacoes-estoque`,
`pedidos-compra`, `procedimentos`, `produtos`, `categorias-produtos`,
`marcas-produtos`, `unidades-medida`, `formas-pagamento`, `convenios`,
`salas-atendimento`, `equipamentos`, `origens-pacientes`,
`tipos-documentos`, `modelos-documentos`, `aparencia`.

Dependências (o painel impede desligar um módulo do qual outro depende):
- `orcamentos` depende de `pacientes` + `procedimentos`.
- `producao-repasse` depende de `financeiro` + `procedimentos`.
- `pedidos-compra` depende de `estoque` + `produtos`.
- `lotes-estoque` e `movimentacoes-estoque` dependem de `estoque`.
- `marketing` depende de `pacientes` (origem dos leads).
- `dashboard-pacientes` depende de `pacientes`.
