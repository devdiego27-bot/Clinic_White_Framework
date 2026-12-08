const CHAVES_SENSIVEIS = /password|senha|authorization|token|jwt|service.?role|database_url/i;

export function mascararSegredos(valor, chave = "") {
  if (CHAVES_SENSIVEIS.test(chave)) return "[REDACTED]";
  if (typeof valor === "string") return valor.replace(/postgres(?:ql)?:\/\/[^\s@]+@/gi, "postgresql://[REDACTED]@").replace(/Bearer\s+[A-Za-z0-9._~-]+/gi, "Bearer [REDACTED]");
  if (Array.isArray(valor)) return valor.map((item) => mascararSegredos(item));
  if (valor && typeof valor === "object") return Object.fromEntries(Object.entries(valor).map(([nome, item]) => [nome, mascararSegredos(item, nome)]));
  return valor;
}

export function registrarErroSeguro(contexto, error) {
  const detalhes = error instanceof Error
    ? { nome: error.name, mensagem: mascararSegredos(error.message), stack: mascararSegredos(error.stack || "") }
    : mascararSegredos(error);
  console.error(contexto, detalhes);
}
