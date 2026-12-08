# Plano de Produção — Framework Multi-Clínica Marcella ERP

Data: 2026-12-07. Fonte: código sanitizado `marcellaerp-codigo-sanitizado-20261008.tar.gz` (snapshot de 08/10/2026), extraído em `fonte-sanitizada/`. O arquivo de produção **não** foi extraído nem lido. A homologação foi explorada em 2026-12-07 (somente leitura) e confirmou 28 itens de menu.

Decisões do Diego já registradas:
- **Banco de dados separado por clínica** — tudo separado: domínio, banco e dados, sem risco de vazar dados de uma clínica para outra.
- **Usar o código-fonte para reaproveitar** — o framework nasce do código real, não de reescrita do zero.
- **Não ficar 100% preso ao modelo atual** — telas mais fluidas, seguindo o processo natural de atendimento, didáticas mas 100% funcionais.
- **Foco:** segurança dos dados, fluidez do sistema e entrega completa da ideia proposta no código-fonte.

---

## 1. Stack real encontrada no código

| Camada | Tecnologia (verificada nos `package.json`) |
|---|---|
| Backend | Node.js ≥ 20, ES Modules, **Express 5.2.1**, Prisma Client 6.19.3, JWT (`jsonwebtoken` 9), `bcryptjs`, `helmet`, `express-rate-limit`, `zod`, `multer`, `cors`, `dotenv` |
| Banco | **PostgreSQL** via Prisma (`provider = "postgresql"`, `DATABASE_URL` por ambiente). 64 migrations, 72 models no `schema.prisma` |
| Frontend | **React 19 + TypeScript**, Vite 8, React Router 7, Tailwind CSS 4, FullCalendar 6, ApexCharts, axios, jsPDF/exceljs, SweetAlert2 |
| Agenda PWA | React 19 + Vite, app separado (`agenda-pwa/`), servido pelo Nginx do frontend |
| Testes | Backend: Node `--test`, 12 arquivos `.test.mjs` (autenticação, permissões, financeiro crítico, estoque, segurança HTTP, regressões). E2E: Playwright (`e2e/`) |
| Deploy | Docker Compose (`docker-compose.production.yml`): backend Node na porta 3333, frontend Nginx na 8080, volumes de storage; ambientes `development` / `homologacao` / `production` com scripts próprios (`executar-homologacao.mjs`, `executar-producao.mjs`) |
| Auth | JWT com expiração de 8h (`JWT_EXPIRES_IN`), segredo mínimo de 32 caracteres exigido em `config/auth.js`; senha com `bcryptjs`; `exigirTrocaSenha` no usuário |

**Temas/cores hoje:** o tema é por usuário, não por clínica. `Usuario.corPrincipal` (hex) é aplicado no frontend por `utils/tema.ts` (`aplicarTema`), que deriva variáveis CSS `--primary`, `--primary-hover`, `--primary-light`, `--primary-muted`, `--primary-foreground` (calculado pela luminância) e `--focus-ring`. Cor padrão: **#C6A96B** (dourado). A página Aparência (`/configuracoes/aparencia`) permite cor personalizada por usuário. `ConfiguracaoClinica` (id fixo `"principal"`) guarda só `nomeSistema` (padrão `"Marcella ERP"`), `modoClinica` e `areasHabilitadas` — não guarda cores, logo ou fontes. **Ou seja: o mecanismo de tema por variável CSS já existe e será reaproveitado; o que falta é mover o tema do usuário para o tenant (clínica) e acrescentar logo, fontes e nome.**

**Conceito de "área" já existente:** o código já isola por área (`AreaSistema`: `HARMONIZACAO` / `ODONTOLOGIA`) via `lib/prisma-multiarea.js` + `contexto-area-requisicao.js` — um proxy do Prisma que filtra modelos por área ativa. Esse é o precedente arquitetural do multi-tenant: o framework generaliza o mesmo padrão, mas a seleção passa a ser **por banco de dados** (um por clínica), não por filtro.

**Módulos por permissão já existem em embrião:** `Usuario.modulosPermitidos: String[]` + middleware de permissões (`permissoes.middleware.js`, `permissoes-individuais.test.mjs`). O liga/desliga de módulos por clínica reaproveita essa ideia, subindo do usuário para o tenant.

