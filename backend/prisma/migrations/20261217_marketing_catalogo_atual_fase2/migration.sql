-- Marketing fase 2: catálogo atual x histórico.
-- Snapshot dos IDs que a Meta devolve na sincronização manual;
-- o que está no banco e fora do snapshot é histórico e não soma
-- no filtro "atual". Idempotente: rodar de novo não apaga snapshot
-- já gravado nem altera dados existentes (colunas novas nascem
-- vazias/nulas = sem snapshot, padrão mostra tudo até o 1º sync).

ALTER TABLE "MarketingMetaIntegracao"
  ADD COLUMN IF NOT EXISTS "campanhasAtuaisMetaIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

ALTER TABLE "MarketingMetaIntegracao"
  ADD COLUMN IF NOT EXISTS "conjuntosAtuaisMetaIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

ALTER TABLE "MarketingMetaIntegracao"
  ADD COLUMN IF NOT EXISTS "anunciosAtuaisMetaIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

ALTER TABLE "MarketingMetaIntegracao"
  ADD COLUMN IF NOT EXISTS "snapshotCatalogoMetaEm" TIMESTAMP(3);
