-- Varredura 12 (frente backend modelos/documentos): ModeloDocumento
-- "Ambas" de verdade.
--
-- Causa do defeito "modelos não carregam": `modelos_documentos.areaSistema`
-- era obrigatório com DEFAULT 'HARMONIZACAO'. Tipo de documento já era
-- anulável (null = Ambas), modelo não: o mesmo modelo para as duas áreas
-- precisava existir duas vezes e modelo legado/migrado sem área explícita
-- nascia HARMONIZACAO, invisível na Odontologia pelo filtro estrito.
--
-- Esta migration, conservadora e idempotente (nunca apaga modelo nem
-- documento emitido):
--   1. torna `areaSistema` anulável e remove o default silencioso
--      (null = Ambas; quem cria grava área ativa ou Ambas explicitamente);
--   2. repara o legado reclassificando pela prova mais forte disponível:
--      área do tipo > código do tipo inequívoco > nome inequívoco >
--      genérico que nasceu no default HARMONIZACAO vira null (Ambas);
--   3. par semeado um-por-área com o mesmo nome (ex.: recibo) NÃO é
--      mexido: é intencional, não legado;
--   4. toda reclassificação respeita a unicidade (nome, areaSistema):
--      se já existe modelo com o mesmo nome na área de destino, o legado
--      fica como está (o seed reconhece o padrão pelo nome+tipo).

ALTER TABLE "modelos_documentos"
  ALTER COLUMN "areaSistema" DROP NOT NULL;
ALTER TABLE "modelos_documentos"
  ALTER COLUMN "areaSistema" DROP DEFAULT;

-- 2a. Tipo com área definida prova a área do modelo (legado nasceu no
-- default HARMONIZACAO mesmo sendo de Odontologia, e vice-versa).
UPDATE "modelos_documentos" m
SET "areaSistema" = t."areaSistema"
FROM "tipos_documentos" t
WHERE t."id" = m."tipoDocumentoId"
  AND t."areaSistema" IS NOT NULL
  AND m."areaSistema" IS DISTINCT FROM t."areaSistema"
  AND NOT EXISTS (
    SELECT 1 FROM "modelos_documentos" outro
    WHERE outro."id" <> m."id"
      AND outro."nome" = m."nome"
      AND outro."areaSistema" = t."areaSistema"
  );

-- 2b. Tipo Ambas (null) mas código inequívoco: o código prova a área do
-- tipo e do modelo (ex.: ATESTADO_ODONTOLOGICO, RECEITUARIO_HARMONIZACAO).
UPDATE "tipos_documentos" t
SET "areaSistema" = CASE
      WHEN t."codigo" LIKE '%ODONTOLOG%' THEN 'ODONTOLOGIA'::"AreaSistema"
      ELSE 'HARMONIZACAO'::"AreaSistema"
    END
WHERE t."areaSistema" IS NULL
  AND (t."codigo" LIKE '%ODONTOLOG%' OR t."codigo" LIKE '%HARMONIZACAO')
  AND NOT EXISTS (
    SELECT 1 FROM "tipos_documentos" outro
    WHERE outro."id" <> t."id"
      AND outro."codigo" = t."codigo"
      AND outro."areaSistema" = CASE
        WHEN t."codigo" LIKE '%ODONTOLOG%' THEN 'ODONTOLOGIA'::"AreaSistema"
        ELSE 'HARMONIZACAO'::"AreaSistema"
      END
  )
  AND NOT EXISTS (
    SELECT 1 FROM "tipos_documentos" outro
    WHERE outro."id" <> t."id"
      AND outro."nome" = t."nome"
      AND outro."areaSistema" = CASE
        WHEN t."codigo" LIKE '%ODONTOLOG%' THEN 'ODONTOLOGIA'::"AreaSistema"
        ELSE 'HARMONIZACAO'::"AreaSistema"
      END
  );

