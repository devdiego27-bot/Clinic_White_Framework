# Deploy na VPS — guia para instalar sozinho

> **Status (2026-12-08):** o framework foi validado localmente do zero
> (banco limpo e recriado): suíte de backend 179/179, fluxos de API
> 25/25 + 29/29 + 23/23 + 10/10 + 176/176 e navegador 39/39 + PWA 5/5.
> Nada foi colocado em servidor real — o deploy na VPS é o próximo passo
> e depende só dos itens "a preencher" abaixo.

## 1. Checklist — o que só o Diego sabe (a preencher)

| Item | Onde vai | Status |
| --- | --- | --- |
| Provedor da VPS | — | _a preencher_ |
| IP público da VPS | DNS + conferência | _a preencher_ |
| Domínio base (`DOMINIO_BASE`) | `.env` — ex.: `clinicas.exemplo.com.br` | _a preencher_ |
| `POSTGRES_PASSWORD` | `.env` | _a preencher_ (senha forte, só sua) |
| `JWT_SECRET` | `.env` | _a preencher_ (mín. 32 caracteres; gere com `openssl rand -base64 48`) |
| `PAINEL_JWT_SECRET` | `.env` | _a preencher_ (mín. 32 caracteres; pode ser igual ao `JWT_SECRET`) |
| E-mail e senha do painel | criados no passo 5 | _a preencher_ (e-mail seu + senha forte) |
| Senha temporária do admin da 1ª clínica | criada no painel, passo 6 | _a preencher_ na hora (o admin troca no 1º acesso) |

Nenhum domínio, provedor ou senha foi inventado aqui: sem esses valores
a VPS não sobe com HTTPS. O `.env` nunca vai para o GitHub
(`.gitignore` já o exclui).

## 2. Pré-requisitos da VPS

- Ubuntu 22.04 ou 24.04 (qualquer VPS com Docker serve).
- Docker Engine + Docker Compose v2:
  ```bash
  curl -fsSL https://get.docker.com | sh
  sudo usermod -aG docker $USER
  # sair e entrar de novo no terminal
  docker compose version
  ```
- Portas 80 e 443 liberadas no firewall do provedor.
- Git instalado (`sudo apt install git`, se ainda não tiver).

## 3. DNS (no painel do seu provedor de domínio)

| Registro | Tipo | Valor |
| --- | --- | --- |
| `DOMINIO_BASE` | A | IP público da VPS |
| `*.DOMINIO_BASE` | A | IP público da VPS |

O registro curinga `*` no DNS é o que faz cada clínica ganhar seu
subdomínio (`https://<slug>.DOMINIO_BASE`) sem você configurar DNS a
cada clínica nova. Não há certificado curinga: cada subdomínio de
clínica cadastrada — e cada domínio personalizado
(`www.clinica.com.br`, por exemplo, também apontado para o mesmo IP) —
ganha um certificado HTTPS individual, emitido automaticamente pelo
Caddy sob demanda (on-demand TLS) no primeiro acesso e renovado por
ele. Subdomínio sem clínica cadastrada no painel não ganha
certificado.

Confira a propagação antes de subir:

```bash
dig +short DOMINIO_BASE
dig +short qualquer-coisa.DOMINIO_BASE
```

Os dois comandos têm que devolver o IP da VPS (troque `DOMINIO_BASE`
pelo seu domínio).

## 4. Subida (na VPS)

```bash
git clone https://github.com/devdiego27-bot/Clinic_White_Framework.git
cd Clinic_White_Framework
cp .env.example .env
nano .env
```

No `.env`, preencha **pelo menos**:

```ini
POSTGRES_PASSWORD=<redacted>
JWT_SECRET=<redacted>
PAINEL_JWT_SECRET=<redacted>
DOMINIO_BASE=clinicas.exemplo.com.br
APP_ENV=production
CORS_ORIGINS=https://clinicas.exemplo.com.br
```

Detalhes:

