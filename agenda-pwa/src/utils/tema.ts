const COR_PADRAO = "#C6A96B";
const TEXTO_CLARO = "#FFFFFF";
const TEXTO_ESCURO = "#211F1B";

function normalizarCor(cor: string | null | undefined): string {
  const valor = String(cor || "").trim();
  return /^#[0-9a-f]{6}$/i.test(valor) ? valor.toUpperCase() : COR_PADRAO;
}

function canais(cor: string): [number, number, number] {
  return [
    parseInt(cor.slice(1, 3), 16),
    parseInt(cor.slice(3, 5), 16),
    parseInt(cor.slice(5, 7), 16),
  ];
}

function misturar(cor: string, outra: string, pesoOutra: number): string {
  const a = canais(cor);
  const b = canais(outra);
  const misturado = a.map((canal, indice) =>
    Math.round(canal * (1 - pesoOutra) + b[indice] * pesoOutra),
  );
  return `#${misturado
    .map((canal) => canal.toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase()}`;
}

function luminancia(cor: string): number {
  const [r, g, b] = canais(cor).map((canal) => {
    const valor = canal / 255;
    return valor <= 0.03928
      ? valor / 12.92
      : Math.pow((valor + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contraste(a: string, b: string): number {
  const maior = Math.max(luminancia(a), luminancia(b));
  const menor = Math.min(luminancia(a), luminancia(b));
  return (maior + 0.05) / (menor + 0.05);
}

export function corTextoSobrePrincipal(cor: string): string {
  const principal = normalizarCor(cor);
  return contraste(principal, TEXTO_ESCURO) >=
    contraste(principal, TEXTO_CLARO)
    ? TEXTO_ESCURO
    : TEXTO_CLARO;
}

/**
 * Aplica a cor principal salva do usuário na agenda PWA:
 * logo, avatar, navegação, foco, loading e o botão de entrar
 * seguem o tema, com texto legível sobre a cor. As derivações são
 * as mesmas do sistema principal (frontend/src/utils/tema.ts):
 * hover 0.14 e active 0.24 para o preto, light 0.84 para o branco
 * e muted translúcido rgba(..., 0.14) — nunca sólido.
 * Manifest/ícones instalados são estáticos e não mudam por aqui
 * (parcial conhecido). Sem usuário guardado (primeiro acesso ou
 * após sair), volta ao dourado padrão Dm.
 */
export function aplicarTemaPwa(corPrincipal: string | null | undefined): void {
  if (typeof document === "undefined") return;
  const principal = normalizarCor(corPrincipal);
  const [r, g, b] = canais(principal);
  const raiz = document.documentElement;
  raiz.style.setProperty("--primary", principal);
  raiz.style.setProperty("--primary-hover", misturar(principal, "#000000", 0.14));
  raiz.style.setProperty("--primary-active", misturar(principal, "#000000", 0.24));
  raiz.style.setProperty("--primary-light", misturar(principal, "#FFFFFF", 0.84));
  raiz.style.setProperty("--primary-muted", `rgba(${r}, ${g}, ${b}, 0.14)`);
  raiz.style.setProperty("--primary-foreground", corTextoSobrePrincipal(principal));
  raiz.style.setProperty("--primary-rgb", `${r}, ${g}, ${b}`);
  raiz.style.setProperty("--focus-ring", `rgba(${r}, ${g}, ${b}, 0.34)`);
  const meta = document.querySelector?.('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", principal);
}
