-- Correções da varredura 5 (2026-12-14).
-- Idempotente e conservadora: nenhum registro é apagado, nenhuma conta
-- paga é duplicada e área só é inferida com prova inequívoca. Legado
-- ambíguo continua "Ambas" (NULL) com selo na tela para a clínica decidir.

-- ---------------------------------------------------------------------
-- 1) Fechamento de repasse por área + cobrança única da evolução
-- ---------------------------------------------------------------------
ALTER TABLE "fechamentos_repasse_profissionais"
  ADD COLUMN IF NOT EXISTS "areaSistema" "AreaSistema";

ALTER TABLE "ContaReceber"
  ADD COLUMN IF NOT EXISTS "evolucaoClinicaId" TEXT;

ALTER TABLE "PagamentoReceber"
  ADD COLUMN IF NOT EXISTS "formaPagamentoNome" TEXT;

ALTER TABLE "recibos_pagamento"
  ADD COLUMN IF NOT EXISTS "formaPagamentoNome" TEXT;

-- Área do fechamento: só quando todas as produções vinculadas são de
-- uma única área. Fechamento misto/vazio fica NULL (decisão manual).
UPDATE "fechamentos_repasse_profissionais" f
SET "areaSistema" = v."areaSistema"
FROM (
  SELECT "fechamentoRepasseId",
         MIN("areaSistema"::text)::"AreaSistema" AS "areaSistema"
  FROM "producoes_profissionais"
  WHERE "fechamentoRepasseId" IS NOT NULL
  GROUP BY "fechamentoRepasseId"
  HAVING COUNT(DISTINCT "areaSistema") = 1
) v
WHERE f."id" = v."fechamentoRepasseId"
  AND f."areaSistema" IS NULL;

-- Conta a pagar do repasse ainda não paga cai na área provada do
-- fechamento (era o defeito: Harmonização gerando em Odontologia).
-- Conta paga não é tocada: histórico financeiro não se reescreve nem
-- se duplica; a correção vale daqui para frente e para o aberto.
UPDATE "ContaPagar" cp
SET "areaSistema" = f."areaSistema"
FROM "fechamentos_repasse_profissionais" f
WHERE f."contaPagarId" = cp."id"
  AND f."areaSistema" IS NOT NULL
  AND cp."areaSistema" <> f."areaSistema"
  AND cp."status" NOT IN ('PAGA', 'CANCELADA');

-- Vínculo conta <-> evolução via produção de Harmonização, só sem
-- conflito (uma produção por conta, conta sem orçamento/plano/item).
UPDATE "ContaReceber" cr
SET "evolucaoClinicaId" = v."origemRegistroId"
FROM (
  SELECT "contaReceberId", MIN("origemRegistroId") AS "origemRegistroId"
  FROM "producoes_profissionais"
  WHERE "origem" = 'HARMONIZACAO_EVOLUCAO'
    AND "contaReceberId" IS NOT NULL
  GROUP BY "contaReceberId"
  HAVING COUNT(DISTINCT "origemRegistroId") = 1
) v
WHERE cr."id" = v."contaReceberId"
  AND cr."evolucaoClinicaId" IS NULL
  AND cr."orcamentoId" IS NULL
  AND cr."planoTratamentoOdontologicoId" IS NULL
  AND cr."planoTratamentoOdontologicoItemId" IS NULL
  AND EXISTS (SELECT 1 FROM "EvolucaoClinica" e WHERE e."id" = v."origemRegistroId")
  AND NOT EXISTS (
    SELECT 1 FROM "ContaReceber" outra
    WHERE outra."evolucaoClinicaId" = v."origemRegistroId"
      AND outra."id" <> cr."id"
  );

