-- Separação Odontologia x Harmonização completa (varredura 4, frente D).
--
-- Mesmo padrão da varredura 3 (20261212_escopo_area_cadastros):
-- "areaSistema" anulável nos cadastros que ainda vazavam entre os
-- ambientes. NULL = "Ambas" (compartilhado, aparece nas duas áreas);
-- preenchido = só aparece naquela área. Cadastro novo nasce na área
-- ativa; o campo Área fica travado na área ativa (só área atual ou
-- Ambas), nunca cadastra/move para a outra área.
--
-- Convênio e modelo de documento NÃO entram aqui: já têm área
-- obrigatória (estrita) desde antes, filtrada pelo proxy multi-área.
--
-- Backfill cuidadoso: registro existente só ganha escopo quando a
-- inferência é segura (uso/vínculo comprovado em uma área só, sem
-- nenhum uso na outra). Sem prova, continua NULL ("Ambas") — nada
-- some da tela de ninguém por chute; a clínica restringe depois
-- editando o cadastro, se quiser.

ALTER TABLE "marcas_produtos"
  ADD COLUMN IF NOT EXISTS "areaSistema" "AreaSistema";
ALTER TABLE "unidades_medida"
  ADD COLUMN IF NOT EXISTS "areaSistema" "AreaSistema";
ALTER TABLE "formas_pagamento"
  ADD COLUMN IF NOT EXISTS "areaSistema" "AreaSistema";
ALTER TABLE "equipamentos"
  ADD COLUMN IF NOT EXISTS "areaSistema" "AreaSistema";
ALTER TABLE "origens_pacientes"
  ADD COLUMN IF NOT EXISTS "areaSistema" "AreaSistema";
ALTER TABLE "tipos_documentos"
  ADD COLUMN IF NOT EXISTS "areaSistema" "AreaSistema";
ALTER TABLE "CategoriaFinanceira"
  ADD COLUMN IF NOT EXISTS "areaSistema" "AreaSistema";
ALTER TABLE "ModeloMensagemWhatsApp"
  ADD COLUMN IF NOT EXISTS "areaSistema" "AreaSistema";
ALTER TABLE "BloqueioAgenda"
  ADD COLUMN IF NOT EXISTS "areaSistema" "AreaSistema";

CREATE INDEX IF NOT EXISTS "marcas_produtos_areaSistema_idx"
  ON "marcas_produtos" ("areaSistema");
CREATE INDEX IF NOT EXISTS "unidades_medida_areaSistema_idx"
  ON "unidades_medida" ("areaSistema");
CREATE INDEX IF NOT EXISTS "formas_pagamento_areaSistema_idx"
  ON "formas_pagamento" ("areaSistema");
CREATE INDEX IF NOT EXISTS "equipamentos_areaSistema_idx"
  ON "equipamentos" ("areaSistema");
CREATE INDEX IF NOT EXISTS "origens_pacientes_areaSistema_idx"
  ON "origens_pacientes" ("areaSistema");
CREATE INDEX IF NOT EXISTS "tipos_documentos_areaSistema_idx"
  ON "tipos_documentos" ("areaSistema");
CREATE INDEX IF NOT EXISTS "CategoriaFinanceira_areaSistema_idx"
  ON "CategoriaFinanceira" ("areaSistema");
CREATE INDEX IF NOT EXISTS "ModeloMensagemWhatsApp_areaSistema_idx"
  ON "ModeloMensagemWhatsApp" ("areaSistema");
CREATE INDEX IF NOT EXISTS "BloqueioAgenda_areaSistema_idx"
  ON "BloqueioAgenda" ("areaSistema");

-- ---------------------------------------------------------------------
-- Produto legado compartilhado (ex.: Toxina/Ácido aparecendo na
-- Odontologia): só restringe quando TODO o uso real (movimentações +
-- insumos de procedimento) é de uma área só e não há saldo na outra.
-- Produto usado nas duas, ou sem uso nenhum, continua "Ambas".
-- ---------------------------------------------------------------------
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
  AND NOT EXISTS (
    SELECT 1 FROM "produto_estoque" e
    WHERE e."produtoId" = p."id"
      AND e."areaSistema" <> uso."areaSistema"
      AND e."saldoAtual" > 0
      AND e."deletedAt" IS NULL
  );

