-- Correções da varredura 7 (2026-12-14), frente backend.
-- Idempotente e conservadora: nenhum registro é apagado/fundido;
-- forma de pagamento presa a uma área NÃO é convertida de novo
-- (escolha explícita "somente esta área" é respeitada).

-- 1) Nome da forma cadastrada no fechamento financeiro do item
-- (antes só o enum; o nome virava "Outro" na exibição).
ALTER TABLE "plano_tratamento_odontologico_itens"
  ADD COLUMN IF NOT EXISTS "formaPagamentoNomeFechamento" TEXT;

-- 2) Recibo: backfill do vínculo parcela (legado só com pagamento
-- ou snapshot) e nova tentativa dos índices únicos parciais.
-- Se ainda houver duplicado ativo legado, o índice não nasce e
-- nada é apagado: a listagem alerta e a clínica cancela o
-- excedente; a próxima atualização cria o índice.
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

-- 3) Nome da forma em pagamentos legados sem nome: usa o nome
-- combinado na conta quando ele não é só o tipo (enum).
UPDATE "PagamentoReceber" pg
SET "formaPagamentoNome" = c."formaPagamento"
FROM "ContaReceber" c
WHERE pg."contaReceberId" = c."id"
  AND pg."formaPagamentoNome" IS NULL
  AND c."formaPagamento" IS NOT NULL
  AND c."formaPagamento" NOT IN (
    'DINHEIRO', 'PIX', 'CARTAO_CREDITO', 'CARTAO_DEBITO',
    'BOLETO', 'TRANSFERENCIA', 'CHEQUE', 'MISTO', 'OUTRO'
  );

UPDATE "recibos_pagamento" r
SET "formaPagamentoNome" = pg."formaPagamentoNome"
FROM "PagamentoReceber" pg
WHERE r."pagamentoReceberId" = pg."id"
  AND r."formaPagamentoNome" IS NULL
  AND pg."formaPagamentoNome" IS NOT NULL;
