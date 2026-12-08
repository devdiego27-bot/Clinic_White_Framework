# Checklist pre-producao - MarcellaERP

## Banco

- [ ] Novo Supabase exclusivo de producao
- [ ] Project ref diferente de dwifmbblcsmmlhwgllhv
- [ ] Backups configurados
- [ ] DATABASE_URL fora do Git
- [ ] migrate status aprovado
- [ ] migrate deploy executado
- [ ] nenhuma migration pendente

## Backend

- [ ] APP_ENV=production
- [ ] NODE_ENV=production
- [ ] JWT_SECRET exclusivo
- [ ] CORS_ORIGINS HTTPS
- [ ] Construtor IA desabilitado
- [ ] healthcheck OK
- [ ] logs sem segredos

## Frontend

- [ ] VITE_API_URL configurada
- [ ] build de producao
- [ ] nenhuma referencia a localhost
- [ ] login OK
- [ ] logout OK

## Bootstrap

- [ ] ADMIN_NOME
- [ ] ADMIN_EMAIL
- [ ] ADMIN_SENHA
- [ ] ADMIN criado
- [ ] acesso Odontologia
- [ ] acesso Harmonizacao
- [ ] nenhum dado fake

## Seguranca

- [ ] .env.production ignorado
- [ ] .env.homologacao ignorado
- [ ] nenhuma credencial no Git
- [ ] E2E bloqueado em producao
- [ ] migrate reset proibido
- [ ] db push proibido
- [ ] migrate dev proibido

## Smoke

- [ ] API
- [ ] Frontend
- [ ] Login ADMIN
- [ ] Dashboard
- [ ] Pacientes
- [ ] Agenda
- [ ] Financeiro
- [ ] Estoque
- [ ] troca de ambiente
- [ ] logout/login