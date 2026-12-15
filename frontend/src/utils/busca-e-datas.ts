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

// --- Varredura 10: validação de datas de tela -----------------------
// Nascimento ano 9999 era aceito e a ficha mostrava idade −7973;
// validade de lote vencida entrava sem aviso. Regra única de tela
// (o backend continua sendo a autoridade e pode recusar):

export function hojeISOlocal(agora = new Date()): string {
  return `${agora.getFullYear()}-${String(agora.getMonth() + 1).padStart(2, "0")}-${String(agora.getDate()).padStart(2, "0")}`;
}

/** Data pura AAAA-MM-DD real (mês/dia existentes), ano de 4 dígitos. */
export function dataPuraValida(valor: unknown): boolean {
  const pura = extrairDataPuraISO(valor);
  if (!pura || String(valor).trim().length !== 10) return false;
  const [ano, mes, dia] = pura.split("-").map(Number);
  if (ano < 1900 || ano > 2100) return false;
  const data = new Date(Date.UTC(ano, mes - 1, dia));
  return (
    data.getUTCFullYear() === ano &&
    data.getUTCMonth() === mes - 1 &&
    data.getUTCDate() === dia
  );
}

/**
 * Erro de nascimento ou null se válido/vazio. Não futuro e idade
 * plausível (até 130 anos): ano 9999 e ano 1800 são recusados na
 * tela com mensagem, em vez de idade negativa/absurda na ficha.
 */
export function erroDataNascimento(valor: unknown): string | null {
  const texto = String(valor ?? "").trim();
  if (!texto) return null;
  if (!dataPuraValida(texto)) {
    return "Informe uma data de nascimento válida (dia, mês e ano reais).";
  }
  const hoje = hojeISOlocal();
  if (texto > hoje) {
    return "A data de nascimento não pode estar no futuro. Confira o ano digitado.";
  }
  const anoMinimo = Number(hoje.slice(0, 4)) - 130;
  if (Number(texto.slice(0, 4)) < anoMinimo) {
    return "A data de nascimento parece incorreta (idade acima de 130 anos). Confira o ano digitado.";
  }
  return null;
}

/** Idade plausível ou null (nunca negativa nem absurda na tela). */
export function idadePlausivel(valor: unknown): number | null {
  const pura = extrairDataPuraISO(valor);
  if (!pura || erroDataNascimento(pura)) return null;
  const [ano, mes, dia] = pura.split("-").map(Number);
  const agora = new Date();
  let idade = agora.getFullYear() - ano;
  if (
    agora.getMonth() + 1 < mes ||
    (agora.getMonth() + 1 === mes && agora.getDate() < dia)
  ) {
    idade -= 1;
  }
  return idade >= 0 && idade <= 130 ? idade : null;
}

/** Validade já vencida (antes de hoje) — exige confirmação explícita. */
export function validadeVencida(valor: unknown): boolean {
  const pura = extrairDataPuraISO(valor);
  return Boolean(pura && dataPuraValida(pura) && pura < hojeISOlocal());
}

/**
 * Data absurda em campo comum (validade, vencimento, previsão...):
 * ano fora de 2000–2100 ou dia inexistente. Nascimento tem regra
 * própria (erroDataNascimento); datas históricas legítimas de
 * cadastro (aquisição/manutenção) usam só dataPuraValida.
 */
export function erroDataAbsurda(
  valor: unknown,
  rotulo = "A data",
): string | null {
  const texto = String(valor ?? "").trim();
  if (!texto) return null;
  const pura = texto.slice(0, 10);
  if (!dataPuraValida(pura) || Number(pura.slice(0, 4)) < 2000) {
    return `${rotulo} parece incorreta. Confira dia, mês e ano digitados.`;
  }
  return null;
}

/**
 * Filtro de seletor buscável (varredura 11): a lista exibida é
 * SEMPRE filtrada pelo termo atual, de forma síncrona. Antes, o
 * seletor de paciente do orçamento mostrava a lista da busca
 * anterior (resposta antiga sobrescrevendo a nova / API devolvendo
 * ordenado por relevância sem filtrar), parecendo que digitar só
 * reordenava. Quem busca na API deve, além disso, descartar
 * respostas fora de ordem e filtrar a exibição com esta função.
 */
export function filtrarOpcoesSeletor<T>(
  opcoes: readonly T[],
  busca: string,
  textoDaOpcao: (opcao: T) => string,
  limite = 30,
): T[] {
  const termo = String(busca ?? "").trim();
  const filtradas = termo
    ? opcoes.filter((opcao) => textoCorrespondeBusca(textoDaOpcao(opcao), termo))
    : [...opcoes];
  return filtradas.slice(0, Math.max(1, limite));
}
