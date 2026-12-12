-- Fluxo por módulos (aprovado pelo Diego em 2026-12-12): orçamento
-- unificado (Odontologia + Harmonização no mesmo objeto, com profissional
-- e itens vinculados ao procedimento cadastrado), pontos de aplicação na
-- evolução de Harmonização alimentando a baixa automática, procedimento
-- no agendamento e forma de pagamento na conta a receber gerada pela
-- aprovação. Somente colunas/tabela novas e anuláveis: dados existentes
-- de plano de tratamento e orçamento são preservados sem perda.
ALTER TABLE "Orcamento"
  ADD COLUMN IF NOT EXISTS "profissionalId" TEXT,
  ADD COLUMN IF NOT EXISTS "profissionalNome" TEXT,
  ADD COLUMN IF NOT EXISTS "aprovadoEm" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "primeiroVencimento" TIMESTAMP(3);

ALTER TABLE "OrcamentoItem"
  ADD COLUMN IF NOT EXISTS "procedimentoId" TEXT,
  ADD COLUMN IF NOT EXISTS "duracaoMinutos" INTEGER;

ALTER TABLE "ContaReceber"
  ADD COLUMN IF NOT EXISTS "planoTratamentoOdontologicoId" TEXT,
  ADD COLUMN IF NOT EXISTS "formaPagamento" TEXT;

ALTER TABLE "Agendamento"
  ADD COLUMN IF NOT EXISTS "procedimentoId" TEXT;

CREATE TABLE IF NOT EXISTS "EvolucaoPontoAplicacao" (
  "id" TEXT NOT NULL,
  "evolucaoId" TEXT NOT NULL,
  "numero" INTEGER NOT NULL,
  "vista" "VistaMapaAplicacao" NOT NULL DEFAULT 'FRONTAL',
  "posicaoX" DECIMAL(5,2),
  "posicaoY" DECIMAL(5,2),
  "regiao" TEXT,
  "produtoId" TEXT,
  "produtoNome" TEXT NOT NULL,
  "marca" TEXT,
  "quantidade" DECIMAL(14,3) NOT NULL,
  "unidade" TEXT NOT NULL,
  "lote" TEXT,
  "observacao" TEXT,
  "cor" TEXT NOT NULL DEFAULT '#B38B49',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "EvolucaoPontoAplicacao_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "ContaReceber_planoTratamentoOdontologicoId_key"
  ON "ContaReceber"("planoTratamentoOdontologicoId");
CREATE UNIQUE INDEX IF NOT EXISTS "EvolucaoPontoAplicacao_evolucaoId_numero_key"
  ON "EvolucaoPontoAplicacao"("evolucaoId", "numero");
CREATE INDEX IF NOT EXISTS "EvolucaoPontoAplicacao_evolucaoId_idx"
  ON "EvolucaoPontoAplicacao"("evolucaoId");
CREATE INDEX IF NOT EXISTS "EvolucaoPontoAplicacao_produtoId_idx"
  ON "EvolucaoPontoAplicacao"("produtoId");
CREATE INDEX IF NOT EXISTS "Agendamento_procedimentoId_idx"
  ON "Agendamento"("procedimentoId");

DO $$ BEGIN
  ALTER TABLE "Orcamento" ADD CONSTRAINT "Orcamento_profissionalId_fkey"
    FOREIGN KEY ("profissionalId") REFERENCES "Usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "OrcamentoItem" ADD CONSTRAINT "OrcamentoItem_procedimentoId_fkey"
    FOREIGN KEY ("procedimentoId") REFERENCES "procedimentos"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "ContaReceber" ADD CONSTRAINT "ContaReceber_planoTratamentoOdontologicoId_fkey"
    FOREIGN KEY ("planoTratamentoOdontologicoId") REFERENCES "planos_tratamento_odontologicos"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "Agendamento" ADD CONSTRAINT "Agendamento_procedimentoId_fkey"
    FOREIGN KEY ("procedimentoId") REFERENCES "procedimentos"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "EvolucaoPontoAplicacao" ADD CONSTRAINT "EvolucaoPontoAplicacao_evolucaoId_fkey"
    FOREIGN KEY ("evolucaoId") REFERENCES "EvolucaoClinica"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "EvolucaoPontoAplicacao" ADD CONSTRAINT "EvolucaoPontoAplicacao_produtoId_fkey"
    FOREIGN KEY ("produtoId") REFERENCES "produtos"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