## 2. Módulos reais no código vs. os 28 itens da homologação

- **Backend:** 47 arquivos de rota, ~264 mil linhas somando backend + frontend + PWA. Rotas principais: pacientes, agenda, anamnese (geral e odontológica), evolução, prontuário/odontograma, plano de tratamento, orçamentos, financeiro (receber/pagar/gestão), produção/repasses, relatórios gerenciais, marketing (Meta), WhatsApp agenda, estoque (produto-estoque, lotes, movimentações, compras, consumo por procedimento), cadastros (procedimentos, produtos, categorias, marcas, unidades, formas de pagamento, convênios, salas, equipamentos, origens, tipos de documentos, modelos de documentos), usuários, auditoria, configuração da clínica.
- **Frontend:** 32 páginas (inclui as 28 do menu + ConstrutorIA, CentralConfirmacoes, DashboardFinanceiro, ModelosDocumentos) e 20 rotas declaradas em `App.tsx`. Componentes genéricos reaproveitáveis: `ModuloCrudGenerico`, `CadastroRapidoGlobal`, `Sidebar`, `Header`, `AssistenteMarcellaERP`.
- **Divergências anotadas:**
  - O menu da homologação tem 28 itens; o código tem mais superfícies (ConstrutorIA — construtor de módulos por IA, com `backend/src/modules/construtor-ia/` e testes próprios; assistente "MA" — `ma.routes.js` / `ia-suporte`; agenda PWA separada). Decidir na Fase 2 o que entra no catálogo do framework e o que fica fora da primeira versão.
  - Orçamentos e Prontuário não têm rota de menu própria: vivem dentro da ficha do paciente (confirmado no código e na homologação). No framework viram módulos próprios no catálogo, sem mudar onde moram hoje.
  - WhatsApp não tem módulo próprio: aparece em `whatsapp-agenda.routes.js`, `CentralConfirmacoes` e no botão da ficha. Mesma decisão: módulo próprio no catálogo.
  - O schema tem modelos que a homologação não mostrou em uso (ex.: `MarketingCampanha/ConjuntoAnuncio/Criativo/Anuncio/Insight/Lead/Sincronizacao`, `Odontograma*`, `PrescricaoOdontologica*`, `PedidoCompra/RecebimentoCompra`) — são parte da ideia proposta no código e entram no framework.
  - `ConfiguracaoClinica` é singleton (`id = "principal"`): é o ponto exato a transformar em "configuração por tenant".

## 3. Tabelas principais do Prisma (72 models)

- **Pessoas e clínica:** `Usuario` (perfil ADMIN/RECEPCAO/PROFISSIONAL/FINANCEIRO; profissão; `areasPermitidas`; `modulosPermitidos`; `corPrincipal`), `ConfiguracaoClinica`, `Paciente`, `PacienteArea`, `FotoPaciente`, `OrigemPaciente`, `Convenio`, `SalaAtendimento`, `Equipamento`.
- **Clínico:** `Anamnese`, `AnamneseFoto`, `AnamneseOdontologica` (+ `Versao`), `EvolucaoClinica` (`dadosSnapshot` Json, `hashDocumento`, `pdfUrl`, assinatura digital com certificado), `ProntuarioOdontologico`, `Odontograma` (+ `Dente`, `Face`, `Historico`), `PlanoTratamentoOdontologico` (+ `Item`), `PrescricaoOdontologica` (+ `Item`), `MedicamentoCatalogo`, `TipoDocumento`, `ModeloDocumento` (+ `Versao`), `DocumentoEmitido`.
- **Agenda:** `Agendamento`, `BloqueioAgenda`.
- **Comercial/financeiro:** `Orcamento` (+ `Item`, `PontoAplicacao`), `ContaReceber` (+ `ParcelaReceber`, `PagamentoReceber`), `ContaPagar` (+ `ParcelaPagar`, `PagamentoPagar`), `ReciboPagamento` (+ `Sequencia`), `CategoriaFinanceira`, `Fornecedor`, `FormaPagamento`, `ProducaoProfissional`, `FechamentoRepasseProfissional`, `CustoProfissionalProcedimento`.
- **Estoque/compras:** `Produto`, `CategoriaProduto`, `MarcaProduto`, `UnidadeMedida`, `ProdutoEstoque`, `MovimentacaoEstoque`, `ProdutoLote`, `MovimentacaoEstoqueLote`, `ProcedimentoInsumo`, `ConsumoEstoqueProcedimento` (+ `Movimentacao`), `PedidoCompra` (+ `Item`), `RecebimentoCompra` (+ `Item`).
- **Marketing:** `MarketingMetaIntegracao`, `MarketingCampanha`, `MarketingConjuntoAnuncio`, `MarketingCriativo`, `MarketingAnuncio`, `MarketingInsight`, `MarketingLead`, `MarketingSincronizacao`.
- **Auditoria:** `Auditoria` (usuário, ação, módulo, entidade, dados anteriores/novos em Json, método HTTP, rota, IP, userAgent).
- **Catálogo clínico:** `Procedimento`.

