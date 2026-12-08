# Especificação — Framework Multi-Clínica (White-Label)
### Reimplementação do Marcella ERP como plataforma para várias clínicas

**Data:** 2026-12-07
**Base:** exploração real do Marcella ERP em homologação (homologacao.marcellaerp.com), somente leitura, em 2026-12-07. Foram confirmados 28 itens de menu. Não temos o código-fonte do sistema original — este documento descreve uma **reimplementação a partir do comportamento observado**, não uma cópia do código.
**Objetivo do Diego:** quando uma clínica contratar ou assinar, ele apenas aplica a identidade visual dela (nome, logo, cores, fontes) e define quais módulos ela usa, tudo a partir de um painel administrativo só dele.

---

## 1. Visão

Um único framework que gera um sistema para cada clínica cliente:

1. O Diego abre o **painel administrativo dele** (o "painel do dono").
2. Cria uma nova clínica (um *tenant*): nome, responsável, e-mail, telefone.
3. Define o endereço: subdomínio automático (`clinica.seudominio.com`) ou domínio personalizado da clínica.
4. Aplica a identidade da clínica: nome exibido, logo, cores (primária, destaque, fundo, texto) e fontes (título e texto).
5. Liga ou desliga módulos: a clínica só vê no menu o que foi contratado (ex.: uma clínica de estética pode não usar Convênios; uma clínica pequena pode não usar Estoque).
6. Cria o primeiro usuário Administrador da clínica e entrega o acesso.

O sistema da clínica nasce com essa identidade aplicada — sem instalar nada novo, sem copiar código por cliente, sem mexer no código para cada venda.

**O que não é:** não é uma cópia do banco de dados da Marcella Caetano, nem uma cópia do código do Marcella ERP. Cada clínica começa vazia (sem pacientes, sem procedimentos, sem cadastros) e alimenta os próprios dados.

---

## 2. Modelo multi-tenant

Cada clínica é um *tenant*: um cliente isolado dentro da mesma aplicação. Os dados de uma clínica nunca podem aparecer na tela de outra.

### Opção A — Uma base só, com `tenant_id` em todas as tabelas (recomendada para começar)

- Uma única base de dados. Toda tabela de dados da clínica (pacientes, agendamentos, orçamentos, contas, estoque, etc.) tem uma coluna `tenant_id`.
- Toda consulta ao banco filtra por `tenant_id` da clínica logada. Isso precisa ser obrigatório no código — não pode depender de o programador lembrar de filtrar.
- Tabelas globais (sem `tenant_id`): clínicas, domínios, temas, planos, usuários do painel do Diego.

**Prós:** mais simples de operar e de dar manutenção; um deploy atualiza todas as clínicas ao mesmo tempo; backup único; custo menor de hospedagem.
**Contras:** um erro no filtro de `tenant_id` pode vazar dados entre clínicas (risco grave, precisa de testes automatizados para isso); uma clínica muito grande pode pesar no desempenho das outras; excluir os dados de uma clínica que cancelou exige apagar por `tenant_id` com cuidado.

### Opção B — Um banco de dados por clínica

- Cada clínica tem o próprio banco (mesma estrutura de tabelas, sem `tenant_id`).
- A aplicação escolhe o banco a partir do domínio/subdomínio acessado.

**Prós:** isolamento total por construção (não há como vazar dados entre bancos); excluir uma clínica é apagar um banco; desempenho de uma não afeta a outra.
**Contras:** operação mais complexa — migração de estrutura precisa rodar em todos os bancos; backup e monitoramento por banco; criar uma clínica exige provisionar um banco novo; custo maior.

**Decisão do Diego (2026-12-07): Opção B — um banco de dados por clínica.** Tudo separado: domínio, banco de dados e dados, sem risco de vazar dados de uma clínica para outra. A operação mais complexa (migração de estrutura em todos os bancos, backup e provisionamento por banco) fica a cargo do painel do Diego, que automatiza a criação do banco na hora de criar a clínica.

### Papéis

| Papel | Onde atua | O que pode fazer |
|---|---|---|
| **Diego — super-admin** | Painel do dono | Criar/editar/desativar clínicas, domínios, temas e módulos; ver status de todas; gerenciar usuários administradores das clínicas; nada de dados clínicos dos pacientes (só métricas agregadas, ex.: quantas clínicas ativas) |
| **Administrador da clínica** | Sistema da clínica | Tudo dentro da própria clínica: usuários e permissões, configuração, cadastros, financeiro, relatórios |
| **Profissional** | Sistema da clínica | Agenda, pacientes, prontuário, evolução e anamnese dos próprios atendimentos, conforme as permissões que o Administrador der |

