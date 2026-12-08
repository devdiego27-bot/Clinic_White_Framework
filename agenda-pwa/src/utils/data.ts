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
