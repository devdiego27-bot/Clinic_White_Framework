// Lógica do módulo WhatsApp (framework multi-clínica).
//
// O que existe hoje de envio: NADA automático. Não há integração com a API
// do WhatsApp Business / Meta — o envio é manual, abrindo o link wa.me com
// a mensagem pronta no WhatsApp Web/app da clínica. Por isso:
//
// - toda mensagem registrada nasce com status PENDENTE;
// - o status só vira ENVIADO quando a recepção confirma que enviou
//   (botão "Já enviei" — a mesma semântica do PATCH
//   /agendamentos/:id/whatsapp/enviado que já existia);
// - o módulo expõe isso abertamente (GET /whatsapp/status) para o frontend
//   mostrar o banner "pendente de conexão".
//
// Quando (e se) uma integração real existir, ela deve: enviar pela API,
// gravar o id externo na mensagem e só então marcar ENVIADO — nunca antes.
//
// Nome/endereço da clínica (varredura 8): identidade cadastrada da
// clínica (tenant + ConfiguracaoClinica, via utils/nome-sistema.js);
// ambiente só como override explícito. Sem endereço cadastrado, a
// frase/linha de endereço é omitida — nunca o endereço da clínica
// original presumido para toda clínica.

import {
  buscarAgendamentoCompleto,
  formatarDataAtendimento,
  formatarHoraAtendimento,
  normalizarTelefoneWhatsApp,
} from "../controllers/whatsapp-agenda.controller.js";

import {
  NOME_SISTEMA_GENERICO,
  nomeRealClinica,
  resolverIdentidadeClinica,
} from "../utils/nome-sistema.js";

// Nome genérico neutro só quando a clínica não tem nome próprio
// cadastrado (override explícito por ambiente continua valendo).
export const NOME_CLINICA_PADRAO =
  process.env.NOME_CLINICA || NOME_SISTEMA_GENERICO;

// Sem padrão presumido: só o override explícito por ambiente.
export const ENDERECO_CLINICA_PADRAO =
  process.env.ENDERECO_CLINICA || null;

// Identidade da clínica para as mensagens: tenant (painel do dono)
// + contexto cadastrado (ConfiguracaoClinica) vencem o ambiente; o
// genérico é o último recurso, sem clínica/nome nenhum.
export function obterIdentidadeClinicaWhatsApp(tenant, contextoClinica = null) {
  const identidade = resolverIdentidadeClinica({
    tenant,
    contextoClinica,
  });
  return {
    nome:
      nomeRealClinica(identidade.nome) ||
      nomeRealClinica(process.env.NOME_CLINICA) ||
      NOME_SISTEMA_GENERICO,
    endereco:
      identidade.enderecoCompleto ||
      ENDERECO_CLINICA_PADRAO ||
      null,
  };
}

// Nome de exibição da clínica do tenant da requisição (ou o padrão).
export function obterNomeClinicaTenant(tenant, contextoClinica = null) {
  return obterIdentidadeClinicaWhatsApp(tenant, contextoClinica).nome;
}

function criarErroServico(mensagem, statusCode = 400) {
  const error = new Error(mensagem);

  error.statusCode = statusCode;

  return error;
}

export const TIPOS_MENSAGEM_WHATSAPP = [
  "CONFIRMACAO",
  "LEMBRETE",
  "REAGENDAMENTO",
  "CANCELAMENTO",
  "GERAL",
];

export const STATUS_MENSAGEM_WHATSAPP = [
  "PENDENTE",
  "ENVIADO",
  "FALHOU",
  "CANCELADO",
];

// Variáveis aceitas nos modelos de mensagem: {{variavel}}.
export const VARIAVEIS_MODELO_WHATSAPP = [
  "nome",
  "primeiro_nome",
  "data",
  "hora",
  "procedimento",
  "profissional",
  "sala",
  "clinica",
  "endereco",
];