CREATE UNIQUE INDEX IF NOT EXISTS "ContaReceber_evolucaoClinicaId_key"
  ON "ContaReceber" ("evolucaoClinicaId");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'ContaReceber_evolucaoClinicaId_fkey'
  ) THEN
    ALTER TABLE "ContaReceber"
      ADD CONSTRAINT "ContaReceber_evolucaoClinicaId_fkey"
      FOREIGN KEY ("evolucaoClinicaId") REFERENCES "EvolucaoClinica" ("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "fechamentos_repasse_profissionais_areaSistema_idx"
  ON "fechamentos_repasse_profissionais" ("areaSistema");

-- Numeração do fechamento passa a ser por profissional + área.
ALTER TABLE "fechamentos_repasse_profissionais"
  DROP CONSTRAINT IF EXISTS "fechamentos_repasse_profissionais_profissionalId_numero_key";
CREATE UNIQUE INDEX IF NOT EXISTS "fechamentos_repasse_profissionais_profissionalId_areaSistema_numero_key"
  ON "fechamentos_repasse_profissionais"
     ("profissionalId", "areaSistema", "numero") NULLS NOT DISTINCT;

-- Um recibo ativo por pagamento (retry/concorrência não duplica).
-- Se já houver duplicados ativos legados, o índice não é criado e
-- nada é apagado automaticamente: a clínica cancela os excedentes.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM "recibos_pagamento"
    WHERE "pagamentoReceberId" IS NOT NULL AND "status" <> 'CANCELADO'
    GROUP BY "pagamentoReceberId"
    HAVING COUNT(*) > 1
  ) THEN
    CREATE UNIQUE INDEX IF NOT EXISTS "recibos_pagamento_pagamento_ativo_key"
      ON "recibos_pagamento" ("pagamentoReceberId")
      WHERE "pagamentoReceberId" IS NOT NULL AND "status" <> 'CANCELADO';
  END IF;
END $$;

-- ---------------------------------------------------------------------
-- 2) Unicidade por área (mesmo cadastro pode existir nas duas áreas;
--    NULL = Ambas conta como um escopo só, sem duplicar)
-- ---------------------------------------------------------------------
ALTER TABLE "Fornecedor" DROP CONSTRAINT IF EXISTS "Fornecedor_cpfCnpj_key";
CREATE UNIQUE INDEX IF NOT EXISTS "Fornecedor_cpfCnpj_areaSistema_key"
  ON "Fornecedor" ("cpfCnpj", "areaSistema") NULLS NOT DISTINCT
  WHERE "cpfCnpj" IS NOT NULL;

ALTER TABLE "tipos_documentos" DROP CONSTRAINT IF EXISTS "tipos_documentos_nome_key";
ALTER TABLE "tipos_documentos" DROP CONSTRAINT IF EXISTS "tipos_documentos_codigo_key";
CREATE UNIQUE INDEX IF NOT EXISTS "tipos_documentos_nome_areaSistema_key"
  ON "tipos_documentos" (LOWER("nome"), "areaSistema") NULLS NOT DISTINCT;
CREATE UNIQUE INDEX IF NOT EXISTS "tipos_documentos_codigo_areaSistema_key"
  ON "tipos_documentos" ("codigo", "areaSistema") NULLS NOT DISTINCT
  WHERE "codigo" IS NOT NULL;

ALTER TABLE "formas_pagamento" DROP CONSTRAINT IF EXISTS "formas_pagamento_nome_key";
CREATE UNIQUE INDEX IF NOT EXISTS "formas_pagamento_nome_areaSistema_key"
  ON "formas_pagamento" (LOWER("nome"), "areaSistema") NULLS NOT DISTINCT
  WHERE "deletedAt" IS NULL;

-- ---------------------------------------------------------------------
-- 3) Legado "Ambas": restringe só com prova (uso exclusivo ou nome
--    inequívoco da área, sem uso/saldo contrário)
-- ---------------------------------------------------------------------
-- Tipo de documento pelo código/nome inequívoco. Recibo fica Ambas.
UPDATE "tipos_documentos"
SET "areaSistema" = 'ODONTOLOGIA'
WHERE "areaSistema" IS NULL
  AND (
    COALESCE("codigo", '') LIKE '%ODONTOLOG%'
    OR LOWER("nome") LIKE '%odontol%'
    OR LOWER("nome") LIKE '%odonto%'
  )
  AND COALESCE("codigo", '') <> 'RECIBO_PAGAMENTO';

UPDATE "tipos_documentos"
SET "areaSistema" = 'HARMONIZACAO'
WHERE "areaSistema" IS NULL
  AND (
    COALESCE("codigo", '') LIKE '%HARMONIZ%'
    OR LOWER("nome") LIKE '%harmoniza%'
  )
  AND COALESCE("codigo", '') <> 'RECIBO_PAGAMENTO';

