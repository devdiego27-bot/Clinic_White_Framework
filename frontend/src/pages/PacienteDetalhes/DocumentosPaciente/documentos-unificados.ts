// Regras puras da tela única de Documentos do paciente (unificação
// 2026-12-15: "tudo só em Documentos do paciente, tira o Prescritor").
//
// Contrato com o backend: a listagem de modelos já vem filtrada por
// área (ModeloDocumento.areaSistema null = Ambas). O frontend NÃO
// refiltra modelo por nome/área/regex — aqui só se classifica o TIPO
// clínico pelo código do tipo ou pelos parâmetros estruturais do
// modelo, para decidir editor estruturado × editor por modelo.

export type TipoClinicoDocumento =
  | "RECEITA"
  | "FORMULA"
  | "EXAME_CIRURGIA"
  | "ATESTADO";

export interface ModeloClassificavel {
  parametros?: string[] | null;
  tipoDocumento?: {
    codigo?: string | null;
    categoriaDocumento?: string | null;
  } | null;
}

const CODIGOS_TIPO_CLINICO: Record<string, TipoClinicoDocumento> = {
  RECEITUARIO_ODONTOLOGICO: "RECEITA",
  RECEITUARIO_HARMONIZACAO: "RECEITA",
  FORMULA_ODONTOLOGICA: "FORMULA",
  FORMULA_HARMONIZACAO: "FORMULA",
  SOLICITACAO_EXAMES_CIRURGIAS_ODONTOLOGICAS: "EXAME_CIRURGIA",
  SOLICITACAO_EXAMES_CIRURGIAS_HARMONIZACAO: "EXAME_CIRURGIA",
  SOLICITACAO_EXAMES_HARMONIZACAO: "EXAME_CIRURGIA",
  ATESTADO_ODONTOLOGICO: "ATESTADO",
  ATESTADO_HARMONIZACAO: "ATESTADO",
};

// Parâmetros livres dos modelos padrão: é a estrutura do modelo que
// diz o tipo clínico, nunca o nome digitado pela clínica.
const PARAMETRO_TIPO_CLINICO: Array<[string, TipoClinicoDocumento]> = [
  ["receituario.prescricao", "RECEITA"],
  ["formula.composicao", "FORMULA"],
  ["solicitacao.itens", "EXAME_CIRURGIA"],
  ["atestado.texto", "ATESTADO"],
  ["atestado.finalidade", "ATESTADO"],
  ["atestado.periodo", "ATESTADO"],
];

export function tipoClinicoDoModelo(
  modelo: ModeloClassificavel | null | undefined,
): TipoClinicoDocumento | null {
  if (!modelo) return null;
  const codigo = String(modelo.tipoDocumento?.codigo || "")
    .trim()
    .toUpperCase();
  if (codigo && CODIGOS_TIPO_CLINICO[codigo]) {
    return CODIGOS_TIPO_CLINICO[codigo];
  }
  const parametros = new Set(modelo.parametros || []);
  for (const [parametro, tipo] of PARAMETRO_TIPO_CLINICO) {
    if (parametros.has(parametro)) return tipo;
  }
  return null;
}

export const ROTULOS_TIPO_CLINICO: Record<TipoClinicoDocumento, string> = {
  RECEITA: "Receita",
  FORMULA: "Fórmula",
  EXAME_CIRURGIA: "Exames e cirurgias",
  ATESTADO: "Atestado",
};

// Selo de área consistente: null/AMBAS/ausente = Ambas (contrato).
export function seloAreaModelo(
  areaSistema: string | null | undefined,
): "Odontologia" | "Harmonização" | "Ambas" {
  const area = String(areaSistema || "").trim().toUpperCase();
  if (area === "ODONTOLOGIA") return "Odontologia";
  if (area === "HARMONIZACAO") return "Harmonização";
  return "Ambas";
}

export function rotuloModeloComArea(nome: string, areaSistema: string | null | undefined) {
  return `${nome} · ${seloAreaModelo(areaSistema)}`;
}

