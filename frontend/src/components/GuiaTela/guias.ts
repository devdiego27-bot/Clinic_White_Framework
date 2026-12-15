// Guias passo a passo por tela (decisão do Diego, 2026-12-12): cada tela
// principal explica a si mesma na primeira abertura, com Avançar/Pular.
// Textos curtos, na linguagem da clínica. `seletor` aponta para o alvo
// real do passo (botão/campo/lista, nunca só o título); a ordem da lista
// é a prioridade. Passo com seletor cujo alvo não existe na tela é
// pulado automaticamente. Passo sem seletor é conceitual e sempre entra.

export interface PassoGuia {
  titulo: string;
  texto: string;
  seletor?: string;
}

export interface GuiaDaTela {
  // Chave estável da tela (entra na persistência por usuário).
  chave: string;
  titulo: string;
  passos: PassoGuia[];
  // Variação de texto por ambiente, quando o conteúdo muda.
  passosHarmonizacao?: PassoGuia[];
}

// Rotas exatas. A ficha do paciente (/pacientes/:id) é tratada por prefixo.
export const GUIAS_POR_ROTA: Record<string, GuiaDaTela> = {
  "/dashboard": {
    chave: "dashboard",
    titulo: "Dashboard",
    passos: [
      {
        titulo: "O resumo da clínica",
        texto:
          "Aqui você bate o olho no movimento: quanto foi contratado, quanto entrou e quanto ainda está a receber no período. Próximo clique: Avançar para ver como trocar o período.",
        seletor: ".dashboard-kpi-grid:not(.dashboard-stock-alerts)",
      },
      {
        titulo: "Período",
        texto:
          "Troque o período para comparar semanas ou meses. Os números e o gráfico acompanham o recorte escolhido.",
        seletor: ".dashboard-period-filter",
      },
      {
        titulo: "A receber e vencido",
        texto:
          "O valor vencido merece atenção primeiro: são parcelas que já passaram do prazo e pedem cobrança.",
        seletor: ".dashboard-kpi.overdue",
      },
      {
        titulo: "Cada coisa no seu lugar",
        texto:
          "O dashboard só resume. Para lançar ou corrigir, use as telas do menu: Agenda, Pacientes, Orçamentos e Gestão Financeira.",
      },
    ],
  },
  "/pacientes": {
    chave: "pacientes",
    titulo: "Pacientes",
    passos: [
      {
        titulo: "A lista de pacientes",
        texto:
          "Todos os pacientes deste ambiente ficam aqui. Próximo clique: digite o nome na busca destacada e clique no paciente para abrir a ficha.",
        seletor: ".patients-list-toolbar",
      },
      {
        titulo: "Cadastrar paciente",
        texto:
          "Paciente novo entra pelo cadastro rápido: nome, telefone (copia para o WhatsApp), CPF e nascimento. O cadastro completo continua acessível e o complemento pode vir depois. Ao salvar, o próximo passo já oferece Agendar.",
        seletor: "button:has(.patients-create-plus)",
      },
      {
        titulo: "A ficha do paciente",
        texto:
          "Clicando num paciente você abre a ficha dele: anamnese, prontuário, plano de tratamento, documentos e financeiro, tudo junto.",
      },
      {
        titulo: "Ambientes separados",
        texto:
          "Odontologia e Harmonização têm listas próprias. Confira o ambiente ativo no topo antes de cadastrar.",
      },
    ],
  },
  "/agenda": {
    chave: "agenda",
    titulo: "Agenda",
    passos: [
      {
        titulo: "A semana da clínica",
        texto:
          "Os compromissos aparecem na grade por dia e horário. Próximo clique: Avançar para ver onde criar um agendamento.",
        seletor: ".agenda-calendar-card .fc-toolbar",
      },
      {
        titulo: "Novo agendamento",
        texto:
          "Use o botão de novo agendamento, escolha o paciente e busque o procedimento no cadastro: título, duração e término vêm dele, e o término recalcula ao mudar o início. Concluiu o atendimento, o próximo passo registra a evolução pré-preenchida.",
        seletor: ".agenda-header-actions .agenda-button.primary",
      },
      {
        titulo: "Confirmar e atender",
        texto:
          "Ao confirmar a presença e depois marcar como atendido, o histórico do paciente fica certo e as confirmações se organizam sozinhas.",
        seletor: ".agenda-upcoming-card",
      },
      {
        titulo: "Conflito de horário",
        texto:
          "Se houver compromisso no horário, o sistema mostra o conflito em horário de Brasília, com paciente e área, e não deixa marcar por cima.",
      },
    ],
  },
  "/confirmacoes": {
    chave: "confirmacoes",
    titulo: "Confirmações",
    passos: [
      {
        titulo: "Quem precisa confirmar",
        texto:
          "Esta tela junta os agendamentos que ainda esperam confirmação do paciente, para a recepção não caçar um por um na agenda.",
        seletor: ".central-search-field",
      },
      {
        titulo: "Chamar no WhatsApp",
        texto:
          "Clique em Enviar WhatsApp no cartão do paciente: a conversa abre com a mensagem pronta e você envia pelo seu WhatsApp, sem custo por mensagem. Enviar a mensagem não confirma o paciente.",
        seletor: ".confirmation-whatsapp-button",
      },
      {
        titulo: "Registrar a resposta",
        texto:
          "Quando o paciente responder, clique em Marcar confirmado no mesmo cartão. É esse clique, separado do envio, que muda o status na agenda.",
        seletor: ".confirmation-confirm-button",
      },
    ],
  },
  "/orcamentos": {
    chave: "orcamentos",
    titulo: "Orçamentos",
    passos: [
      {
        titulo: "Propostas da clínica",
        texto:
          "Todos os orçamentos ficam aqui, com paciente, valor e situação: rascunho, aprovado ou recusado.",
        seletor: ".orcamentos-filter-search, .orcamentos-table-wrapper",
      },
      {
        titulo: "Montar o orçamento",
        texto:
          "Próximo clique: o botão Novo orçamento, no topo. Nas duas áreas: escolha o paciente e busque os procedimentos cadastrados (nome, valor e duração). O profissional padrão é você, e a forma de pagamento vem da lista cadastrada.",
        seletor: ".orcamentos-page-header .fluxo-botao--principal",
      },
      {
        titulo: "Aprovar gera a conta",
        texto:
          "Ao aprovar, confira valor, parcelas, forma e primeiro vencimento editáveis: a conta a receber nasce amarrada ao orçamento e reaprovar sincroniza sem duplicar. Depois é só ir para Receber.",
      },
      {
        titulo: "Acompanhar",
        texto:
          "Orçamento parado em rascunho é proposta esperando retorno. Vale revisar a lista toda semana.",
      },
    ],
  },
  "/financeiro": {
    chave: "financeiro",
    titulo: "Gestão Financeira",
    passos: [
      {
        titulo: "Contas a receber e a pagar",
        texto:
          "Aqui mora o dinheiro da clínica: o que os pacientes devem, o que a clínica deve e o que já foi baixado.",
        seletor: ".financial-tabs",
      },
      {
        titulo: "Registrar recebimento",
        texto:
          "Na aba Receber, filtre por paciente, vencimento e status e baixe a parcela informando valor e forma de pagamento. São os mesmos dados do financeiro do paciente, e a parcela baixada sai de Atrasada na hora.",
        seletor: ".accounts-filter-search",
      },
      {
        titulo: "Nova conta",
        texto:
          "Despesas do dia a dia entram como conta a pagar, com categoria e vencimento, para o fluxo de caixa ficar honesto.",
        seletor: ".financial-primary-button",
      },
      {
        titulo: "Vencidos",
        texto:
          "Filtre pelos vencidos para cobrar pacientes e não atrasar fornecedor. O dashboard resume o mesmo cenário.",
        seletor: ".accounts-filters",
      },
    ],
  },
  "/procedimentos": {
    chave: "procedimentos",
    titulo: "Procedimentos",
    passos: [
      {
        titulo: "A tabela da clínica",
        texto:
          "Procedimentos com preço e duração cadastrados aqui alimentam agenda, orçamentos e o financeiro. Cadastre uma vez, use em todo lugar.",
        seletor: ".modulo-crud-search, .modulo-crud-table-wrapper",
      },
      {
        titulo: "Preço e duração",
        texto:
          "A duração define o tamanho do bloco na agenda; o preço é o ponto de partida do orçamento, sempre ajustável caso a caso.",
        seletor: ".modulo-crud-button--primary",
      },
      {
        titulo: "Insumos por procedimento",
        texto:
          "Se quiser, ligue insumos ao procedimento para o estoque baixar sozinho quando ele for realizado.",
        seletor: ".procedimento-insumos__lista",
      },
    ],
  },
  "/produtos": {
    chave: "produtos",
    titulo: "Produtos e materiais",
    passos: [
      {
        titulo: "O cadastro do estoque",
        texto:
          "Resina, luva, toxina, gaze: cada material tem seu cadastro com unidade e estoque mínimo.",
        seletor: ".produtos-relacionados__listagem, .produtos-relacionados__filtros",
      },
      {
        titulo: "Produto nasce sem saldo",
        texto:
          "O formulário de cadastro fica nesta tela e o produto nasce com saldo zero: estoque não se digita no cadastro. Depois de cadastrar, registre a entrada ou o ajuste de inventário em Movimentações de Estoque, com lote e validade.",
        seletor: ".produtos-relacionados__formulario",
      },
      {
        titulo: "Estoque mínimo",
        texto:
          "Defina o mínimo dos itens críticos: quando o saldo encostar nele, é hora de comprar antes de faltar na cadeira.",
      },
    ],
  },
  "/movimentacoes-estoque": {
    chave: "movimentacoes-estoque",
    titulo: "Movimentações de Estoque",
    passos: [
      {
        titulo: "Entradas e saídas",
        texto:
          "Toda entrada e saída de material fica registrada aqui, com responsável e data. É o extrato do estoque.",
        seletor: ".modulo-crud-search, .modulo-crud-table-wrapper",
      },
      {
        titulo: "Registrar entrada",
        texto:
          "Chegou compra do fornecedor? Registre a entrada e o saldo do produto sobe na hora.",
        seletor: ".modulo-crud-button--primary",
      },
      {
        titulo: "Registrar saída",
        texto:
          "Material usado ou vencido sai por aqui, para o saldo da prateleira bater com o do sistema.",
      },
    ],
  },
  "/produto-estoque": {
    chave: "estoque-por-area",
    titulo: "Estoque por Área",
    passos: [
      {
        titulo: "Saldo de cada área",
        texto:
          "Veja quanto de cada material existe em Odontologia e em Harmonização, sem misturar os saldos.",
        seletor: ".modulo-crud-search, .modulo-crud-table-wrapper",
      },
      {
        titulo: "Conferência rápida",
        texto:
          "Use esta tela na contagem física: o que está aqui tem que estar na prateleira.",
      },
    ],
  },
  "/laboratorio-protese": {
    chave: "laboratorio-protese",
    titulo: "Laboratório de Prótese",
    passos: [
      {
        titulo: "Pedidos ao protético",
        texto:
          "Cada coroa, prótese ou placa enviada ao laboratório vira um pedido aqui, com paciente, prazo e custo.",
        seletor: ".protese-search-field",
      },
      {
        titulo: "Novo pedido",
        texto:
          "Informe paciente, tipo de trabalho, laboratório, custo e prazo prometido. O custo já gera a conta a pagar do laboratório.",
        seletor: ".protese-primary-button",
      },
      {
        titulo: "Andamento",
        texto:
          "Avance o status conforme o trabalho anda: enviado, em produção, recebido, instalado. Pedido atrasado aparece em destaque.",
      },
      {
        titulo: "Retrabalho",
        texto:
          "Voltou para refazer? Registre o retrabalho no próprio pedido, sem perder o histórico.",
      },
    ],
  },
  "/ortodontia": {
    chave: "ortodontia",
    titulo: "Ortodontia",
    passos: [
      {
        titulo: "Tratamentos em andamento",
        texto:
          "Aparelho fixo ou alinhadores: cada paciente ortodôntico tem seu tratamento aqui, com início e previsão de alta.",
        seletor: ".ortodontia-search-field",
      },
      {
        titulo: "Novo tratamento",
        texto:
          "Comece o tratamento escolhendo o paciente e o tipo de aparelho. Da ficha do paciente também dá para criar já preenchido.",
        seletor: ".ortodontia-primary-button",
      },
      {
        titulo: "Manutenções e trocas",
        texto:
          "Registre cada manutenção e, nos alinhadores, cada troca de placa. O próximo retorno fica agendado e visível.",
      },
      {
        titulo: "Pausar ou finalizar",
        texto:
          "Tratamento pausado ou concluído muda de status sem apagar o histórico do paciente.",
      },
    ],
  },
  "/whatsapp": {
    chave: "whatsapp",
    titulo: "WhatsApp",
    passos: [
      {
        titulo: "Mensagens da clínica",
        texto:
          "Confirmações, lembretes e retornos saem daqui com a mensagem pronta para o paciente certo.",
        seletor: ".whatsapp-search-field, .whatsapp-confirmation-card",
      },
      {
        titulo: "Envio manual, sem custo",
        texto:
          "O botão abre a conversa no seu WhatsApp com o texto preenchido. Você confere e envia — nada é disparado sozinho nem cobrado por mensagem.",
      },
      {
        titulo: "Modelos de mensagem",
        texto:
          "Próximo clique: abra a aba Modelos de mensagem e clique em Novo modelo. A prévia mostra o texto já com nome, data e hora preenchidos.",
        seletor: ".whatsapp-new-model-button, .whatsapp-tabs",
      },
    ],
  },
  "/producao-repasse": {
    chave: "producao-repasse",
    titulo: "Produção e Repasses",
    passos: [
      {
        titulo: "Produção de cada profissional",
        texto:
          "O que cada profissional produziu no período, a partir dos procedimentos realizados e pagos.",
        seletor: ".producao-repasse-filtros",
      },
      {
        titulo: "Repasse",
        texto:
          "Com a porcentagem de cada um definida, o valor do repasse sai calculado, sem planilha paralela.",
        seletor: ".producao-repasse-kpis",
      },
    ],
  },
  "/relatorios": {
    chave: "relatorios",
    titulo: "Relatórios Gerenciais",
    passos: [
      {
        titulo: "Números para decidir",
        texto:
          "Relatórios de faturamento, pacientes e procedimentos no período que você escolher.",
        seletor: ".management-reports-filter",
      },
      {
        titulo: "Exportar",
        texto:
          "Quando precisar levar para o contador ou para uma reunião, exporte o relatório em arquivo.",
        seletor: ".management-reports-export-actions",
      },
    ],
  },
  "/usuarios": {
    chave: "usuarios",
    titulo: "Usuários e permissões",
    passos: [
      {
        titulo: "Quem entra no sistema",
        texto:
          "Cada pessoa da equipe tem seu login e seu perfil: recepção, profissional, financeiro ou administrador. Próximo clique: Novo usuário, no topo, para cadastrar alguém.",
        seletor: ".users-primary-button",
      },
      {
        titulo: "Permissão por módulo",
        texto:
          "Libere só o que cada função precisa ver. Recepção não precisa do financeiro, e o financeiro não precisa do prontuário.",
      },
    ],
  },
  "/configuracoes/aparencia": {
    chave: "aparencia",
    titulo: "Aparência",
    passos: [
      {
        titulo: "Cor do sistema",
        texto:
          "Clique numa cor para ver a prévia na hora. Nada é salvo ainda: próximo clique é Salvar aparência para valer, ou Cancelar para voltar à cor anterior.",
        seletor: ".appearance-presets",
      },
      {
        titulo: "Cor personalizada",
        texto:
          "Quer a cor da sua clínica? Informe o código hexadecimal (ex.: #C6A96B) e confira a prévia antes de salvar.",
        seletor: ".appearance-custom",
      },
      {
        titulo: "Só para você",
        texto:
          "A aparência é preferência do seu usuário: cada pessoa da equipe pode ter a sua sem mudar a dos outros.",
      },
    ],
  },
  "/convenios": {
    chave: "convenios",
    titulo: "Convênios",
    passos: [
      {
        titulo: "Cadastrar é aqui em cima",
        texto:
          "Não há botão de novo convênio: o formulário já fica aberto no topo da tela. Próximo clique: preencha o Nome do convênio no formulário destacado.",
        seletor: "#formulario-convenio, .convenios-search",
      },
      {
        titulo: "Salvar o convênio",
        texto:
          "Informe contato e percentual de repasse e clique em Cadastrar convênio, no fim do formulário. Ele entra na lista logo abaixo.",
        seletor: ".convenios-form-actions .convenios-button--primary",
      },
      {
        titulo: "Achar um convênio",
        texto:
          "Use a busca destacada para encontrar por nome, CNPJ, telefone ou e-mail, e clique em Pesquisar.",
        seletor: ".convenios-search",
      },
      {
        titulo: "Editar depois",
        texto:
          "Na tabela de convênios cadastrados, use as ações da linha para editar ou excluir. Mudou a tabela ou o repasse? Edite aqui uma vez e vale para os próximos lançamentos.",
        seletor: ".convenios-table-wrapper",
      },
    ],
  },

  "/produto-lote": {
    chave: "lotes-estoque",
    titulo: "Lotes de Estoque",
    passos: [
      {
        titulo: "Saldo por lote",
        texto:
          "Cada lote tem saldo, custo e validade próprios, separados por área. É daqui que sai a baixa quando um procedimento consome material.",
        seletor: ".modulo-crud-search, .modulo-crud-table-wrapper",
      },
      {
        titulo: "Validade em destaque",
        texto:
          "Lote vencido ou vencendo em até 60 dias ganha selo de alerta. Confira a prateleira antes de usar ou descartar.",
        seletor: ".modulo-crud-indicator, .modulo-crud-table-wrapper",
      },
      {
        titulo: "Lote não se edita aqui",
        texto:
          "Saldo de lote muda por entrada, saída ou ajuste de inventário em Movimentações de Estoque, sempre com histórico.",
      },
    ],
  },
  "/categorias-produtos": {
    chave: "categorias-produtos",
    titulo: "Categorias de Produtos",
    passos: [
      {
        titulo: "Como o estoque se organiza",
        texto:
          "A categoria define se o produto controla lote e validade. Produto novo herda esse controle da categoria escolhida.",
        seletor: ".modulo-crud-search, .modulo-crud-table-wrapper",
      },
      {
        titulo: "Selo de área",
        texto:
          "Categoria pode ser de Odontologia, de Harmonização ou das duas áreas. O selo aparece ao escolher a categoria no cadastro do produto.",
      },
    ],
  },
  "/marcas-produtos": {
    chave: "marcas-produtos",
    titulo: "Marcas de Produtos",
    passos: [
      {
        titulo: "Marca do material",
        texto:
          "Cadastre a marca uma vez e reutilize nos produtos. Ajuda a achar o material certo na compra e na prateleira.",
        seletor: ".modulo-crud-search, .modulo-crud-table-wrapper",
      },
    ],
  },
  "/unidades-medida": {
    chave: "unidades-medida",
    titulo: "Unidades de Medida",
    passos: [
      {
        titulo: "Unidade do saldo",
        texto:
          "Unidade, mililitro, caixa: é nela que o saldo do produto é contado. Produto com movimentação não troca de unidade.",
        seletor: ".modulo-crud-search, .modulo-crud-table-wrapper",
      },
    ],
  },
  // Padronização visual: as 11 telas que caíam no guia genérico
  // (cujo passo 1 destacava o título em caixa gigante) ganham guia
  // próprio simples, sempre apontando contador/ações/busca/tabela —
  // nunca h1, eyebrow ou bloco de cabeçalho.
  "/dashboard-pacientes": {
    chave: "dashboard-pacientes",
    titulo: "Dashboard de Pacientes",
    passos: [
      {
        titulo: "Os números de pacientes",
        texto:
          "Os cartões no topo resumem a base de pacientes deste ambiente: total, novos no período e quem está sem retorno. Próximo clique: Avançar para ver como trocar o período.",
        seletor: ".patients-dashboard-kpis, .patients-summary-grid",
      },
      {
        titulo: "Período da análise",
        texto:
          "Troque o período para comparar meses. Cartões, gráficos e listas acompanham o recorte escolhido.",
        seletor: ".patients-dashboard-filter",
      },
      {
        titulo: "Listas para agir",
        texto:
          "As listas abaixo apontam quem merece contato: pacientes sem retorno, aniversariantes e origem dos cadastros. Daqui você volta para Pacientes e chama a pessoa.",
        seletor: ".patients-dashboard-list-grid, .patients-dashboard-ranking",
      },
    ],
  },
  "/formas-pagamento": {
    chave: "formas-pagamento",
    titulo: "Formas de Pagamento",
    passos: [
      {
        titulo: "Cadastrar é aqui em cima",
        texto:
          "Não há botão de nova forma: o formulário já fica aberto no topo. Próximo clique: preencha o nome (ex.: Pix, cartão de crédito) no formulário destacado.",
        seletor: ".formas-pagamento-form-grid, .formas-pagamento-search",
      },
      {
        titulo: "Taxa e prazo",
        texto:
          "Informe a taxa e o prazo de recebimento quando houver: é isso que o financeiro usa para prever quanto entra e quando. Clique em cadastrar no fim do formulário.",
        seletor: ".formas-pagamento-form-actions .formas-pagamento-button--primary",
      },
      {
        titulo: "Achar e editar",
        texto:
          "Use a busca para encontrar uma forma e as ações da linha para editar ou excluir. Forma já usada em recebimento não some do histórico.",
        seletor: ".formas-pagamento-search, .formas-pagamento-table-wrapper",
      },
    ],
  },
  "/salas-atendimento": {
    chave: "salas-atendimento",
    titulo: "Salas de Atendimento",
    passos: [
      {
        titulo: "Onde cada atendimento acontece",
        texto:
          "Cada sala, consultório ou ambiente da clínica fica cadastrado aqui, com a área a que pertence. O contador mostra quantas salas existem.",
        seletor: ".modulo-crud-counter, .modulo-crud-search",
      },
      {
        titulo: "Cadastrar sala",
        texto:
          "Preencha nome, tipo e área no formulário e salve. Sala compartilhada entre Odontologia e Harmonização entra como Ambas.",
        seletor: ".modulo-crud-button--primary, .modulo-crud-search",
      },
      {
        titulo: "Editar depois",
        texto:
          "Na tabela, use as ações da linha para editar ou excluir. Sala em uso na agenda mantém o histórico dos agendamentos.",
        seletor: ".modulo-crud-table-wrapper",
      },
    ],
  },
  "/equipamentos": {
    chave: "equipamentos",
    titulo: "Equipamentos",
    passos: [
      {
        titulo: "Patrimônio da clínica",
        texto:
          "Equipamentos, aparelhos e mobiliário ficam aqui, com patrimônio, localização e disponibilidade. O contador mostra quantos itens estão cadastrados.",
        seletor: ".modulo-crud-counter, .modulo-crud-search",
      },
      {
        titulo: "Cadastrar equipamento",
        texto:
          "Preencha nome, tipo e localização no formulário e salve. Garantia e manutenção registradas aqui evitam surpresa quando o aparelho para.",
        seletor: ".modulo-crud-button--primary, .modulo-crud-search",
      },
      {
        titulo: "Achar um item",
        texto:
          "Use a busca por nome ou código de patrimônio e as ações da linha para editar. Equipamento em manutenção pode ser marcado como indisponível.",
        seletor: ".modulo-crud-search, .modulo-crud-table-wrapper",
      },
    ],
  },
  "/origens-pacientes": {
    chave: "origens-pacientes",
    titulo: "Origens de Pacientes",
    passos: [
      {
        titulo: "De onde o paciente veio",
        texto:
          "Cada canal pelo qual o paciente conheceu a clínica fica aqui: Instagram, indicação, tráfego pago. É essa origem que alimenta a análise de marketing.",
        seletor: ".modulo-crud-counter, .modulo-crud-search",
      },
      {
        titulo: "Cadastrar origem",
        texto:
          "Preencha nome, grupo e canal no formulário e salve. Origem bem nomeada hoje é relatório confiável amanhã.",
        seletor: ".modulo-crud-button--primary, .modulo-crud-search",
      },
      {
        titulo: "Editar depois",
        texto:
          "Na tabela, use as ações da linha para editar ou excluir. Paciente já cadastrado mantém a origem registrada na ficha.",
        seletor: ".modulo-crud-table-wrapper",
      },
    ],
  },
  "/tipos-documentos": {
    chave: "tipos-documentos",
    titulo: "Tipos de Documentos",
    passos: [
      {
        titulo: "O tipo define as regras",
        texto:
          "Cada tipo de documento (termo, contrato, receita, atestado) define categoria, área e assinaturas. O modelo de texto fica em Modelos de Documentos e a emissão acontece só em Documentos do paciente.",
        seletor: ".modulo-crud-counter, .modulo-crud-search",
      },
      {
        titulo: "Cadastrar tipo",
        texto:
          "Preencha nome, categoria e área de utilização no formulário e salve. Tipo novo já pode ser usado ao criar um modelo.",
        seletor: ".modulo-crud-button--primary, .modulo-crud-search",
      },
      {
        titulo: "Editar depois",
        texto:
          "Na tabela, use as ações da linha para editar ou excluir. Documento já emitido não muda quando o tipo é editado.",
        seletor: ".modulo-crud-table-wrapper",
      },
    ],
  },
  "/modelos-documentos": {
    chave: "modelos-documentos",
    titulo: "Modelos de Documentos",
    passos: [
      {
        titulo: "Texto pronto para emitir",
        texto:
          "O modelo guarda o texto reutilizável com dados automáticos do paciente e da clínica. Cada modelo usa um Tipo de Documento, que define categoria e assinaturas.",
        seletor: ".modelos-documentos__editor-card, .modelos-documentos__pesquisa",
      },
      {
        titulo: "Achar um modelo",
        texto:
          "Use a pesquisa destacada para encontrar pelo nome. A lista mostra primeiro o modelo alterado mais recentemente.",
        seletor: ".modelos-documentos__pesquisa, .modelos-documentos__listagem",
      },
      {
        titulo: "Onde o modelo aparece",
        texto:
          "Modelo ativo aparece em Documentos do paciente para emissão: modelo desta área só aqui, modelo Ambas nas duas áreas. Receita, atestado, fórmula e exames também saem só por Documentos do paciente.",
        seletor: ".modelos-documentos__listagem",
      },
    ],
  },
  "/compras/pedidos": {
    chave: "pedidos-compra",
    titulo: "Pedidos de Compra",
    passos: [
      {
        titulo: "Reposição sem chute",
        texto:
          "Gerar pedido de reposição monta a sugestão a partir do estoque mínimo. Novo pedido abre o formulário em branco para comprar do fornecedor escolhido.",
        seletor: ".compras-actions",
      },
      {
        titulo: "Acompanhar o pedido",
        texto:
          "Cada pedido da lista mostra o status e as ações do momento: enviar, aprovar, receber ou cancelar, conforme o seu perfil.",
        seletor: ".pedidos-lista",
      },
      {
        titulo: "Recebimento entra no estoque",
        texto:
          "Ao receber, confira quantidades e validade: é o recebimento que dá entrada no estoque, com histórico para estornar se algo vier errado.",
      },
    ],
  },
  "/marketing": {
    chave: "marketing",
    titulo: "Marketing",
    passos: [
      {
        titulo: "O resultado das campanhas",
        texto:
          "Os cartões no topo resumem investimento, leads e custo por lead das campanhas da Meta no período. Próximo clique: Avançar para ver os filtros.",
        seletor: ".marketing-kpi-grid, .marketing-filter-panel",
      },
      {
        titulo: "Filtrar a análise",
        texto:
          "Use os filtros para recortar por período, campanha ou conjunto. Cartões, gráfico e tabela acompanham o recorte.",
        seletor: ".marketing-filter-panel, .marketing-filters",
      },
      {
        titulo: "Detalhe por anúncio",
        texto:
          "A tabela detalha cada campanha e anúncio. Clique num item para abrir o detalhe e decidir onde manter, pausar ou reforçar o investimento.",
        seletor: ".marketing-table-wrapper, .marketing-table-panel",
      },
    ],
  },
  "/auditoria": {
    chave: "auditoria",
    titulo: "Auditoria",
    passos: [
      {
        titulo: "Quem fez o quê",
        texto:
          "Os cartões resumem a movimentação registrada: acessos, alterações e usuários ativos. Nada aqui se edita: auditoria é só leitura.",
        seletor: ".auditoria-summary-grid, .auditoria-filters",
      },
      {
        titulo: "Filtrar registros",
        texto:
          "Filtre por período, usuário ou módulo para achar um registro específico sem rolar a lista inteira.",
        seletor: ".auditoria-filters, .auditoria-search-field",
      },
      {
        titulo: "Detalhe do registro",
        texto:
          "Na tabela, abra o detalhe de um registro para ver o antes e o depois da alteração, com data, hora e responsável.",
        seletor: ".auditoria-table-wrapper",
      },
    ],
  },
  "/construtor-ia": {
    chave: "construtor-ia",
    titulo: "Construtor IA",
    passos: [
      {
        titulo: "Ferramenta administrativa",
        texto:
          "Os cartões mostram a situação do construtor e o modo atual. Ele valida o módulo e gera arquivos temporários antes de qualquer alteração no sistema.",
        seletor: ".construtor-ia__grade, .construtor-ia__painel",
      },
      {
        titulo: "Validar antes de publicar",
        texto:
          "Descreva o módulo, valide a especificação e confira a prévia. Nada entra no sistema sem a publicação passar pela conferência.",
        seletor: ".construtor-ia__painel, .construtor-ia__preview",
      },
    ],
  },
};

