-- CreateEnum
CREATE TYPE "TipoTrabalhoProtese" AS ENUM ('COROA', 'PONTE_FIXA', 'PROTESE_TOTAL', 'PROTESE_PARCIAL_REMOVIVEL', 'PROTESE_SOBRE_IMPLANTE', 'FACETA_LENTE', 'APARELHO', 'OUTRO');

-- CreateEnum
CREATE TYPE "StatusPedidoProtese" AS ENUM ('AGUARDANDO_ENVIO', 'ENVIADO', 'EM_PRODUCAO', 'RECEBIDO', 'INSTALADO', 'REFEITO', 'CANCELADO');

-- CreateTable
CREATE TABLE "PedidoProtese" (
    "id" TEXT NOT NULL,
    "pacienteId" TEXT NOT NULL,
    "tipo" "TipoTrabalhoProtese" NOT NULL,
    "descricao" TEXT,
    "dentes" TEXT,
    "laboratorio" TEXT NOT NULL,
    "profissionalId" TEXT,
    "status" "StatusPedidoProtese" NOT NULL DEFAULT 'AGUARDANDO_ENVIO',
    "dataEnvio" TIMESTAMP(3),
    "prazoEntrega" TIMESTAMP(3),
    "dataRecebimento" TIMESTAMP(3),
    "dataInstalacao" TIMESTAMP(3),
    "custoLaboratorio" DECIMAL(12,2),
    "observacoes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PedidoProtese_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HistoricoStatusPedidoProtese" (
    "id" TEXT NOT NULL,
    "pedidoId" TEXT NOT NULL,
    "statusAnterior" "StatusPedidoProtese",
    "statusNovo" "StatusPedidoProtese" NOT NULL,
    "observacoes" TEXT,
    "usuarioId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HistoricoStatusPedidoProtese_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PedidoProtese_pacienteId_idx" ON "PedidoProtese"("pacienteId");

-- CreateIndex
CREATE INDEX "PedidoProtese_status_idx" ON "PedidoProtese"("status");

-- CreateIndex
CREATE INDEX "PedidoProtese_profissionalId_idx" ON "PedidoProtese"("profissionalId");

-- CreateIndex
CREATE INDEX "PedidoProtese_laboratorio_idx" ON "PedidoProtese"("laboratorio");

-- CreateIndex
CREATE INDEX "PedidoProtese_prazoEntrega_idx" ON "PedidoProtese"("prazoEntrega");

-- CreateIndex
CREATE INDEX "HistoricoStatusPedidoProtese_pedidoId_idx" ON "HistoricoStatusPedidoProtese"("pedidoId");

-- AddForeignKey
ALTER TABLE "PedidoProtese" ADD CONSTRAINT "PedidoProtese_pacienteId_fkey" FOREIGN KEY ("pacienteId") REFERENCES "Paciente"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PedidoProtese" ADD CONSTRAINT "PedidoProtese_profissionalId_fkey" FOREIGN KEY ("profissionalId") REFERENCES "Usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HistoricoStatusPedidoProtese" ADD CONSTRAINT "HistoricoStatusPedidoProtese_pedidoId_fkey" FOREIGN KEY ("pedidoId") REFERENCES "PedidoProtese"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HistoricoStatusPedidoProtese" ADD CONSTRAINT "HistoricoStatusPedidoProtese_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "Usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;

