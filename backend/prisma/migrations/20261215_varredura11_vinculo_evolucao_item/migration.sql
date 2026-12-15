-- Varredura 11 (frente A): vínculo explícito evolução <-> item de
-- orçamento/plano. Evolução que consome item orçado/planejado não
-- gera conta/produção duplicada; o vínculo gravado é a prova de
-- consumo (quantidade, cancelamento com recebimento, prévia).
-- Idempotente e conservadora: colunas anuláveis, nada é apagado;
-- legado sem vínculo continua legível (null = avulsa/legada, o
-- snapshot da produção segue valendo como fallback de leitura).
ALTER TABLE "EvolucaoClinica"
  ADD COLUMN IF NOT EXISTS "orcamentoItemId" TEXT,
  ADD COLUMN IF NOT EXISTS "planoTratamentoOdontologicoItemId" TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'EvolucaoClinica_orcamentoItemId_fkey'
  ) THEN
    ALTER TABLE "EvolucaoClinica"
      ADD CONSTRAINT "EvolucaoClinica_orcamentoItemId_fkey"
      FOREIGN KEY ("orcamentoItemId") REFERENCES "OrcamentoItem"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'EvolucaoClinica_planoTratamentoOdontologicoItemId_fkey'
  ) THEN
    ALTER TABLE "EvolucaoClinica"
      ADD CONSTRAINT "EvolucaoClinica_planoTratamentoOdontologicoItemId_fkey"
      FOREIGN KEY ("planoTratamentoOdontologicoItemId")
      REFERENCES "plano_tratamento_odontologico_itens"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "EvolucaoClinica_orcamentoItemId_idx"
  ON "EvolucaoClinica"("orcamentoItemId");
CREATE INDEX IF NOT EXISTS "EvolucaoClinica_planoTratamentoOdontologicoItemId_idx"
  ON "EvolucaoClinica"("planoTratamentoOdontologicoItemId");

-- Backfill conservador: só preenche quando a produção da evolução
-- já apontava para um orçamento (snapshot) E existe exatamente UM
-- item desse orçamento com o mesmo procedimento da evolução.
-- Ambíguo ou sem prova: fica null, sem inventar vínculo.
UPDATE "EvolucaoClinica" e
SET "orcamentoItemId" = unico."id"
FROM (
  SELECT p."origemRegistroId" AS evolucao_id, MIN(i."id") AS "id"
  FROM "producoes_profissionais" p
  JOIN "OrcamentoItem" i
    ON i."orcamentoId" = p."dadosSnapshot"->>'orcamentoId'
  JOIN "EvolucaoClinica" ev
    ON ev."id" = p."origemRegistroId"
   AND i."procedimentoId" = ev."procedimentoId"
  WHERE p."dadosSnapshot"->>'orcamentoId' IS NOT NULL
    AND p."statusRepasse" <> 'CANCELADO'
  GROUP BY p."origemRegistroId"
  HAVING COUNT(*) = 1
) unico
WHERE e."id" = unico.evolucao_id
  AND e."orcamentoItemId" IS NULL;
