-- Profissional sem acesso ao sistema (2026-12-12): permite cadastrar
-- quem produz/atende mas nao faz login. Padrao true preserva todos os
-- usuarios existentes; quem nasce sem acesso tem senha aleatoria
-- desconhecida e o login e recusado mesmo assim.
ALTER TABLE "Usuario" ADD COLUMN "acessoSistema" BOOLEAN NOT NULL DEFAULT true;
