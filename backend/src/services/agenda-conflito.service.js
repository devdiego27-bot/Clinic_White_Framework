// Conflito de agenda: regra do horário colado e sugestão de horários
// livres (framework multi-clínica).
//
// Regra consistente nos dois ambientes (web e agenda PWA, que usam o
// mesmo backend): começar EXATAMENTE quando o outro atendimento
// termina NÃO é conflito — os intervalos são [início, fim), ou seja,
// conflito só quando inicio < fimDoOutro E fim > inicioDoOutro.
// Horário colado ao término é permitido e é, inclusive, a primeira
// sugestão quando está livre.

// Expediente da grade: 08:00–19:30 (varredura 3; a grade mostra até
// 19:30 e as sugestões acompanham o mesmo fechamento).
const ABERTURA_MINUTOS = 8 * 60;
const FECHAMENTO_MINUTOS = 19 * 60 + 30;

// Deslocamento de America/Sao_Paulo (minutos) num instante, via Intl
// (sem depender de fuso fixo).
function deslocamentoSaoPauloMinutos(data) {
  const partes = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Sao_Paulo",
    hourCycle: "h23",
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit",
  }).formatToParts(data);
  const valor = (tipo) => Number(partes.find((parte) => parte.type === tipo).value);
  const comoUtc = Date.UTC(
    valor("year"), valor("month") - 1, valor("day"),
    valor("hour"), valor("minute"), valor("second"),
  );
  return Math.round((comoUtc - data.getTime()) / 60000);
}

// Instante UTC correspondente a uma hora de parede em São Paulo.
export function instanteSaoPaulo(ano, mes, dia, hora = 0, minuto = 0) {
  const chute = new Date(Date.UTC(ano, mes - 1, dia, hora, minuto));
  const deslocamento = deslocamentoSaoPauloMinutos(chute);
  return new Date(chute.getTime() - deslocamento * 60000);
}

function partesSaoPaulo(data) {
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric", month: "2-digit", day: "2-digit",
    weekday: "short",
  }).formatToParts(data);
  const valor = (tipo) => partes.find((parte) => parte.type === tipo).value;
  return {
    ano: Number(valor("year")),
    mes: Number(valor("month")),
    dia: Number(valor("day")),
    domingo: valor("weekday") === "Sun",
  };
}

export function intervalosConflitam(inicioA, fimA, inicioB, fimB) {
  // Colado (fimA === inicioB ou fimB === inicioA) não conflita.
  return inicioA < fimB && fimA > inicioB;
}

// Sugere até `quantidade` horários livres com a mesma duração do
// pedido, no expediente (seg–sáb, 08h–19h30 de Brasília),
// começando pelo dia pedido e avançando até 7 dias. `ocupados` é a
// lista de intervalos que ocupam a agenda (agendamentos + bloqueios
// que disputam o mesmo profissional/paciente/sala).
export function sugerirHorariosLivres({ inicio, fim, ocupados = [], quantidade = 3 }) {
  const inicioPedido = new Date(inicio);
  const fimPedido = new Date(fim);
  const duracaoMs = fimPedido.getTime() - inicioPedido.getTime();
  if (!(duracaoMs > 0) || duracaoMs > (FECHAMENTO_MINUTOS - ABERTURA_MINUTOS) * 60000) {
    return [];
  }
  const intervalos = (ocupados || [])
    .map((item) => ({ inicio: new Date(item.inicio), fim: new Date(item.fim) }))
    .filter((item) => !Number.isNaN(item.inicio.getTime()) && item.fim > item.inicio)
    .sort((a, b) => a.inicio - b.inicio);

  const livre = (candidatoInicio) => {
    const candidatoFim = new Date(candidatoInicio.getTime() + duracaoMs);
    return !intervalos.some((item) =>
      intervalosConflitam(candidatoInicio, candidatoFim, item.inicio, item.fim));
  };

  const sugestoes = [];
  const vistos = new Set();
  const { ano, mes, dia } = partesSaoPaulo(inicioPedido);

  for (let deslocamentoDia = 0; deslocamentoDia < 8 && sugestoes.length < quantidade; deslocamentoDia += 1) {
    const abertura = instanteSaoPaulo(
      ano, mes, dia + deslocamentoDia,
      Math.floor(ABERTURA_MINUTOS / 60), ABERTURA_MINUTOS % 60,
    );
    const fechamento = instanteSaoPaulo(
      ano, mes, dia + deslocamentoDia,
      Math.floor(FECHAMENTO_MINUTOS / 60), FECHAMENTO_MINUTOS % 60,
    );
    if (partesSaoPaulo(abertura).domingo) continue;

    const candidatos = new Set([abertura.getTime()]);
    for (const item of intervalos) {
      // Colado ao término de um ocupado e terminando colado ao
      // início de outro são os encaixes naturais da agenda.
      candidatos.add(item.fim.getTime());
      candidatos.add(item.inicio.getTime() - duracaoMs);
    }
    if (deslocamentoDia === 0) candidatos.add(inicioPedido.getTime());

    const doDia = [...candidatos]
      .map((tempo) => new Date(tempo))
      .filter((candidato) =>
        candidato >= abertura &&
        candidato.getTime() + duracaoMs <= fechamento.getTime() &&
        // Não sugere horário que já passou em relação ao pedido.
        candidato.getTime() + duracaoMs > inicioPedido.getTime() &&
        livre(candidato))
      .sort((a, b) =>
        Math.abs(a.getTime() - inicioPedido.getTime()) -
        Math.abs(b.getTime() - inicioPedido.getTime()));

    for (const candidato of doDia) {
      if (sugestoes.length >= quantidade) break;
      if (vistos.has(candidato.getTime())) continue;
      vistos.add(candidato.getTime());
      sugestoes.push({
        inicio: candidato,
        fim: new Date(candidato.getTime() + duracaoMs),
      });
    }
  }

  return sugestoes.sort((a, b) => a.inicio - b.inicio);
}

export const EXPLICACAO_HORARIO_COLADO =
  "Horário colado ao término de outro atendimento é permitido: começar exatamente quando o outro termina não é conflito.";
