// Selo de área (varredura 5): quando a API devolve areaSistema,
// a opção mostra Ambas/Odontologia/Harmonização. Campo ausente
// (undefined) não ganha selo; null explícito significa Ambas.
export function rotuloAreaSistema(
  areaSistema: string | null | undefined,
): string | null {
  if (areaSistema === "ODONTOLOGIA") return "Odontologia";
  if (areaSistema === "HARMONIZACAO") return "Harmonização";
  if (areaSistema === "AMBAS" || areaSistema === null) return "Ambas";
  return null;
}