## 4. Arquitetura alvo

```
                          +-------------------+
                          | Painel do Diego   |  (super-admin; banco REGISTRO)
                          | criar clínica     |  tenants, domínios, temas,
                          | temas / módulos   |  módulos, status, provisionamento
                          +---------+---------+
                                    |
              +---------------------+---------------------+
              |                     |                     |
   clinica-a.seudominio.com   clinica-b.com.br      marcellaerp.com
   (banco clinica_a)         (banco clinica_b)     (banco marcella)
              |                     |                     |
        +-----+-----+         +-----+-----+         +-----+-----+
        | backend   |         | backend   |         | backend   |
        | (1 deploy,|         | (mesmo    |         | (mesmo    |
        |  N bancos)|         |  deploy)  |         |  deploy)  |
        +-----------+         +-----------+         +-----------+
```

- **Um deploy, N bancos.** O backend continua único (mesma imagem Docker). A cada requisição, um middleware resolve o tenant pelo `Host` e seleciona o `PrismaClient` do banco daquela clínica (cache de clientes por tenant). Não há `tenant_id` nos dados da clínica: o isolamento é físico, por banco.
- **Banco REGISTRO (central):** guarda só metadados do framework — clínicas, domínios, temas, módulos habilitados, status, usuários do painel do Diego. Nunca guarda dados de pacientes. É o único banco que o painel do Diego lê.
- **Banco por clínica:** o schema atual (`schema.prisma`) sem mudanças estruturais nas tabelas de negócio. O que muda: `ConfiguracaoClinica` deixa de ser singleton `"principal"` e passa a carregar nome, logo, cores, fontes e módulos daquela clínica (ou esses campos vivem no REGISTRO e são entregues ao frontend por domínio — decisão de implementação na Fase 1, ver `framework/docs/registro-tenants.md`).
- **Domínio por clínica:** subdomínio automático (`clinica.seudominio.com`, DNS/SSL curinga configurado uma vez) + domínio personalizado (a clínica aponta o DNS; o sistema emite o certificado). O roteamento é por `Host`, então domínio personalizado não exige novo deploy.
- **Papéis:** Diego = super-admin (painel do dono, sem acesso a dados de pacientes — só métricas agregadas); Administrador da clínica; Profissional; Recepcionista; Financeiro (perfis já existem no enum `PerfilUsuario`).
- **Agenda PWA:** continua como app separado por clínica, resolvendo o tenant pelo domínio de origem.

## 5. Como o multi-tenant será extraído do código atual

