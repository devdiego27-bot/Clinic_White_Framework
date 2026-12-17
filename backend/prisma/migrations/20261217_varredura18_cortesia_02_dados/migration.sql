-- Varredura 18 (backend): converte produções de cortesia já
-- gravadas como CANCELADO para CORTESIA.
--
-- Identificação conservadora, só pela prova gravada na própria
-- linha (nunca só pelo snapshot `cortesia:true`, que sobrevive a um
-- cancelamento real posterior da evolução/item — nesse caso a
-- observação foi sobrescrita pelo motivo do cancelamento e a linha
-- continua CANCELADO, como deve):
--   1. observação exata do nascimento/conversão como cortesia
--      (evolução, item de plano e fechamento financeiro); ou
--   2. observação da aprovação de orçamento/plano como cortesia
--      que reverteu produção já registrada.
-- Valor cobrado/base/repasse/líquido zerados (repasse de cortesia
-- hoje é 0; decisão sobre repasse fixo em cortesia continua
-- pendente e não é tomada aqui), canceladoEm limpo, valores
-- anteriores preservados no snapshot para auditoria. Custos
-- profissionais históricos são preservados no campo próprio.
-- Idempotente: rodar de novo não encontra CANCELADO de cortesia.
UPDATE "producoes_profissionais"
SET
  "statusRepasse" = 'CORTESIA',
  "canceladoEm" = NULL,
  "liberadoEm" = NULL,
  "valorCobrado" = 0,
  "valorBaseRepasse" = 0,
  "valorRepasse" = 0,
  "valorRepasseLiquido" = 0,
  "dadosSnapshot" = COALESCE("dadosSnapshot", '{}'::jsonb) || jsonb_build_object(
    'cortesia', true,
    'cortesiaConversaoVarredura18', jsonb_build_object(
      'statusRepasseAnterior', "statusRepasse"::text,
      'valorCobradoAnterior', "valorCobrado",
      'valorBaseRepasseAnterior', "valorBaseRepasse",
      'valorRepasseAnterior', "valorRepasse",
      'valorRepasseLiquidoAnterior', "valorRepasseLiquido",
      'canceladoEmAnterior', "canceladoEm"
    )
  )
WHERE "statusRepasse" = 'CANCELADO'
  AND (
    "observacoes" = 'Cortesia (valor zero): nenhuma conta a receber foi gerada e não há repasse.'
    OR "observacoes" LIKE 'Produção/repasse cancelados pela aprovação como cortesia%'
  );
