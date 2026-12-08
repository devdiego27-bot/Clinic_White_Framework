# Deploy na VPS — guia (preparado, NÃO executado)

> **Ordem do Diego (2026-12-07): primeiro ver o sistema funcionando,
> testado e aprovado localmente; só depois ir para a VPS. Nada vai para
> servidor real sem a aprovação dele após os testes.**
>
> Este guia deixa tudo pronto para rodar. O deploy em si fica para depois
> que ele informar a VPS e o domínio.

## O que é preciso (a preencher pelo Diego)

| Item | Valor | Status |
| --- | --- | --- |
| Provedor da VPS | _a preencher pelo Diego_ | pendente |
| Domínio base (`DOMINIO_BASE`) | _a preencher pelo Diego_ — ex.: `clinicas.exemplo.com.br` | pendente |
| DNS do domínio base | apontar `*.DOMINIO_BASE` e `DOMINIO_BASE` para o IP da VPS | pendente |

Nenhum domínio ou provedor foi inventado aqui: sem esses dois valores, a
VPS não sobe com HTTPS.

## Pré-requisitos da VPS

- Ubuntu 22.04 ou 24.04 (qualquer VPS com Docker serve).
- Docker Engine + Docker Compose v2 instalados:
  ```bash
  curl -fsSL https://get.docker.com | sh
  sudo usermod -aG docker $USER
  # sair e entrar de novo no terminal
  docker compose version
  ```
- Portas 80 e 443 liberadas no firewall do provedor.
- DNS: um registro `A` para o domínio base e um `A` curinga `*.DOMINIO_BASE`
  apontando para o IP público da VPS. Domínios personalizados de clínicas
  (`www.clinica.com.br`) também apontam para o mesmo IP.

## Subida (na VPS)

```bash
git clone https://github.com/devdiego27-bot/Clinic_White_Framework.git
cd Clinic_White_Framework
cp .env.example .env
nano .env   # preencher POSTGRES_PASSWORD, JWT_SECRET, PAINEL_JWT_SECRET e DOMINIO_BASE
docker compose -f docker-compose.yml -f docker-compose.vps.yml up -d --build
```

O que sobe: Postgres (REGISTRO + banco principal), backend (com bootstrap
das migrations), frontend e Caddy (reverse proxy com HTTPS automático via
Let's Encrypt, incluindo certificados sob demanda para domínios
personalizados de clínicas).

Verificar:

```bash
docker compose -f docker-compose.yml -f docker-compose.vps.yml ps
curl -fsS https://DOMINIO_BASE/api/health
```

## Primeiro acesso

1. Criar o usuário do painel do Diego:
   ```bash
   docker compose exec backend node scripts/criar-usuario-painel.mjs
   ```
   (informa `PAINEL_EMAIL`/`PAINEL_SENHA` por variável de ambiente ou
   responde no terminal; a senha não fica em arquivo.)
2. Abrir `https://DOMINIO_BASE` e entrar no painel em `/painel-dono`
   (o frontend do painel é a Fase 3; nesta fase o painel é API — ver
   `docs/arquitetura-multi-tenant.md` e os endpoints em
   `backend/src/routes/painel-dono.routes.js`).
3. Criar a primeira clínica no painel: ela ganha banco próprio, migrations
   aplicadas, admin com troca de senha obrigatória e subdomínio
   `https://<slug>.DOMINIO_BASE`.

## Backup do Postgres

Backup diário (exemplo, com cron na VPS):

```bash
docker compose exec -T postgres pg_dump -U framework -d marcella_registro > backup-registro-$(date +%F).sql
for db in $(docker compose exec -T postgres psql -U framework -d postgres -tAc "SELECT datname FROM pg_database WHERE datname LIKE 'marcella_%'"); do
  docker compose exec -T postgres pg_dump -U framework -d "$db" > "backup-$db-$(date +%F).sql"
done
```

Guardar os dumps fora da VPS (outro disco ou armazenamento externo).
Restaurar:

```bash
docker compose exec -T postgres psql -U framework -d marcella_registro < backup-registro-AAAA-MM-DD.sql
```

## Atualização (deploy novo)

```bash
git pull
docker compose -f docker-compose.yml -f docker-compose.vps.yml up -d --build
```

Na subida, o bootstrap do backend roda `prisma migrate deploy` no
REGISTRO, no banco principal e em todos os tenants ativos (runner com
relatório por clínica; uma clínica com falha fica registrada no painel e
não impede as outras). Para rodar só o runner manualmente:

```bash
docker compose exec backend npm run migrations:tenants
```

## Rollback

```bash
git checkout <commit-anterior>
docker compose -f docker-compose.yml -f docker-compose.vps.yml up -d --build
```

As migrations são aditivas por desenho: voltar o código não desfaz
migrations já aplicadas. Se uma migration nova quebrou uma clínica, o
tráfego dela segue no schema antigo até a correção (ver painel).
