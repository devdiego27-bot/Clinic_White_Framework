// Tamanho de fonte do editor de modelos de documento.
// Fonte única: o editor grava `font-size: Npt` inline no HTML do
// modelo; prévia e PDF renderizam esse mesmo HTML, então o tamanho
// persiste e sai igual nos dois, nas duas áreas e em todo tipo.
export const TAMANHOS_FONTE_DOCUMENTO = [
  8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 32, 36,
] as const;

export function tamanhoFonteDocumentoValido(
  tamanho: number,
): boolean {
  return (TAMANHOS_FONTE_DOCUMENTO as readonly number[]).includes(
    tamanho,
  );
}

// O execCommand("fontSize", "7") marca a seleção com <font size="7">;
// aqui o marcador vira span com o tamanho real em pt, que é o que
// fica salvo no modelo. Tamanho fora da lista não altera o HTML.
export function substituirMarcadorTamanhoFonte(
  html: string,
  tamanhoPt: number,
): string {
  if (!tamanhoFonteDocumentoValido(tamanhoPt)) {
    return html;
  }

  return String(html ?? "").replace(
    /<font[^>]*\bsize="?7"?[^>]*>([\s\S]*?)<\/font>/gi,
    `<span data-tamanho-fonte-aplicado="1" style="font-size: ${tamanhoPt}pt">$1</span>`,
  );
}

// Texto do HTML com as quebras de linha/parágrafo preservadas como
// "\n" (varredura 18): aplicar formatação/tamanho juntava frases
// ao remover a quebra ("PDF.TESTE"). A guarda compara antes/depois
// e só aceita a formatação se nenhuma quebra sumiu.
export function textoComQuebrasDoHtml(html: string): string {
  return String(html ?? "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|h1|h2|h3|h4|li|tr|blockquote)>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/[ \t]+/g, " ")
    .replace(/ ?\n ?/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function quebrasPreservadas(
  htmlAntes: string,
  htmlDepois: string,
): boolean {
  return (
    textoComQuebrasDoHtml(htmlAntes) ===
    textoComQuebrasDoHtml(htmlDepois)
  );
}