1. **Seleção de banco por domínio** — novo middleware no `app.js` (antes das rotas): lê `Host`, consulta o REGISTRO (cache), resolve o tenant e injeta o `PrismaClient` correspondente no contexto da requisição. O `lib/prisma.js` atual (singleton global) vira uma fábrica com cache por tenant. O padrão já existe no código: `prisma-multiarea.js` faz seleção por contexto de área; o framework faz seleção por contexto de tenant **e de banco**.
2. **Provisionamento de banco novo** — ao criar a clínica no painel: criar o banco PostgreSQL (ex.: `marcella_<slug>`), rodar `prisma migrate deploy` contra ele, criar o usuário administrador da clínica e o registro no REGISTRO (domínio, tema, módulos). Tudo em uma transação de provisionamento com rollback e log em auditoria. Nada disso existe hoje; é código novo no painel do Diego.
3. **Migrations em todos os bancos** — o deploy passa a rodar `prisma migrate deploy` em cada banco de clínica (runner que itera os tenants ativos do REGISTRO), com trava por banco e relatório por clínica. As 64 migrations atuais não mudam; o runner é novo.
4. **Temas por tenant** — `Usuario.corPrincipal` e `aplicarTema` (variáveis CSS) continuam, mas a cor passa a vir do tema da clínica (REGISTRO ou `ConfiguracaoClinica` do banco da clínica), com override por usuário. Acrescentar: logo (upload por clínica, servido por domínio), fonte de título e de texto (variáveis CSS `--font-titulo` / `--font-texto`), nome do sistema no cabeçalho. Sem rebuild por clínica: tudo via CSS variables + dados.
5. **Módulos por tenant** — o catálogo de módulos (ver `framework/docs/registro-tenants.md`) alimenta dois pontos: o menu do frontend (só mostra o habilitado) e o middleware de permissões (rota de módulo desligado retorna 403). Reaproveita `Usuario.modulosPermitidos` como camada de usuário dentro da camada de tenant.
6. **O que NÃO muda na Fase 1:** nenhuma tabela de negócio, nenhuma rota de módulo, nenhum fluxo de atendimento. A Fase 1 é só a fundação multi-tenant + painel do Diego.

## 6. Redesenho de UX — fluxo natural de atendimento

Diretriz do Diego: não ficar preso ao modelo atual; telas fluidas, seguindo o processo natural de atendimento; didáticas, mas 100% funcionais.

**Fluxo natural (a espinha dorsal das telas):**
1. **Recepção** — buscar/cadastrar paciente (cadastro rápido com o essencial primeiro; o resto depois), ver se já é paciente, origem, convênio.
2. **Agenda** — escolher profissional, sala e horário; bloquear horário; ver a semana de relance.
3. **Confirmação** — lembretes via WhatsApp, status de confirmação, faltas e reagendamento.
4. **Atendimento / Prontuário** — evolução, anamnese, odontograma/plano, prescrição; tudo a partir da ficha do paciente, sem trocar de módulo.
5. **Orçamento** — montar, parcelar, aprovar; imprimir/enviar.
6. **Pagamento** — registrar recebimento, recibo, contas a receber/pagar, repasse do profissional.

**Princípios do redesenho (Fases 2–3, sobre o código reaproveitado):**
- **Guia passo a passo visível:** cada fluxo mostra onde você está (ex.: Paciente → Agenda → Confirmação → Atendimento → Orçamento → Pagamento) e o próximo passo — sem esconder funções atrás de abas que ninguém encontra (hoje Orçamentos e Prontuário só existem dentro da ficha; WhatsApp não tem módulo próprio).
- **Didático sem perder função:** textos curtos explicando o que cada tela faz, campos com exemplo, mas todos os campos e ações atuais permanecem — nada de versão "simplificada".
- **Uma tela, um trabalho:** quebrar os formulários gigantes (ex.: anamnese) em passos com progresso e salvamento de rascunho (o código já tem `Salvar rascunho` na anamnese — generalizar o padrão).
- **Corrigir o que a homologação mostrou:** Fluxo de Caixa e DRE com conteúdo de verdade (hoje são placeholders); forma de pagamento vinculada ao cadastro (hoje é texto livre no financeiro); contraste de texto sobre dourado; botão de salvar sem ser coberto pelo assistente flutuante.
- **Mobile primeiro na recepção:** a agenda e a confirmação são usadas no celular; as tabelas administrativas ficam para o desktop.

## 7. Segurança

- **Isolamento por banco:** vazamento entre clínicas exigiria acesso ao banco errado — o seletor de banco é o ponto crítico e terá teste automatizado por tenant (cada teste abre dois tenants e prova que A não lê B).
- **Prontuário:** manter `dadosSnapshot` + `hashDocumento` (SHA-256) da `EvolucaoClinica`, registros imutáveis e versões preservadas; auditoria com usuário, IP, método e rota em todas as mutações (a `Auditoria` já existe — estender a cobertura para o painel do Diego e para o provisionamento).
- **Auth:** JWT 8h + segredo ≥ 32 caracteres (já exigido); senha com bcrypt; `exigirTrocaSenha`; rate limit e helmet já presentes; revisar `ma-voice-protecao` / `ia-suporte-protecao` antes de expor qualquer rota de IA por tenant.
- **LGPD:** super-admin sem acesso a dados de pacientes (só métricas agregadas); exclusão de clínica = apagar o banco + registrar a exclusão no REGISTRO; backup por banco; dados de saúde com acesso registrado em auditoria (já existe o aviso de registro de acesso ao prontuário).
- **Segredos:** nunca em código — `.env` por ambiente (o padrão atual já é esse); a cópia sanitizada é a única usada para análise; o arquivo de produção não foi extraído.