-- Marca/unidade: todos os produtos vinculados já têm escopo da mesma
-- área (e existe pelo menos um). Produto "Ambas" vinculado segura o
-- compartilhamento (não restringe).
UPDATE "marcas_produtos" m
SET "areaSistema" = v."areaSistema"
FROM (
  SELECT "marcaId", MIN("areaSistema"::text)::"AreaSistema" AS "areaSistema"
  FROM "produtos"
  WHERE "marcaId" IS NOT NULL AND "deletedAt" IS NULL
  GROUP BY "marcaId"
  HAVING COUNT(DISTINCT "areaSistema") = 1
     AND COUNT(*) = COUNT("areaSistema")
) v
WHERE m."id" = v."marcaId" AND m."areaSistema" IS NULL;

UPDATE "unidades_medida" um
SET "areaSistema" = v."areaSistema"
FROM (
  SELECT "unidadeMedidaId", MIN("areaSistema"::text)::"AreaSistema" AS "areaSistema"
  FROM "produtos"
  WHERE "unidadeMedidaId" IS NOT NULL AND "deletedAt" IS NULL
  GROUP BY "unidadeMedidaId"
  HAVING COUNT(DISTINCT "areaSistema") = 1
     AND COUNT(*) = COUNT("areaSistema")
) v
WHERE um."id" = v."unidadeMedidaId" AND um."areaSistema" IS NULL;

-- Tipo de documento: todos os modelos vinculados são de uma área só.
-- Tipo do recibo e do receituário ficam de fora de propósito: o
-- recibo é das duas áreas e o tipo precisa continuar encontrável
-- nos dois ambientes (o modelo, esse sim, já é por área).
UPDATE "tipos_documentos" t
SET "areaSistema" = v."areaSistema"
FROM (
  SELECT "tipoDocumentoId", MIN("areaSistema"::text)::"AreaSistema" AS "areaSistema"
  FROM "modelos_documentos"
  WHERE "deletedAt" IS NULL
  GROUP BY "tipoDocumentoId"
  HAVING COUNT(DISTINCT "areaSistema") = 1
) v
WHERE t."id" = v."tipoDocumentoId"
  AND t."areaSistema" IS NULL
  AND COALESCE(t."codigo", '') NOT IN ('RECIBO_PAGAMENTO', 'RECEITUARIO_ODONTOLOGICO');

-- Categoria financeira: todas as contas a pagar vinculadas são de
-- uma área só. Depois, subcategoria sem conta própria herda o
-- escopo da categoria principal já restringida.
UPDATE "CategoriaFinanceira" c
SET "areaSistema" = v."areaSistema"
FROM (
  SELECT "categoriaId", MIN("areaSistema"::text)::"AreaSistema" AS "areaSistema"
  FROM "ContaPagar"
  WHERE "categoriaId" IS NOT NULL
  GROUP BY "categoriaId"
  HAVING COUNT(DISTINCT "areaSistema") = 1
) v
WHERE c."id" = v."categoriaId" AND c."areaSistema" IS NULL;

UPDATE "CategoriaFinanceira" sub
SET "areaSistema" = pai."areaSistema"
FROM "CategoriaFinanceira" pai
WHERE sub."categoriaPaiId" = pai."id"
  AND sub."areaSistema" IS NULL
  AND pai."areaSistema" IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM "ContaPagar" cp
    WHERE cp."categoriaId" = sub."id"
      AND cp."areaSistema" <> pai."areaSistema"
  );

-- Modelo de WhatsApp personalizado: só restringe se todas as
-- mensagens enviadas com ele foram de agendamentos de uma área só.
-- Modelo padrão do sistema continua "Ambas" sempre.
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
WHERE m."id" = v."modeloId"
  AND m."areaSistema" IS NULL
  AND m."sistema" = false;

-- Bloqueio de agenda: profissional que só atende em uma área tem o
-- bloqueio só naquela área (era o bloqueio odontológico aparecendo
-- na grade da Harmonização). Bloqueio da clínica toda (sem
-- profissional) e de profissional das duas áreas continuam "Ambas":
-- férias/indisponibilidade da pessoa vale nos dois ambientes.
UPDATE "BloqueioAgenda" b
SET "areaSistema" = u."areasPermitidas"[1]
FROM "Usuario" u
WHERE b."profissionalId" = u."id"
  AND b."areaSistema" IS NULL
  AND array_length(u."areasPermitidas", 1) = 1;

-- Forma de pagamento, equipamento e origem do paciente: sem vínculo
-- que prove a área (forma/origem são genéricas por natureza;
-- equipamento não tem FK de sala), o legado fica "Ambas" e só o
-- cadastro novo nasce na área ativa.
