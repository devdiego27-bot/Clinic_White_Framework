-- Nome padrão do sistema passa a ser genérico ("Sistema da clínica"):
-- a marca antiga do produto ("Marcella ERP") não pode aparecer como
-- nome da clínica. Linhas existentes não são alteradas aqui (a
-- normalização em tempo de leitura trata o valor legado); só o default
-- para novas linhas muda.
ALTER TABLE "ConfiguracaoClinica" ALTER COLUMN "nomeSistema" SET DEFAULT 'Sistema da clínica';
