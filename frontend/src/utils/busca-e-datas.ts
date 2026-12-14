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
// dois lados ("resina" acha "Résina" e "résina" acha "Resina"), mas
// o casamento é pelo INÍCIO de uma palavra (varredura 9): substring
// solta fazia "ana" achar "banana"/"Mariana" e "mar" achar
// "harmonização", poluindo seletor e lista. Prefixo de palavra
// mantém a busca parcial útil ("maria sil" acha "Maria Silva").
// Termo só de dígitos (telefone/código) continua casando em
// qualquer posição, porque número se busca pelo meio também.
export function textoCorrespondeBusca(valor: unknown, busca: string): boolean {
  const termos = normalizarTextoBusca(busca).split(" ").filter(Boolean);
  if (termos.length === 0) return true;
  const palavras = normalizarTextoBusca(valor)
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
  const texto = palavras.join(" ");
  return termos.every(
    (termo) =>
      palavras.some((palavra) => palavra.startsWith(termo)) ||
      (/^\d+$/.test(termo) && texto.replace(/ /g, "").includes(termo)),
  );
}

// Data/hora de campo datetime-local válida para a clínica
// (varredura 9): o navegador aceita ano com 6 dígitos digitado
// ("202609-...") e o agendamento ia para o ano 202609 sem aviso.
// Vale ano de 4 dígitos entre 2000 e 2100, mês/dia/hora reais.
export function dataHoraInputValida(valor: unknown): boolean {
  const texto = String(valor ?? "").trim();
  const partes =
    /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::\d{2})?$/.exec(texto);
  if (!partes) return false;
  const [, ano, mes, dia, hora, minuto] = partes.map(Number);
  if (ano < 2000 || ano > 2100) return false;
  if (mes < 1 || mes > 12 || dia < 1 || dia > 31) return false;
  if (hora > 23 || minuto > 59) return false;
  const data = new Date(ano, mes - 1, dia, hora, minuto);
  return (
    data.getFullYear() === ano &&
    data.getMonth() === mes - 1 &&
    data.getDate() === dia
  );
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

// Data/hora de um instante real, sempre no fuso de Brasília (não no
// fuso do aparelho de quem abre a tela).
export function formatarDataHoraBrasilia(valor: unknown): string {
  if (valor === null || valor === undefined || valor === "") {
    return "Não informada";
  }
  const data = new Date(String(valor));
  if (Number.isNaN(data.getTime())) return "Não informada";
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "America/Sao_Paulo",
  }).format(data);
}

// Pagamento é data pura de calendário gravada como marcador
// (meio-dia UTC, meio-dia em Brasília ou meia-noite UTC legada):
// exibir a hora desse marcador mostrava "09:00" para lançamento da
// tarde. Marcador vira só a data; instante real mostra data e hora
// de Brasília.
export function formatarDataPagamento(valor: unknown): string {
  if (valor === null || valor === undefined || valor === "") {
    return "Não informada";
  }
  const texto = String(valor).trim();
  const marcador =
    /^\d{4}-\d{2}-\d{2}$/.test(texto) ||
    /T(12:00:00(\.000)?Z|15:00:00(\.000)?Z|00:00:00(\.000)?Z)$/.test(texto);
  if (marcador) return formatarDataPura(texto).replace(
    "Não informado",
    "Não informada",
  );
  return formatarDataHoraBrasilia(texto);
}
