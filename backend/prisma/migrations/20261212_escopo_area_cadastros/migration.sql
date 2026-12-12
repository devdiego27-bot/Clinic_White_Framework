-- Separação Odontologia x Harmonização (varredura 3): escopo de área
-- nos cadastros de estoque/financeiro que vazavam entre os ambientes.
-- NULL = compartilhado entre as duas áreas (registros legados e quem
-- escolher "Ambas" no cadastro); preenchido = só aparece naquela área.
-- Marcas e unidades de medida seguem compartilhadas por desenho
-- (não têm saldo nem vínculo clínico); o saldo do produto já era
-- separado por área em "produto_estoque".
ALTER TABLE "produtos"
  ADD COLUMN IF NOT EXISTS "areaSistema" "AreaSistema";
ALTER TABLE "categorias_produtos"
  ADD COLUMN IF NOT EXISTS "areaSistema" "AreaSistema";
ALTER TABLE "salas_atendimento"
  ADD COLUMN IF NOT EXISTS "areaSistema" "AreaSistema";
ALTER TABLE "Fornecedor"
  ADD COLUMN IF NOT EXISTS "areaSistema" "AreaSistema";

CREATE INDEX IF NOT EXISTS "produtos_areaSistema_idx"
  ON "produtos" ("areaSistema");
CREATE INDEX IF NOT EXISTS "categorias_produtos_areaSistema_idx"
  ON "categorias_produtos" ("areaSistema");
CREATE INDEX IF NOT EXISTS "salas_atendimento_areaSistema_idx"
  ON "salas_atendimento" ("areaSistema");
CREATE INDEX IF NOT EXISTS "Fornecedor_areaSistema_idx"
  ON "Fornecedor" ("areaSistema");

-- Backfill legado: categoria com grupo de uma área só ganha o escopo
-- dessa área; produto herda o escopo da sua categoria. Grupo genérico
-- continua compartilhado (NULL).
UPDATE "categorias_produtos"
SET "areaSistema" = 'ODONTOLOGIA'
WHERE "areaSistema" IS NULL AND lower(trim("grupo")) = 'odontologia';
UPDATE "categorias_produtos"
SET "areaSistema" = 'HARMONIZACAO'
WHERE "areaSistema" IS NULL AND lower(trim("grupo")) LIKE 'harmoniza%';

UPDATE "produtos" p
SET "areaSistema" = c."areaSistema"
FROM "categorias_produtos" c
WHERE p."areaSistema" IS NULL
  AND p."categoriaId" = c."id"
  AND c."areaSistema" IS NOT NULL;