export interface ProfissionalPrescritorLike {
  conselhoProfissional?: string | null;
  numeroRegistroProfissional?: string | null;
  registroCompleto?: boolean;
}

// Regra dura do prescritor: seleção explícita de profissional com
// conselho + número de registro completos.
export function prescritorComRegistroCompleto(
  profissional: ProfissionalPrescritorLike | null | undefined,
): boolean {
  if (!profissional) return false;
  if (profissional.registroCompleto === false) return false;
  return Boolean(
    String(profissional.conselhoProfissional || "").trim() &&
      String(profissional.numeroRegistroProfissional || "").trim(),
  );
}

export function rotuloStatusDocumento(status: string | null | undefined): string {
  const valor = String(status || "").trim().toUpperCase();
  if (valor === "ASSINADO" || valor === "ASSINADA") return "Assinado";
  if (valor === "CANCELADO" || valor === "CANCELADA") return "Cancelado";
  if (valor === "RASCUNHO") return "Rascunho";
  return "Emitido";
}

export function classeStatusDocumento(status: string | null | undefined): string {
  const valor = String(status || "").trim().toUpperCase();
  if (valor === "ASSINADO" || valor === "ASSINADA") return "assinado";
  if (valor === "CANCELADO" || valor === "CANCELADA") return "cancelado";
  if (valor === "RASCUNHO") return "rascunho";
  return "emitido";
}

export interface DocumentoHistoricoLike {
  id: string;
  titulo?: string | null;
  status?: string | null;
  modeloId?: string | null;
  modelo?: { id?: string; nome?: string | null } | null;
  tipoDocumento?: { nome?: string | null; categoriaDocumento?: string | null } | null;
  profissional?: { nome?: string | null } | null;
}

function normalizarBusca(valor: string) {
  return valor
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();
}

export interface FiltroHistorico {
  busca?: string;
  tipo?: string; // nome do tipo ou "" (todos)
  status?: string; // status bruto ou "" (todos)
}

export function filtrarHistoricoDocumentos<T extends DocumentoHistoricoLike>(
  documentos: T[],
  filtro: FiltroHistorico,
): T[] {
  const termo = normalizarBusca(filtro.busca || "");
  return documentos.filter((documento) => {
    if (filtro.tipo && documento.tipoDocumento?.nome !== filtro.tipo) return false;
    if (
      filtro.status &&
      String(documento.status || "").toUpperCase() !== filtro.status.toUpperCase()
    ) {
      return false;
    }
    if (!termo) return true;
    const texto = normalizarBusca(
      [
        documento.titulo,
        documento.tipoDocumento?.nome,
        documento.tipoDocumento?.categoriaDocumento,
        documento.modelo?.nome,
        documento.profissional?.nome,
        rotuloStatusDocumento(documento.status),
      ]
        .filter(Boolean)
        .join(" "),
    );
    return texto.includes(termo);
  });
}

export function contadoresHistorico(documentos: DocumentoHistoricoLike[]) {
  const porStatus: Record<string, number> = {};
  const porTipo: Record<string, number> = {};
  for (const documento of documentos) {
    const status = String(documento.status || "EMITIDO").toUpperCase();
    porStatus[status] = (porStatus[status] || 0) + 1;
    const tipo = documento.tipoDocumento?.nome || "Sem tipo";
    porTipo[tipo] = (porTipo[tipo] || 0) + 1;
  }
  return { total: documentos.length, porStatus, porTipo };
}

// Nunca "Modelo removido" para modelo que existe na listagem atual:
// resolve pelo modeloId na lista carregada antes de desistir.
export function nomeModeloHistorico(
  documento: DocumentoHistoricoLike,
  modelos: Array<{ id: string; nome: string }>,
): string {
  if (documento.modelo?.nome) return documento.modelo.nome;
  if (documento.modeloId) {
    const encontrado = modelos.find((modelo) => modelo.id === documento.modeloId);
    if (encontrado) return encontrado.nome;
    return "Modelo não localizado no cadastro atual";
  }
  return "Emissão clínica estruturada";
}

