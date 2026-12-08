// Título da aba do navegador: genérico até o contexto do tenant
// carregar ("Gestão da clínica", definido no index.html) e, depois,
// "<nome da clínica> — Gestão da clínica".

export function aplicarTituloPagina(
  nomeClinica?: string | null,
): void {
  const nome = (nomeClinica || "").trim();

  document.title = nome
    ? `${nome} — Gestão da clínica`
    : "Gestão da clínica";
}
