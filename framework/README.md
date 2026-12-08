# Framework Multi-Clínica Marcella ERP — Cópia de Trabalho (Fase 1)

Cópia de trabalho do código sanitizado (snapshot de 08/10/2026), para a
produção do framework. **Não é deploy.** O arquivo de produção não foi
extraído aqui.

Origem: `../fonte-sanitizada/marcellaerp-codigo-sanitizado-20261008/`

## O que é cada pasta

- `backend/` — API Node.js + Express 5 + Prisma 6 (PostgreSQL). 47 arquivos de
  rota, 72 models, 64 migrations. Ponto de entrada: `backend/src/server.js`.
- `frontend/` — React 19 + TypeScript + Vite 8 + Tailwind 4. 32 páginas.
- `agenda-pwa/` — PWA da agenda (React + Vite).
- `e2e/` — Testes Playwright.
- `docs/` — Documentação original do projeto (produção, checklists).
- `Auditorias/`, `Ferramentas MarcellaERP/` — Material de trabalho original.
- `docs/` (nesta raiz, `framework/docs/`) — **Documentação do framework
  (Fase 1)**:
  - `arquitetura-multi-tenant.md` — visão geral: um deploy, N bancos.
  - `registro-tenants.md` — schema do banco REGISTRO + catálogo de módulos.
  - `seletor-banco-por-dominio.md` — desenho do middleware que resolve o
    tenant pelo Host e seleciona o banco da clínica.

## Portabilidade — nada preso ao Muse (diretriz do Diego, 2026-12-07)

Todo o framework é código padrão (Node + Express + Prisma + PostgreSQL +
React + Vite), com Docker/docker-compose e segredos por variáveis de ambiente.
Ele roda em qualquer VPS/servidor próprio, sem depender de nenhuma ferramenta,
runtime ou serviço exclusivo do Muse. Ver o plano (`../plano-producao.md`,
seção 10).

## Regras desta cópia

1. Nunca commitar segredos; segredos só via `.env` / secret store.
2. Não reescrever módulos inteiros na Fase 1 — só fundação multi-tenant.
3. Antes de mudar qualquer arquivo de `backend/src` ou `frontend/src`,
   registrar a mudança no plano (`../plano-producao.md`).
4. Os testes originais (`backend/tests/`, 12 arquivos) devem continuar
   passando na cópia — são a rede de segurança da refatoração.

## Estado da Fase 1

- [x] Análise da stack e do schema (ver `../plano-producao.md`)
- [x] Plano de produção
- [x] Cópia de trabalho + docs de arquitetura, registro e seletor de banco
- [x] Decisão de tema registrada (tema no REGISTRO — ver `docs/registro-tenants.md`)
- [x] Implementação do seletor de banco (Fase 2)
- [x] Painel do Diego — API (Fase 2) e tela (Fase 3)

## Estado da Fase 3 (concluída em 2026-12-08)

- [x] Atendimento (`/atendimento`): fluxo guiado recepção → pagamento
- [x] Painel do Diego em tela (`/painel-dono`)
- [x] Marca do login/Sidebar por clínica (fallback "Marcella ERP")
- [x] Proxy de `/painel-dono/` no `frontend/nginx.conf` (produção)
- [x] Validação local: backend 148/148, fluxo Fase 3 29/29, 6 prints
- [ ] Fase 4 — domínios personalizados em produção e operação (após aprovação do Diego)
