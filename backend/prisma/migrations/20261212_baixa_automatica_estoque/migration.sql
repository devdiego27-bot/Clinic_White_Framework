-- Baixa automática de estoque (decisão do Diego, 2026-12-12):
-- vínculo com o paciente (dedupe evolução x plano no mesmo dia) e
-- pendências quando o saldo não cobre a ficha de insumos (a baixa
-- parcial acontece e o faltante fica registrado, sem travar a clínica).
ALTER TABLE "consumo_estoque_procedimento"
  ADD COLUMN IF NOT EXISTS "paciente_id" TEXT,
  ADD COLUMN IF NOT EXISTS "pendencias_estoque" JSONB;

CREATE INDEX IF NOT EXISTS "consumo_estoque_procedimento_paciente_idx"
  ON "consumo_estoque_procedimento" ("paciente_id", "procedimentoId", "areaSistema");
