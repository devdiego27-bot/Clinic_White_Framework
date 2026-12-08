import {
  NOME_SISTEMA_GENERICO,
  normalizarNomeSistemaExibicao,
} from "../../utils/nome-sistema.js";

function normalizarTexto(valor) {
  return String(valor || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

const TERMOS_ERP = [
  // Produto
  "marcella",
  "marcellaerp",
  "erp",
  "sistema",
  "tela",
  "menu",
  "botao",
  "campo",
  "aba",
  "modulo",
  "dashboard",

  // Pacientes
  "paciente",
  "pacientes",
  "cadastro",
  "cadastrar",
  "prontuario",
  "historico",
  "anamnese",

  // Agenda
  "agenda",
  "agendamento",
  "agendar",
  "consulta",
  "horario",
  "retorno",
  "encaixe",
  "profissional",

  // Odontologia
  "odontologia",
  "odontologico",
  "odontograma",
  "dente",
  "tratamento",
  "plano de tratamento",

  // Harmonizacao
  "harmonizacao",
  "procedimento",
  "procedimentos",
  "estetica",

  // Financeiro
  "financeiro",
  "receber",
  "pagar",
  "conta a pagar",
  "contas a pagar",
  "conta a receber",
  "contas a receber",
  "despesa",
  "despesas",
  "receita",
  "receitas",
  "pagamento",
  "pagamentos",
  "parcela",
  "parcelas",
  "caixa",
  "repasse",
  "repasses",
  "comissao",

  // Estoque
  "estoque",
  "produto",
  "produtos",
  "insumo",
  "insumos",
  "quantidade",
  "validade",

  // Orcamentos
  "orcamento",
  "orcamentos",
  "valor",
  "pdf",

  // Relatorios
  "relatorio",
  "relatorios",
  "producao",
  "indicador",
  "indicadores",
  "analytics",

  // Usuarios / seguranca
  "usuario",
  "usuarios",
  "perfil",
  "permissao",
  "permissoes",
  "senha",
  "acesso",
  "login",
  "area",
  "odontologia",
  "harmonizacao",

  // Operacoes comuns
  "editar",
  "alterar",
  "excluir",
  "salvar",
  "buscar",
  "localizar",
  "filtrar",
  "exportar",
  "imprimir",
  "gerar",
];

const SAUDACOES = [
  "oi",
  "ola",
  "bom dia",
  "boa tarde",
  "boa noite",
  "obrigado",
  "obrigada",
  "valeu",
];

const CONTINUACOES = [
  /^como faco isso\??$/,
  /^e depois\??$/,
  /^onde fica\??$/,
  /^e agora\??$/,
  /^qual o proximo passo\??$/,
  /^pode explicar melhor\??$/,
  /^nao entendi$/,
  /^me explica melhor$/,
  /^como assim\??$/,
  /^isso$/,
  /^sim$/,
  /^nao$/,
];

function contemTermoERP(texto) {
  return TERMOS_ERP.some(
    (termo) =>
      texto.includes(termo),
  );
}

function ehSaudacao(texto) {
  return SAUDACOES.some(
    (item) =>
      texto === item ||
      texto.startsWith(`${item} `),
  );
}

function ehContinuacaoCurta(texto) {
  if (texto.length > 90) {
    return false;
  }

  return CONTINUACOES.some(
    (padrao) =>
      padrao.test(texto),
  );
}

function historicoEraDoERP(historico = []) {
  if (!Array.isArray(historico)) {
    return false;
  }

  const recentes =
    historico.slice(-4);

  return recentes.some((item) => {
    const texto =
      normalizarTexto(
        item?.content,
      );

    return contemTermoERP(texto);
  });
}

export function avaliarEscopoMensagem({
  mensagem,
  historico = [],
} = {}) {
  const texto =
    normalizarTexto(mensagem);

  if (!texto) {
    return {
      foraDoEscopo: false,
      motivo: null,
    };
  }

  /*
   * 1. Perguntas com sinal claro do MarcellaERP.
   */
  if (contemTermoERP(texto)) {
    return {
      foraDoEscopo: false,
      motivo: null,
    };
  }

  /*
   * 2. Saudacoes sao tratadas localmente,
   * sem ocupar o Ollama.
   */
  if (ehSaudacao(texto)) {
    return {
      foraDoEscopo: true,
      motivo: "saudacao",
      saudacao: true,
    };
  }

  /*
   * 3. Frases curtas de continuacao podem seguir
   * apenas quando o historico recente era do ERP.
   */
  if (
    ehContinuacaoCurta(texto) &&
    historicoEraDoERP(historico)
  ) {
    return {
      foraDoEscopo: false,
      motivo: null,
    };
  }

  /*
   * 4. Qualquer outro assunto e bloqueado
   * por padrao.
   *
   * A Ma e assistente exclusiva do Marcella ERP.
   */
  return {
    foraDoEscopo: true,
    motivo: "fora_do_dominio",
  };
}

export function respostaForaDoEscopo({
  saudacao = false,
  nomeClinica = "",
} = {}) {
  const nome = normalizarNomeSistemaExibicao(nomeClinica);
  const comNome = nome !== NOME_SISTEMA_GENERICO;
  const referencia = comNome ? `da ${nome}` : "do sistema";
  const referenciaRelacionado = comNome ? `à ${nome}` : "ao sistema";

  if (saudacao) {
    return (
      `Oi! Sou a Ma, assistente ${referencia}. ✨ ` +
      "Posso te ajudar com pacientes, agenda, procedimentos, " +
      "financeiro, estoque, relatórios e outras funções do sistema. " +
      "O que você precisa fazer?"
    );
  }

  return (
    `Posso te ajudar com tudo relacionado ${referenciaRelacionado}, ` +
    `mas esse assunto foge do meu papel como assistente ${referencia}. ` +
    "Se quiser, me diga o que você precisa fazer no sistema e eu te mostro o caminho. ✨"
  );
}
