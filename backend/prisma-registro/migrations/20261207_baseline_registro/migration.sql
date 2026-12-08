-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "StatusTenant" AS ENUM ('PROVISIONANDO', 'ATIVO', 'SUSPENSO', 'DESATIVADO');

-- CreateEnum
CREATE TYPE "TipoDominio" AS ENUM ('SUBDOMINIO', 'PERSONALIZADO');

-- CreateTable
CREATE TABLE "Tenant" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "nomeSistema" TEXT NOT NULL,
    "status" "StatusTenant" NOT NULL DEFAULT 'PROVISIONANDO',
    "databaseUrl" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Tenant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Dominio" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "host" TEXT NOT NULL,
    "tipo" "TipoDominio" NOT NULL,
    "principal" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "Dominio_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Tema" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "corPrimaria" TEXT NOT NULL DEFAULT '#C6A96B',
    "corFundo" TEXT NOT NULL DEFAULT '#0F0F0F',
    "corTexto" TEXT NOT NULL DEFAULT '#F8F6F2',
    "fonteTitulo" TEXT NOT NULL DEFAULT 'Montserrat',
    "fonteTexto" TEXT NOT NULL DEFAULT 'Inter',
    "logoUrl" TEXT,
    "nomeExibicao" TEXT,

    CONSTRAINT "Tema_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TenantModulo" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "modulo" TEXT NOT NULL,
    "habilitado" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "TenantModulo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UsuarioPainel" (
    "id" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "senha" TEXT NOT NULL,
    "ativo" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "UsuarioPainel_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProvisionamentoLog" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT,
    "etapa" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "detalhe" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProvisionamentoLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Tenant_slug_key" ON "Tenant"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "Dominio_host_key" ON "Dominio"("host");

-- CreateIndex
CREATE INDEX "Dominio_host_idx" ON "Dominio"("host");

-- CreateIndex
CREATE UNIQUE INDEX "Tema_tenantId_key" ON "Tema"("tenantId");

-- CreateIndex
CREATE UNIQUE INDEX "TenantModulo_tenantId_modulo_key" ON "TenantModulo"("tenantId", "modulo");

-- CreateIndex
CREATE UNIQUE INDEX "UsuarioPainel_email_key" ON "UsuarioPainel"("email");

-- AddForeignKey
ALTER TABLE "Dominio" ADD CONSTRAINT "Dominio_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Tema" ADD CONSTRAINT "Tema_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TenantModulo" ADD CONSTRAINT "TenantModulo_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProvisionamentoLog" ADD CONSTRAINT "ProvisionamentoLog_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE SET NULL ON UPDATE CASCADE;

