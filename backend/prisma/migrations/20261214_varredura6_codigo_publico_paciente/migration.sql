-- Código público estável do paciente (varredura 6, 2026-12-14).
-- Idempotente e conservadora: nenhum registro é apagado ou alterado
-- além de ganhar o código; rodar de novo não renumera ninguém.
-- Cada clínica tem banco próprio, então a sequência é por clínica.
-- O código nunca é reutilizado: a sequência só avança (excluir um
-- paciente não libera o código dele para outro).

-- 1) Coluna nova, ainda anulável para o backfill.
ALTER TABLE "Paciente"
  ADD COLUMN IF NOT EXISTS "codigoPublico" INTEGER;

-- 2) Backfill único: quem ainda não tem código recebe o próximo
--    número depois do maior já existente, na ordem de cadastro
--    (createdAt, id como desempate estável). Quem já tem código
--    não é tocado — é isso que torna a migration idempotente.
WITH base AS (
  SELECT COALESCE(MAX("codigoPublico"), 0) AS maior FROM "Paciente"
),
faltantes AS (
  SELECT
    p."id",
    base.maior + ROW_NUMBER() OVER (ORDER BY p."createdAt" ASC, p."id" ASC) AS codigo
  FROM "Paciente" p
  CROSS JOIN base
  WHERE p."codigoPublico" IS NULL
)
UPDATE "Paciente" p
SET "codigoPublico" = f.codigo
FROM faltantes f
WHERE p."id" = f."id";

-- 3) Sequência dos próximos pacientes (mesmo nome que o Prisma
--    gera para @default(autoincrement())).
CREATE SEQUENCE IF NOT EXISTS "Paciente_codigoPublico_seq";

ALTER TABLE "Paciente"
  ALTER COLUMN "codigoPublico"
  SET DEFAULT nextval('"Paciente_codigoPublico_seq"');

-- 4) A sequência continua depois do maior código existente, sem
--    nunca voltar atrás (se já avançou por exclusões, mantém).
DO $$
DECLARE
  maior INTEGER;
  atual BIGINT;
  chamada BOOLEAN;
BEGIN
  SELECT COALESCE(MAX("codigoPublico"), 0) INTO maior FROM "Paciente";
  SELECT last_value, is_called INTO atual, chamada
    FROM "Paciente_codigoPublico_seq";
  IF maior = 0 AND NOT chamada THEN
    -- Base vazia: o próximo paciente é o código 1.
    PERFORM setval('"Paciente_codigoPublico_seq"', 1, false);
  ELSIF NOT chamada OR atual < maior THEN
    PERFORM setval('"Paciente_codigoPublico_seq"', GREATEST(maior, 1), true);
  END IF;
END $$;

-- 5) Único por clínica (banco) e obrigatório daqui para frente.
CREATE UNIQUE INDEX IF NOT EXISTS "Paciente_codigoPublico_key"
  ON "Paciente" ("codigoPublico");

ALTER TABLE "Paciente"
  ALTER COLUMN "codigoPublico" SET NOT NULL;