-- Produto: uso exclusivo (movimentação/insumo) sem saldo na outra área,
-- repetindo a regra da varredura 4 para o que nasceu depois dela.
UPDATE "produtos" p
SET "areaSistema" = uso."areaSistema"
FROM (
  SELECT "produtoId", MIN("areaSistema"::text)::"AreaSistema" AS "areaSistema"
  FROM (
    SELECT "produtoId", "areaSistema" FROM "movimentacoes_estoque"
    UNION ALL
    SELECT "produtoId", "areaSistema" FROM "procedimento_insumo"
  ) u
  GROUP BY "produtoId"
  HAVING COUNT(DISTINCT "areaSistema") = 1
) uso
WHERE p."id" = uso."produtoId"
  AND p."areaSistema" IS NULL
  AND p."deletedAt" IS NULL
  AND NOT EXISTS (
    SELECT 1 FROM "produto_estoque" e
    WHERE e."produtoId" = p."id"
      AND e."areaSistema" <> uso."areaSistema"
      AND e."saldoAtual" > 0
      AND e."deletedAt" IS NULL
  );

-- Produto de harmonização pelo nome inequívoco, sem uso/saldo odonto.
UPDATE "produtos" p
SET "areaSistema" = 'HARMONIZACAO'
WHERE p."areaSistema" IS NULL
  AND p."deletedAt" IS NULL
  AND (
    LOWER(p."nome") LIKE '%toxina%'
    OR LOWER(p."nome") LIKE '%botox%'
    OR LOWER(p."nome") LIKE '%hialur%'
    OR LOWER(p."nome") LIKE '%bioestimulador%'
  )
  AND NOT EXISTS (
    SELECT 1 FROM "movimentacoes_estoque" m
    WHERE m."produtoId" = p."id" AND m."areaSistema" = 'ODONTOLOGIA'
  )
  AND NOT EXISTS (
    SELECT 1 FROM "produto_estoque" e
    WHERE e."produtoId" = p."id" AND e."areaSistema" = 'ODONTOLOGIA'
      AND e."saldoAtual" > 0 AND e."deletedAt" IS NULL
  );

-- Marca/unidade: todos os produtos vinculados já escopados numa área.
UPDATE "marcas_produtos" m
SET "areaSistema" = v."areaSistema"
FROM (
  SELECT "marcaId", MIN("areaSistema"::text)::"AreaSistema" AS "areaSistema"
  FROM "produtos"
  WHERE "marcaId" IS NOT NULL AND "deletedAt" IS NULL
  GROUP BY "marcaId"
  HAVING COUNT(DISTINCT "areaSistema") = 1 AND COUNT(*) = COUNT("areaSistema")
) v
WHERE m."id" = v."marcaId" AND m."areaSistema" IS NULL;

UPDATE "unidades_medida" um
SET "areaSistema" = v."areaSistema"
FROM (
  SELECT "unidadeMedidaId", MIN("areaSistema"::text)::"AreaSistema" AS "areaSistema"
  FROM "produtos"
  WHERE "unidadeMedidaId" IS NOT NULL AND "deletedAt" IS NULL
  GROUP BY "unidadeMedidaId"
  HAVING COUNT(DISTINCT "areaSistema") = 1 AND COUNT(*) = COUNT("areaSistema")
) v
WHERE um."id" = v."unidadeMedidaId" AND um."areaSistema" IS NULL;

-- Fornecedor: uso exclusivo em contas/produtos/pedidos de uma área.
UPDATE "Fornecedor" f
SET "areaSistema" = v."areaSistema"
FROM (
  SELECT "fornecedorId", MIN("areaSistema"::text)::"AreaSistema" AS "areaSistema"
  FROM (
    SELECT "fornecedorId", "areaSistema" FROM "ContaPagar"
      WHERE "fornecedorId" IS NOT NULL
    UNION ALL
    SELECT "fornecedorId", "areaSistema" FROM "produtos"
      WHERE "fornecedorId" IS NOT NULL AND "areaSistema" IS NOT NULL AND "deletedAt" IS NULL
    UNION ALL
    SELECT "fornecedorId", "areaSistema" FROM "pedidos_compra"
      WHERE "fornecedorId" IS NOT NULL
  ) u
  GROUP BY "fornecedorId"
  HAVING COUNT(DISTINCT "areaSistema") = 1
) v
WHERE f."id" = v."fornecedorId" AND f."areaSistema" IS NULL;

