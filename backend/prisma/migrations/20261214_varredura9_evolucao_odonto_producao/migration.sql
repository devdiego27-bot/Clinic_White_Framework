-- Varredura 9: finalizar evolução de Odontologia gravava produção com
-- origem ODONTOLOGIA_EVOLUCAO, valor que não existia no enum — o Prisma
-- recusava e a tela mostrava erro genérico (rascunho salvava, finalizar
-- nunca). Idempotente: rodar de novo não falha.
ALTER TYPE "OrigemProducaoProfissional" ADD VALUE IF NOT EXISTS 'ODONTOLOGIA_EVOLUCAO';
