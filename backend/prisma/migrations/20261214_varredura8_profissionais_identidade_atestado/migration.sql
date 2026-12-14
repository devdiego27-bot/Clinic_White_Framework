-- Correções da varredura 8 (frente A): profissionais vazios nos
-- seletores, atestado sem tipo/modelo e cabeçalho genérico/Formosa.
-- Idempotente e conservadora: nada é apagado; área só é completada
-- pela profissão clínica/ADMIN, nunca removida.

-- ---------------------------------------------------------------------
-- 1) Identidade real da clínica para documentos (nome/endereço/
--    telefone/CNPJ/cidade/UF). Sem cadastro, o documento omite a
--    linha — nunca presume cidade. Backfill: nomeClinica herda o
--    nomeSistema quando ele já é um nome real (não o genérico).
-- ---------------------------------------------------------------------
ALTER TABLE "ConfiguracaoClinica"
  ADD COLUMN IF NOT EXISTS "nomeClinica" TEXT,
  ADD COLUMN IF NOT EXISTS "endereco" TEXT,
  ADD COLUMN IF NOT EXISTS "telefone" TEXT,
  ADD COLUMN IF NOT EXISTS "cnpj" TEXT,
  ADD COLUMN IF NOT EXISTS "cidade" TEXT,
  ADD COLUMN IF NOT EXISTS "estado" TEXT;

UPDATE "ConfiguracaoClinica"
SET "nomeClinica" = TRIM("nomeSistema")
WHERE "nomeClinica" IS NULL
  AND TRIM(COALESCE("nomeSistema", '')) <> ''
  AND LOWER(TRIM("nomeSistema")) <> 'sistema da clínica'
  AND LOWER(TRIM("nomeSistema")) !~ '^marcella[\s-]?erp$';

-- ---------------------------------------------------------------------
-- 2) Profissionais invisíveis nos seletores (evolução/receituário/
--    agenda das duas áreas): legado com areasPermitidas vazio ou sem
--    a área da própria profissão clínica ganha a área que faltava.
--    Quem já tem escopo explícito de outra profissão não é movido.
-- ---------------------------------------------------------------------
-- ADMIN atende nas duas áreas (cadastro já força; legado completa).
UPDATE "Usuario"
SET "areasPermitidas" = ARRAY['HARMONIZACAO', 'ODONTOLOGIA']::"AreaSistema"[]
WHERE "perfil" = 'ADMIN'
  AND NOT ("areasPermitidas" @> ARRAY['HARMONIZACAO', 'ODONTOLOGIA']::"AreaSistema"[]);

-- Dentista sempre aparece na Odontologia (default legado era só
-- HARMONIZACAO e escondia o dentista da própria área).
UPDATE "Usuario"
SET "areasPermitidas" = "areasPermitidas" || ARRAY['ODONTOLOGIA']::"AreaSistema"[]
WHERE "profissao" = 'DENTISTA'
  AND "perfil" IN ('ADMIN', 'PROFISSIONAL')
  AND NOT ('ODONTOLOGIA' = ANY ("areasPermitidas"));

-- Biomédico/harmonizador sempre aparece na Harmonização.
UPDATE "Usuario"
SET "areasPermitidas" = "areasPermitidas" || ARRAY['HARMONIZACAO']::"AreaSistema"[]
WHERE "profissao" IN ('BIOMEDICO', 'HARMONIZADOR')
  AND "perfil" IN ('ADMIN', 'PROFISSIONAL')
  AND NOT ('HARMONIZACAO' = ANY ("areasPermitidas"));

-- Profissional de atendimento sem nenhuma área gravada (legado):
-- escopo vazio é "Ambas" na regra dos seletores; grava as duas para
-- o dado ficar explícito e a autenticação não bloquear por área.
UPDATE "Usuario"
SET "areasPermitidas" = ARRAY['HARMONIZACAO', 'ODONTOLOGIA']::"AreaSistema"[]
WHERE "perfil" IN ('ADMIN', 'PROFISSIONAL')
  AND COALESCE(array_length("areasPermitidas", 1), 0) = 0;

-- areaInicial fora das áreas permitidas (legado) volta para uma área
-- válida, preferindo a área da profissão clínica.
UPDATE "Usuario"
SET "areaInicial" = CASE
  WHEN "profissao" = 'DENTISTA' AND 'ODONTOLOGIA' = ANY ("areasPermitidas")
    THEN 'ODONTOLOGIA'::"AreaSistema"
  ELSE "areasPermitidas"[1]
END
WHERE COALESCE(array_length("areasPermitidas", 1), 0) > 0
  AND NOT ("areaInicial" = ANY ("areasPermitidas"));
