// Selo de área (varreduras 5/6): toda opção de dropdown de cadastro
// compartilhável mostra a área. null/ausente = Ambas/legado (nunca
// sem selo: era o fornecedor/marca/origem antiga da outra área
// aparecendo "neutro" no ambiente ativo).
export function rotuloAreaSistema(
  areaSistema: string | null | undefined,
): string | null {
  if (areaSistema === "ODONTOLOGIA") return "Odontologia";
  if (areaSistema === "HARMONIZACAO") return "Harmonização";
  // AMBAS, null (compartilhado/legado) e ausente ganham selo Ambas:
  // sem prova de área única, o rótulo honesto é o compartilhado.
  return "Ambas";
}

// "Nome · Odontologia" / "Nome · Ambas" para <option> de dropdown.
export function rotuloOpcaoArea(
  nome: string,
  areaSistema: string | null | undefined,
): string {
  return `${nome} · ${rotuloAreaSistema(areaSistema)}`;
}

export function ehOdontologia(areaAtiva: string | null | undefined): boolean {
  return areaAtiva === "ODONTOLOGIA";
}

// Exemplos/placeholders por área ativa (varredura 6): toxina/ácido/
// Allergan só na Harmonização; resina/anestésico só na Odontologia.
// Sem área conhecida, exemplo neutro (nunca o da outra área).
export const exemplosPorArea = {
  produto: (areaAtiva: string | null | undefined) =>
    ehOdontologia(areaAtiva)
      ? "Ex.: Resina composta A2"
      : areaAtiva === "HARMONIZACAO"
        ? "Ex.: Ácido hialurônico 1 ml"
        : "Ex.: Material de consumo",
  categoriaProduto: (areaAtiva: string | null | undefined) =>
    ehOdontologia(areaAtiva)
      ? "Ex.: Anestésicos odontológicos"
      : areaAtiva === "HARMONIZACAO"
        ? "Ex.: Toxinas botulínicas"
        : "Ex.: Materiais de consumo",
  codigoCategoriaProduto: (areaAtiva: string | null | undefined) =>
    ehOdontologia(areaAtiva)
      ? "Ex.: ANE"
      : areaAtiva === "HARMONIZACAO"
        ? "Ex.: TOX"
        : "Ex.: MAT",
  marca: (areaAtiva: string | null | undefined) =>
    ehOdontologia(areaAtiva)
      ? "Ex.: 3M Oral Care"
      : areaAtiva === "HARMONIZACAO"
        ? "Ex.: Allergan"
        : "Ex.: Marca do produto",
  codigoMarca: (areaAtiva: string | null | undefined) =>
    ehOdontologia(areaAtiva)
      ? "Ex.: 3M"
      : areaAtiva === "HARMONIZACAO"
        ? "Ex.: ALL"
        : "Ex.: MAR",
  buscaProduto: (areaAtiva: string | null | undefined) =>
    ehOdontologia(areaAtiva)
      ? "Ex.: resina"
      : areaAtiva === "HARMONIZACAO"
        ? "Ex.: toxina"
        : "Ex.: material",
  procedimento: (areaAtiva: string | null | undefined) =>
    ehOdontologia(areaAtiva)
      ? "Ex.: Restauração em resina"
      : areaAtiva === "HARMONIZACAO"
        ? "Ex.: Preenchimento labial"
        : "Ex.: Procedimento clínico",
  modeloDocumento: (areaAtiva: string | null | undefined) =>
    ehOdontologia(areaAtiva)
      ? "Ex.: Termo de consentimento para implante"
      : areaAtiva === "HARMONIZACAO"
        ? "Ex.: Termo de consentimento para preenchimento"
        : "Ex.: Termo de consentimento",
  grupoCategoriaProduto: (areaAtiva: string | null | undefined) =>
    ehOdontologia(areaAtiva) ? "Odontologia" : "Harmonização facial",
} as const;
