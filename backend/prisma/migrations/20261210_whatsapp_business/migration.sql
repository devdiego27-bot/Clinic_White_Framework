-- Conexão do WhatsApp Business (Cloud API oficial da Meta), por clínica.
-- Configuração singleton, template da Meta nos modelos e rastreio do envio
-- pela API (id externo, modo e status de entrega do webhook).

-- CreateTable
CREATE TABLE "WhatsAppConfiguracao" (
    "id" TEXT NOT NULL,
    "phoneNumberId" TEXT NOT NULL,
    "tokenCriptografado" TEXT NOT NULL,
    "nomeExibicao" TEXT,
    "appSecretCriptografado" TEXT,
    "verifyToken" TEXT,
    "status" TEXT NOT NULL DEFAULT 'DESCONECTADO',
    "ultimoErro" TEXT,
    "ultimaVerificacao" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WhatsAppConfiguracao_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "WhatsAppConfiguracao_phoneNumberId_key" ON "WhatsAppConfiguracao"("phoneNumberId");

-- AlterTable
ALTER TABLE "ModeloMensagemWhatsApp" ADD COLUMN "templateMetaNome" TEXT,
ADD COLUMN "templateMetaIdioma" TEXT DEFAULT 'pt_BR';

-- AlterTable
ALTER TABLE "MensagemWhatsApp" ADD COLUMN "mensagemExternaId" TEXT,
ADD COLUMN "modoEnvio" TEXT NOT NULL DEFAULT 'manual',
ADD COLUMN "statusEntrega" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "MensagemWhatsApp_mensagemExternaId_key" ON "MensagemWhatsApp"("mensagemExternaId");