-- Origem do paciente: pacientes vinculados só atendem numa área.
UPDATE "origens_pacientes" o
SET "areaSistema" = v."areaSistema"
FROM (
  SELECT p."origemPacienteId" AS "origemId",
         MIN(pa."areaSistema"::text)::"AreaSistema" AS "areaSistema"
  FROM "Paciente" p
  JOIN "paciente_areas" pa ON pa."pacienteId" = p."id"
  WHERE p."origemPacienteId" IS NOT NULL
  GROUP BY p."origemPacienteId"
  HAVING COUNT(DISTINCT pa."areaSistema") = 1
     AND NOT EXISTS (
       SELECT 1 FROM "Paciente" p2
       WHERE p2."origemPacienteId" = p."origemPacienteId"
         AND NOT EXISTS (
           SELECT 1 FROM "paciente_areas" pa2 WHERE pa2."pacienteId" = p2."id"
         )
     )
) v
WHERE o."id" = v."origemId" AND o."areaSistema" IS NULL;

-- Modelo WhatsApp personalizado: mensagens só de agendamentos de uma
-- área. Modelo padrão do sistema continua Ambas de propósito.
UPDATE "ModeloMensagemWhatsApp" m
SET "areaSistema" = v."areaSistema"
FROM (
  SELECT msg."modeloId", MIN(a."areaSistema"::text)::"AreaSistema" AS "areaSistema"
  FROM "MensagemWhatsApp" msg
  JOIN "Agendamento" a ON a."id" = msg."agendamentoId"
  WHERE msg."modeloId" IS NOT NULL
  GROUP BY msg."modeloId"
  HAVING COUNT(DISTINCT a."areaSistema") = 1
) v
WHERE m."id" = v."modeloId" AND m."areaSistema" IS NULL AND m."sistema" = false;

-- Bloqueio de agenda de profissional de uma área só.
UPDATE "BloqueioAgenda" b
SET "areaSistema" = u."areasPermitidas"[1]
FROM "Usuario" u
WHERE b."profissionalId" = u."id"
  AND b."areaSistema" IS NULL
  AND array_length(u."areasPermitidas", 1) = 1;

-- Paciente x área: completa a partir dos registros reais do paciente,
-- para filtro de relatório/lista não misturar quem nunca foi da área.
INSERT INTO "paciente_areas" ("pacienteId", "areaSistema")
SELECT DISTINCT "pacienteId", "areaSistema" FROM (
  SELECT "pacienteId", "areaSistema" FROM "Agendamento"
  UNION ALL SELECT "pacienteId", "areaSistema" FROM "EvolucaoClinica"
  UNION ALL SELECT "pacienteId", "areaSistema" FROM "Orcamento"
  UNION ALL SELECT "pacienteId", "areaSistema" FROM "ContaReceber"
  UNION ALL SELECT "pacienteId", "areaSistema" FROM "recibos_pagamento"
) registros
WHERE EXISTS (SELECT 1 FROM "Paciente" p WHERE p."id" = registros."pacienteId")
ON CONFLICT ("pacienteId", "areaSistema") DO NOTHING;

-- ---------------------------------------------------------------------
-- 4) Unicidade por área nos cadastros com escopo + auditoria por área
-- ---------------------------------------------------------------------
ALTER TABLE "produtos" DROP CONSTRAINT IF EXISTS "produtos_nome_key";
ALTER TABLE "produtos" DROP CONSTRAINT IF EXISTS "produtos_codigoInterno_key";
CREATE UNIQUE INDEX IF NOT EXISTS "produtos_nome_areaSistema_key"
  ON "produtos" (LOWER("nome"), "areaSistema") NULLS NOT DISTINCT
  WHERE "deletedAt" IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS "produtos_codigoInterno_areaSistema_key"
  ON "produtos" ("codigoInterno", "areaSistema") NULLS NOT DISTINCT
  WHERE "codigoInterno" IS NOT NULL AND "deletedAt" IS NULL;

ALTER TABLE "categorias_produtos" DROP CONSTRAINT IF EXISTS "categorias_produtos_nome_key";
ALTER TABLE "categorias_produtos" DROP CONSTRAINT IF EXISTS "categorias_produtos_codigo_key";
CREATE UNIQUE INDEX IF NOT EXISTS "categorias_produtos_nome_areaSistema_key"
  ON "categorias_produtos" (LOWER("nome"), "areaSistema") NULLS NOT DISTINCT
  WHERE "deletedAt" IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS "categorias_produtos_codigo_areaSistema_key"
  ON "categorias_produtos" ("codigo", "areaSistema") NULLS NOT DISTINCT
  WHERE "codigo" IS NOT NULL AND "deletedAt" IS NULL;

