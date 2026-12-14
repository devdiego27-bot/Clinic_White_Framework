// Erro seguro para a interface (varredura 6): mesmo que alguma
// rota devolva mensagem técnica (Prisma, SQL, stack, runtime), a
// tela mostra só a mensagem genérica. O backend já sanitiza na
// saída (backend/src/utils/erro-seguro.js); isto é a segunda
// barreira, no interceptor da API. Mensagem de negócio (validação,
// conflito, "não encontrado") passa intacta.

export const MENSAGEM_ERRO_GENERICA =
  "Não foi possível concluir a operação. Tente novamente em instantes; se continuar, avise o suporte.";

const PADROES_TECNICOS = [
  /\bprisma\b/i,
  /\bP\d{4}\b/,
  /invalid\s+`[^`]+`\s+invocation/i,
  /\b(?:TypeError|ReferenceError|RangeError|SyntaxError|URIError)\b/,
  /cannot read propert/i,
  /cannot destructure/i,
  /is not a function/i,
  /is not defined/i,
  /\bat\s+[\w$.<>]+\s+\([^)]*:\d+:\d+\)/,
  /node_modules/i,
  /(?:^|\s)\/(?:home|usr|var|opt|app)\//,
  /\b(?:ECONNREFUSED|ECONNRESET|ENOTFOUND|ETIMEDOUT|EPIPE|EACCES)\b/,
  /\brelation\s+"[^"]+"\s+does not exist/i,
  /\bcolumn\s+"[^"]+"\s+(?:does not exist|of relation)/i,
  /violates\s+(?:foreign key|unique|not-null|check)\s+constraint/i,
  /duplicate key value/i,
  /\bSQLSTATE\b/i,
  /syntax error at or near/i,
  /argument\s+\w+:\s+(?:got|expected|invalid)/i,
  /unknown argument/i,
  /unknown field/i,
  /\bDATABASE_URL\b/,
  /postgres(?:ql)?:\/\//i,
];

export function ehMensagemTecnica(mensagem: unknown): boolean {
  const texto = String(mensagem ?? "");
  if (!texto.trim()) return false;
  if (texto.length > 400 || texto.includes("\n")) return true;
  return PADROES_TECNICOS.some((padrao) => padrao.test(texto));
}

export function mensagemErroSegura(
  mensagem: unknown,
  fallback: string = MENSAGEM_ERRO_GENERICA,
): string {
  const texto = String(mensagem ?? "").trim();
  if (!texto || ehMensagemTecnica(texto)) return fallback;
  return texto;
}

const CHAVES_MENSAGEM = ["erro", "mensagem", "message", "detalhe", "detail"];

// Sanitiza o corpo de erro da API no lugar (objeto do axios).
export function sanitizarCorpoErroApi(corpo: unknown): void {
  if (!corpo || typeof corpo !== "object" || Array.isArray(corpo)) return;
  const registro = corpo as Record<string, unknown>;
  delete registro.stack;
  delete registro.pilha;
  for (const chave of CHAVES_MENSAGEM) {
    if (
      typeof registro[chave] === "string" &&
      ehMensagemTecnica(registro[chave])
    ) {
      registro[chave] = MENSAGEM_ERRO_GENERICA;
    }
  }
  if (
    typeof registro.detalhes === "string" &&
    ehMensagemTecnica(registro.detalhes)
  ) {
    delete registro.detalhes;
  }
}