- `POSTGRES_DB_REGISTRO` e `POSTGRES_DB_PRINCIPAL`: já têm padrão
  (`marcella_registro` e `marcella_principal`); só mude se souber o
  que está fazendo — o backup do passo 7 usa esses nomes.
- `CORS_ORIGINS`: lista separada por vírgula, só origens `https`.
  No setup padrão o frontend e a API ficam no mesmo domínio, então
  basta o domínio base. Se uma clínica usar domínio personalizado e
  chamar a API de outra origem, acrescente esse domínio na lista.
- `CLINICA_CERT_PASSWORD`: **opcional** — só preencha se a clínica
  for usar assinatura digital local com certificado próprio (a senha
  do arquivo `.p12` do certificado). Sem certificado, deixe vazio.

Subir:

```bash
docker compose -f docker-compose.yml -f docker-compose.vps.yml up -d --build
```

O que sobe: Postgres (REGISTRO + banco principal), backend (com
bootstrap das migrations do REGISTRO, do principal e de todos os
tenants ativos), frontend, agenda PWA e Caddy (reverse proxy com
HTTPS automático via Let's Encrypt: certificado próprio do domínio
base e certificado individual sob demanda para cada subdomínio de
clínica cadastrada e domínio personalizado). Só o Caddy expõe
portas na internet (80/443); frontend e backend não publicam porta.

Verificar:

```bash
docker compose -f docker-compose.yml -f docker-compose.vps.yml ps
curl -fsS https://DOMINIO_BASE/api/health
```

O `ps` tem que mostrar todos os serviços `Up`/`healthy` e o `curl`
tem que devolver `{"status":"online",...}`.

## 5. Primeiro acesso — criar o usuário do painel

O painel do Diego é a tela de super-admin do framework, em
`/painel-dono` (login próprio, separado do login das clínicas).

```bash
docker compose exec -e PAINEL_EMAIL=diego@exemplo.com backend node scripts/criar-usuario-painel.mjs
```

O script pede a senha no terminal (ou lê `PAINEL_SENHA` do ambiente).
Sem o `-e PAINEL_EMAIL=...` ele pede o e-mail, mas o `docker compose
exec` sem `-it` não entrega a digitação — por isso o e-mail vai no
comando. A senha não fica em arquivo.

Depois abra `https://DOMINIO_BASE/painel-dono` e entre com esse
e-mail e senha. A tela mostra a lista de clínicas (vazia no início),
o botão **Nova clínica** e a ação **Executar migrations em todas**.

## 6. Criar a primeira clínica (no painel)

1. No painel, clique em **Nova clínica** e preencha: nome, slug
   (vira `https://<slug>.DOMINIO_BASE`), nome do sistema (o nome que
   aparece no cabeçalho e na aba do navegador da clínica), e-mail e
   senha temporária do administrador.
2. Escolha os módulos da clínica (todos ligados por padrão; dá para
   desligar, por exemplo, Estoque, Marketing ou WhatsApp — módulo
   desligado some do menu e a API devolve 403).
3. Ajuste tema (cor primária, cor de fundo, fontes) se quiser — dá
   para mudar depois, na tela de detalhe da clínica.
4. Criar: o painel provisiona um **banco de dados novo e separado**
   (`clinica_<slug>`), aplica as migrations, cria o admin e o
   subdomínio. A clínica não enxerga dados de nenhuma outra.
5. Abra `https://<slug>.DOMINIO_BASE/login` e entre com o e-mail do
   admin e a senha temporária — no primeiro acesso o sistema exige
   criar uma senha pessoal (mín. 8 caracteres, com maiúscula,
   minúscula e número).

Para um domínio personalizado (ex.: `www.clinica.com.br`): aponte o
DNS dele para o IP da VPS e cadastre o domínio na tela de detalhe da
clínica, no painel. O certificado HTTPS individual é emitido sozinho,
sob demanda, no primeiro acesso — o mesmo vale para o subdomínio
`<slug>.DOMINIO_BASE` da clínica recém-criada.

## 7. Verificação pós-deploy

