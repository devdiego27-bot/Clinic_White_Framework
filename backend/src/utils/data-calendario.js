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
    return valor;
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
    return data;
  }

  const data = new Date(texto);
  if (Number.isNaN(data.getTime())) {
    const erro = new Error(mensagem);
    erro.status = 422;
    erro.statusCode = 422;
    erro.codigo = "DATA_INVALIDA";
    throw erro;
  }
  return data;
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
