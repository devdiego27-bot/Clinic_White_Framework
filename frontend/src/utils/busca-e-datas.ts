// Busca sem acento e datas puras no frontend (mesmas regras do
// backend em utils/normalizacao-texto.js e utils/data-calendario.js).

export function normalizarTextoBusca(valor: unknown): string {
  return String(valor ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
}

// Todos os termos da busca aparecem no valor, sem acento/caixa dos
// dois lados ("resina" acha "Résina" e "résina" acha "Resina").
export function textoCorrespondeBusca(valor: unknown, busca: string): boolean {
  const termos = normalizarTextoBusca(busca).split(" ").filter(Boolean);
  if (termos.length === 0) return true;
  const texto = normalizarTextoBusca(valor);
  return termos.every((termo) => texto.includes(termo));
}

// Data pura ("AAAA-MM-DD") do valor gravado, sem converter fuso:
// vale para meio-dia UTC (novo) e meia-noite UTC (legado), em que
// converter para o fuso local mostraria o dia anterior.
export function extrairDataPuraISO(valor: unknown): string | null {
  if (valor === null || valor === undefined || valor === "") return null;
  const texto = String(valor).trim();
  const calendario = /^(\d{4}-\d{2}-\d{2})/.exec(texto);
  return calendario ? calendario[1] : null;
}

// Exibe data pura como dd/mm/aaaa a partir da parte literal.
export function formatarDataPura(valor: unknown): string {
  const pura = extrairDataPuraISO(valor);
  if (!pura) return "Não informado";
  const [ano, mes, dia] = pura.split("-");
  return `${dia}/${mes}/${ano}`;
}