ALTER TABLE "marcas_produtos" DROP CONSTRAINT IF EXISTS "marcas_produtos_nome_key";
ALTER TABLE "marcas_produtos" DROP CONSTRAINT IF EXISTS "marcas_produtos_codigo_key";
CREATE UNIQUE INDEX IF NOT EXISTS "marcas_produtos_nome_areaSistema_key"
  ON "marcas_produtos" (LOWER("nome"), "areaSistema") NULLS NOT DISTINCT
  WHERE "deletedAt" IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS "marcas_produtos_codigo_areaSistema_key"
  ON "marcas_produtos" ("codigo", "areaSistema") NULLS NOT DISTINCT
  WHERE "codigo" IS NOT NULL AND "deletedAt" IS NULL;

ALTER TABLE "unidades_medida" DROP CONSTRAINT IF EXISTS "unidades_medida_nome_key";
ALTER TABLE "unidades_medida" DROP CONSTRAINT IF EXISTS "unidades_medida_sigla_key";
CREATE UNIQUE INDEX IF NOT EXISTS "unidades_medida_nome_areaSistema_key"
  ON "unidades_medida" (LOWER("nome"), "areaSistema") NULLS NOT DISTINCT
  WHERE "deletedAt" IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS "unidades_medida_sigla_areaSistema_key"
  ON "unidades_medida" (LOWER("sigla"), "areaSistema") NULLS NOT DISTINCT
  WHERE "deletedAt" IS NULL;

ALTER TABLE "salas_atendimento" DROP CONSTRAINT IF EXISTS "salas_atendimento_nome_key";
ALTER TABLE "salas_atendimento" DROP CONSTRAINT IF EXISTS "salas_atendimento_codigo_key";
CREATE UNIQUE INDEX IF NOT EXISTS "salas_atendimento_nome_areaSistema_key"
  ON "salas_atendimento" (LOWER("nome"), "areaSistema") NULLS NOT DISTINCT
  WHERE "deletedAt" IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS "salas_atendimento_codigo_areaSistema_key"
  ON "salas_atendimento" ("codigo", "areaSistema") NULLS NOT DISTINCT
  WHERE "codigo" IS NOT NULL AND "deletedAt" IS NULL;

ALTER TABLE "equipamentos" DROP CONSTRAINT IF EXISTS "equipamentos_nome_key";
CREATE UNIQUE INDEX IF NOT EXISTS "equipamentos_nome_areaSistema_key"
  ON "equipamentos" (LOWER("nome"), "areaSistema") NULLS NOT DISTINCT
  WHERE "deletedAt" IS NULL;

ALTER TABLE "origens_pacientes" DROP CONSTRAINT IF EXISTS "origens_pacientes_nome_key";
ALTER TABLE "origens_pacientes" DROP CONSTRAINT IF EXISTS "origens_pacientes_codigo_key";
CREATE UNIQUE INDEX IF NOT EXISTS "origens_pacientes_nome_areaSistema_key"
  ON "origens_pacientes" (LOWER("nome"), "areaSistema") NULLS NOT DISTINCT
  WHERE "deletedAt" IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS "origens_pacientes_codigo_areaSistema_key"
  ON "origens_pacientes" ("codigo", "areaSistema") NULLS NOT DISTINCT
  WHERE "codigo" IS NOT NULL AND "deletedAt" IS NULL;

ALTER TABLE "auditorias"
  ADD COLUMN IF NOT EXISTS "areaSistema" "AreaSistema";
CREATE INDEX IF NOT EXISTS "auditorias_areaSistema_createdAt_idx"
  ON "auditorias" ("areaSistema", "createdAt");

-- Backfill auditoria: módulo exclusivo de Odontologia e área gravada
-- nos dados novos; o resto fica NULL (legado, filtrado na leitura).
UPDATE "auditorias"
SET "areaSistema" = 'ODONTOLOGIA'
WHERE "areaSistema" IS NULL
  AND (
    LOWER(COALESCE("modulo", '')) LIKE '%laboratorio%'
    OR LOWER(COALESCE("modulo", '')) LIKE '%ortodont%'
    OR LOWER(COALESCE("entidade", '')) LIKE '%protese%'
    OR LOWER(COALESCE("entidade", '')) LIKE '%ortodont%'
  );

UPDATE "auditorias"
SET "areaSistema" = ("dadosNovos" ->> 'areaSistema')::"AreaSistema"
WHERE "areaSistema" IS NULL
  AND ("dadosNovos" ->> 'areaSistema') IN ('ODONTOLOGIA', 'HARMONIZACAO');