// Modelos padrão do sistema, semeados na primeira listagem quando a tabela
// está vazia. Mesmo conteúdo das mensagens padrão que já existiam no
// whatsapp-agenda.controller.js, mas com variáveis no lugar dos valores.
export const MODELOS_PADRAO_WHATSAPP = [
  {
    nome: "Confirmação de consulta",
    tipo: "CONFIRMACAO",
    sistema: true,
    conteudo: [
      "Olá, {{primeiro_nome}}! Tudo bem? 😊",
      "",
      "Aqui é da *{{clinica}}*.",
      "",
      "Seu horário está reservado para *{{data}}*, às *{{hora}}*, para *{{procedimento}}*.",
      "",
      "Você consegue confirmar sua presença? 💛",
      "",
      "👩‍⚕️ Profissional: {{profissional}}",
      "🚪 Local: {{sala}}",
      "📍 {{endereco}}",
    ].join("\n"),
  },
  {
    nome: "Lembrete de consulta",
    tipo: "LEMBRETE",
    sistema: true,
    conteudo: [
      "Olá, {{primeiro_nome}}! 😊",
      "",
      "Passando para lembrar que seu atendimento na *{{clinica}}* está marcado para *{{data}}*, às *{{hora}}*.",
      "",
      "Procedimento: *{{procedimento}}*.",
      "",
      "Estamos te aguardando! Caso precise reagendar, pedimos que nos avise com antecedência. ✨",
      "",
      "👩‍⚕️ Profissional: {{profissional}}",
      "🚪 Local: {{sala}}",
      "📍 {{endereco}}",
    ].join("\n"),
  },
  {
    nome: "Reagendamento",
    tipo: "REAGENDAMENTO",
    sistema: true,
    conteudo: [
      "Olá, {{primeiro_nome}}! Tudo bem? 😊",
      "",
      "Seu atendimento na *{{clinica}}* foi reagendado.",
      "",
      "📅 Nova data: *{{data}}*",
      "⏰ Novo horário: *{{hora}}*",
      "✨ Atendimento: *{{procedimento}}*",
      "",
      "Pode nos confirmar se o novo horário está bom para você? 💛",
    ].join("\n"),
  },
  {
    nome: "Cancelamento",
    tipo: "CANCELAMENTO",
    sistema: true,
    conteudo: [
      "Olá, {{primeiro_nome}}! Tudo bem?",
      "",
      "Estamos entrando em contato para informar que seu atendimento na *{{clinica}}*, marcado para *{{data}}*, às *{{hora}}*, foi cancelado.",
      "",
      "Caso queira, podemos ajudar a escolher um novo dia e horário.",
      "",
      "Ficamos à disposição. 💛",
    ].join("\n"),
  },
];

function obterPrimeiroNome(nome) {
  const normalizado = String(nome || "paciente").trim();

  return normalizado.split(/\s+/)[0] || "paciente";
}

// Monta as variáveis de um modelo a partir de um agendamento completo
// (mesmo formato de `buscarAgendamentoCompleto`). `opcoes` permite
// sobrescrever o nome/endereço da clínica (ex.: nome do tenant).
export function montarVariaveisMensagem(agendamento, opcoes = {}) {
  return {
    nome: agendamento.paciente?.nome || "paciente",
    primeiro_nome: obterPrimeiroNome(agendamento.paciente?.nome),
    data: formatarDataAtendimento(agendamento.inicio),
    hora: formatarHoraAtendimento(agendamento.inicio),
    procedimento:
      agendamento.procedimento || agendamento.titulo || "seu atendimento",
    profissional: agendamento.profissional?.nome || "a equipe",
    sala: agendamento.sala || "a clínica",
    clinica:
      nomeRealClinica(opcoes.nomeClinica) ||
      nomeRealClinica(process.env.NOME_CLINICA) ||
      NOME_SISTEMA_GENERICO,
    // Sem endereço cadastrado/ambiente: vazio, e a linha do modelo
    // que usa {{endereco}} é omitida na renderização.
    endereco:
      String(opcoes.enderecoClinica ?? "").trim() ||
      ENDERECO_CLINICA_PADRAO ||
      "",
  };
}

// Substitui {{variavel}} pelo valor; variável desconhecida vira string
// vazia. Sem endereço, a linha inteira que usa {{endereco}} some
// (nada de "📍" solto nem frase de endereço presumido).
export function renderizarModeloWhatsApp(conteudo, variaveis) {
  const valores = variaveis || {};
  let texto = String(conteudo || "");

  if (!String(valores.endereco ?? "").trim()) {
    texto = texto
      .split("\n")
      .filter((linha) => !/\{\{\s*endereco\s*\}\}/.test(linha))
      .join("\n")
      .replace(/\n{3,}/g, "\n\n")
      .trimEnd();
  }

  return texto.replace(
    /\{\{\s*([a-z_]+)\s*\}\}/g,
    (_trecho, variavel) => String(valores[variavel] ?? ""),
  );
}

