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
  // Varredura 10: textos fixos da outra área em telas compartilhadas
  // (agendamento Odontologia "Avaliação facial", orçamento
  // Harmonização "Plano de tratamento", item Odontologia falando de
  // regiões/produto). Toda tela compartilhada usa estes exemplos.
  tituloAgendamento: (areaAtiva: string | null | undefined) =>
    ehOdontologia(areaAtiva)
      ? "Ex.: Avaliação odontológica"
      : areaAtiva === "HARMONIZACAO"
        ? "Ex.: Avaliação facial"
        : "Ex.: Avaliação",
  tituloOrcamento: (areaAtiva: string | null | undefined) =>
    ehOdontologia(areaAtiva)
      ? "Ex.: Plano de tratamento odontológico"
      : areaAtiva === "HARMONIZACAO"
        ? "Ex.: Planejamento de harmonização facial"
        : "Ex.: Orçamento de tratamento",
  descricaoItemOrcamento: (areaAtiva: string | null | undefined) =>
    ehOdontologia(areaAtiva)
      ? "Dente, face, material ou informações adicionais."
      : areaAtiva === "HARMONIZACAO"
        ? "Regiões, quantidade de produto ou informações adicionais."
        : "Detalhes do item ou informações adicionais.",
  nomeLivreItemOrcamento: (areaAtiva: string | null | undefined) =>
    ehOdontologia(areaAtiva)
      ? "Ex.: Clareamento dental (pacote)"
      : areaAtiva === "HARMONIZACAO"
        ? "Ex.: Pacote de harmonização facial"
        : "Ex.: Pacote promocional de avaliação",
  produtosUtilizadosEvolucao: (areaAtiva: string | null | undefined) =>
    ehOdontologia(areaAtiva)
      ? "Material, marca, lote, quantidade e dente/região."
      : areaAtiva === "HARMONIZACAO"
        ? "Produto, marca, lote, quantidade e região."
        : "Produto/material, marca, lote e quantidade.",
  equipamentoNome: (areaAtiva: string | null | undefined) =>
    ehOdontologia(areaAtiva)
      ? "Ex.: Autoclave 21 litros"
      : areaAtiva === "HARMONIZACAO"
        ? "Ex.: Aparelho de radiofrequência"
        : "Ex.: Equipamento da clínica",
  equipamentoMarca: (areaAtiva: string | null | undefined) =>
    ehOdontologia(areaAtiva)
      ? "Ex.: Cristófoli"
      : areaAtiva === "HARMONIZACAO"
        ? "Ex.: Marca do aparelho"
        : "Ex.: Marca do equipamento",
  equipamentoSala: (areaAtiva: string | null | undefined) =>
    ehOdontologia(areaAtiva)
      ? "Ex.: Consultório 01"
      : areaAtiva === "HARMONIZACAO"
        ? "Ex.: Sala de procedimentos 01"
        : "Ex.: Sala 01",
} as const;

/**
 * Placeholders do registro profissional por profissão/área
 * (varredura 11): Harmonizador/Biomédico não veem CRO/12345/GO/
 * "Cirurgiã-dentista" (exemplo de Odontologia vazando na
 * Harmonização). Sem profissão/área conhecida, exemplo neutro —
 * nunca o conselho da outra área, e nenhum número/UF presumidos.
 */
export function placeholdersRegistroProfissional(
  profissao: string | null | undefined,
  areaAtiva?: string | null,
): {
  conselho: string;
  numeroRegistro: string;
  ufRegistro: string;
  especialidade: string;
} {
  const prof = String(profissao ?? "").toUpperCase();
  if (prof === "DENTISTA" || (prof === "" && ehOdontologia(areaAtiva))) {
    return {
      conselho: "Ex.: CRO",
      numeroRegistro: "Ex.: número do CRO",
      ufRegistro: "UF",
      especialidade: "Ex.: Cirurgiã-dentista",
    };
  }
  if (prof === "BIOMEDICO") {
    return {
      conselho: "Ex.: CRBM",
      numeroRegistro: "Ex.: número do CRBM",
      ufRegistro: "UF",
      especialidade: "Ex.: Biomedicina estética",
    };
  }
  if (prof === "HARMONIZADOR" || areaAtiva === "HARMONIZACAO") {
    return {
      conselho: "Ex.: conselho da sua profissão",
      numeroRegistro: "Ex.: número do registro",
      ufRegistro: "UF",
      especialidade: "Ex.: Harmonização facial",
    };
  }
  return {
    conselho: "Ex.: conselho profissional",
    numeroRegistro: "Ex.: número do registro",
    ufRegistro: "UF",
    especialidade: "Ex.: especialidade",
  };
}