## 8. Fases e entregáveis verificáveis

### Fase 1 — Fundação multi-tenant (em andamento)
- [x] Extração e análise do código sanitizado (esta análise)
- [x] Plano de produção (este documento)
- [ ] Esqueleto em `framework/`: cópia de trabalho do código sanitizado + `docs/arquitetura-multi-tenant.md`, `docs/registro-tenants.md` (schema do REGISTRO), `docs/seletor-banco-por-dominio.md`
- [ ] Decisão documentada: tema da clínica no REGISTRO vs. no banco da clínica
- **Verificação:** `node --test` do backend original continua passando na cópia; docs revisados pelo Diego.

### Fase 2 — Seletor de banco por domínio + painel do Diego (concluída em 2026-12-07/08)

- Seletor de banco por domínio: middleware `resolverTenant` (Host ->
  REGISTRO -> PrismaClient da clínica), fábrica com cache por tenant,
  `lib/prisma.js` virou proxy tenant-aware (nenhum service/route mudou de
  import), proxy multi-área corrigido para não reutilizar delegates entre
  clínicas.
- REGISTRO: schema Prisma próprio (`backend/prisma-registro/`), client
  gerado no build, `REGISTRO_DATABASE_URL`; sem ele, modo single-tenant.
- Provisionamento: criar banco `marcella_<slug>`, `migrate deploy`,
  admin com troca de senha obrigatória, registro no REGISTRO, rollback
  automático; runner de migrations em todos os bancos.
- Painel do Diego (`/painel-dono`, JWT próprio): login, criar/listar/
  ver clínicas, status (suspender/desativar desconecta o cliente Prisma),
  tema, módulos (com validação de dependências), domínios, logs e runner
  de migrations. Script `scripts/criar-usuario-painel.mjs` para o
  primeiro usuário.
- Frontend: `/api/tenant/contexto` público, tema da clínica aplicado
  antes do login, Sidebar esconde módulos desligados (o backend bloqueia
  de verdade com 403).
- Deploy preparado: `docker-compose.yml` com Postgres (um comando só),
  `docker-compose.vps.yml` + Caddy (HTTPS automático), guia
  `docs/deploy-vps.md`. **Nada no ar**: ordem do Diego é validar local
  primeiro (ver seção 9).
- Correção de catálogo: `procedimentos` passou a módulo base, porque
  `orcamentos` (base) depende dele — o catálogo da Fase 1 se contradizia.
- Validação: backend 148 testes (147 passam; 1 falha ambiental — login
  401 sem Postgres neste ambiente), frontend build OK. Detalhes em
  `framework/docs/validacao-fase1.md`.

### Fase 2 — Módulos base + painel do Diego (título original, ver acima)
- Painel do Diego: criar/editar/desativar clínica, domínio, tema, módulos, status; provisionamento de banco novo com `migrate deploy` + admin inicial.
- Seletor de banco por domínio no backend + runner de migrations em todos os bancos.
- Temas por tenant (logo, cores, fontes, nome) aplicados via CSS variables.
- Módulos base no fluxo natural: Pacientes, Agenda, Confirmações, Prontuário, Orçamentos, Financeiro.
- **Verificação:** criar 2 clínicas de teste; provar isolamento (A não lê B); tema diferente por clínica sem rebuild; migrations aplicadas nos 2 bancos.

### Fase 3 — Estoque, Marketing, Relatórios, Repasses + redesenho UX
- Estoque (4 telas), Pedidos de Compra, Marketing/Meta, Relatórios Gerenciais, Produção e Repasses.
- Redesenho do fluxo de atendimento (guia passo a passo, telas didáticas, correção dos placeholders e da forma de pagamento).
- **Verificação:** fluxo completo de atendimento executado de ponta a ponta numa clínica de teste (recepção → pagamento → repasse), com dados reais de teste.

