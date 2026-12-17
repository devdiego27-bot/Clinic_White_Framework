-- Varredura 18 (backend): cortesia concluída exibia produção
-- "Cancelado" porque o enum de repasse não tinha estado terminal
-- para valor zero sem conta/sem repasse e o nascimento da cortesia
-- reusava CANCELADO. Novo valor CORTESIA, distinto do cancelamento
-- real. Migration separada da conversão de dados: valor novo de
-- enum não pode ser usado na mesma transação em que é criado.
-- Idempotente.
ALTER TYPE "StatusRepasseProfissional" ADD VALUE IF NOT EXISTS 'CORTESIA';
