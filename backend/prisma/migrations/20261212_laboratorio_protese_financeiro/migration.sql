-- Custo do laboratório de prótese ligado ao financeiro: origem própria
-- na conta a pagar e vínculo único conta <-> pedido de prótese.
ALTER TYPE "OrigemContaPagar" ADD VALUE 'LABORATORIO_PROTESE';

ALTER TABLE "ContaPagar" ADD COLUMN "pedidoProteseId" TEXT;

CREATE UNIQUE INDEX "ContaPagar_pedidoProteseId_key" ON "ContaPagar"("pedidoProteseId");

ALTER TABLE "ContaPagar" ADD CONSTRAINT "ContaPagar_pedidoProteseId_fkey"
  FOREIGN KEY ("pedidoProteseId") REFERENCES "PedidoProtese"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;