export const GUIA_FICHA_PACIENTE: GuiaDaTela = {
  chave: "ficha-paciente",
  titulo: "Ficha do paciente",
  passos: [
    {
      titulo: "Tudo do paciente num lugar",
      texto:
        "A ficha reúne cadastro, anamnese, prontuário, plano de tratamento, documentos e financeiro deste paciente.",
      seletor: ".patient-tabs, .odontologia-controles",
    },
    {
      titulo: "Evolução de cada sessão",
      texto:
        "Registre o que foi feito em cada atendimento. Evolução finalizada vira registro do prontuário, com data e profissional.",
    },
    {
      titulo: "Atalhos do tratamento",
      texto:
        "Daqui você agenda a próxima consulta e, na Odontologia, envia trabalho ao laboratório de prótese ou cria o tratamento ortodôntico já com o paciente preenchido.",
    },
    {
      titulo: "Financeiro do paciente",
      texto:
        "Orçamentos, parcelas e recibos dele ficam na aba financeira da ficha, sem precisar procurar no meio das contas da clínica.",
    },
    {
      titulo: "Documentos: um lugar só",
      texto:
        "Receita, fórmula, exames, atestado, termos e contratos saem só da aba Documentos do paciente. Escolha o modelo e o prescritor: documento clínico abre o editor estruturado, com alertas da anamnese e rascunho para emitir depois.",
      seletor: ".documentos-paciente__emissao",
    },
    {
      titulo: "Histórico único",
      texto:
        "Emitidos, assinados, cancelados e rascunhos ficam no mesmo histórico, com busca e contadores. Assinar e cancelar também é aqui, num lugar só.",
      seletor: ".documentos-paciente__historico",
    },
  ],
  passosHarmonizacao: [
    {
      titulo: "Tudo do paciente num lugar",
      texto:
        "A ficha reúne cadastro, anamnese, evolução das sessões, fotos, documentos e financeiro deste paciente.",
      seletor: ".patient-tabs, .odontologia-controles",
    },
    {
      titulo: "Evolução de cada sessão",
      texto:
        "Registre produto, quantidade e pontos aplicados em cada sessão. É esse histórico que orienta o próximo retorno.",
    },
    {
      titulo: "Fotos antes e depois",
      texto:
        "Guarde as fotos do tratamento na ficha para comparar a evolução com o paciente na cadeira.",
    },
    {
      titulo: "Financeiro do paciente",
      texto:
        "Orçamentos, parcelas e recibos dele ficam na aba financeira da ficha, sem precisar procurar no meio das contas da clínica.",
    },
    {
      titulo: "Documentos: um lugar só",
      texto:
        "Receita, fórmula, exames, atestado, termos e contratos saem só da aba Documentos do paciente. Escolha o modelo e o prescritor: documento clínico abre o editor estruturado, com alertas da anamnese e rascunho para emitir depois.",
      seletor: ".documentos-paciente__emissao",
    },
    {
      titulo: "Histórico único",
      texto:
        "Emitidos, assinados, cancelados e rascunhos ficam no mesmo histórico, com busca e contadores. Assinar e cancelar também é aqui, num lugar só.",
      seletor: ".documentos-paciente__historico",
    },
  ],
};

