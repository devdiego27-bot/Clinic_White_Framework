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
