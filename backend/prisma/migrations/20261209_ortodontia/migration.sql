-- CreateEnum
CREATE TYPE "TipoTratamentoOrtodontico" AS ENUM ('APARELHO_FIXO', 'ALINHADORES');

-- CreateEnum
CREATE TYPE "StatusTratamentoOrtodontico" AS ENUM ('ATIVO', 'PAUSADO', 'FINALIZADO');

-- CreateEnum
CREATE TYPE "StatusManutencaoOrtodontica" AS ENUM ('AGENDADA', 'REALIZADA', 'FALTOU');

-- CreateTable
CREATE TABLE "TratamentoOrtodontico" (
    "id" TEXT NOT NULL,
    "pacienteId" TEXT NOT NULL,
    "tipo" "TipoTratamentoOrtodontico" NOT NULL,
    "dataInicio" TIMESTAMP(3) NOT NULL,
    "profissionalId" TEXT,
    "status" "StatusTratamentoOrtodontico" NOT NULL DEFAULT 'ATIVO',
    "previsaoAlta" TIMESTAMP(3),
    "finalizadoEm" TIMESTAMP(3),
    "motivoPausa" TEXT,
    "observacoes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TratamentoOrtodontico_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ManutencaoOrtodontica" (
    "id" TEXT NOT NULL,
    "tratamentoId" TEXT NOT NULL,
    "data" TIMESTAMP(3) NOT NULL,
    "procedimento" TEXT NOT NULL,
    "profissionalId" TEXT,
    "status" "StatusManutencaoOrtodontica" NOT NULL DEFAULT 'AGENDADA',
    "observacoes" TEXT,
    "agendamentoId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ManutencaoOrtodontica_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TrocaAlinhador" (
    "id" TEXT NOT NULL,
    "tratamentoId" TEXT NOT NULL,
    "numero" INTEGER NOT NULL,
    "dataTroca" TIMESTAMP(3) NOT NULL,
    "observacoes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TrocaAlinhador_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "TratamentoOrtodontico_pacienteId_idx" ON "TratamentoOrtodontico"("pacienteId");

-- CreateIndex
CREATE INDEX "TratamentoOrtodontico_status_idx" ON "TratamentoOrtodontico"("status");

-- CreateIndex
CREATE INDEX "TratamentoOrtodontico_profissionalId_idx" ON "TratamentoOrtodontico"("profissionalId");

-- CreateIndex
CREATE INDEX "ManutencaoOrtodontica_tratamentoId_idx" ON "ManutencaoOrtodontica"("tratamentoId");

-- CreateIndex
CREATE INDEX "ManutencaoOrtodontica_data_idx" ON "ManutencaoOrtodontica"("data");

-- CreateIndex
CREATE INDEX "ManutencaoOrtodontica_status_idx" ON "ManutencaoOrtodontica"("status");

-- CreateIndex
CREATE INDEX "TrocaAlinhador_tratamentoId_idx" ON "TrocaAlinhador"("tratamentoId");

-- CreateIndex
CREATE UNIQUE INDEX "TrocaAlinhador_tratamentoId_numero_key" ON "TrocaAlinhador"("tratamentoId", "numero");

-- AddForeignKey
ALTER TABLE "TratamentoOrtodontico" ADD CONSTRAINT "TratamentoOrtodontico_pacienteId_fkey" FOREIGN KEY ("pacienteId") REFERENCES "Paciente"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TratamentoOrtodontico" ADD CONSTRAINT "TratamentoOrtodontico_profissionalId_fkey" FOREIGN KEY ("profissionalId") REFERENCES "Usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ManutencaoOrtodontica" ADD CONSTRAINT "ManutencaoOrtodontica_tratamentoId_fkey" FOREIGN KEY ("tratamentoId") REFERENCES "TratamentoOrtodontico"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ManutencaoOrtodontica" ADD CONSTRAINT "ManutencaoOrtodontica_profissionalId_fkey" FOREIGN KEY ("profissionalId") REFERENCES "Usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ManutencaoOrtodontica" ADD CONSTRAINT "ManutencaoOrtodontica_agendamentoId_fkey" FOREIGN KEY ("agendamentoId") REFERENCES "Agendamento"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TrocaAlinhador" ADD CONSTRAINT "TrocaAlinhador_tratamentoId_fkey" FOREIGN KEY ("tratamentoId") REFERENCES "TratamentoOrtodontico"("id") ON DELETE CASCADE ON UPDATE CASCADE;