| Checagem | Como | Esperado |
| --- | --- | --- |
| Backend no ar | `curl -fsS https://DOMINIO_BASE/api/health` | `{"status":"online",...}` |
| Painel | abrir `https://DOMINIO_BASE/painel-dono` e entrar | lista de clínicas |
| Clínica | abrir `https://<slug>.DOMINIO_BASE/login` e entrar como admin | dashboard com o nome e as cores da clínica |
| Atendimento | abrir `/atendimento` logado | 6 seções na mesma tela, nenhuma bloqueada |
| Agenda PWA | abrir `https://<slug>.DOMINIO_BASE/agenda-app/` no celular | tela "Agenda da clínica" com o nome da clínica no cabeçalho após o login |
| Privacidade | abrir `https://<slug>.DOMINIO_BASE/privacidade` | página sem marca antiga (veja a nota abaixo) |

**Nota — e-mail da página de privacidade:** a página estática
`frontend/public/privacidade/index.html` traz o placeholder
`contato@seudominio.com.br` como e-mail de contato. Troque-o pelo
e-mail de contato da clínica antes do primeiro deploy com clientes
(é um arquivo estático; depois de trocar, rode o `up -d --build`
do passo 4 de novo para republicar o frontend).

**Nota — WhatsApp:** o envio de confirmações funciona em modo
manual desde o primeiro dia (o sistema gera o link `wa.me` e registra
o envio). O envio automático depende de conectar o WhatsApp Business
na Meta — fica para depois, não trava o deploy. Para ligar o envio
automático numa clínica, veja a seção 9 (WhatsApp Business).

## 8. Backup do Postgres

Backup diário (exemplo, com cron na VPS). Os nomes dos bancos do
REGISTRO e do principal são os do `.env` (`POSTGRES_DB_REGISTRO` /
`POSTGRES_DB_PRINCIPAL`); os bancos das clínicas começam com
`clinica_`.

```bash
docker compose exec -T postgres pg_dump -U framework -d marcella_registro > backup-registro-$(date +%F).sql
for db in $(docker compose exec -T postgres psql -U framework -d postgres -tAc "SELECT datname FROM pg_database WHERE datname LIKE 'clinica\_%'"); do
  docker compose exec -T postgres pg_dump -U framework -d "$db" > "backup-$db-$(date +%F).sql"
done
docker compose exec -T postgres pg_dump -U framework -d marcella_principal > backup-principal-$(date +%F).sql
```

Guardar os dumps fora da VPS (outro disco ou armazenamento externo).
Restaurar:

```bash
docker compose exec -T postgres psql -U framework -d marcella_registro < backup-registro-AAAA-MM-DD.sql
```

### Restaurar pelo painel do dono

No detalhe de cada clínica do painel do dono há a seção **Backup**, com
o botão **Restaurar último backup**: o sistema lê a pasta da clínica no
Google Drive (`backups-framework/<Nome da clínica>/<data_hora>/`,
gerada pelo script de backup diário), guarda uma cópia de segurança do
estado atual em `backend/backups-seguranca/<slug>/`, suspende a clínica
durante o processo e restaura banco e arquivos dela.

Para isso, o container do backend precisa enxergar a config do rclone
já autorizada na VPS (a mesma do script de backup). No `.env` da VPS:

```bash
RCLONE_CONFIG_HOST=/root/.config/rclone
```

O `docker-compose.yml` monta essa pasta somente leitura em
`/root/.config/rclone` dentro do backend, que já traz `rclone` e o
cliente Postgres 16 na imagem. Depois de ajustar o `.env`, recrie o
backend (`up -d --build`) e confira no painel: a seção Backup mostra a
data e o tamanho do último backup da clínica. Sem essa configuração,
só o botão fica indisponível (erro claro na seção) — o restante do
sistema não é afetado.

Observação: com a config somente leitura, o rclone não grava o token
de acesso renovado de volta no arquivo; ele renova em memória a cada
uso a partir do refresh token, o que é suficiente. O script de backup
diário (fora do container) continua gravando a config normalmente.

