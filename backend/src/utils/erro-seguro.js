// Erro seguro para a interface (varredura 6): mensagem técnica
// (Prisma, SQL, stack, caminho de arquivo, erro de runtime) nunca
// chega à clínica. Controllers antigos capturam o erro e devolvem
// `error.message` direto em dezenas de rotas; este sanitizador roda
// na saída de TODA resposta JSON de erro e troca a mensagem técnica
// por uma genérica, sem tocar nas mensagens de negócio (validação,
// conflito, "não encontrado"), que continuam chegando como estão.
// O detalhe técnico continua no log do servidor (registrarErroSeguro).

export const MENSAGEM_ERRO_GENERICA =
  "Não foi possível concluir a operação. Tente novamente em instantes; se continuar, avise o suporte.";

const PADROES_TECNICOS = [
  /\bprisma\b/i,
  /\bP\d{4}\b/, // códigos de erro do Prisma (P2002, P2025...)
  /invalid\s+`[^`]+`\s+invocation/i,
  /\b(?:TypeError|ReferenceError|RangeError|SyntaxError|URIError)\b/,
  /cannot read propert/i,
  /cannot destructure/i,
  /is not a function/i,
  /is not defined/i,
  /\bat\s+[\w$.<>]+\s+\([^)]*:\d+:\d+\)/, // frame de stack
  /node_modules/i,
  /(?:^|\s)\/(?:home|usr|var|opt|app)\//, // caminho absoluto do servidor
  /\b(?:ECONNREFUSED|ECONNRESET|ENOTFOUND|ETIMEDOUT|EPIPE|EACCES)\b/,
  /\brelation\s+"[^"]+"\s+does not exist/i,
  /\bcolumn\s+"[^"]+"\s+(?:does not exist|of relation)/i,
  /violates\s+(?:foreign key|unique|not-null|check)\s+constraint/i,
  /duplicate key value/i,
  /\bSQLSTATE\b/i,
  /syntax error at or near/i,
  /argument\s+\w+:\s+(?:got|expected|invalid)/i, // validação do Prisma Client
  /unknown argument/i,
  /unknown field/i,
  /\bDATABASE_URL\b/,
  /postgres(?:ql)?:\/\//i,
];

export function ehMensagemTecnica(mensagem) {
  const texto = String(mensagem ?? "");
  if (!texto.trim()) return false;
  // Mensagem de negócio é uma frase curta; texto longo/multilinha é
  // despejo técnico (stack, query, objeto serializado).
  if (texto.length > 400 || texto.includes("\n")) return true;
  return PADROES_TECNICOS.some((padrao) => padrao.test(texto));
}

export function mensagemErroSegura(mensagem, fallback = MENSAGEM_ERRO_GENERICA) {
  const texto = String(mensagem ?? "").trim();
  if (!texto || ehMensagemTecnica(texto)) return fallback;
  return texto;
}

const CHAVES_MENSAGEM = ["erro", "mensagem", "message", "detalhe", "detail"];

// Sanitiza o corpo de uma resposta de erro sem alterar o restante
// (codigo, detalhes estruturados de conflito de agenda etc.).
export function sanitizarCorpoErro(corpo, status) {
  if (!corpo || typeof corpo !== "object" || Array.isArray(corpo)) {
    return corpo;
  }
  if (!Number.isInteger(status) || status < 400) return corpo;

  const seguro = { ...corpo };
  // Stack nunca sai, em nenhum status.
  delete seguro.stack;
  delete seguro.pilha;

  for (const chave of CHAVES_MENSAGEM) {
    if (typeof seguro[chave] === "string" && ehMensagemTecnica(seguro[chave])) {
      seguro[chave] = MENSAGEM_ERRO_GENERICA;
    }
  }

  // `detalhes` em texto livre técnico também vaza; o estruturado
  // (objeto, ex.: sugestões de horário do conflito de agenda) fica.
  if (typeof seguro.detalhes === "string" && ehMensagemTecnica(seguro.detalhes)) {
    delete seguro.detalhes;
  }

  return seguro;
}

// Middleware: envolve response.json para sanitizar qualquer erro,
// venha ele do handler global ou de um controller que devolveu
// error.message direto. Resposta de sucesso não é tocada.
export function sanitizarRespostasErro(request, response, next) {
  const jsonOriginal = response.json.bind(response);
  response.json = (corpo) =>
    jsonOriginal(sanitizarCorpoErro(corpo, response.statusCode));
  next();
}