// Prescritor do histórico: documento, senão a prescrição ligada.
// Nunca exibe "SEM PRESCRITOR".
export function nomeProfissionalHistorico(
  documento: DocumentoHistoricoLike,
  prescricoes: Array<{
    documentoEmitidoId?: string | null;
    profissional?: { nome?: string | null } | null;
  }> = [],
): string {
  if (documento.profissional?.nome) return documento.profissional.nome;
  const ligada = prescricoes.find(
    (prescricao) => prescricao.documentoEmitidoId === documento.id,
  );
  if (ligada?.profissional?.nome) return ligada.profissional.nome;
  return "Não informado";
}

// --- Harmonização: itens estruturados compostos no parâmetro do modelo ---

export interface ItemReceitaEstruturado {
  nome: string;
  posologia: string;
  quantidade?: string;
}

export function comporTextoReceita(itens: ItemReceitaEstruturado[]): string {
  return itens
    .filter((item) => item.nome.trim() || item.posologia.trim())
    .map((item, indice) => {
      const linhas = [`${indice + 1}. ${item.nome.trim()}`];
      if (item.quantidade?.trim()) linhas.push(`Quantidade: ${item.quantidade.trim()}`);
      if (item.posologia.trim()) linhas.push(item.posologia.trim());
      return linhas.join("\n");
    })
    .join("\n\n");
}

export interface ItemExameEstruturado {
  nome: string;
  instrucoes?: string;
}

export function comporTextoExames(itens: ItemExameEstruturado[]): string {
  return itens
    .filter((item) => item.nome.trim())
    .map((item, indice) =>
      item.instrucoes?.trim()
        ? `${indice + 1}. ${item.nome.trim()} — ${item.instrucoes.trim()}`
        : `${indice + 1}. ${item.nome.trim()}`,
    )
    .join("\n");
}

// Paginação sem teto silencioso: há próxima página enquanto o total
// conhecido não foi alcançado.
export function temProximaPagina(
  paginaAtual: number,
  totalPaginas: number | undefined,
  carregados: number,
  total: number | undefined,
): boolean {
  if (typeof totalPaginas === "number" && totalPaginas > 0) {
    return paginaAtual < totalPaginas;
  }
  if (typeof total === "number" && total > 0) {
    return carregados < total;
  }
  return false;
}

export function mesclarPorId<T extends { id: string }>(atuais: T[], novos: T[]): T[] {
  const vistos = new Set(atuais.map((item) => item.id));
  return [...atuais, ...novos.filter((item) => !vistos.has(item.id))];
}

// Aba legada (?aba=receituario/prescritor) cai em Documentos.
export function abaLegadaEhDocumentos(aba: string | null | undefined): boolean {
  return aba === "documentos" || aba === "receituario" || aba === "prescritor";
}

// Modelo clínico padrão (seed) usa o motor estruturado de prescrição;
// modelo clínico customizado pela clínica emite pelo próprio HTML,
// com os mesmos campos estruturados compondo o parâmetro. Renomear o
// padrão o trata como customizado — emite igual, pelo modelo.
const NOMES_MODELOS_CLINICOS_PADRAO = new Set([
  "Receituário Odontológico Padrão",
  "Fórmula Odontológica Padrão",
  "Solicitação de Exames e Cirurgias Odontológicas Padrão",
  "Atestado Odontológico Padrão",
  "Receituário de Harmonização Facial Padrão",
  "Atestado de Harmonização Facial Padrão",
  "Fórmula de Harmonização Facial Padrão",
  "Solicitação de Exames de Harmonização Facial Padrão",
]);

export function ehModeloClinicoPadrao(
  modelo: { nome?: string | null } | null | undefined,
): boolean {
  return NOMES_MODELOS_CLINICOS_PADRAO.has(String(modelo?.nome || "").trim());
}