// Guia genérico das telas ainda sem guia próprio (varredura 5: o
// "Ver guia" sumia nelas). Presença consistente em toda tela do
// sistema; passo com seletor inexistente é pulado automaticamente.
// Nunca destaca título/cabeçalho: o passo 1 apontava para "main h1"
// e o título aparecia em caixa gigante destacada (print do Diego,
// Tipos de Documentos). Alvo é contador/ações/busca/tabela.
function guiaGenerico(caminho: string): GuiaDaTela {
  return {
    chave: `generico${caminho.replaceAll("/", "-")}`,
    titulo: "Esta tela",
    passos: [
      {
        titulo: "O que esta tela mostra",
        texto:
          "O contador e os cartões de resumo no topo mostram quantos registros existem aqui e o estado deles.",
        seletor:
          ".modulo-crud-counter, [class*='-counter'], .header-counter, [class*='kpi-grid'], [class*='summary-grid'], [class*='-actions']",
      },
      {
        titulo: "Buscar e filtrar",
        texto:
          "Use a busca e os filtros para achar um registro sem rolar a lista inteira.",
        seletor:
          ".modulo-crud-search, [class*='search'], [class*='filtros']",
      },
      {
        titulo: "Ações da lista",
        texto:
          "Editar e excluir ficam na própria linha do registro. Cadastro novo fica no formulário ou no botão principal da tela.",
        seletor: ".modulo-crud-table-wrapper, main table",
      },
    ],
  };
}

export function obterGuiaDaRota(
  caminho: string,
): GuiaDaTela | null {
  if (/^\/pacientes\/[^/]+$/.test(caminho)) {
    return GUIA_FICHA_PACIENTE;
  }
  // Fora do sistema (login, painel do dono) não há guia de tela.
  if (
    caminho === "/login" ||
    caminho.startsWith("/painel-dono") ||
    caminho.includes("/callback")
  ) {
    return null;
  }

  return GUIAS_POR_ROTA[caminho] ?? guiaGenerico(caminho);
}