## 9. WhatsApp Business (envio automático) — por clínica

O envio automático usa a Cloud API oficial da Meta. Cada clínica
conecta o **próprio número** com a **própria conta da Meta**; o dono
(Diego) não precisa fazer nada no servidor além de ter a variável
`META_TOKEN_ENCRYPTION_KEY` preenchida no `.env` (ela criptografa os
tokens guardados no banco da clínica — sem ela, salvar a conexão falha
com erro claro). A conexão é feita pelo administrador da clínica na
aba **Conexão** do módulo WhatsApp.

Passo a passo no painel da Meta (conta da clínica):

1. Em [Meta for Developers](https://developers.facebook.com/apps),
   crie um app do tipo **Business** (ou use o app existente da clínica)
   e adicione o produto **WhatsApp**.
2. Em **WhatsApp → Configuração da API**, copie o **Phone Number ID**
   do número da clínica (só dígitos).
3. Em **WhatsApp → Configuração da API → Token temporário**, gere um
   **token permanente**: crie um **usuário de sistema** no Gerenciador
   de Negócios, dê a ele acesso ao app do WhatsApp e gere o token com
   a permissão `whatsapp_business_messaging` (e
   `whatsapp_business_management` se for criar templates por API).
   O token temporário de 24h **não serve** — ele expira e o envio para.
4. Em **Configurações do app → Básico**, copie o **App secret**
   (opcional, mas recomendado: sem ele o webhook não verifica a
   assinatura dos callbacks).
5. Na aba **Conexão** do módulo WhatsApp, como administrador da
   clínica, preencha Phone Number ID, token permanente e app secret
   (o verify token é gerado automaticamente se ficar vazio) e clique
   em **Salvar conexão** e depois em **Testar conexão**. Se a Meta
   aceitar, o status vira **Conectado** e o envio automático liga.
6. Para receber entrega e leitura no histórico, configure o webhook
   no painel da Meta (**WhatsApp → Configuração → Webhook**):
   - **URL de callback:** `https://<slug>.DOMINIO_BASE/webhooks/whatsapp`
   - **Verify token:** o token mostrado na aba Conexão (botão Copiar)
   - Assine o campo **messages** (status de entrega/leitura).
   O backend responde à verificação (GET com `hub.verify_token`) e
   verifica a assinatura `X-Hub-Signature-256` de cada callback.
7. Crie e aprove os **templates** na conta da Meta (**WhatsApp →
   Gerenciador de modelos**). Fora da janela de 24h da última mensagem
   do paciente, a Meta só aceita template aprovado. No módulo, vincule
   o template ao modelo na aba **Modelos de mensagem** (nome do
   template + idioma): os parâmetros do template são os valores das
   variáveis `{{...}}` do texto, na ordem em que aparecem — o template
   aprovado precisa ter os placeholders `{{1}}`, `{{2}}`... nessa
   mesma ordem e quantidade.

Sem conexão, o módulo segue no envio manual (`wa.me`) — nada quebra.
Se a Meta recusar um envio (token expirado, fora da janela sem
template, template não aprovado), a mensagem fica como **FALHOU** com
o motivo e a recepção pode enviar manualmente pelo link do WhatsApp.

## 10. Atualização (deploy novo)

```bash
git pull
docker compose -f docker-compose.yml -f docker-compose.vps.yml up -d --build
```

Na subida, o bootstrap do backend roda `prisma migrate deploy` no
REGISTRO, no banco principal e em todos os tenants ativos (runner com
relatório por clínica; uma clínica com falha fica registrada no painel
e não impede as outras). Para rodar só o runner manualmente:

```bash
docker compose exec backend npm run migrations:tenants
```

## 11. Rollback

```bash
git checkout <commit-anterior>
docker compose -f docker-compose.yml -f docker-compose.vps.yml up -d --build
```

As migrations são aditivas por desenho: voltar o código não desfaz
migrations já aplicadas. Se uma migration nova quebrou uma clínica, o
tráfego dela segue no schema antigo até a correção (ver painel).