// Garante os modelos padrão do sistema (idempotente: só semeia com a
// tabela vazia). Devolve a quantidade criada.
export async function garantirModelosPadrao(prisma) {
  const existentes = await prisma.modeloMensagemWhatsApp.count();

  if (existentes > 0) return 0;

  await prisma.modeloMensagemWhatsApp.createMany({
    // Modelo padrão do sistema é das duas áreas (null = Ambas),
    // mesmo semeado a partir de um ambiente só.
    data: MODELOS_PADRAO_WHATSAPP.map((modelo) => ({
      ...modelo,
      areaSistema: null,
    })),
  });

  return MODELOS_PADRAO_WHATSAPP.length;
}

// Prepara o envio de uma mensagem para um agendamento: resolve o telefone,
// o texto (modelo com variáveis, ou o modelo padrão do tipo) e o link
// wa.me. NÃO grava nada e NÃO marca nada como enviado — quem grava é o
// controller, com status PENDENTE.
export async function prepararEnvioMensagem({
  agendamentoId,
  tipo,
  modelo,
  nomeClinica,
  enderecoClinica,
}) {
  const agendamento = await buscarAgendamentoCompleto(agendamentoId);

  const telefone = normalizarTelefoneWhatsApp(
    agendamento.paciente.whatsapp || agendamento.paciente.telefone,
  );

  const variaveis = montarVariaveisMensagem(agendamento, {
    nomeClinica,
    enderecoClinica,
  });

  let mensagem;
  let conteudoModelo;

  if (modelo) {
    conteudoModelo = modelo.conteudo;
    mensagem = renderizarModeloWhatsApp(modelo.conteudo, variaveis);
  } else {
    const modeloPadrao = MODELOS_PADRAO_WHATSAPP.find(
      (item) => item.tipo === tipo,
    );

    if (!modeloPadrao) {
      throw criarErroServico(
        "Informe o modelo da mensagem para este tipo de envio.",
      );
    }

    conteudoModelo = modeloPadrao.conteudo;
    mensagem = renderizarModeloWhatsApp(modeloPadrao.conteudo, variaveis);
  }

  return {
    agendamento,
    telefone,
    mensagem,
    url: `https://wa.me/${telefone}?text=${encodeURIComponent(mensagem)}`,
    // Devolvidos para o envio pela Cloud API: os parâmetros do template
    // da Meta são os valores das variáveis {{...}} do conteúdo, na ordem.
    variaveis,
    conteudoModelo,
  };
}

// Status de uma confirmação na lista do módulo, combinando o status do
// agendamento, o registro de envio que já existia e o histórico do módulo.
// "falhou" = a última mensagem de confirmação/lembrete falhou e ainda
// não há envio registrado depois dela. Mensagem de outro tipo
// (reagendamento/cancelamento/geral) não muda a conta de confirmação.
const TIPOS_CONFIRMACAO = new Set(["CONFIRMACAO", "LEMBRETE"]);

export function obterStatusConfirmacao(agendamento, mensagensDoAgendamento) {
  const mensagens = (Array.isArray(mensagensDoAgendamento)
    ? mensagensDoAgendamento
    : []
  ).filter((mensagem) => !mensagem?.tipo || TIPOS_CONFIRMACAO.has(mensagem.tipo));

  const ultimaMensagem = mensagens[0] || null;

  if (agendamento.status === "CANCELADO") return "cancelado";

  // Atendido/faltou não é "sem mensagem": o atendimento já passou.
  if (["ATENDIDO", "FALTOU"].includes(agendamento.status)) return "encerrado";

  if (agendamento.status === "CONFIRMADO") return "confirmado";

  const envioRegistrado = Boolean(
    agendamento.confirmacaoEnviadaEm ||
    agendamento.lembreteEnviadoEm ||
    mensagens.some((mensagem) => mensagem.status === "ENVIADO"),
  );
  if (envioRegistrado) return "enviado";

  if (ultimaMensagem?.status === "FALHOU") return "falhou";

  return "pendente";
}

export { normalizarTelefoneWhatsApp };

// "Sem mensagem" (varredura 7): agendamento ainda ativo/futuro, sem
// confirmação, sem mensagem enviada e sem lembrete. Cancelado,
// atendido, faltou e confirmado NÃO entram no contador.
export function confirmacaoSemMensagem(agendamento, mensagensDoAgendamento) {
  return obterStatusConfirmacao(agendamento, mensagensDoAgendamento) === "pendente";
}

