# MarcellaERP - Producao

## Ambientes oficiais

- development
- homologacao
- production

O Supabase legado:

dwifmbblcsmmlhwgllhv

e classificado somente como desenvolvimento.

Ele nunca deve ser promovido automaticamente para producao.

## Banco de producao

Produção deve utilizar um NOVO projeto Supabase exclusivo.

Nao importar:

- pacientes E2E
- produtos E2E
- fornecedores E2E
- movimentacoes
- testes
- seeds de desenvolvimento

## Arquivos de ambiente

Backend:

- desenvolvimento: backend/.env
- homologacao: backend/.env.homologacao
- producao: backend/.env.production

Arquivos reais com segredo nunca devem entrar no Git.

## Production DATABASE

Permitido:

prisma migrate deploy

Proibido:

- prisma migrate reset
- prisma migrate dev
- prisma db push

## Primeiro ADMIN

O bootstrap de producao cria somente:

- ConfiguracaoClinica
- acesso ODONTOLOGIA
- acesso HARMONIZACAO
- primeiro ADMIN

Nao cria dados falsos.

O bootstrap nao redefine silenciosamente a senha de um ADMIN existente.

## E2E

Playwright/E2E nunca deve ser executado em production.

## Smoke test de producao

Apenas testes nao destrutivos:

1. GET /api/health
2. abrir frontend
3. login ADMIN
4. alternar areas
5. Dashboard
6. Pacientes
7. Agenda
8. Financeiro
9. Estoque
10. logout/login

## Rollback

Rollback de deploy significa retornar frontend/backend ao commit anterior compativel.

Nunca usar migrate reset para rollback.

Migrations de banco devem ser progressivas e corretivas.

## Backups

Antes da liberacao:

- habilitar backups
- definir retencao
- documentar restauracao
- avaliar PITR conforme criticidade