Regras:
- Nenhum usuário da clínica enxerga outra clínica.
- O super-admin não abre fichas de pacientes nem prontuários das clínicas (privacidade e LGPD).
- Permissões por módulo: o Administrador da clínica pode ligar/desligar o acesso de cada Profissional a cada módulo (ex.: Profissional não vê Financeiro nem Auditoria).

---

## 3. Catálogo de módulos

Os 28 itens de menu confirmados na exploração, agrupados. **Base** = toda clínica recebe. **Opcional** = o Diego liga/desliga por clínica.

### Gestão
| Módulo | Descrição | Dependências | Tipo |
|---|---|---|---|
| Dashboard | Visão do período: a receber, atrasado, próximos vencimentos, pagamentos recentes, atalhos | Financeiro, Pacientes | Base |
| Relatórios Gerenciais | Receita, consultas, novos pacientes, comparecimento, ticket médio, procedimentos mais realizados, top profissionais | Financeiro, Agenda, Pacientes | Opcional |
| Marketing | Campanhas (Instagram/WhatsApp), integração Meta, contatos, leads, conversões | Nenhuma (integração Meta é à parte) | Opcional |
| Produção e Repasses | Fechamentos por profissional, repasse calculado sobre procedimentos concluídos e percentual configurado | Financeiro, Procedimentos, Agenda | Opcional |

### Clínica
| Módulo | Descrição | Dependências | Tipo |
|---|---|---|---|
| Pacientes | Cadastro completo (dados, documentos, endereço, contato, foto), busca, filtros, exportação CSV, ficha em abas | Nenhuma | Base |
| Prontuário | Dentro da ficha do paciente: registros clínicos, acesso registrado em auditoria, registros imutáveis | Pacientes | Base |
| Evolução | Nova evolução (queixa, conduta, plano, exames, prescrições), snapshot de integridade com hash SHA-256, PDF | Pacientes, Prontuário | Base |
| Anamnese | Formulário extenso (histórico médico/odontológico, medicamentos, alergias, hábitos, exame, diagnóstico, plano), rascunho e finalização | Pacientes | Base |
| Plano de tratamento | Texto do plano, status Ativo/Concluído, valores | Pacientes | Base |
| Orçamentos | Itens/procedimentos, parcelamento, situação Pendente/Aprovado/Recusado/Concluído, imprimir | Pacientes, Procedimentos | Base |
| Receituário | Prescrição, fórmula, solicitação, atestado, catálogo de medicamentos, posologia | Pacientes, Anamnese (a prescrição exige anamnese finalizada) | Base |
| Recibos | Recibos de pagamento do paciente | Pacientes, Financeiro | Base |
| Agenda | Semana por profissional e sala, status Agendado/Confirmado/Em andamento/Concluído/Falta/Cancelado, bloquear horário | Pacientes, Procedimentos, Salas | Base |
| Confirmações via WhatsApp | Confirmação de consultas por WhatsApp, lembretes, taxa de confirmação | Agenda | Opcional |
| Procedimentos | Cadastro (nome, categoria, preço, duração, descrição, insumos) | Nenhuma | Base |
| Dashboard de Pacientes | Total de pacientes, ativos, novos no mês, aniversariantes, faixa etária, origem | Pacientes | Opcional |

### Financeiro
| Módulo | Descrição | Dependências | Tipo |
|---|---|---|---|
| Gestão Financeira | Contas a receber (parcelas, vencimento, status) e a pagar, categorias e fornecedores | Pacientes, Orçamentos | Base |
| Formas de Pagamento | Cadastro (dinheiro, Pix, cartão, boleto, transferência, cheque, vale-presente), parcelas, desconto, taxa | Nenhuma | Base |
| Convênios | Cadastro (tipo, repasse percentual ou fixo, contato) | Nenhuma | Opcional |

### Operação / Estoque
| Módulo | Descrição | Dependências | Tipo |
|---|---|---|---|
| Estoque por Área | Saldo por área, entradas, saídas, ajustes, inventário | Produtos e materiais | Opcional |
| Movimentações de Estoque | Histórico imutável de entradas, saídas, ajustes e transferências | Produtos e materiais | Opcional |
| Lotes de Estoque | Lotes com código, validade, estoque e situação | Produtos e materiais | Opcional |
| Pedidos de Compra | Gerar pedido a partir de itens com estoque mínimo, fornecedores | Produtos e materiais | Opcional |
| Produtos e materiais | Cadastro completo (código, categoria, marca, fornecedor, unidade, custo, estoques, lote, validade) | Categorias, Marcas, Unidades | Opcional |
| Categorias de Produtos | Cadastro de categorias | Nenhuma | Opcional |
| Marcas de Produtos | Cadastro de marcas e fabricantes | Nenhuma | Opcional |
| Unidades de Medida | Cadastro (nome, sigla, tipo: quantidade/peso/volume/comprimento/área/unidade) | Nenhuma | Opcional |

