# Arquitetura Multi-Tenant — Framework Marcella ERP (Fase 1)

## Princípio

Um deploy, N bancos. Cada clínica é um tenant com **banco PostgreSQL próprio** e
**domínio próprio** (subdomínio automático ou domínio personalizado). O backend
é o mesmo para todas as clínicas; o que muda por requisição é o banco selecionado.

## Componentes

### 1. Banco REGISTRO (central, metadados apenas)

PostgreSQL separado, pequeno. Nunca guarda dados de pacientes. Tabelas:
`Tenant`, `Dominio`, `Tema`, `TenantModulo`, `UsuarioPainel`, `ProvisionamentoLog`.
Ver `registro-tenants.md`.

### 2. Banco por clínica

O `schema.prisma` atual, sem mudanças nas tabelas de negócio. Cada banco tem o
mesmo conjunto de 64 migrations. O `ConfiguracaoClinica` (hoje singleton
`id = "principal"`) passa a representar a clínica dona daquele banco.

### 3. Resolução do tenant (por requisição)

```
Requisição HTTP (Host: clinica-a.exemplo.com)
  → middleware resolverTenant (antes de todas as rotas)
  → REGISTRO: Dominio.host = "clinica-a.exemplo.com" → tenant_id, databaseUrl
  → fábrica de PrismaClient: cliente em cache por tenant
  → req.prisma = cliente da clínica; req.tenant = { id, slug, modulos, tema }
  → rotas e middlewares de permissão usam req.prisma (nunca o singleton)
```

Regras:
- Host desconhecido → 404 de tenant (nunca cair num banco padrão).
- O painel do Diego usa o REGISTRO, não um banco de clínica.
- O cliente Prisma por tenant fica em cache (Map por `tenant_id`) e é
  desconectado quando o tenant é desativado/excluído.
- O padrão de seleção por contexto já existe no código
  (`lib/prisma-multiarea.js` + `lib/contexto-area-requisicao.js`, que filtra por
  área ODONTOLOGIA/HARMONIZAÇÃO). O framework generaliza esse padrão: o
  contexto passa a carregar **tenant + banco**, e a área continua existindo
  dentro de cada banco.

### 4. Provisionamento (criar clínica)

Executado pelo painel do Diego, com log em `ProvisionamentoLog`:
1. Validar slug e domínio (único no REGISTRO).
2. Criar o banco PostgreSQL `marcella_<slug>`.
3. Rodar `prisma migrate deploy` contra o novo banco.
4. Criar o usuário administrador da clínica (senha temporária + `exigirTrocaSenha`).
5. Criar o registro no REGISTRO (tenant, domínio, tema padrão, módulos base).
6. Verificação: login de teste no domínio da clínica.
Falha em qualquer passo → rollback (apagar banco criado, remover registro) e
erro visível no painel.

### 5. Deploy e migrations em todos os bancos

O deploy continua sendo uma imagem Docker só. Depois do deploy, o runner de
migrations itera os tenants ativos do REGISTRO e roda `prisma migrate deploy`
em cada banco, com trava por banco e relatório por clínica (ok / falhou /
pulou). Uma clínica com migration falhada fica marcada no painel e não recebe
tráfego novo até resolver.

### 6. Temas por tenant

O mecanismo já existe: `frontend/src/utils/tema.ts` (`aplicarTema`) deriva
variáveis CSS (`--primary`, `--primary-hover`, `--primary-light`,
`--primary-muted`, `--primary-foreground`, `--focus-ring`) a partir de uma cor
hex. Hoje a cor vem de `Usuario.corPrincipal`; no framework ela vem do tema da
clínica, com override por usuário. Acrescentar: logo (upload por clínica),
fonte de título e de texto (variáveis `--font-titulo` / `--font-texto`) e nome
do sistema no cabeçalho. Tudo via dados — sem rebuild por clínica.

### 7. Módulos por tenant

Catálogo de módulos (ver `registro-tenants.md`). Dois pontos de enforcement:
- Frontend: o menu só renderiza módulos habilitados para o tenant.
- Backend: middleware de módulo — rota de módulo desligado retorna 403.
Reaproveita `Usuario.modulosPermitidos` como camada de usuário dentro da
camada de tenant.

### 8. O que a Fase 1 NÃO faz

- Não muda nenhuma tabela de negócio, nenhuma rota de módulo, nenhum fluxo.
- Não redesenha telas (isso é Fase 3).
- Não provisiona bancos de verdade ainda (o provisionamento é implementado na
  Fase 2; aqui fica o desenho + o schema do REGISTRO).
