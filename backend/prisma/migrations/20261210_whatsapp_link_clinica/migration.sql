-- Link wa.me da própria clínica (número de atendimento) + QR code
-- para o paciente abrir a conversa — por clínica.
--
-- NÃO é login por QR nem sessão do WhatsApp Web: o QR só codifica o
-- link público wa.me do número. Não conecta sessão nenhuma.
-- A clínica pode ter o link/QR mesmo sem ter conectado a Cloud API.
--
-- CreateTable
CREATE TABLE "WhatsAppLinkClinica" (
    "id" TEXT NOT NULL,
    "numeroContato" TEXT NOT NULL,
    "mensagemInicial" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WhatsAppLinkClinica_pkey" PRIMARY KEY ("id")
);
