-- CreateEnum
CREATE TYPE "TipoMensagemWhatsApp" AS ENUM ('CONFIRMACAO', 'LEMBRETE', 'REAGENDAMENTO', 'CANCELAMENTO', 'GERAL');

-- CreateEnum
CREATE TYPE "StatusMensagemWhatsApp" AS ENUM ('PENDENTE', 'ENVIADO', 'FALHOU', 'CANCELADO');

-- CreateTable
CREATE TABLE "ModeloMensagemWhatsApp" (
    "id" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "tipo" "TipoMensagemWhatsApp" NOT NULL DEFAULT 'GERAL',
    "conteudo" TEXT NOT NULL,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "sistema" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ModeloMensagemWhatsApp_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MensagemWhatsApp" (
    "id" TEXT NOT NULL,
    "pacienteId" TEXT NOT NULL,
    "agendamentoId" TEXT,
    "modeloId" TEXT,
    "tipo" "TipoMensagemWhatsApp" NOT NULL DEFAULT 'GERAL',
    "telefone" TEXT NOT NULL,
    "conteudo" TEXT NOT NULL,
    "status" "StatusMensagemWhatsApp" NOT NULL DEFAULT 'PENDENTE',
    "motivoFalha" TEXT,
    "enviadoEm" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MensagemWhatsApp_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ModeloMensagemWhatsApp_tipo_idx" ON "ModeloMensagemWhatsApp"("tipo");

-- CreateIndex
CREATE INDEX "ModeloMensagemWhatsApp_ativo_idx" ON "ModeloMensagemWhatsApp"("ativo");

-- CreateIndex
CREATE INDEX "MensagemWhatsApp_pacienteId_idx" ON "MensagemWhatsApp"("pacienteId");

-- CreateIndex
CREATE INDEX "MensagemWhatsApp_agendamentoId_idx" ON "MensagemWhatsApp"("agendamentoId");

-- CreateIndex
CREATE INDEX "MensagemWhatsApp_status_idx" ON "MensagemWhatsApp"("status");

-- CreateIndex
CREATE INDEX "MensagemWhatsApp_tipo_idx" ON "MensagemWhatsApp"("tipo");

-- CreateIndex
CREATE INDEX "MensagemWhatsApp_createdAt_idx" ON "MensagemWhatsApp"("createdAt");

-- AddForeignKey
ALTER TABLE "MensagemWhatsApp" ADD CONSTRAINT "MensagemWhatsApp_pacienteId_fkey" FOREIGN KEY ("pacienteId") REFERENCES "Paciente"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MensagemWhatsApp" ADD CONSTRAINT "MensagemWhatsApp_agendamentoId_fkey" FOREIGN KEY ("agendamentoId") REFERENCES "Agendamento"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MensagemWhatsApp" ADD CONSTRAINT "MensagemWhatsApp_modeloId_fkey" FOREIGN KEY ("modeloId") REFERENCES "ModeloMensagemWhatsApp"("id") ON DELETE SET NULL ON UPDATE CASCADE;