function chaveDataSaoPaulo(valor) {
  const data = new Date(valor);
  if (Number.isNaN(data.getTime())) return null;
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(data);
}

// Início do dia corrente em São Paulo (UTC-3, sem horário de verão
// desde 2019) como instante, para a janela padrão hoje/amanhã não
// depender do fuso do servidor.
export function inicioDiaSaoPaulo(agora = new Date()) {
  const chave = chaveDataSaoPaulo(agora);
  return new Date(`${chave}T00:00:00-03:00`);
}

function somarDiasChave(chave, dias) {
  if (!chave) return null;
  const data = new Date(`${chave}T12:00:00Z`);
  data.setUTCDate(data.getUTCDate() + dias);
  return data.toISOString().slice(0, 10);
}

// FONTE ÚNICA de contagem de confirmações (varredura 13): Central de
// Confirmações, WhatsApp e Agenda leem ESTE resumo, do mesmo
// endpoint e do mesmo período (hoje e amanhã). Antes cada tela
// contava por conta própria, com período e critério diferentes
// (Central 2 dias por status do agendamento; WhatsApp 7 dias por
// status combinado, "aguardando" = sem mensagem) e os números
// divergiam. Critérios rotulados:
// - hoje/amanhã: atendimentos do dia sem cancelados/faltas;
// - aguardando: status AGENDADO (ainda não confirmou, tenha ou não
//   recebido mensagem);
// - semMensagem: aguardando e sem confirmação/lembrete enviado;
// - enviadosAguardandoResposta: mensagem enviada, paciente ainda
//   não confirmou;
// - confirmados: status CONFIRMADO.
// aguardando = semMensagem + enviadosAguardandoResposta + falhou.
export function resumirConfirmacoes(confirmacoes = [], { inicio = null, fim = null, agora = null } = {}) {
  const contar = (status) =>
    confirmacoes.filter((item) => item.statusConfirmacao === status).length;
  // "Hoje" é o dia corrente em São Paulo, nunca derivado do início
  // da janela: meia-noite UTC é 21h do dia anterior em SP e jogava
  // os atendimentos de hoje para "amanhã" (provado em Postgres real).
  const chaveHoje = chaveDataSaoPaulo(agora ? new Date(agora) : new Date());
  const chaveAmanha = somarDiasChave(chaveHoje, 1);
  const ativos = confirmacoes.filter(
    (item) => !["CANCELADO", "FALTOU"].includes(item.status),
  );
  const noDia = (chave) =>
    ativos.filter((item) => chaveDataSaoPaulo(item.inicio) === chave).length;
  const aguardando = confirmacoes.filter(
    (item) => item.status === "AGENDADO",
  ).length;
  return {
    total: confirmacoes.length,
    totalAtivos: ativos.length,
    hoje: noDia(chaveHoje),
    amanha: noDia(chaveAmanha),
    aguardando,
    semMensagem: contar("pendente"),
    pendente: contar("pendente"),
    enviado: contar("enviado"),
    enviadosAguardandoResposta: contar("enviado"),
    confirmado: contar("confirmado"),
    confirmados: contar("confirmado"),
    falhou: contar("falhou"),
    cancelado: contar("cancelado"),
    encerrado: contar("encerrado"),
    periodo: {
      inicio: inicio ? new Date(inicio).toISOString() : null,
      fim: fim ? new Date(fim).toISOString() : null,
      rotulo: "Hoje e amanhã",
    },
    definicoes: {
      hojeAmanha: "Atendimentos de hoje/amanhã sem cancelados/faltas.",
      aguardando:
        "Aguardando confirmação = agendamento ainda AGENDADO (tenha ou não recebido mensagem).",
      semMensagem:
        "Sem mensagem = aguardando e sem confirmação/lembrete enviado (cancelado/atendido/faltou/confirmado fora).",
      enviadosAguardandoResposta:
        "Mensagem enviada e paciente ainda não confirmou.",
      confirmados: "Confirmados = agendamento com status CONFIRMADO.",
    },
    definicaoSemMensagem:
      "Sem mensagem = agendamento ativo sem confirmação e sem mensagem/lembrete enviado (cancelado/atendido/faltou/confirmado fora).",
  };
}
