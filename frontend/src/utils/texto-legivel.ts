// Texto legível na interface: código interno (PC-..., cuid, uuid)
// nunca aparece para a clínica. Registros antigos gravados com o
// código na descrição são limpos na exibição.

const PADRAO_CODIGO_PEDIDO = /\bPC-\d{6,}-[A-Z0-9]{4,}\b/g;
const PADRAO_ID_INTERNO =
  /\b(?:c[a-z0-9]{20,}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\b/gi;

export function limparCodigosInternos(texto: unknown): string {
  const bruto = String(texto ?? "").trim();
  if (!bruto) return "";
  return bruto
    .replace(PADRAO_CODIGO_PEDIDO, "pedido de compra")
    .replace(/\s*-\s*evolu[cç][aã]o\s+\S+/gi, "")
    .replace(/\b(?:MOV|MOVIMENTACAO|MOVIMENTAÇÃO)[-_ ]?\d{4,}[-_A-Z0-9]*\b/gi, "movimentação")
    .replace(/\b(?:ODONTOLOGIA|HARMONIZACAO)_EVOLUCAO\s*:\s*/gi, "")
    .replace(/\bevolucao\s+(?=c[a-z0-9]{20,}\b)/gi, "evolução ")
    .replace(PADRAO_ID_INTERNO, "")
    .replace(/\s{2,}/g, " ")
    .replace(/\s+([.,;:])/g, "$1")
    .trim();
}

// Número do pedido para exibição: pedidos novos já nascem legíveis
// ("Pedido 12/12/2026-4831"); os antigos (PC-...) viram texto genérico
// com a data, sem o código.
export function rotuloPedidoCompra(
  numero: unknown,
  dataPedido?: string | Date | null,
): string {
  const texto = String(numero ?? "").trim();
  if (texto && !/^PC-/i.test(texto)) return texto;
  const data = dataPedido ? new Date(dataPedido) : null;
  if (data && !Number.isNaN(data.getTime())) {
    return `Pedido de ${data.toLocaleDateString("pt-BR")}`;
  }
  return "Pedido de compra";
}

export function ehCodigoInterno(valor: unknown): boolean {
  const texto = String(valor ?? "").trim();
  return /^PC-\d/i.test(texto) || /^(?:c[a-z0-9]{20,}|[0-9a-f-]{36})$/i.test(texto);
}

// Hash de aceite/documento na tela: só o começo, para conferência
// visual. O hash completo fica no PDF/registro, não na interface.
export function abreviarHash(hash: unknown): string {
  const texto = String(hash ?? "").trim();
  if (!texto) return "";
  return texto.length > 16 ? `${texto.slice(0, 12)}…${texto.slice(-4)}` : texto;
}

// Título legível: remove ID interno e códigos de origem do título
// gravado (ex.: "Conta - evolução <cuid>").
export function tituloLegivel(texto: unknown, padrao = "Registro"): string {
  return limparCodigosInternos(texto) || padrao;
}

// URL do paciente (varredura 6): código público sequencial estável
// (/pacientes/123) nas duas áreas; o id interno nunca fica na URL.
// Link antigo com id interno abre a ficha e a URL é trocada pelo
// código assim que o paciente carrega (replaceState, sem recarregar
// nem perder aba/contexto). Parâmetros legados com IDs internos
// (pacienteId, procedimentoId...) também saem da barra de endereço.
export function identificadorPublicoPaciente(paciente: {
  id: string;
  slug?: string | null;
  codigoPublico?: string | number | null;
}): string {
  if (paciente.slug) return paciente.slug;
  if (
    paciente.codigoPublico !== null &&
    paciente.codigoPublico !== undefined &&
    String(paciente.codigoPublico).trim()
  ) {
    return String(paciente.codigoPublico);
  }
  return paciente.id;
}

const PARAMETROS_ID_INTERNO = [
  "pacienteId",
  "procedimentoId",
  "profissionalId",
  "agendamentoId",
  "orcamentoId",
  "contaId",
];

export function aplicarIdentificadorPublicoNaUrl(paciente: {
  id: string;
  slug?: string | null;
  codigoPublico?: string | number | null;
  nome?: string | null;
}) {
  if (paciente.nome) document.title = `${paciente.nome} — Paciente`;
  const publico = identificadorPublicoPaciente(paciente);
  if (!publico || publico === paciente.id) return;
  const esperado = `/pacientes/${encodeURIComponent(publico)}`;
  const parametros = new URLSearchParams(window.location.search);
  let mudou = window.location.pathname !== esperado;
  for (const chave of PARAMETROS_ID_INTERNO) {
    if (parametros.has(chave)) {
      parametros.delete(chave);
      mudou = true;
    }
  }
  if (!mudou) return;
  const consulta = parametros.toString();
  window.history.replaceState(
    {},
    "",
    `${esperado}${consulta ? `?${consulta}` : ""}${window.location.hash}`,
  );
}
