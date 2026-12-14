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

// Contraste WCAG da cor principal com texto claro/escuro: o texto
// sobre a cor (aba ativa, botão principal) usa o que contrasta mais
// — Azul claro/Verde/Laranja com texto branco ficavam ilegíveis
// (varredura 8); Dourado continua com texto escuro, Azul com branco.
function luminanciaRelativa(cor: string) {
  const canais = rgb(cor).map((canal) => {
    const s = canal / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * canais[0] + 0.7152 * canais[1] + 0.0722 * canais[2];
}

export function corTextoSobrePrincipal(cor: string): string {
  const luminancia = luminanciaRelativa(cor);
  const contrasteBranco = 1.05 / (luminancia + 0.05);
  const contrasteEscuro = (luminancia + 0.05) / (luminanciaRelativa("#211F1B") + 0.05);
  return contrasteEscuro >= contrasteBranco ? "#211F1B" : "#FFFFFF";
}

export function aplicarTema(corInformada?: string | null) {
  const cor = corInformada && corPrincipalValida(corInformada)
    ? corInformada.toUpperCase()
    : COR_PRINCIPAL_PADRAO;
  const [r, g, b] = rgb(cor);
  const raiz = document.documentElement;
  raiz.style.setProperty("--primary", cor);
  raiz.style.setProperty("--primary-rgb", `${r}, ${g}, ${b}`);
  raiz.style.setProperty("--primary-hover", misturar(cor, 0, 0.14));
  raiz.style.setProperty("--primary-active", misturar(cor, 0, 0.24));
  raiz.style.setProperty("--primary-light", misturar(cor, 255, 0.84));
  raiz.style.setProperty("--primary-muted", `rgba(${r}, ${g}, ${b}, 0.14)`);
  raiz.style.setProperty("--primary-foreground", corTextoSobrePrincipal(cor));
  raiz.style.setProperty("--focus-ring", `rgba(${r}, ${g}, ${b}, 0.34)`);
  const metaTema = document.querySelector?.('meta[name="theme-color"]');
  if (metaTema) metaTema.setAttribute("content", cor);
}

export function obterCorPrincipalTema() {
  return getComputedStyle(document.documentElement).getPropertyValue("--primary").trim() || COR_PRINCIPAL_PADRAO;
}

// Prioridade do tema (varredura 5): a cor salva pelo usuário em
// Aparência vence o tema da clínica. Antes o tema do tenant (dourado
// padrão) sobrescrevia a cor salva logo depois do salvamento e a
// cada recarregamento: "Azul" ficava salvo, mas a tela seguia
// dourada nas duas áreas. Sem preferência explícita do usuário, vale
// a identidade da clínica (tema do tenant, inclusive antes do login).
// Preferência explícita = cor diferente do padrão dourado (só chega
// aí salvando em Aparência) ou marca local de salvamento — esta
// cobre salvar justamente o dourado numa clínica de outra cor.
// Limite conhecido: a marca é local ao navegador; noutro aparelho,
// salvar o dourado padrão volta a ceder ao tema da clínica até o
// backend expor um sinal de "preferência definida".
const PREFIXO_TEMA_EXPLICITO = "tema-usuario-explicito";

export function marcarTemaUsuarioExplicito(
  usuarioId: string | null | undefined,
  cor: string,
) {
  if (!usuarioId || !corPrincipalValida(cor)) return;
  try {
    window.localStorage.setItem(
      `${PREFIXO_TEMA_EXPLICITO}:${usuarioId}`,
      cor.toUpperCase(),
    );
  } catch {
    // Sem armazenamento, a cor fora do padrão continua vencendo.
  }
}

export function temaUsuarioExplicito(
  usuarioId: string | null | undefined,
  corUsuario: string | null | undefined,
) {
  if (!corUsuario || !corPrincipalValida(corUsuario)) return false;
  if (corUsuario.toUpperCase() !== COR_PRINCIPAL_PADRAO) return true;
  if (!usuarioId) return false;
  try {
    return (
      window.localStorage.getItem(
        `${PREFIXO_TEMA_EXPLICITO}:${usuarioId}`,
      ) === corUsuario.toUpperCase()
    );
  } catch {
    return false;
  }
}

export function resolverCorTema({
  corUsuario,
  corClinica,
  usuarioId,
}: {
  corUsuario?: string | null;
  corClinica?: string | null;
  usuarioId?: string | null;
}): string {
  if (temaUsuarioExplicito(usuarioId, corUsuario)) {
    return (corUsuario as string).toUpperCase();
  }
  if (corClinica && corPrincipalValida(corClinica)) {
    return corClinica.toUpperCase();
  }
  if (corUsuario && corPrincipalValida(corUsuario)) {
    return corUsuario.toUpperCase();
  }
  return COR_PRINCIPAL_PADRAO;
}
