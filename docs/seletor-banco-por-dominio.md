# Seletor de Banco por Domínio — Desenho (Fase 1)

## Objetivo

A cada requisição HTTP, descobrir **qual clínica** está sendo acessada pelo
`Host` e entregar o `PrismaClient` do **banco daquela clínica** — sem nunca
misturar dados entre bancos.

## Fluxo

```
1. Requisição chega: GET clinica-a.exemplo.com/api/pacientes
2. Middleware resolverTenant (primeiro middleware, antes das rotas):
   a. host = req.hostname (normalizado: minúsculas, sem porta)
   b. cache em memória: host → tenant (TTL curto, ex.: 60 s)
   c. cache miss → REGISTRO: Dominio.host = host (com tenant + tema + módulos)
   d. host não encontrado → 404 JSON { erro: "tenant_nao_encontrado" }
      (nunca cair num banco padrão)
   e. tenant SUSPENSO/DESATIVADO → 403 JSON { erro: "tenant_inativo" }
   f. req.tenant = { id, slug, modulos, tema }
   g. req.prisma = obterClientePrisma(tenant) // cache por tenant_id
3. Middlewares de autenticação e permissão usam req.prisma e req.tenant.
4. Rotas usam req.prisma (nunca o singleton de lib/prisma.js).
5. Resposta sai com o tema da clínica no header de contexto, se necessário.
```

## Fábrica de clientes Prisma

```js
// lib/prisma-tenant.js (novo — desenho)
import { PrismaClient } from "@prisma/client";

const clientes = new Map(); // tenantId -> PrismaClient

export function obterClientePrisma(tenant) {
  if (!clientes.has(tenant.id)) {
    clientes.set(tenant.id, new PrismaClient({
      datasources: { db: { url: tenant.databaseUrl } },
    }));
  }
  return clientes.get(tenant.id);
}

export async function desconectarClientePrisma(tenantId) {
  const cliente = clientes.get(tenantId);
  if (cliente) { await cliente.$disconnect(); clientes.delete(tenantId); }
}
```

Notas:
- `tenant.databaseUrl` vem do REGISTRO e, em produção, deve ser resolvido via
  secret store — nunca impresso em log.
- O singleton atual (`lib/prisma.js`, global `__marcellaErpPrisma`) continua
  existindo apenas para scripts de manutenção e para o REGISTRO (que tem seu
  próprio `DATABASE_URL` de central).
- O padrão de seleção por contexto já existe no código
  (`lib/prisma-multiarea.js`): ele envolve o Prisma num proxy que filtra por
  área. O seletor de tenant reaproveita a mesma ideia de "contexto por
  requisição" (`lib/contexto-area-requisicao.js`), estendida com o tenant.

## Painel do Diego (usa o REGISTRO, não um banco de clínica)

- Rotas do painel montadas num prefixo separado (ex.: `/painel-dono`) e
  autenticadas contra `UsuarioPainel` (JWT próprio, sem relação com o login
  das clínicas).
- O painel nunca abre conexão com bancos de clínicas, exceto para:
  provisionar (criar banco + migrations) e para o runner de migrations.

## Runner de migrations em todos os bancos

```
deploy novo (imagem Docker)
  → runner lê tenants ATIVOS do REGISTRO
  → para cada tenant: prisma migrate deploy --url <databaseUrl do tenant>
  → trava por banco (não rodar 2 deploys ao mesmo tempo no mesmo banco)
  → relatório por clínica: ok / falhou (com erro) / pulou (sem migration nova)
  → clínica com falha fica marcada no painel; tráfego segue no schema antigo
    até a correção (migrations são aditivas por desenho)
```

## Testes de isolamento (obrigatórios a partir da Fase 2)

- Criar 2 tenants de teste (bancos separados).
- Criar paciente em A; provar que a API de B não o lista nem por ID direto.
- Trocar o `Host` no meio da sessão; provar que o contexto muda de banco.
- Desativar um tenant; provar 403 e desconexão do cliente Prisma.

## Riscos deste desenho

- **Cache de tenant desatualizado:** se o Diego mudar domínio/módulos, o cache
  de 60 s atrasa a propagação — aceitável; invalidação explícita no painel
  quando ele salvar.
- **Vazamento de cliente Prisma:** o cache por tenant cresce com o número de
  clínicas — monitorar conexões por banco e desconectar tenants desativados.
- **Host spoofing interno:** o `Host` vem do proxy reverso (Nginx); o backend
  só aceita `Host` quando a requisição chega pelo proxy confiável
  (`trust proxy` restrito), nunca direto da internet.
