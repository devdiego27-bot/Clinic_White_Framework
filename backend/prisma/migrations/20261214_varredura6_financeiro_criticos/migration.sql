-- Correções financeiras da varredura 6 (2026-12-14), escopo A.
-- Idempotente e conservadora: nenhum registro é apagado; índices
-- únicos parciais só nascem se não houver duplicados ativos legados
-- (a clínica cancela os excedentes e a próxima atualização cria).

-- 1) Recibo idempotente por parcela (não só por pagamento).
ALTER TABLE "recibos_pagamento"
  ADD COLUMN IF NOT EXISTS "parcelaReceberId" TEXT;

UPDATE "recibos_pagamento" r
SET "parcelaReceberId" = p."parcelaId"
FROM "PagamentoReceber" p
WHERE r."pagamentoReceberId" = p."id"
  AND r."parcelaReceberId" IS NULL
  AND p."parcelaId" IS NOT NULL;

UPDATE "recibos_pagamento" r
SET "parcelaReceberId" = r."dadosSnapshot" -> 'parcela' ->> 'id'
WHERE r."parcelaReceberId" IS NULL
  AND r."dadosSnapshot" -> 'parcela' ->> 'id' IS NOT NULL
  AND EXISTS (
    SELECT 1 FROM "ParcelaReceber" pr
    WHERE pr."id" = r."dadosSnapshot" -> 'parcela' ->> 'id'
  );

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'recibos_pagamento_parcelaReceberId_fkey'
  ) THEN
    ALTER TABLE "recibos_pagamento"
      ADD CONSTRAINT "recibos_pagamento_parcelaReceberId_fkey"
      FOREIGN KEY ("parcelaReceberId") REFERENCES "ParcelaReceber" ("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "recibos_pagamento_parcelaReceberId_idx"
  ON "recibos_pagamento" ("parcelaReceberId");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM "recibos_pagamento"
    WHERE "parcelaReceberId" IS NOT NULL AND "status" <> 'CANCELADO'
    GROUP BY "parcelaReceberId" HAVING COUNT(*) > 1
  ) THEN
    CREATE UNIQUE INDEX IF NOT EXISTS "recibos_pagamento_parcela_ativa_key"
      ON "recibos_pagamento" ("parcelaReceberId")
      WHERE "parcelaReceberId" IS NOT NULL AND "status" <> 'CANCELADO';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM "recibos_pagamento"
    WHERE "pagamentoReceberId" IS NOT NULL AND "status" <> 'CANCELADO'
    GROUP BY "pagamentoReceberId" HAVING COUNT(*) > 1
  ) THEN
    CREATE UNIQUE INDEX IF NOT EXISTS "recibos_pagamento_pagamento_ativo_key"
      ON "recibos_pagamento" ("pagamentoReceberId")
      WHERE "pagamentoReceberId" IS NOT NULL AND "status" <> 'CANCELADO';
  END IF;
END $$;

-- 2) Nome da forma cadastrada também no pagamento a pagar.
ALTER TABLE "PagamentoPagar"
  ADD COLUMN IF NOT EXISTS "formaPagamentoNome" TEXT;

-- 3) Forma de pagamento é cadastro financeiro da clínica: forma
-- presa numa área passa a compartilhada (Ambas), salvo quando já
-- existe outra forma ativa com o mesmo nome (cada área mantém a sua).
UPDATE "formas_pagamento" f
SET "areaSistema" = NULL
WHERE f."areaSistema" IS NOT NULL
  AND f."deletedAt" IS NULL
  AND NOT EXISTS (
    SELECT 1 FROM "formas_pagamento" outra
    WHERE outra."id" <> f."id"
      AND outra."deletedAt" IS NULL
      AND LOWER(outra."nome") = LOWER(f."nome")
  );

-- 4) Repasse profissional categorizado (DRE sem "Sem categoria"):
-- garante a categoria e vincula contas de repasse sem categoria.
INSERT INTO "CategoriaFinanceira"
  ("id", "nome", "descricao", "tipo", "natureza", "ativa", "areaSistema", "createdAt", "updatedAt")
SELECT
  'cat-repasse-' || md5(random()::text || clock_timestamp()::text),
  'Repasse profissional',
  'Repasses a profissionais gerados automaticamente pelo fechamento de repasse.',
  'DESPESA', 'FOLHA', true, NULL, NOW(), NOW()
WHERE NOT EXISTS (
  SELECT 1 FROM "CategoriaFinanceira"
  WHERE LOWER("nome") LIKE '%repasse%' AND "tipo" = 'DESPESA'
);

UPDATE "ContaPagar" cp
SET "categoriaId" = cat."id"
FROM (
  SELECT "id" FROM "CategoriaFinanceira"
  WHERE LOWER("nome") LIKE '%repasse%' AND "tipo" = 'DESPESA'
  ORDER BY ("areaSistema" IS NULL) DESC, "createdAt" ASC
  LIMIT 1
) cat
WHERE cp."origem" = 'REPASSE_PROFISSIONAL'
  AND cp."categoriaId" IS NULL;
