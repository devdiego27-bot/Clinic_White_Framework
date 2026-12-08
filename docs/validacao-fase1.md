# Validação da Fase 2 — resultado dos testes

Data: 2026-12-07/08. Ambiente: VM do Muse (Node 24; Postgres 16 instalado
via apt durante a validação; sem Docker — ver "Limites deste ambiente").

## Antes da Fase 2 (baseline, código sanitizado sem mudanças)

```
npm install (backend): falhou 2x no postinstall do @prisma/engines
  (ECONNRESET ao baixar os binários do Prisma). Contornado com
  `npm install --ignore-scripts` + download manual dos engines com curl
  para node_modules/@prisma/engines e node_modules/prisma, e
  PRISMA_ENGINES_CHECKSUM_IGNORE_MISSING=1 no `prisma generate`.
  Não é problema do código: é a rede deste ambiente.
npm install (frontend): OK (219 pacotes).
npm test (backend, sem Postgres): 136 testes — 134 passaram, 2 falharam.
```

Falhas do baseline:
1. `login de usuario inexistente retorna 401` — retornou 500 porque não
   havia Postgres neste ambiente (o login consulta o banco). Falha
   ambiental, não de código.
2. `fluxo real faz rollback automatico quando build falha` — `ENOENT` em
   `.ai-builder/logs/`: a cópia sanitizada não trouxe o diretório vazio.
   **Corrigido na Fase 2**: diretório criado com `.gitkeep`.

## Depois da Fase 2 (com seletor de tenant, painel e frontend)

```
npm test (backend, COM Postgres 16 local): 148 testes — 148 passaram, 0 falharam.
  +12 testes novos em tests/multi-tenant.test.mjs (todos passando).
npm run build (frontend): OK (tsc + vite build).
```

O Postgres foi instalado durante a validação (`apt-get install
postgresql`), o que zerou a falha ambiental do baseline. Nenhum teste
existente quebrou.

## Achado importante: migrations da cópia sanitizada estavam vazias

A cópia sanitizada trouxe 64 diretórios de migration **sem nenhum arquivo
`migration.sql`** — por isso `prisma migrate deploy` falhava com P3015 e
o provisionamento de clínicas novas não funcionaria. Correção aplicada
na Fase 2 (documentada, sem tocar no código de produção):

- Gerada **uma migration baseline** a partir do schema atual
  (`prisma migrate diff --from-empty --to-schema-datamodel`):
  `backend/prisma/migrations/20261207_baseline_framework/migration.sql`
  (3.180 linhas, 72 `CREATE TABLE` = os 72 models). Os 64 diretórios
  vazios foram removidos (no GitHub eles nem existiam: git não versiona
  diretório vazio — o remoto só tinha `migration_lock.toml`).
- O mesmo para o REGISTRO:
  `backend/prisma-registro/migrations/20261207_baseline_registro/migration.sql`
  (6 tabelas).
- `migrate deploy` validado nos dois bancos. Atenção: o histórico de
  migrations foi "achatado" numa baseline — o schema final é idêntico,
  mas não há mais os 64 passos intermediários.

## Prova de isolamento multi-tenant (bancos reais, 2026-12-08)

Subido o backend com `REGISTRO_DATABASE_URL` apontando para um REGISTRO
real, com uma segunda clínica (`clinica-teste`, banco próprio
`marcella_clinica_teste`, marketing desligado) e a clínica principal com
uma paciente ("Maria Teste"):

| Teste | Resultado |
| --- | --- |
| Host desconhecido → `GET /api/pacientes` | 404 `tenant_nao_encontrado` |
| `GET /api/tenant/contexto` com Host da clínica 2 | 200, tema `#2E5A3C` e 12 módulos |
| `GET /api/marketing` com marketing desligado | 403 `modulo_desabilitado_para_clinica` |
| Login da clínica 2 + `GET /api/pacientes` | 200, lista vazia (Maria não aparece) |
| Login do admin da clínica 1 no host da clínica 2 | 401 (usuário não existe lá) |
| Fluxo ponta a ponta na clínica 1 (criar paciente → listar) | OK |

## O que os 12 testes novos cobrem

- Catálogo de módulos: base não desliga; dependência inválida é rejeitada;
  não desliga módulo com dependente habilitado.
- Fábrica de Prisma por tenant: mesmo tenant reutiliza o cliente; tenants
  diferentes têm clientes diferentes; desconectar limpa o cache.
- Middleware de módulo: mapeia prefixos da API para o catálogo; bloqueia
  módulo desligado (403 `modulo_desabilitado_para_clinica`); sem tenant
  (single-tenant) não bloqueia nada.
- API sem REGISTRO: `/api/tenant/contexto` responde em modo single-tenant
  com o tema padrão; `/api/health` público; login sem corpo continua 400;
  rota protegida sem token continua 401 (não 404 de tenant).

## Limites deste ambiente (a validar na máquina do Diego)

- **Sem Docker**: o `docker compose up` não foi executado aqui. O compose
  foi revisado por leitura (serviços, healthchecks, volumes, entrypoint),
  mas a subida de ponta a ponta precisa acontecer onde há Docker.
- **Provisionamento via painel** (criar clínica pelo endpoint
  `POST /painel-dono/tenants`) não foi executado de ponta a ponta aqui:
  as peças foram validadas separadamente (criar banco, migrate deploy,
  criar admin, rollback), mas o fluxo completo pelo painel é item da
  validação local do Diego.
- **Frontend no navegador**: o build passou (tsc + vite), mas o fluxo
  visual (login, tema da clínica, menu filtrado) não foi clicado aqui;
  faz parte do passo 4 abaixo.

## Como o Diego roda e testa tudo localmente (antes de aprovar)

Pré-requisitos: Git, Node 20+ e Docker com Compose instalados.

```bash
git clone https://github.com/devdiego27-bot/Clinic_White_Framework.git
cd Clinic_White_Framework
cp .env.example .env
# editar o .env: POSTGRES_PASSWORD, JWT_SECRET e PAINEL_JWT_SECRET
# (gerar com: openssl rand -base64 48)

# 1. Subir tudo (Postgres + backend + frontend)
docker compose up -d --build
docker compose ps
curl http://localhost:3333/api/health        # {"status":"online",...}
curl http://localhost:3333/api/tenant/contexto  # modo single-tenant

# 2. Testes do backend (dentro do container, com Postgres de verdade)
docker compose exec backend npm test
# esperado: 148 testes, 0 falha (o teste de login 401 passa com Postgres)

# 3. Abrir o sistema
# http://localhost:8080 — login com o admin da clínica principal
# (criado pelo bootstrap; ver docs/deploy-vps.md para o primeiro acesso)

# 4. Fluxos para conferir de ponta a ponta
# - login e troca de senha obrigatória do admin;
# - cadastrar paciente, agendar, confirmar, atender (prontuário/evolução),
#   criar orçamento e registrar pagamento;
# - criar a segunda clínica pelo painel (/painel-dono) e confirmar que os
#   dados da primeira não aparecem na segunda (isolamento por banco);
# - desligar o módulo Marketing na segunda clínica e confirmar 403 na API
#   e sumiço do menu no frontend.

# 5. Desligar
docker compose down        # mantém os dados (volume pgdata)
docker compose down -v     # apaga tudo (recomeçar do zero)
```

Só depois dessa aprovação local o deploy na VPS entra em cena — ver
`docs/deploy-vps.md` (guia preparado, nada no ar).