-- Reaplica 2a para os tipos recém-reclassificados pelo código.
UPDATE "modelos_documentos" m
SET "areaSistema" = t."areaSistema"
FROM "tipos_documentos" t
WHERE t."id" = m."tipoDocumentoId"
  AND t."areaSistema" IS NOT NULL
  AND m."areaSistema" IS DISTINCT FROM t."areaSistema"
  AND NOT EXISTS (
    SELECT 1 FROM "modelos_documentos" outro
    WHERE outro."id" <> m."id"
      AND outro."nome" = m."nome"
      AND outro."areaSistema" = t."areaSistema"
  );

-- 2c. Tipo Ambas e nome do modelo inequívoco de uma área só (termos que
-- só existem numa área, espelhando inferirAreaInequivocaPorTexto):
-- reclassifica para essa área. Nome com termos das duas áreas é ambíguo
-- e não entra aqui.
UPDATE "modelos_documentos" m
SET "areaSistema" = 'ODONTOLOGIA'
FROM "tipos_documentos" t
WHERE t."id" = m."tipoDocumentoId"
  AND t."areaSistema" IS NULL
  AND m."areaSistema" = 'HARMONIZACAO'
  AND (
    lower(m."nome") LIKE '%odontolog%' OR lower(m."nome") LIKE '%odontológ%'
    OR lower(m."nome") LIKE '%ortodont%' OR lower(m."nome") LIKE '%endodont%'
    OR lower(m."nome") LIKE '%periodont%' OR lower(m."nome") LIKE '%implantodont%'
    OR lower(m."nome") LIKE '%prótese dentária%' OR lower(m."nome") LIKE '%protese dentaria%'
    OR lower(m."nome") LIKE '%clareamento dental%'
  )
  AND NOT (
    lower(m."nome") LIKE '%harmoniza%' OR lower(m."nome") LIKE '%botox%'
    OR lower(m."nome") LIKE '%toxina botul%'
  )
  AND NOT EXISTS (
    SELECT 1 FROM "modelos_documentos" outro
    WHERE outro."id" <> m."id"
      AND outro."nome" = m."nome"
      AND outro."areaSistema" = 'ODONTOLOGIA'
  );

-- 2d. Genérico que nasceu no default HARMONIZACAO (tipo Ambas, nome sem
-- termo inequívoco de nenhuma área) vira Ambas (null), com selo na tela.
-- Exceção: par um-por-área com o mesmo nome é intencional (semeado nas
-- duas áreas) e fica como está. Modelo ODONTOLOGIA genérico também fica:
-- nasceu carimbado pela área ativa, não pelo default.
UPDATE "modelos_documentos" m
SET "areaSistema" = NULL
FROM "tipos_documentos" t
WHERE t."id" = m."tipoDocumentoId"
  AND t."areaSistema" IS NULL
  AND m."areaSistema" = 'HARMONIZACAO'
  AND NOT (
    lower(m."nome") LIKE '%odontolog%' OR lower(m."nome") LIKE '%odontológ%'
    OR lower(m."nome") LIKE '%ortodont%' OR lower(m."nome") LIKE '%endodont%'
    OR lower(m."nome") LIKE '%periodont%' OR lower(m."nome") LIKE '%implantodont%'
    OR lower(m."nome") LIKE '%harmoniza%' OR lower(m."nome") LIKE '%botox%'
    OR lower(m."nome") LIKE '%toxina botul%'
    OR lower(m."nome") LIKE '%preenchimento facial%'
    OR lower(m."nome") LIKE '%ácido hialurônico%' OR lower(m."nome") LIKE '%acido hialuronico%'
    OR lower(m."nome") LIKE '%bioestimulador%' OR lower(m."nome") LIKE '%skinbooster%'
  )
  AND NOT EXISTS (
    SELECT 1 FROM "modelos_documentos" outro
    WHERE outro."id" <> m."id"
      AND outro."nome" = m."nome"
      AND outro."areaSistema" = 'ODONTOLOGIA'
  )
  AND NOT EXISTS (
    SELECT 1 FROM "modelos_documentos" outro
    WHERE outro."id" <> m."id"
      AND outro."nome" = m."nome"
      AND outro."areaSistema" IS NULL
  );