### Administração
| Módulo | Descrição | Dependências | Tipo |
|---|---|---|---|
| Salas de Atendimento | Salas (nome, número, tipo, capacidade), ocupação, manutenção | Nenhuma | Base |
| Equipamentos | Cadastro (código, categoria, marca, modelo, sala, status, aquisição, valor), manutenções | Salas de Atendimento | Opcional |
| Origens de Pacientes | De onde o paciente veio (rede social/WhatsApp, indicação, site, anúncio) | Nenhuma | Base |
| Tipos de Documentos | Contrato, termos com assinatura, comprovantes e recibos (categoria, formato, validade) | Nenhuma | Base |
| Configuração da clínica | Nome, responsável técnico, contato, endereço, CNPJ, site, horário, modelo de agenda | Nenhuma | Base |
| Usuários e permissões | Usuários (Administrador/Profissional), ativar/desativar, permissões por módulo | Nenhuma | Base |
| Auditoria e histórico | Registro de ações (usuário, descrição, data/hora, IP, módulo, método), filtros | Nenhuma | Base |
| Aparência | Paleta de cores, cor personalizada, pré-visualização | Nenhuma | Base |

**Observações de dependência:**
- Desligar **Pacientes** desliga tudo que depende dele (praticamente a clínica inteira) — por isso Pacientes é base.
- **Orçamentos** depende de Pacientes e Procedimentos; sem Procedimentos cadastrados, não há itens para orçar.
- **Repasses** depende de Financeiro e de procedimentos concluídos na Agenda.
- **Confirmações via WhatsApp** depende da Agenda e de um canal de WhatsApp configurado (ver seção 9 — o envio real não foi testado na exploração).
- **Marketing** depende da integração Meta; sem ela, o módulo só guarda campanhas manuais.
- O menu da clínica é montado a partir dos módulos ligados para aquele tenant — módulo desligado não aparece no menu nem pode ser acessado pela URL.

**Melhorias de código já mapeadas na exploração (valem para o framework):** vincular o método de pagamento do Financeiro ao cadastro de Formas de Pagamento (hoje é texto livre); implementar Fluxo de Caixa e DRE (hoje são só cartões sem conteúdo); criar módulo próprio de WhatsApp e de Orçamentos no menu (hoje vivem escondidos em outras telas); revisar contraste de textos sobre fundo dourado; garantir que o assistente flutuante não cubra botões como "Salvar configuração".

---

## 4. Sistema de temas

A identidade de cada clínica é **dado, não código**. Nada de rebuild ou novo deploy por clínica.

