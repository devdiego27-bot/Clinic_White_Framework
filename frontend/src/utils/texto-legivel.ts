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
    .replace(/\s*-\s*evolucao\s+\S+/gi, "")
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
