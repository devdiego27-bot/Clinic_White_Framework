export const COR_PRINCIPAL_PADRAO = "#C6A96B";

export function corPrincipalValida(cor: string) {
  return /^#[0-9A-F]{6}$/i.test(cor);
}

function rgb(cor: string) {
  return [1, 3, 5].map((inicio) => parseInt(cor.slice(inicio, inicio + 2), 16));
}

function misturar(cor: string, destino: number, proporcao: number) {
  const canais = rgb(cor).map((canal) => Math.round(canal + (destino - canal) * proporcao));
  return `#${canais.map((canal) => canal.toString(16).padStart(2, "0")).join("")}`.toUpperCase();
}

export function aplicarTema(corInformada?: string | null) {
  const cor = corInformada && corPrincipalValida(corInformada)
    ? corInformada.toUpperCase()
    : COR_PRINCIPAL_PADRAO;
  const [r, g, b] = rgb(cor);
  const luminancia = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  const raiz = document.documentElement;
  raiz.style.setProperty("--primary", cor);
  raiz.style.setProperty("--primary-rgb", `${r}, ${g}, ${b}`);
  raiz.style.setProperty("--primary-hover", misturar(cor, 0, 0.14));
  raiz.style.setProperty("--primary-active", misturar(cor, 0, 0.24));
  raiz.style.setProperty("--primary-light", misturar(cor, 255, 0.84));
  raiz.style.setProperty("--primary-muted", `rgba(${r}, ${g}, ${b}, 0.14)`);
  raiz.style.setProperty("--primary-foreground", luminancia > 0.62 ? "#211F1B" : "#FFFFFF");
  raiz.style.setProperty("--focus-ring", `rgba(${r}, ${g}, ${b}, 0.34)`);
}

export function obterCorPrincipalTema() {
  return getComputedStyle(document.documentElement).getPropertyValue("--primary").trim() || COR_PRINCIPAL_PADRAO;
}