### O que o tema guarda (por clínica)
- **Nome exibido** da clínica (ex.: "Clínica Sorriso")
- **Logo** (upload PNG/SVG, com versão clara e escura)
- **Paleta:** cor primária, cor de destaque/CTA, cor de fundo, cor de texto, cor de texto secundário
- **Fontes:** fonte de título e fonte de texto (ex.: Montserrat para títulos, Inter para texto — ou as fontes que a clínica já usa)
- **Cor de acento do menu/cabeçalho** (no Marcella ERP original, o dourado #C6A96B já é selecionável em Aparência — o framework generaliza isso)

### Como se aplica em tempo real
1. O usuário acessa o domínio da clínica.
2. O sistema identifica o tenant pelo domínio e carrega o tema dele (cores, fontes, logo, nome) do banco.
3. A interface usa variáveis de tema (ex.: `--cor-primaria`, `--cor-destaque`, `--fonte-titulo`) em todos os componentes — o layout é o mesmo, só as variáveis mudam.
4. Trocar o tema no painel do Diego (ou a clínica trocar em Aparência, se permitido) reflete na próxima página carregada, sem rebuild e sem deploy.
5. O tema padrão do framework (usado quando a clínica ainda não personalizou) é o da Dm: Dourado #C6A96B, Grafite #0F0F0F, Off White #F8F6F2, Montserrat.

### Regras
- O tema da clínica nunca altera o tema do painel do Diego nem de outra clínica.
- Cores de texto precisam de contraste mínimo com o fundo (o tema deve ser validado ao salvar — ex.: avisar se o texto ficar ilegível sobre a cor primária).
- O logo aparece no login, no cabeçalho e na foto de perfil da clínica (quando aplicável).

---

## 5. Domínios

### Subdomínio automático (o caminho simples)
- Cada clínica ganha `nomedaclinica.seudominio.com` automaticamente ao ser criada.
- O Diego precisa ter **um domínio-base dele** (ex.: `seudominio.com`) com um certificado SSL curinga (`*.seudominio.com`) e um registro DNS curinga apontando para o servidor. Configura-se uma vez só; depois disso, qualquer subdomínio novo funciona sem tocar em DNS.
- **O que é automático:** criar o subdomínio e ativar o acesso.
- **O que é manual (uma vez):** comprar/configurar o domínio-base, o DNS curinga e o certificado curinga.

### Domínio personalizado (ex.: `www.clinicasorriso.com.br`)
- A clínica usa o domínio dela. Isso **não é totalmente automático** — exige passos fora do sistema:
  1. A clínica (ou o Diego, com acesso ao painel de DNS dela) cria um registro DNS apontando o domínio para o servidor do framework (um registro CNAME para o domínio-base, ou A para o IP do servidor — **a decidir com o Diego**, conforme a hospedagem).
  2. O sistema precisa emitir um certificado SSL para aquele domínio (ex.: via Let's Encrypt, automático após o DNS apontar) e renovar periodicamente.
  3. O Diego cadastra o domínio no painel e vincula à clínica; o sistema passa a reconhecer aquele domínio como sendo daquela clínica.
- **O que é automático:** a emissão/renovação do certificado, depois que o DNS estiver certo.
- **O que é manual:** a clínica apontar o DNS (ou dar acesso para o Diego fazer), e a validação de que o domínio pertence a ela.
- Enquanto o DNS não estiver apontado, a clínica usa o subdomínio automático — nunca fica sem acesso.

### Regras gerais
- Um domínio/subdomínio pertence a uma única clínica. Acessar um domínio desconhecido mostra uma página de erro, nunca os dados de outra clínica.
- O login da clínica é sempre pelo domínio dela; o painel do Diego tem endereço próprio e separado.

---

## 6. Painel do Diego (painel do dono)

Telas necessárias, todas fora do sistema das clínicas:

1. **Lista de clínicas (dashboard):** nome, domínio/subdomínio, status (ativa, em implantação, suspensa), módulos contratados, data de criação, último acesso. Busca e filtros.
2. **Criar clínica:** formulário com dados da clínica, responsável e primeiro administrador; escolha do subdomínio; seleção dos módulos (com os base já marcados); tema inicial (ou "usar padrão Dm"); criação do acesso.
3. **Detalhe da clínica:** abas — Dados, Módulos (liga/desliga com as dependências respeitadas), Tema (cores, fontes, logo, pré-visualização), Domínios (subdomínio + domínios personalizados e status do SSL), Usuários (administradores da clínica), Status (ativar/suspender/desativar).
4. **Temas:** biblioteca de temas prontos (ex.: o tema Dm preto e dourado) para aplicar de base e depois ajustar por clínica.
5. **Domínios:** lista de todos os domínios/subdomínios, status do DNS e do certificado SSL, alertas de vencimento ou falha.
6. **Usuários do painel:** quem além do Diego pode entrar no painel do dono (se houver sócio ou funcionário — **a decidir com o Diego**).
7. **Status/saúde:** clínicas ativas, erros recentes, uso (sem expor dados de pacientes).

O painel do Diego **não** abre fichas de pacientes, prontuários, orçamentos ou financeiro das clínicas — só dados de gestão do framework.

---

## 7. Fases de construção

### Fase 1 — Especificação + esqueleto multi-tenant
- Esta especificação aprovada pelo Diego.
- Esqueleto da aplicação com: identificação do tenant pelo domínio, autenticação (login por clínica), isolamento por `tenant_id` com testes automatizados, sistema de temas (cores/fontes/logo aplicados por variável) e painel do Diego com lista e criação de clínicas.
- **Entrega:** dá para criar uma clínica vazia, com tema próprio, e entrar nela.

### Fase 2 — Módulos base
- Pacientes (cadastro, ficha em abas), Agenda, Prontuário (incluindo Evolução com hash e Anamnese), Orçamentos, Gestão Financeira, Procedimentos, Formas de Pagamento, Salas, Origens, Tipos de Documentos, Configuração da clínica, Usuários e permissões, Auditoria, Aparência.
- **Entrega:** uma clínica consegue operar o fluxo completo (cadastrar paciente → agendar → atender → orçar → receber).

### Fase 3 — Estoque, Marketing, Relatórios, Repasses
- Estoque em 4 telas, Produtos e materiais com cadastros, Marketing com integração Meta, Relatórios Gerenciais, Produção e Repasses, Confirmações via WhatsApp, Dashboard de Pacientes, Equipamentos, Convênios.
- **Entrega:** paridade funcional com o Marcella ERP explorado.

### Fase 4 — Domínios personalizados e painel de gestão
- Subdomínio automático, cadastro de domínio personalizado com emissão/renovação de SSL, verificação de DNS, telas de domínios e status no painel do Diego, suspensão/ativação de clínicas.
- **Entrega:** o Diego consegue vender, entregar e gerenciar clínicas sem tocar em código ou servidor.

Prazos: **a decidir com o Diego** — dependem da resposta à seção 8 (reaproveitar código ou começar do zero) e da disponibilidade dele.

---

## 8. Decisões que o Diego precisa tomar antes de começar

1. **Ele tem o código-fonte do Marcella ERP para reaproveitar?** Sim — decidido em 2026-12-07: o Diego tem o código-fonte. O framework nasce a partir dele (estrutura, telas e regras já existem; o trabalho é extrair o multi-tenant com banco por clínica, os temas e o painel do dono). Próximo passo: o Diego enviar o repositório ou o código para análise.
2. **Qual stack ele prefere?** A stack do código-fonte existente — a decidir após ver o repositório.
3. **Qual é a hospedagem atual do Marcella ERP?** (servidor, provedor, como são feitos deploy, backup e SSL hoje). Isso define como subdomínio automático e certificados vão funcionar na prática — **a decidir com o Diego**.
4. **Como a clínica vai pagar/assinar?** Mensalidade, por módulos, plano único? Isso define se o liga/desliga de módulos é por plano ou por escolha livre — **a decidir com o Diego**. (Sem preços inventados nesta especificação.)
5. **Quem pode entrar no painel do dono além dele?** Só o Diego, ou haverá outra pessoa? — **a decidir com o Diego**.
6. **A primeira clínica do framework será a Marcella Caetano migrada, ou uma clínica nova do zero?** Migrar a Marcella exigiria importar os dados atuais (pacientes, orçamentos, financeiro) — **a decidir com o Diego**.

---

## 9. Riscos e limites honestos

- **Base é o código-fonte real.** O Diego tem o código-fonte do Marcella ERP, então o framework nasce dele — não é uma reimplementação do zero. Ainda assim, comportamentos que não foram vistos na exploração (fluxos não executados) podem diferir do esperado e precisam de teste.
- **Fluxos não executados na exploração precisam de teste com dados reais.** Na visita à homologação (somente leitura) não foi executado: registrar pagamento, enviar lembrete de WhatsApp, sincronizar com a Meta, gerar pedido de estoque, salvar configurações ou trocar o tema. O envio real de WhatsApp e a sincronização Meta são integrações externas — podem exigir credenciais, aprovação e testes próprios por clínica.
- **A base de homologação não representa a realidade.** O Diego esclareceu que os dados da homologação não estão atualizados nem seguem um fluxo padrão de atendimento. Números divergentes entre telas, telas zeradas e dados de teste são artefato da base — não devem ser usados como referência de comportamento nem de volume.
- **Domínio personalizado exige DNS e SSL por clínica.** Não existe domínio personalizado "mágico": alguém precisa apontar o DNS e o sistema precisa emitir o certificado. O subdomínio automático cobre esse gap até o DNS estar pronto.
- **Isolamento de dados é o maior risco do projeto.** Um erro no filtro de tenant vaza dados de uma clínica para outra, com consequência legal (LGPD) e de confiança. Exige testes automatizados específicos e revisão antes de cada entrega.
- **Prontuário e dados de saúde exigem cuidado extra.** Registros imutáveis, hash de integridade e auditoria (como no original) devem ser mantidos; acesso do super-admin a dados de pacientes é proibido por desenho.
- **Escopo pode crescer.** Cada clínica vai pedir ajustes ("só mais esse campo", "só esse relatório"). Sem uma regra clara de o que é do framework e o que é personalização paga, o Diego vira suporte de cada clínica. Recomenda-se definir isso antes da primeira venda — **a decidir com o Diego**.
