// Datas de calendário sem deslocamento de fuso (mesma correção já feita
// na Ortodontia): "2026-12-12" vira meio-dia UTC, então em
// America/Sao_Paulo continua sendo 12/12 — nunca 11/12. Instantes com
// hora são preservados como vieram.
export function converterDataCalendario(valor, mensagem = "Data inválida.") {
  if (valor === null || valor === undefined || valor === "") {
    return null;
  }
  if (valor instanceof Date) {
    if (Number.isNaN(valor.getTime())) {
      const erro = new Error(mensagem);
      erro.status = 422;
      erro.statusCode = 422;
      erro.codigo = "DATA_INVALIDA";
      throw erro;
    }
    return validarAnoPlausivel(valor, "Data");
  }

  const texto = String(valor).trim();
  const calendario = /^(\d{4})-(\d{2})-(\d{2})$/.exec(texto);
  if (calendario) {
    const [, ano, mes, dia] = calendario;
    const data = new Date(`${texto}T12:00:00.000Z`);
    if (
      Number.isNaN(data.getTime()) ||
      data.getUTCFullYear() !== Number(ano) ||
      data.getUTCMonth() + 1 !== Number(mes) ||
      data.getUTCDate() !== Number(dia)
    ) {
      const erro = new Error(mensagem);
      erro.status = 422;
      erro.statusCode = 422;
      erro.codigo = "DATA_INVALIDA";
      throw erro;
    }
    return validarAnoPlausivel(data, "Data");
  }

  const data = new Date(texto);
  if (Number.isNaN(data.getTime())) {
    const erro = new Error(mensagem);
    erro.status = 422;
    erro.statusCode = 422;
    erro.codigo = "DATA_INVALIDA";
    throw erro;
  }
  return validarAnoPlausivel(data, "Data");
}

// Horário local da clínica para mensagens ao usuário (o servidor roda em
// UTC; sem timeZone a mensagem sairia 3 horas adiantada).
export function formatarDataHoraSaoPaulo(valor) {
  const data = valor instanceof Date ? valor : new Date(valor);
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(data);
}

export function formatarHoraSaoPaulo(valor) {
  const data = valor instanceof Date ? valor : new Date(valor);
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(data);
}

export function rotuloArea(areaSistema) {
  if (areaSistema === "ODONTOLOGIA") return "Odontologia";
  if (areaSistema === "HARMONIZACAO") return "Harmonização";
  return areaSistema || "área não informada";
}

// Data pura ("AAAA-MM-DD") de um valor gravado: usa a parte da data do
// ISO literal, sem converter fuso. Vale tanto para o formato novo
// (meio-dia UTC) quanto para o legado (meia-noite UTC), em que
// converter para America/Sao_Paulo mostraria o dia anterior.
export function extrairDataPuraISO(valor) {
  if (valor === null || valor === undefined || valor === "") return null;
  if (valor instanceof Date) {
    if (Number.isNaN(valor.getTime())) return null;
    return valor.toISOString().slice(0, 10);
  }
  const texto = String(valor).trim();
  const calendario = /^(\d{4}-\d{2}-\d{2})/.exec(texto);
  return calendario ? calendario[1] : null;
}

// "Hoje" no calendário da clínica (America/Sao_Paulo), não o dia UTC
// do servidor: às 22h de Brasília o UTC já virou o dia seguinte.
export function hojeSaoPauloISO(agora = new Date()) {
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(agora);
  const valor = (tipo) => partes.find((parte) => parte.type === tipo).value;
  return `${valor("year")}-${valor("month")}-${valor("day")}`;
}

// Validações de data plausível (varredura 10): ano 9999 de
// nascimento era aceito e a idade saía -7973. Nascimento não pode
// ser futuro nem passar de 130 anos; demais datas de cadastro
// (validade, vencimento, procedimento) ficam numa faixa sã.
function erroDataPlausivel(mensagem, codigo = "DATA_IMPLAUSIVEL") {
  const erro = new Error(mensagem);
  erro.status = 422;
  erro.statusCode = 422;
  erro.codigo = codigo;
  return erro;
}

export function validarDataNascimento(valor, { hoje = new Date() } = {}) {
  if (valor === null || valor === undefined || valor === "") return null;
  const texto = valor instanceof Date ? null : String(valor).trim();
  const nascimento = valor instanceof Date
    ? valor
    : new Date(/^\d{4}-\d{2}-\d{2}$/.test(texto) ? `${texto}T12:00:00.000Z` : texto);
  if (Number.isNaN(nascimento.getTime())) {
    throw erroDataPlausivel("Data de nascimento inválida.", "DATA_NASCIMENTO_INVALIDA");
  }
  const hojeISO = hojeSaoPauloISO(hoje);
  const nascimentoISO = extrairDataPuraISO(nascimento);
  if (nascimentoISO > hojeISO) {
    throw erroDataPlausivel(
      "Data de nascimento não pode estar no futuro. Confira o ano informado.",
      "DATA_NASCIMENTO_FUTURA",
    );
  }
  const limite = new Date(`${hojeISO}T12:00:00.000Z`);
  limite.setUTCFullYear(limite.getUTCFullYear() - 130);
  if (nascimento.getTime() < limite.getTime()) {
    throw erroDataPlausivel(
      "Data de nascimento implausível (idade acima de 130 anos). Confira o ano informado.",
      "DATA_NASCIMENTO_IMPLAUSIVEL",
    );
  }
  return nascimento;
}

export function validarAnoPlausivel(valor, campo = "Data", { anoMinimo = 1900, anoMaximo = 2100 } = {}) {
  if (valor === null || valor === undefined || valor === "") return null;
  const data = valor instanceof Date ? valor : new Date(valor);
  const ano = data.getUTCFullYear();
  if (Number.isNaN(data.getTime()) || ano < anoMinimo || ano > anoMaximo) {
    throw erroDataPlausivel(
      `${campo} possui um ano implausível (${Number.isNaN(ano) ? "inválido" : ano}). Confira a data informada.`,
    );
  }
  return data;
}