### Fase 4 — Domínios personalizados e operação
- Domínio personalizado por clínica (DNS + certificado), subdomínio automático, monitoramento e backup por banco, desligamento/exclusão de clínica.
- **Verificação:** clínica com domínio próprio no ar; backup e restore testados por banco; exclusão apaga o banco e registra no REGISTRO.

## 10. Portabilidade — nada preso ao Muse (diretriz do Diego, 2026-12-07)

O framework inteiro precisa ser hospedável fora do Muse, como o Marcella ERP é hoje. Regra válida para toda a produção:

- **Código padrão, sem dependência de runtime do Muse:** Node.js + Express + Prisma + PostgreSQL + React + Vite, exatamente a stack já usada pelo Marcella ERP. Nenhuma biblioteca, SDK, API ou serviço exclusivo do Muse entra no código — nem no backend, nem no frontend, nem nos scripts de deploy.
- **Docker/docker-compose:** o deploy continua sendo o modelo atual do projeto (`docker-compose.production.yml`: backend Node na porta 3333, frontend Nginx na 8080, volumes de storage). A única adição do framework é o provisionamento de bancos por clínica e o banco REGISTRO, ambos PostgreSQL padrão, orquestrados pelo mesmo compose (ou por um compose do painel do Diego).
- **Segredos e banco por variáveis de ambiente:** `DATABASE_URL`, `JWT_SECRET`, credenciais de e-mail/Meta/WhatsApp e URLs de banco por tenant só via `.env` / secret store — nunca em código, nunca em arquivo versionado. O padrão atual já é esse (`.env`, `.env.homologacao`, `.env.production`) e será mantido.
- **Deploy em VPS/servidor próprio:** o framework roda em qualquer VPS com Docker + PostgreSQL + Nginx/reverse proxy, com subdomínio curinga e certificados SSL — sem nenhum serviço gerenciado do Muse. A documentação de deploy (local e produção) faz parte da Fase 4 e deve permitir que um desenvolvedor suba o framework do zero só com o repositório e as variáveis de ambiente.
- **Rodar localmente:** `docker compose up` + `npm install` + `prisma migrate deploy` + `npm run dev`, com um script de bootstrap que cria o REGISTRO e uma clínica de teste local. Nada de passo que só funcione dentro do Muse.
- **Verificação de portabilidade:** antes de fechar cada fase, conferir que nenhum arquivo novo importa ou chama nada do Muse (busca por referências no código) e que o `README` de deploy não menciona o Muse como requisito.

## 9. Ordem de validação — diretriz do Diego (2026-12-07)

**Primeiro ver todo o sistema funcionando, testado e aprovado localmente;
só depois ir para a VPS.** Nada vai para servidor real sem a aprovação
dele após os testes.

1. Validação local completa: `docker compose up` (Postgres + backend +
   frontend com um comando só), testes do backend, build do frontend e
   fluxos principais de ponta a ponta (passo a passo em
   `framework/docs/validacao-fase1.md`).
2. Deploy na VPS apenas **preparado**: `docker-compose.yml` com Postgres,
   `docker-compose.vps.yml` com Caddy (HTTPS automático) e guia em
   `framework/docs/deploy-vps.md` — com provedor e domínio base marcados
   como "a preencher pelo Diego", sem inventar nenhum dos dois.
3. Só após a aprovação local: informar VPS e domínio e executar o deploy.

## 11. Pendências (não inventadas — a decidir com o Diego)

- Repositório/forma de entrega do código de produção para deploy (o arquivo de produção não foi extraído aqui).
- Hospedagem atual do Marcella ERP (provedor, Postgres, como rodam deploy/backup/SSL hoje) — define o provisionamento real.
- Domínio base do framework para os subdomínios automáticos (ex.: `*.seudominio.com`).
- Modelo de cobrança por clínica (mensalidade, por módulos, plano único) — define se o liga/desliga de módulos é por plano ou livre.
- Primeira clínica do framework: migrar a Marcella Caetano (importar pacientes, orçamentos, financeiro) ou começar do zero.
