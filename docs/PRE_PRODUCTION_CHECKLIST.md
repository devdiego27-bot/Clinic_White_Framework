# Checklist pré-produção

- [ ] Novo Supabase exclusivo criado
- [ ] Backups e recuperação configurados
- [ ] `DATABASE_URL` de produção configurada
- [ ] `JWT_SECRET` exclusivo configurado
- [ ] URL do frontend configurada
- [ ] CORS limitado às origens HTTPS reais
- [ ] `prisma:status:production` sem divergências inesperadas
- [ ] Backup confirmado antes de `migrate deploy`
- [ ] `prisma:migrate:production` executado com confirmação explícita
- [ ] Primeiro ADMIN criado e variáveis temporárias removidas
- [ ] `GET /api/health` respondendo sem dados sensíveis
- [ ] Login validado
- [ ] ODONTOLOGIA validada
- [ ] HARMONIZACAO validada
- [ ] Nenhuma credencial presente no Git
- [ ] Construtor IA desabilitado
- [ ] E2E bloqueado contra produção
- [ ] Smoke test não destrutivo concluído
