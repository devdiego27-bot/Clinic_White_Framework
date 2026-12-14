export function inicioDia(
  data: Date,
) {
  return new Date(
    data.getFullYear(),
    data.getMonth(),
    data.getDate(),
    0,
    0,
    0,
    0,
  );
}

export function fimDia(
  data: Date,
) {
  return new Date(
    data.getFullYear(),
    data.getMonth(),
    data.getDate() + 1,
    0,
    0,
    0,
    0,
  );
}

export function adicionarDias(
  data: Date,
  quantidade: number,
) {
  const nova =
    new Date(data);

  nova.setDate(
    nova.getDate() +
      quantidade,
  );

  return nova;
}

export function mesmaData(
  a: Date,
  b: Date,
) {
  return (
    a.getFullYear() ===
      b.getFullYear() &&
    a.getMonth() ===
      b.getMonth() &&
    a.getDate() ===
      b.getDate()
  );
}

export function formatarHora(
  valor: string,
) {
  return new Intl.DateTimeFormat(
    "pt-BR",
    {
      hour: "2-digit",
      minute: "2-digit",
    },
  ).format(
    new Date(valor),
  );
}

export function formatarDataCompleta(
  data: Date,
) {
  const texto =
    new Intl.DateTimeFormat(
      "pt-BR",
      {
        weekday: "long",
        day: "2-digit",
        month: "long",
      },
    ).format(data);

  return (
    texto.charAt(0).toUpperCase() +
    texto.slice(1)
  );
}

export function duracaoMinutos(
  inicio: string,
  fim: string,
) {
  return Math.max(
    0,
    Math.round(
      (
        new Date(fim).getTime() -
        new Date(inicio).getTime()
      ) /
        60000,
    ),
  );
}

// Selo "Agora" (varredura 6): só quando o atendimento está
// acontecendo neste momento (início <= agora < fim) ou já foi
// marcado como em atendimento. Agendamento futuro do mesmo dia
// (ex.: 18h visto às 10h) é "próximo", nunca "agora".
export function agendamentoAcontecendoAgora(
  item: { inicio: string; fim: string; status?: string },
  agora: Date = new Date(),
): boolean {
  if (item.status === "EM_ATENDIMENTO") return true;
  if (
    item.status === "ATENDIDO" ||
    item.status === "FALTOU" ||
    item.status === "CANCELADO"
  ) {
    return false;
  }
  const inicio = new Date(item.inicio).getTime();
  const fim = new Date(item.fim).getTime();
  const instante = agora.getTime();
  if (Number.isNaN(inicio) || Number.isNaN(fim)) return false;
  return inicio <= instante && instante < fim;
}
