// Iniciais do avatar único (varredura 18): pessoa = primeira +
// última palavra; marca = duas primeiras palavras sem conectores.
export function iniciaisAvatar(
  nome: string | null | undefined,
  tipo: "pessoa" | "marca" = "pessoa",
  fallback = "",
): string {
  const palavras = String(nome || fallback)
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .filter(
      (palavra) =>
        tipo !== "marca" ||
        !/^(da|de|do|das|dos|e)$/i.test(palavra),
    );

  if (palavras.length === 0) {
    return "?";
  }

  if (palavras.length === 1) {
    return palavras[0].slice(0, 2).toUpperCase();
  }

  const segunda =
    tipo === "marca"
      ? palavras[1]
      : palavras[palavras.length - 1];

  return `${palavras[0].charAt(0)}${segunda.charAt(0)}`.toUpperCase();
}

