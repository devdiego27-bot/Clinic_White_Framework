import {
  randomUUID,
} from "node:crypto";

import {
  validarPoliticaMa,
} from "../core/ma-policy.service.js";

const SESSOES =
  new Map();

const PENDENCIAS =
  new Map();

/*
 * Contexto conversacional nao transacional.
 * Guarda apenas referencias humanas recentes da agenda.
 * Nunca substitui a intencao explicita da mensagem atual.
 */
const CONTEXTO_AGENDA =
  new Map();

const TTL =
  20 * 60 * 1000;

/* MA_CEREBRO_V31_CONTEXTO_ISOLADO */
/* MA_CEREBRO_V32_POS_ACAO_CONTEXTO_ATUALIZADO */
/* MA_CEREBRO_V33_REFERENCIA_ESTADO_REAL
 * MA_CEREBRO_V34_MOTIVO_CANCELAMENTO_EXPLICITO
 * MA_CEREBRO_FINAL_V4_REGRESSAO_CONSOLIDADA */

const STATUS_OCUPAM =
  new Set([
    "AGENDADO",
    "CONFIRMADO",
    "EM_ATENDIMENTO",
    "ATENDIDO",
  ]);

const INTENCOES =
  new Set([
    "CRIAR",
    "REAGENDAR",
    "CANCELAR",
    "CONFIRMAR_PRESENCA",
    "MARCAR_ATENDIDO",
    "LISTAR_AGENDA",
    "HORARIOS_LIVRES",
    "OUTRO",
  ]);


function texto(
  valor,
  limite = 4000,
) {
  return String(
    valor ?? "",
  )
    .replace(
      /\u0000/g,
      "",
    )
    .trim()
    .slice(
      0,
      limite,
    );
}


function normalizar(
  valor,
) {
  return texto(
    valor,
    10000,
  )
    .normalize(
      "NFD",
    )
    .replace(
      /[\u0300-\u036f]/g,
      "",
    )
    .toLowerCase();
}


function perfil(
  request,
) {
  return texto(
    request.usuario?.perfil,
    80,
  ).toUpperCase();
}


function area(
  request,
) {
  const valor =
    texto(
      request.headers?.[
        "x-marcellaerp-area"
      ] ||
      request.headers?.[
        "x-area-ativa"
      ] ||
      request.areaAtiva ||
      request.usuario?.areaAtiva,
      80,
    ).toUpperCase();

  return [
    "ODONTOLOGIA",
    "HARMONIZACAO",
  ].includes(
    valor,
  )
    ? valor
    : null;
}


function chaveContexto(
  request,
) {
  return (
    `${texto(
      request.usuario?.id,
      200,
    )}::` +
    `${area(
      request,
    ) || "SEM_AREA"}`
  );
}


function limparExpirados() {
  const agora =
    Date.now();

  for (
    const [
      chave,
      item,
    ] of SESSOES
  ) {
    if (
      !item ||
      item.expiraEm < agora
    ) {
      SESSOES.delete(
        chave,
      );
    }
  }

  for (
    const [
      chave,
      item,
    ] of PENDENCIAS
  ) {
    if (
      !item ||
      item.expiraEm < agora
    ) {
      PENDENCIAS.delete(
        chave,
      );
    }
  }

  for (
    const [
      chave,
      item,
    ] of CONTEXTO_AGENDA
  ) {
    if (
      !item ||
      item.expiraEm < agora
    ) {
      CONTEXTO_AGENDA.delete(
        chave,
      );
    }
  }
}


function guardarContextoAgenda(
  request,
  dados,
) {
  CONTEXTO_AGENDA.set(
    chaveContexto(
      request,
    ),
    {
      dados,
      expiraEm:
        Date.now() + TTL,
    },
  );
}


function contextoAgendaAtual(
  request,
) {
  return CONTEXTO_AGENDA.get(
    chaveContexto(
      request,
    ),
  )?.dados || null;
}


function guardarContextoUltimaAcaoAgenda(
  request,
  {
    acao,
    pacienteNome,
    profissionalNome,
    data,
    hora,
    procedimento,
    status = "AGENDADO",
  },
) {
  guardarContextoAgenda(
    request,
    {
      tipo:
        "ULTIMA_ACAO_AGENDA",
      acao:
        texto(
          acao,
          80,
        ),
      itens: [
        {
          pacienteNome:
            texto(
              pacienteNome,
              200,
            ),
          profissionalNome:
            texto(
              profissionalNome,
              200,
            ),
          data:
            texto(
              data,
              40,
            ),
          hora:
            normalizarHora(
              hora,
            ),
          procedimento:
            texto(
              procedimento,
              300,
            ),
          status:
            texto(
              status,
              80,
            ),
        },
      ],
    },
  );
}


function pareceCorrecaoPosAcao(
  mensagem,
) {
  const n =
    normalizar(
      mensagem,
    );

  if (
    /\b(deixa como esta|deixe como esta|mantem como esta|mantenha como esta)\b/.test(
      n,
    )
  ) {
    return false;
  }

  const horas =
    extrairHorasTexto(
      mensagem,
    );

  if (
    !horas.length
  ) {
    return false;
  }

  return /\b(na verdade|melhor|muda|mude|troca|troque|coloca|coloque|deixa|deixe|passa|passe|ajusta|ajuste|prefiro)\b/.test(
    n,
  );
}


function interpretarCorrecaoPosAcao({
  mensagem,
  contexto,
}) {
  if (
    !contexto ||
    contexto.tipo !==
      "ULTIMA_ACAO_AGENDA" ||
    !Array.isArray(
      contexto.itens,
    ) ||
    contexto.itens.length !==
      1 ||
    !pareceCorrecaoPosAcao(
      mensagem,
    )
  ) {
    return null;
  }

  const item =
    contexto.itens[0];

  if (
    texto(
      item.status,
      80,
    ).toUpperCase() ===
      "CANCELADO"
  ) {
    return null;
  }

  const horas =
    extrairHorasTexto(
      mensagem,
    );

  const dataTexto =
    extrairDataTexto(
      mensagem,
    );

  const novaHora =
    normalizarHora(
      horas.at(-1) ||
      "",
    );

  if (
    !novaHora
  ) {
    return null;
  }

  return {
    ...schemaVazio(),
    intencao:
      "REAGENDAR",
    pacienteNome:
      texto(
        item.pacienteNome,
        200,
      ),
    profissionalNome:
      texto(
        item.profissionalNome,
        200,
      ),
    procedimento:
      texto(
        item.procedimento,
        300,
      ),
    dataOrigem:
      texto(
        item.data,
        40,
      ),
    horaOrigem:
      normalizarHora(
        item.hora,
      ),
    novaData:
      dataTexto ||
      "",
    novaHora,
  };
}


function encerrarContextoTransacional(
  request,
) {
  SESSOES.delete(
    chaveContexto(
      request,
    ),
  );
}


function flagAtiva(
  nome,
) {
  return [
    "1",
    "true",
    "yes",
    "sim",
  ].includes(
    String(
      process.env[nome] ??
      "",
    )
      .trim()
      .toLowerCase(),
  );
}


function baseInterna() {
  const valor =
    texto(
      process.env.MA_INTERNAL_API_BASE_URL ||
      `http://127.0.0.1:${
        process.env.PORT ||
        3333
      }`,
      500,
    ).replace(
      /\/+$/,
      "",
    );

  const url =
    new URL(
      valor,
    );

  if (
    ![
      "127.0.0.1",
      "localhost",
      "::1",
    ].includes(
      url.hostname,
    )
  ) {
    throw new Error(
      "MA_BASE_INTERNA_NAO_LOCAL",
    );
  }

  return valor;
}


function headersOficiais(
  request,
  idempotencyKey = null,
) {
  const headers = {
    "Content-Type":
      "application/json",
  };

  const authorization =
    texto(
      request.headers?.authorization,
      5000,
    );

  if (
    authorization
  ) {
    headers.Authorization =
      authorization;
  }

  const areaAtual =
    area(
      request,
    );

  if (
    areaAtual
  ) {
    headers[
      "X-MarcellaERP-Area"
    ] =
      areaAtual;
  }

  if (
    idempotencyKey
  ) {
    headers[
      "Idempotency-Key"
    ] =
      idempotencyKey;
  }

  return headers;
}


async function api({
  request,
  metodo,
  caminho,
  query = {},
  body = null,
  idempotencyKey = null,
}) {
  const params =
    new URLSearchParams();

  for (
    const [
      chave,
      valor,
    ] of Object.entries(
      query,
    )
  ) {
    if (
      valor !== undefined &&
      valor !== null &&
      valor !== ""
    ) {
      params.set(
        chave,
        String(
          valor,
        ),
      );
    }
  }

  const sufixo =
    params.toString()
      ? `?${params.toString()}`
      : "";

  const controller =
    new AbortController();

  const timeout =
    setTimeout(
      () =>
        controller.abort(),
      120000,
    );

  try {
    const resposta =
      await fetch(
        `${baseInterna()}${caminho}${sufixo}`,
        {
          method:
            metodo,

          signal:
            controller.signal,

          headers:
            headersOficiais(
              request,
              idempotencyKey,
            ),

          body:
            metodo === "GET"
              ? undefined
              : JSON.stringify(
                  body ?? {},
                ),
        },
      );

    const bruto =
      await resposta.text();

    let dados =
      null;

    if (
      bruto
    ) {
      try {
        dados =
          JSON.parse(
            bruto,
          );
      } catch {
        dados = {
          mensagem:
            bruto,
        };
      }
    }

    if (
      !resposta.ok
    ) {
      const erro =
        new Error(
          texto(
            dados?.erro ||
            dados?.mensagem ||
            `HTTP_${resposta.status}`,
            1200,
          ),
        );

      erro.statusCode =
        resposta.status;

      throw erro;
    }

    return dados;
  } finally {
    clearTimeout(
      timeout,
    );
  }
}


function hojeSaoPaulo() {
  return new Intl.DateTimeFormat(
    "en-CA",
    {
      timeZone:
        "America/Sao_Paulo",

      year:
        "numeric",

      month:
        "2-digit",

      day:
        "2-digit",
    },
  ).format(
    new Date(),
  );
}


function dataComDeslocamento(
  deslocamento,
) {
  const base =
    new Date(
      `${hojeSaoPaulo()}T12:00:00-03:00`,
    );

  base.setDate(
    base.getDate() +
    deslocamento,
  );

  return new Intl.DateTimeFormat(
    "en-CA",
    {
      timeZone:
        "America/Sao_Paulo",

      year:
        "numeric",

      month:
        "2-digit",

      day:
        "2-digit",
    },
  ).format(
    base,
  );
}


function dataProximoDiaSemana(
  indiceAlvo,
) {
  const base =
    new Date(
      `${hojeSaoPaulo()}T12:00:00-03:00`,
    );

  const atual =
    base.getDay();

  const deslocamento =
    (
      Number(
        indiceAlvo,
      ) -
      atual +
      7
    ) % 7;

  return dataComDeslocamento(
    deslocamento,
  );
}


function dataBr(
  data,
) {
  const match =
    String(
      data ||
      "",
    ).match(
      /^(\d{4})-(\d{2})-(\d{2})$/,
    );

  return match
    ? `${match[3]}/${match[2]}/${match[1]}`
    : texto(
        data,
        40,
      );
}


function anoAtualSaoPaulo() {
  return Number(
    hojeSaoPaulo().slice(
      0,
      4,
    ),
  );
}


function anoCompleto(
  valor,
) {
  const bruto =
    texto(
      valor,
      8,
    );

  if (
    /^\d{4}$/.test(
      bruto,
    )
  ) {
    return Number(
      bruto,
    );
  }

  if (
    /^\d{2}$/.test(
      bruto,
    )
  ) {
    return 2000 + Number(
      bruto,
    );
  }

  return anoAtualSaoPaulo();
}


function dataValida({
  ano,
  mes,
  dia,
}) {
  if (
    !Number.isInteger(
      ano,
    ) ||
    !Number.isInteger(
      mes,
    ) ||
    !Number.isInteger(
      dia,
    ) ||
    ano < 2000 ||
    ano > 2200 ||
    mes < 1 ||
    mes > 12 ||
    dia < 1 ||
    dia > 31
  ) {
    return false;
  }

  const teste =
    new Date(
      Date.UTC(
        ano,
        mes - 1,
        dia,
      ),
    );

  return (
    teste.getUTCFullYear() === ano &&
    teste.getUTCMonth() === mes - 1 &&
    teste.getUTCDate() === dia
  );
}


function dataIso({
  ano,
  mes,
  dia,
}) {
  if (
    !dataValida({
      ano,
      mes,
      dia,
    })
  ) {
    return "";
  }

  return (
    `${String(ano).padStart(4, "0")}-` +
    `${String(mes).padStart(2, "0")}-` +
    `${String(dia).padStart(2, "0")}`
  );
}


function resolverData(
  valor,
  fallback = "",
) {
  const bruto =
    texto(
      valor,
      100,
    )
      .trim()
      .toUpperCase()
      .replace(
        /^DIA\s+/,
        "",
      );

  if (
    bruto === "HOJE"
  ) {
    return dataComDeslocamento(
      0,
    );
  }

  if (
    bruto === "AMANHA" ||
    bruto === "AMANHÃ"
  ) {
    return dataComDeslocamento(
      1,
    );
  }

  const iso =
    bruto.match(
      /^(\d{4})-(\d{1,2})-(\d{1,2})$/,
    );

  if (
    iso
  ) {
    return dataIso({
      ano:
        Number(
          iso[1],
        ),
      mes:
        Number(
          iso[2],
        ),
      dia:
        Number(
          iso[3],
        ),
    }) || fallback;
  }

  const br =
    bruto.match(
      /^(\d{1,2})[\/-](\d{1,2})(?:[\/-](\d{2}|\d{4}))?$/,
    );

  if (
    br
  ) {
    const resultado =
      dataIso({
        ano:
          anoCompleto(
            br[3],
          ),
        mes:
          Number(
            br[2],
          ),
        dia:
          Number(
            br[1],
          ),
      });

    return resultado || fallback;
  }

  return fallback;
}

function normalizarHora(
  valor,
) {
  const match =
    texto(
      valor,
      40,
    ).match(
      /^(\d{1,2})(?::(\d{2}))?$/,
    );

  if (
    !match
  ) {
    return "";
  }

  const hora =
    Number(
      match[1],
    );

  const minuto =
    Number(
      match[2] ||
      0,
    );

  if (
    hora < 0 ||
    hora > 23 ||
    minuto < 0 ||
    minuto > 59
  ) {
    return "";
  }

  return (
    `${String(
      hora,
    ).padStart(
      2,
      "0",
    )}:` +
    `${String(
      minuto,
    ).padStart(
      2,
      "0",
    )}`
  );
}


function extrairHorasTexto(
  mensagem,
) {
  const resultado = [];

  const original =
    texto(
      mensagem,
      3000,
    );

  const regex =
    /(?:^|\s)(?:às|as)?\s*(\d{1,2})(?::(\d{2}))?\s*(?:h(?:oras?)?)?(?=\s|[.,!?;]|$)/gi;

  let match;

  while (
    (
      match =
        regex.exec(
          original,
        )
    ) !== null
  ) {
    const hora =
      Number(
        match[1],
      );

    const minuto =
      Number(
        match[2] ||
        0,
      );

    if (
      hora >= 0 &&
      hora <= 23 &&
      minuto >= 0 &&
      minuto <= 59
    ) {
      resultado.push(
        `${String(
          hora,
        ).padStart(
          2,
          "0",
        )}:${String(
          minuto,
        ).padStart(
          2,
          "0",
        )}`,
      );
    }
  }

  return resultado;
}


function extrairDatasTexto(
  mensagem,
) {
  const original =
    texto(
      mensagem,
      3000,
    );

  const n =
    normalizar(
      original,
    );

  const encontrados = [];

  const regex =
    /\b(\d{1,2})[\/-](\d{1,2})(?:[\/-](\d{2}|\d{4}))?\b/g;

  let match;

  while (
    (
      match =
        regex.exec(
          original,
        )
    ) !== null
  ) {
    const resolvida =
      resolverData(
        `${match[1]}/${match[2]}${match[3] ? `/${match[3]}` : ""}`,
      );

    if (
      resolvida
    ) {
      encontrados.push({
        indice:
          match.index,
        valor:
          resolvida,
      });
    }
  }

  const hojeIndice =
    n.search(
      /\bhoje\b/,
    );

  if (
    hojeIndice >= 0
  ) {
    encontrados.push({
      indice:
        hojeIndice,
      valor:
        "HOJE",
    });
  }

  const amanhaIndice =
    n.search(
      /\bamanha\b/,
    );

  if (
    amanhaIndice >= 0
  ) {
    encontrados.push({
      indice:
        amanhaIndice,
      valor:
        "AMANHA",
    });
  }

  if (
    encontrados.length === 0
  ) {
    const diasSemana = [
      {
        regex:
          /\bdomingo(?:-feira)?\b/,
        indice:
          0,
      },
      {
        regex:
          /\bsegunda(?:-feira)?\b/,
        indice:
          1,
      },
      {
        regex:
          /\bterca(?:-feira)?\b/,
        indice:
          2,
      },
      {
        regex:
          /\bquarta(?:-feira)?\b/,
        indice:
          3,
      },
      {
        regex:
          /\bquinta(?:-feira)?\b/,
        indice:
          4,
      },
      {
        regex:
          /\bsexta(?:-feira)?\b/,
        indice:
          5,
      },
      {
        regex:
          /\bsabado\b/,
        indice:
          6,
      },
    ];

    for (
      const diaSemana of
        diasSemana
    ) {
      const indiceTexto =
        n.search(
          diaSemana.regex,
        );

      if (
        indiceTexto >= 0
      ) {
        encontrados.push({
          indice:
            indiceTexto,
          valor:
            dataProximoDiaSemana(
              diaSemana.indice,
            ),
        });

        break;
      }
    }
  }

  return encontrados
    .sort(
      (a, b) =>
        a.indice - b.indice,
    )
    .map(
      (item) =>
        item.valor,
    );
}


function extrairDataTexto(
  mensagem,
) {
  return (
    extrairDatasTexto(
      mensagem,
    )[0] ||
    ""
  );
}

function extrairPacienteFallback(
  mensagem,
) {
  const original =
    texto(
      mensagem,
      3000,
    );

  const limiteTemporal =
    String.raw`(?:de\s+hoje|de\s+amanh[ãa]|do\s+dia\s+\d{1,2}[\/-]\d{1,2}(?:[\/-]\d{2,4})?|de\s+\d{1,2}[\/-]\d{1,2}(?:[\/-]\d{2,4})?|dia\s+\d{1,2}[\/-]\d{1,2}(?:[\/-]\d{2,4})?|hoje|amanh[ãa]|às|as|para\s+\d|para\s+avalia|para\s+consulta|para\s+retorno|com\s+(?:a\s+)?profissional)`;

  const padroes = [
    new RegExp(
      String.raw`\bpaciente\s+(.+?)(?=\s+${limiteTemporal}|[,.!?;]|$)`,
      "i",
    ),
    new RegExp(
      String.raw`\batendimento\s+(?:do|da)\s+(.+?)(?=\s+${limiteTemporal}|[,.!?;]|$)`,
      "i",
    ),
    new RegExp(
      String.raw`\bconsulta\s+(?:do|da)\s+(.+?)(?=\s+${limiteTemporal}|[,.!?;]|$)`,
      "i",
    ),
    /\b(?:agende|agenda|marque|marcar|coloque|coloca|encaixe|encaixa)\s+(?:o\s+|a\s+)?(.+?)(?=\s+(?:hoje|amanh[ãa]|no\s+primeiro|na\s+primeira|às|as|para\s+|com\s+)|[,.!?;]|$)/i,
  ];

  for (
    const padrao of padroes
  ) {
    const match =
      original.match(
        padrao,
      );

    if (
      match?.[1]
    ) {
      return texto(
        match[1],
        200,
      );
    }
  }

  return "";
}

function extrairProfissionalFallback(
  mensagem,
) {
  const match =
    texto(
      mensagem,
      3000,
    ).match(
      /\b(?:com\s+(?:a\s+)?profissional|profissional\s*:?)\s+(.+?)(?=[.!?;]|$)/i,
    );

  return texto(
    match?.[1],
    200,
  );
}


function extrairProcedimentoFallback(
  mensagem,
) {
  const match =
    texto(
      mensagem,
      3000,
    ).match(
      /\bpara\s+(.+?)(?=\s+com\s+(?:a\s+)?profissional|[.!?;]|$)/i,
    );

  const valor =
    texto(
      match?.[1],
      300,
    ).replace(
      /^(uma|um)\s+/i,
      "",
    );

  if (
    /^(?:\d{1,2})(?::\d{2})?$/.test(
      valor,
    )
  ) {
    return "";
  }

  return valor;
}


function detectarIntencaoFallback(
  mensagem,
) {
  const n =
    normalizar(
      mensagem,
    );

  if (
    /\b(reagend|remarc|mova|mover|troque o horario|trocar o horario)\w*/.test(
      n,
    )
  ) {
    return "REAGENDAR";
  }

  if (
    /\b(cancel|desmarc)\w*/.test(
      n,
    ) &&
    /\b(agenda|agendamento|consulta|atendimento|paciente)\b/.test(
      n,
    )
  ) {
    return "CANCELAR";
  }

  if (
    /\b(confirmar presenca|confirme a presenca|marcar como confirmado|confirmar atendimento)\b/.test(
      n,
    )
  ) {
    return "CONFIRMAR_PRESENCA";
  }


  if (
    /\b(conclu|finaliz|atendid)\w*/.test(
      n,
    )
  ) {
    return "MARCAR_ATENDIDO";
  }

  if (
    /\b(horarios? livres?|horarios? disponiveis?|disponibilidade|vagas? livres?)\b/.test(
      n,
    ) ||
    /\b(consegue|pode|da para|tem como)\b[\s\S]{0,35}\batender\b/.test(
      n,
    ) ||
    /\btem\b[\s\S]{0,25}\b(horario|vaga)\b/.test(
      n,
    ) ||
    /\b(encaixe|encaixar|encaixa)\b/.test(
      n,
    )
  ) {
    return "HORARIOS_LIVRES";
  }

  if (
    /\b(agende|agendar|marque|marcar)\b/.test(
      n,
    ) ||
    (
      /\b(coloca|coloque|inclua)\b/.test(
        n,
      ) &&
      /\b(horario|agenda|atendimento|consulta|paciente|ele|ela)\b/.test(
        n,
      )
    )
  ) {
    return "CRIAR";
  }

  if (
    /\b(agenda|agendamentos|consultas|atendimentos)\b/.test(
      n,
    )
  ) {
    return "LISTAR_AGENDA";
  }

  return "OUTRO";
}


function pareceAgenda(
  mensagem,
) {
  const n =
    normalizar(
      mensagem,
    );

  return /\b(agenda|agend|reagend|remarc|desmarc|horario|horarios|disponibilidade|marque|marcar|consulta|atendimento|atender|encaix|vaga|livre|proxim|confirmar presenca|conclu|finaliz|atendid)\w*/.test(
    n,
  );
}


async function chamarOllamaJson({
  sistema,
  usuario,
}) {
  validarPoliticaMa();

  const base =
    texto(
      process.env.OLLAMA_BASE_URL ||
      "http://127.0.0.1:11434",
      500,
    ).replace(
      /\/+$/,
      "",
    );

  const controller =
    new AbortController();

  const timeout =
    setTimeout(
      () =>
        controller.abort(),
      120000,
    );

  try {
    const resposta =
      await fetch(
        `${base}/api/chat`,
        {
          method:
            "POST",

          signal:
            controller.signal,

          headers: {
            "Content-Type":
              "application/json",
          },

          body:
            JSON.stringify({
              model:
                process.env.MA_PLANNER_MODEL ||
                process.env.OLLAMA_MODEL ||
                "qwen2.5:1.5b-instruct",

              stream:
                false,

              format:
                "json",

              keep_alive:
                "2h",

              messages: [
                {
                  role:
                    "system",

                  content:
                    sistema,
                },
                {
                  role:
                    "user",

                  content:
                    usuario,
                },
              ],

              options: {
                temperature:
                  0,

                top_p:
                  0.8,

                num_ctx:
                  4096,

                num_predict:
                  700,
              },
            }),
        },
      );

    if (
      !resposta.ok
    ) {
      throw new Error(
        `MA_OLLAMA_HTTP_${resposta.status}`,
      );
    }

    const dados =
      await resposta.json();

    const conteudo =
      texto(
        dados?.message?.content,
        16000,
      );

    if (
      !conteudo
    ) {
      throw new Error(
        "MA_OLLAMA_RESPOSTA_VAZIA",
      );
    }

    return JSON.parse(
      conteudo,
    );
  } finally {
    clearTimeout(
      timeout,
    );
  }
}


function schemaVazio() {
  return {
    intencao:
      "OUTRO",

    pacienteNome:
      "",

    profissionalNome:
      "",

    procedimento:
      "",

    data:
      "",

    hora:
      "",

    dataOrigem:
      "",

    horaOrigem:
      "",

    novaData:
      "",

    novaHora:
      "",

    periodo:
      "",

    motivo:
      "",

    escopo:
      "",

    duracaoMinutos:
      null,
  };
}


function limparInterpretacao(
  bruto,
) {
  const resultado =
    schemaVazio();

  const intencao =
    texto(
      bruto?.intencao,
      80,
    ).toUpperCase();

  resultado.intencao =
    INTENCOES.has(
      intencao,
    )
      ? intencao
      : "OUTRO";

  for (
    const campo of [
      "pacienteNome",
      "profissionalNome",
      "procedimento",
      "data",
      "hora",
      "dataOrigem",
      "horaOrigem",
      "novaData",
      "novaHora",
      "periodo",
      "motivo",
      "escopo",
    ]
  ) {
    resultado[campo] =
      texto(
        bruto?.[campo],
        500,
      );
  }

  const duracao =
    Number(
      bruto?.duracaoMinutos,
    );

  if (
    Number.isFinite(
      duracao,
    ) &&
    duracao >= 5 &&
    duracao <= 480
  ) {
    resultado.duracaoMinutos =
      Math.round(
        duracao,
      );
  }

  return resultado;
}


function valorApareceNaMensagem(
  valor,
  mensagem,
) {
  const alvo =
    normalizar(
      valor,
    );

  if (!alvo) {
    return false;
  }

  const atual =
    normalizar(
      mensagem,
    );

  const tokens =
    alvo
      .split(/\s+/)
      .filter(
        (item) =>
          item.length >= 3,
      );

  return tokens.some(
    (item) =>
      atual.includes(
        item,
      ),
  );
}


function horaUnicaDestinoReagendamento(
  mensagem,
) {
  const n =
    normalizar(
      mensagem,
    );

  return /\b(para|pras?|pro|muda|mude|troca|troque|coloca|coloque|deixa|deixe|passa|passe|ajusta|ajuste)\b/.test(
    n,
  ) &&
    !/\b(de|do|da)\s+(?:hoje|amanha|dia\s+\d{1,2}[\/-]\d{1,2}|\d{1,2}[\/-]\d{1,2})\b/.test(
      n,
    );
}


function aplicarDominanciaDoTurnoAtual(
  resultado,
  mensagem,
) {
  const r = {
    ...resultado,
  };

  const explicita =
    detectarIntencaoFallback(
      mensagem,
    );

  const n =
    normalizar(
      mensagem,
    );

  const datasMensagem =
    extrairDatasTexto(
      mensagem,
    );

  const horasMensagem =
    extrairHorasTexto(
      mensagem,
    )
      .map(
        normalizarHora,
      )
      .filter(Boolean);

  if (
    explicita &&
    explicita !== "OUTRO"
  ) {
    r.intencao =
      explicita;
  }

  if (
    r.intencao === "LISTAR_AGENDA"
  ) {
    r.dataOrigem = "";
    r.horaOrigem = "";
    r.novaData = "";
    r.novaHora = "";
    r.motivo = "";
    r.hora = "";

    if (
      datasMensagem.length
    ) {
      r.data =
        datasMensagem[0];
    }

    if (
      /\bproxim\w*\b/.test(
        n,
      )
    ) {
      r.periodo =
        "PROXIMOS";
      r.data = "";
    }

    if (
      r.pacienteNome &&
      !valorApareceNaMensagem(
        r.pacienteNome,
        mensagem,
      )
    ) {
      r.pacienteNome = "";
    }
  }

  if (
    r.intencao === "HORARIOS_LIVRES"
  ) {
    r.dataOrigem = "";
    r.horaOrigem = "";
    r.novaData = "";
    r.novaHora = "";
    r.motivo = "";

    if (
      datasMensagem.length
    ) {
      r.data =
        datasMensagem[0];
    }
  }

  if (
    r.intencao === "CRIAR"
  ) {
    r.dataOrigem = "";
    r.horaOrigem = "";
    r.novaData = "";
    r.novaHora = "";
    r.motivo = "";

    if (
      datasMensagem.length
    ) {
      r.data =
        datasMensagem[0];
    }

    if (
      horasMensagem.length
    ) {
      r.hora =
        horasMensagem[0];
    }
  }

  if (
    r.intencao === "REAGENDAR"
  ) {
    r.data = "";
    r.hora = "";
    r.periodo = "";
    r.motivo = "";

    if (
      datasMensagem.length >= 2
    ) {
      r.dataOrigem =
        datasMensagem[0];
      r.novaData =
        datasMensagem.at(-1);
    } else if (
      datasMensagem.length === 1
    ) {
      if (
        horaUnicaDestinoReagendamento(
          mensagem,
        ) &&
        mensagemReferenciaContexto(
          mensagem,
        )
      ) {
        r.novaData =
          datasMensagem[0];
      } else {
        r.dataOrigem =
          datasMensagem[0];
      }
    }

    if (
      horasMensagem.length >= 2
    ) {
      r.horaOrigem =
        horasMensagem[0];
      r.novaHora =
        horasMensagem.at(-1);
    } else if (
      horasMensagem.length === 1
    ) {
      if (
        horaUnicaDestinoReagendamento(
          mensagem,
        )
      ) {
        r.novaHora =
          horasMensagem[0];
      } else {
        r.horaOrigem =
          horasMensagem[0];
      }
    }
  }

  if (
    [
      "CANCELAR",
      "CONFIRMAR_PRESENCA",
      "MARCAR_ATENDIDO",
    ].includes(
      r.intencao,
    )
  ) {
    r.data = "";
    r.hora = "";
    r.novaData = "";
    r.novaHora = "";
    r.periodo = "";

    /*
     * REGRA ABSOLUTA:
     * data/hora explicitamente ditadas no turno atual
     * SEMPRE vencem IA, histórico e contexto anterior.
     */
    if (
      datasMensagem.length
    ) {
      r.dataOrigem =
        datasMensagem[0];
    }

    if (
      horasMensagem.length
    ) {
      r.horaOrigem =
        horasMensagem[0];
    }
  }

  return r;
}

function aplicarFallbacks(
  resultado,
  mensagem,
) {
  const r = {
    ...resultado,
  };

  if (
    !INTENCOES.has(
      r.intencao,
    ) ||
    r.intencao === "OUTRO"
  ) {
    r.intencao =
      detectarIntencaoFallback(
        mensagem,
      );
  }

  if (
    !r.pacienteNome
  ) {
    r.pacienteNome =
      extrairPacienteFallback(
        mensagem,
      );
  }

  if (
    !r.profissionalNome
  ) {
    r.profissionalNome =
      extrairProfissionalFallback(
        mensagem,
      );
  }

  if (
    r.intencao === "CRIAR" &&
    !r.procedimento
  ) {
    r.procedimento =
      extrairProcedimentoFallback(
        mensagem,
      );
  }

  const dataTexto =
    extrairDataTexto(
      mensagem,
    );

  const horas =
    extrairHorasTexto(
      mensagem,
    );

  if (
    r.intencao === "CRIAR"
  ) {
    r.data =
      r.data ||
      dataTexto;

    r.hora =
      normalizarHora(
        r.hora,
      ) ||
      horas[0] ||
      "";
  }

  if (
    [
      "REAGENDAR",
      "CANCELAR",
      "CONFIRMAR_PRESENCA",
      "MARCAR_ATENDIDO",
    ].includes(
      r.intencao,
    )
  ) {
    r.dataOrigem =
      r.dataOrigem ||
      dataTexto;

    r.horaOrigem =
      normalizarHora(
        r.horaOrigem,
      ) ||
      horas[0] ||
      "";
  }

  if (
    r.intencao === "REAGENDAR"
  ) {
    r.novaHora =
      normalizarHora(
        r.novaHora,
      ) ||
      horas[1] ||
      "";
  }

  if (
    [
      "LISTAR_AGENDA",
      "HORARIOS_LIVRES",
    ].includes(
      r.intencao,
    )
  ) {
    r.data =
      r.data ||
      dataTexto;
  }

  const n =
    normalizar(
      mensagem,
    );

  if (
    !r.periodo
  ) {
    if (
      /\bfim\s+da\s+tarde\b/.test(
        n,
      )
    ) {
      r.periodo =
        "FIM_TARDE";
    } else if (
      /\bmanha\b/.test(
        n,
      )
    ) {
      r.periodo =
        "MANHA";
    } else if (
      /\btarde\b/.test(
        n,
      )
    ) {
      r.periodo =
        "TARDE";
    } else if (
      /\bnoite\b/.test(
        n,
      )
    ) {
      r.periodo =
        "NOITE";
    }
  }

  if (
    r.intencao === "HORARIOS_LIVRES"
  ) {
    const horasMensagem =
      extrairHorasTexto(
        mensagem,
      );

    if (
      horasMensagem.length &&
      /\b(depois\s+das?|apos\s+as?|a\s+partir\s+das?|desde\s+as?)\b/.test(
        n,
      )
    ) {
      r.hora =
        horasMensagem[0];
    }
  }

  if (
    !r.escopo &&
    /\b(meu|minha|meus|minhas)\b/.test(
      n,
    )
  ) {
    r.escopo =
      "MINHA";
  }

  return aplicarDominanciaDoTurnoAtual(
    r,
    mensagem,
  );
}


async function interpretarAgendaComIa({
  mensagem,
  historico = [],
  contextoSessao = null,
}) {
  const sistema = `Você é a camada de COMPREENSÃO SEMÂNTICA da agenda do Marcella ERP.
Você NÃO executa ações. Você apenas entende o pedido e retorna JSON válido.

Data local atual: ${hojeSaoPaulo()} (America/Sao_Paulo).

Intenções permitidas:
- CRIAR
- REAGENDAR
- CANCELAR
- CONFIRMAR_PRESENCA
- MARCAR_ATENDIDO
- LISTAR_AGENDA
- HORARIOS_LIVRES
- OUTRO

JSON obrigatório:
{
  "intencao":"OUTRO",
  "pacienteNome":"",
  "profissionalNome":"",
  "procedimento":"",
  "data":"",
  "hora":"",
  "dataOrigem":"",
  "horaOrigem":"",
  "novaData":"",
  "novaHora":"",
  "periodo":"",
  "motivo":"",
  "escopo":"",
  "duracaoMinutos":null
}

Regras:
1. Nunca invente nome, horário, data, procedimento, profissional ou motivo.
2. Para HOJE use "HOJE". Para amanhã use "AMANHA". Datas explícitas podem ser YYYY-MM-DD. Se o usuário disser apenas DD/MM, preserve DD/MM; o servidor assume o ano local atual.
3. Horários sempre HH:MM.
4. REAGENDAR: dataOrigem/horaOrigem identificam o compromisso existente; novaData/novaHora são o destino. Se a nova data não foi dita, novaData deve ficar vazia.
5. CANCELAR: motivo só se o usuário realmente informou.
5A. MARCAR_ATENDIDO: significa concluir ou finalizar um atendimento já existente. O status final é ATENDIDO. Frases como "marque como concluído", "marque como atendido", "conclua esse atendimento" e "finalize esse atendimento" pertencem a MARCAR_ATENDIDO. pacienteNome, dataOrigem e horaOrigem identificam o agendamento existente. Se esses dados estiverem omitidos na mensagem atual, use o histórico recente somente quando ele identificar de forma inequívoca um único agendamento.
6. HORARIOS_LIVRES: periodo pode ser MANHA, TARDE, FIM_TARDE, NOITE ou vazio. Se o usuário disser "depois das 15h" ou "a partir das 15h", use hora="15:00" como limite inicial.
7. "meus agendamentos" => escopo MINHA.
8. Um nome sozinho pode completar uma informação que esteja faltando no contextoSessao.
9. Não confunda o novo horário com o horário original.
10. A MENSAGEM ATUAL tem prioridade absoluta sobre historico e contexto. Historico serve apenas para preencher referencias omitidas.
11. Se a mensagem atual perguntar por agenda, atendimentos ou proximos atendimentos, classifique LISTAR_AGENDA mesmo que o historico contenha uma operacao de reagendamento/cancelamento.
12. "próximos atendimentos" => LISTAR_AGENDA com periodo "PROXIMOS".
13. Data e horário explicitamente escritos na MENSAGEM ATUAL nunca podem ser substituídos por valores do histórico.
14. "dia 26/08" é uma data explícita válida mesmo sem ano.

Exemplos:
Pedido: "Agende o paciente Diego Martins amanhã às 14:00 para avaliação odontológica."
=> {"intencao":"CRIAR","pacienteNome":"Diego Martins","profissionalNome":"","procedimento":"avaliação odontológica","data":"AMANHA","hora":"14:00","dataOrigem":"","horaOrigem":"","novaData":"","novaHora":"","periodo":"","motivo":"","escopo":"","duracaoMinutos":null}

Pedido: "Reagende o atendimento do Diego Martins de amanhã às 14:00 para 16:00."
=> {"intencao":"REAGENDAR","pacienteNome":"Diego Martins","profissionalNome":"","procedimento":"","data":"","hora":"","dataOrigem":"AMANHA","horaOrigem":"14:00","novaData":"","novaHora":"16:00","periodo":"","motivo":"","escopo":"","duracaoMinutos":null}

Pedido: "Cancele a consulta do Diego amanhã às 10:00 porque ele viajou."
=> {"intencao":"CANCELAR","pacienteNome":"Diego","profissionalNome":"","procedimento":"","data":"","hora":"","dataOrigem":"AMANHA","horaOrigem":"10:00","novaData":"","novaHora":"","periodo":"","motivo":"ele viajou","escopo":"","duracaoMinutos":null}

Pedido: "Cancele o atendimento do Diego do dia 26/08 às 16:00."
=> {"intencao":"CANCELAR","pacienteNome":"Diego","profissionalNome":"","procedimento":"","data":"","hora":"","dataOrigem":"26/08","horaOrigem":"16:00","novaData":"","novaHora":"","periodo":"","motivo":"","escopo":"","duracaoMinutos":null}

Pedido: "Marque como concluído o atendimento da Izabella do dia 26/08 às 18:00."
=> {"intencao":"MARCAR_ATENDIDO","pacienteNome":"Izabella","profissionalNome":"","procedimento":"","data":"","hora":"","dataOrigem":"26/08","horaOrigem":"18:00","novaData":"","novaHora":"","periodo":"","motivo":"","escopo":"","duracaoMinutos":null}

Pedido: "Quais horários estão livres amanhã à tarde?"
=> {"intencao":"HORARIOS_LIVRES","pacienteNome":"","profissionalNome":"","procedimento":"","data":"AMANHA","hora":"","dataOrigem":"","horaOrigem":"","novaData":"","novaHora":"","periodo":"TARDE","motivo":"","escopo":"","duracaoMinutos":null}

Pedido: "Quais são os meus agendamentos de hoje?"
=> {"intencao":"LISTAR_AGENDA","pacienteNome":"","profissionalNome":"","procedimento":"","data":"HOJE","hora":"","dataOrigem":"","horaOrigem":"","novaData":"","novaHora":"","periodo":"","motivo":"","escopo":"MINHA","duracaoMinutos":null}

Pedido: "Quais são meus próximos atendimentos?"
=> {"intencao":"LISTAR_AGENDA","pacienteNome":"","profissionalNome":"","procedimento":"","data":"","hora":"","dataOrigem":"","horaOrigem":"","novaData":"","novaHora":"","periodo":"PROXIMOS","motivo":"","escopo":"MINHA","duracaoMinutos":null}`;

  const usuario =
    JSON.stringify({
      mensagem:
        texto(
          mensagem,
          4000,
        ),

      contextoSessao:
        contextoSessao ||
        null,

      historicoRecente:
        Array.isArray(
          historico,
        )
          ? historico
              .slice(
                -10,
              )
              .map(
                (item) => ({
                  role:
                    texto(
                      item?.role,
                      20,
                    ),

                  content:
                    texto(
                      item?.content,
                      900,
                    ),
                }),
              )
          : [],
    });

  let bruto =
    null;

  try {
    bruto =
      await chamarOllamaJson({
        sistema,
        usuario,
      });
  } catch {
    bruto =
      schemaVazio();
  }

  return aplicarFallbacks(
    limparInterpretacao(
      bruto,
    ),
    mensagem,
  );
}


function mensagemReferenciaContexto(
  mensagem,
) {
  const n =
    normalizar(
      mensagem,
    );

  return /\b(esse|essa|desse|dessa|dele|dela|mesmo|mesma|atendimento|consulta|agendamento)\b/.test(
    n,
  );
}


function motivoCancelamentoInformadoNoTurno({
  motivo,
  mensagem,
}) {
  const motivoLimpo =
    texto(
      motivo,
      500,
    );

  const mensagemLimpa =
    texto(
      mensagem,
      2000,
    );

  if (
    !motivoLimpo ||
    !mensagemLimpa
  ) {
    return false;
  }

  const nMensagem =
    normalizar(
      mensagemLimpa,
    );

  const nMotivo =
    normalizar(
      motivoLimpo,
    );

  /*
   * Um comando operacional inteiro nunca e motivo.
   *
   * Ex.:
   * "Cancela o atendimento do Diego de 28/08/2026 às 14:00"
   * nao significa que este texto seja o motivo do cancelamento.
   */
  const pareceComando =
    /\b(cancel|desmarc)\w*/.test(
      nMotivo,
    ) &&
    /\b(atendimento|agendamento|consulta|horario|dia|paciente)\b/.test(
      nMotivo,
    );

  if (
    pareceComando
  ) {
    return false;
  }

  /*
   * No primeiro pedido de cancelamento, so aceitamos motivo
   * quando o usuario realmente introduziu uma justificativa.
   */
  const temMarcadorDeMotivo =
    /\b(porque|pois|devido\s+a|por\s+motivo\s+de|motivo\s*(?:e|é|:)|razao\s*(?:e|é|:)|justificativa\s*(?:e|é|:))\b/.test(
      nMensagem,
    );

  if (
    !temMarcadorDeMotivo
  ) {
    return false;
  }

  /*
   * O conteudo do motivo precisa estar efetivamente presente
   * na mensagem atual. Historico nunca pode fabricar motivo.
   */
  return valorApareceNaMensagem(
    motivoLimpo,
    mensagemLimpa,
  );
}


function aplicarContextoConversacional(
  interpretacao,
  contexto,
  mensagem,
) {
  if (!contexto) {
    return interpretacao;
  }

  const r = {
    ...interpretacao,
  };

  const explicita =
    detectarIntencaoFallback(
      mensagem,
    );

  /*
   * A intencao explicita da mensagem atual continua soberana.
   * O contexto pode completar referencias, mas NUNCA deve
   * deixar horario/data antigos do historico vencerem o
   * estado real mais recente do ERP.
   */
  if (
    explicita &&
    explicita !== "OUTRO"
  ) {
    r.intencao =
      explicita;
  }

  if (
    r.intencao === "LISTAR_AGENDA" &&
    contexto.tipo === "LISTA_AGENDA"
  ) {
    r.escopo =
      r.escopo ||
      contexto.escopo ||
      "";

    r.periodo =
      r.periodo ||
      contexto.periodo ||
      "";
  }

  if (
    [
      "REAGENDAR",
      "CANCELAR",
      "CONFIRMAR_PRESENCA",
      "MARCAR_ATENDIDO",
    ].includes(
      r.intencao,
    ) &&
    Array.isArray(
      contexto.itens,
    )
  ) {
    let candidatos =
      contexto.itens;

    /*
     * MARCAR_ATENDIDO_REFERENCIAL
     *
     * Modelos pequenos podem interpretar frases como
     * "marque como concluído" retornando incorretamente
     * pacienteNome="como concluído".
     *
     * Esse texto NÃO identifica paciente.
     *
     * Quando a conclusão é referencial, descartamos somente
     * esses falsos nomes operacionais. O contexto real da
     * agenda continua sendo a fonte do paciente/data/hora.
     */
    if (
      r.intencao ===
        "MARCAR_ATENDIDO" &&
      r.pacienteNome
    ) {
      const pacienteNormalizado =
        normalizar(
          r.pacienteNome,
        );

      if (
        /^(?:como\s+)?(?:concluid[oa]s?|atendid[oa]s?|finalizad[oa]s?)$/.test(
          pacienteNormalizado,
        ) ||
        /^(?:esse|essa|este|esta)\s+(?:atendimento|agendamento|consulta)$/.test(
          pacienteNormalizado,
        )
      ) {
        r.pacienteNome = "";
      }
    }

    if (
      r.pacienteNome
    ) {
      const alvo =
        normalizar(
          r.pacienteNome,
        );

      candidatos =
        candidatos.filter(
          (item) =>
            normalizar(
              item.pacienteNome,
            ).includes(
              alvo,
            ) ||
            alvo.includes(
              normalizar(
                item.pacienteNome,
              ),
            ),
        );
    }

    /*
     * Se o modelo devolveu um alvo textual inválido,
     * mas o contexto contém exatamente UM agendamento
     * e o turno atual é inequivocamente uma conclusão,
     * podemos usar esse único registro sem adivinhação.
     *
     * Com dois ou mais itens, esta regra NÃO escolhe nenhum.
     */
    if (
      r.intencao ===
        "MARCAR_ATENDIDO" &&
      candidatos.length === 0 &&
      contexto.itens.length === 1 &&
      /\b(conclu|finaliz|atendid)\w*/.test(
        normalizar(
          mensagem,
        ),
      )
    ) {
      candidatos =
        contexto.itens;

      r.pacienteNome =
        "";
    }

    if (
      candidatos.length === 1
    ) {
      const item =
        candidatos[0];

      const horasMensagem =
        extrairHorasTexto(
          mensagem,
        )
          .map(
            normalizarHora,
          )
          .filter(Boolean);

      const dataMensagem =
        extrairDataTexto(
          mensagem,
        );

      const referencial =
        mensagemReferenciaContexto(
          mensagem,
        );

      r.pacienteNome =
        r.pacienteNome ||
        item.pacienteNome ||
        "";

      r.profissionalNome =
        r.profissionalNome ||
        item.profissionalNome ||
        "";

      if (
        r.intencao === "REAGENDAR"
      ) {
        /*
         * "Reagende esse para 17:00": o unico horario dito
         * e DESTINO. A origem vem do ultimo estado real.
         *
         * "Reagende o de 16:30 para 17:00": com dois horarios,
         * preservamos a origem explicitamente informada.
         */
        if (
          referencial &&
          horasMensagem.length <= 1
        ) {
          r.horaOrigem =
            normalizarHora(
              item.hora,
            ) ||
            r.horaOrigem ||
            "";

          if (
            horasMensagem.length === 1 &&
            !normalizarHora(
              r.novaHora,
            )
          ) {
            r.novaHora =
              horasMensagem[0];
          }
        } else {
          r.horaOrigem =
            normalizarHora(
              r.horaOrigem,
            ) ||
            normalizarHora(
              item.hora,
            ) ||
            "";
        }

        /*
         * Para referencias como "esse", a data de origem
         * tambem deve refletir o item real corrente. Uma data
         * unica dita em "para quinta" pertence ao destino e
         * nao pode substituir a origem.
         */
        if (
          referencial &&
          contexto.tipo === "ULTIMA_ACAO_AGENDA"
        ) {
          r.dataOrigem =
            item.data ||
            r.dataOrigem ||
            "";

          if (
            dataMensagem &&
            !r.novaData &&
            !/\b(de|do|da)\b/.test(
              normalizar(
                mensagem,
              ),
            )
          ) {
            r.novaData =
              dataMensagem;
          }
        } else {
          r.dataOrigem =
            r.dataOrigem ||
            item.data ||
            "";
        }
      } else {
        /*
         * CANCELAR / CONFIRMAR_PRESENCA:
         * se o turno atual NAO informou data/hora, qualquer
         * data/hora trazida pela IA do historico e descartada.
         * O alvo e o ultimo item REAL do contexto.
         */
        if (
          dataMensagem
        ) {
          r.dataOrigem =
            dataMensagem;
        } else {
          r.dataOrigem =
            item.data ||
            r.dataOrigem ||
            "";
        }

        if (
          horasMensagem.length > 0
        ) {
          r.horaOrigem =
            horasMensagem[0];
        } else {
          r.horaOrigem =
            normalizarHora(
              item.hora,
            ) ||
            r.horaOrigem ||
            "";
        }
      }
    }
  }

  /*
   * Motivo de cancelamento precisa ser uma JUSTIFICATIVA
   * explicitamente informada no turno atual.
   *
   * Nunca aceitamos o proprio comando de cancelamento como motivo.
   */
  if (
    r.intencao === "CANCELAR" &&
    r.motivo &&
    !motivoCancelamentoInformadoNoTurno({
      motivo:
        r.motivo,
      mensagem,
    })
  ) {
    r.motivo = "";
  }

  return r;
}

function mesclarInterpretacao(
  anterior,
  nova,
) {
  const resultado = {
    ...schemaVazio(),
    ...(anterior || {}),
  };

  for (
    const [
      chave,
      valor,
    ] of Object.entries(
      nova || {},
    )
  ) {
    if (
      chave === "duracaoMinutos"
    ) {
      if (
        valor
      ) {
        resultado[chave] =
          valor;
      }

      continue;
    }

    if (
      valor !== undefined &&
      valor !== null &&
      valor !== "" &&
      !(
        chave === "intencao" &&
        valor === "OUTRO"
      )
    ) {
      resultado[chave] =
        valor;
    }
  }

  return resultado;
}


function lista(
  dados,
  campos,
) {
  if (
    Array.isArray(
      dados,
    )
  ) {
    return dados;
  }

  for (
    const campo of campos
  ) {
    if (
      Array.isArray(
        dados?.[campo],
      )
    ) {
      return dados[campo];
    }
  }

  return [];
}


async function resolverPaciente(
  request,
  nome,
) {
  const nomeLimpo =
    texto(
      nome,
      200,
    );

  if (
    !nomeLimpo
  ) {
    return {
      ok:
        false,

      mensagem:
        "Informe o paciente.",
    };
  }

  const dados =
    await api({
      request,
      metodo:
        "GET",
      caminho:
        "/api/pacientes",
      query: {
        pesquisa:
          nomeLimpo,
        pagina:
          1,
        limite:
          100,
      },
    });

  const pacientes =
    lista(
      dados,
      [
        "pacientes",
        "itens",
      ],
    );

  const alvo =
    normalizar(
      nomeLimpo,
    );

  const exatos =
    pacientes.filter(
      (item) =>
        normalizar(
          item?.nome,
        ) === alvo,
    );

  const parciais =
    pacientes.filter(
      (item) =>
        normalizar(
          item?.nome,
        ).includes(
          alvo,
        ),
    );

  const candidatos =
    exatos.length
      ? exatos
      : parciais;

  if (
    candidatos.length === 1 &&
    candidatos[0]?.id
  ) {
    return {
      ok:
        true,
      id:
        candidatos[0].id,
      nome:
        texto(
          candidatos[0].nome,
          300,
        ),
    };
  }

  if (
    candidatos.length > 1
  ) {
    return {
      ok:
        false,
      mensagem:
        `Encontrei mais de um paciente: ${candidatos
          .slice(0, 5)
          .map(
            (item) =>
              texto(
                item?.nome,
                200,
              ),
          )
          .filter(Boolean)
          .join(", ")}. Informe o nome completo.`,
    };
  }

  return {
    ok:
      false,
    mensagem:
      `Não encontrei o paciente ${nomeLimpo}.`,
  };
}


async function listarProfissionais(
  request,
) {
  const dados =
    await api({
      request,
      metodo:
        "GET",
      caminho:
        "/api/agenda/profissionais",
    });

  return lista(
    dados,
    [
      "profissionais",
      "itens",
    ],
  );
}


async function resolverProfissional(
  request,
  nome,
) {
  const profissionais =
    await listarProfissionais(
      request,
    );

  const alvo =
    normalizar(
      nome,
    );

  const exatos =
    profissionais.filter(
      (item) =>
        normalizar(
          item?.nome,
        ) === alvo,
    );

  const parciais =
    profissionais.filter(
      (item) =>
        normalizar(
          item?.nome,
        ).includes(
          alvo,
        ),
    );

  const candidatos =
    exatos.length
      ? exatos
      : parciais;

  if (
    candidatos.length === 1 &&
    candidatos[0]?.id
  ) {
    return {
      ok:
        true,
      id:
        candidatos[0].id,
      nome:
        texto(
          candidatos[0].nome,
          300,
        ),
      perfil:
        texto(
          candidatos[0].perfil,
          80,
        ).toUpperCase(),
    };
  }

  if (
    candidatos.length > 1
  ) {
    return {
      ok:
        false,
      mensagem:
        `Encontrei mais de um profissional: ${candidatos
          .slice(0, 5)
          .map(
            (item) =>
              texto(
                item?.nome,
                200,
              ),
          )
          .filter(Boolean)
          .join(", ")}. Informe o nome completo.`,
    };
  }

  return {
    ok:
      false,
    mensagem:
      `Não encontrei o profissional ${texto(
        nome,
        200,
      )}.`,
  };
}


function horaLocal(
  valor,
) {
  const data =
    new Date(
      valor,
    );

  if (
    Number.isNaN(
      data.getTime(),
    )
  ) {
    return "";
  }

  return new Intl.DateTimeFormat(
    "pt-BR",
    {
      timeZone:
        "America/Sao_Paulo",
      hour:
        "2-digit",
      minute:
        "2-digit",
      hour12:
        false,
    },
  ).format(
    data,
  );
}


function dataLocal(
  valor,
) {
  const data =
    new Date(
      valor,
    );

  if (
    Number.isNaN(
      data.getTime(),
    )
  ) {
    return "";
  }

  return new Intl.DateTimeFormat(
    "en-CA",
    {
      timeZone:
        "America/Sao_Paulo",
      year:
        "numeric",
      month:
        "2-digit",
      day:
        "2-digit",
    },
  ).format(
    data,
  );
}


function statusHumano(
  valor,
) {
  const mapa = {
    AGENDADO:
      "Agendado",
    CONFIRMADO:
      "Confirmado",
    EM_ATENDIMENTO:
      "Em atendimento",
    ATENDIDO:
      "Atendido",
    FALTOU:
      "Faltou",
    CANCELADO:
      "Cancelado",
  };

  return mapa[
    texto(
      valor,
      80,
    ).toUpperCase()
  ] ||
    texto(
      valor,
      80,
    );
}


function tipoHumano(
  item,
) {
  const bruto =
    texto(
      item?.procedimento ||
      item?.titulo ||
      item?.tipo ||
      "Atendimento",
      300,
    ).replace(
      /_/g,
      " ",
    );

  return bruto
    ? bruto.charAt(0).toUpperCase() +
        bruto.slice(1).toLowerCase()
    : "Atendimento";
}


async function agendamentosPaciente(
  request,
  pacienteId,
) {
  const dados =
    await api({
      request,
      metodo:
        "GET",
      caminho:
        `/api/pacientes/${encodeURIComponent(
          pacienteId,
        )}/agendamentos`,
    });

  return lista(
    dados,
    [
      "agendamentos",
      "itens",
    ],
  );
}


async function localizarAgendamento({
  request,
  pacienteNome,
  data,
  hora,
}) {
  const paciente =
    await resolverPaciente(
      request,
      pacienteNome,
    );

  if (
    !paciente.ok
  ) {
    return paciente;
  }

  const registros =
    await agendamentosPaciente(
      request,
      paciente.id,
    );

  const candidatos =
    registros.filter(
      (item) => {
        if (
          texto(
            item?.status,
            80,
          ).toUpperCase() ===
          "CANCELADO"
        ) {
          return false;
        }

        if (
          data &&
          dataLocal(
            item?.inicio,
          ) !== data
        ) {
          return false;
        }

        if (
          hora &&
          horaLocal(
            item?.inicio,
          ) !== hora
        ) {
          return false;
        }

        return true;
      },
    );

  if (
    candidatos.length === 1
  ) {
    return {
      ok:
        true,
      paciente,
      agendamento:
        candidatos[0],
    };
  }

  if (
    candidatos.length > 1
  ) {
    const opcoes =
      candidatos
        .slice(
          0,
          6,
        )
        .map(
          (item) =>
            `• ${dataBr(
              dataLocal(
                item.inicio,
              ),
            )} às ${horaLocal(
              item.inicio,
            )} — ${tipoHumano(
              item,
            )} — ${statusHumano(
              item.status,
            )}`,
        )
        .join(
          "\n",
        );

    return {
      ok:
        false,
      mensagem:
        `Encontrei mais de um atendimento para ${paciente.nome}. Qual deles você quer usar?\n\n${opcoes}`,
    };
  }

  return {
    ok:
      false,
    mensagem:
      `Não encontrei um atendimento de ${paciente.nome}${
        data
          ? ` em ${dataBr(data)}`
          : ""
      }${
        hora
          ? ` às ${hora}`
          : ""
      }.`,
  };
}


function minutosEntre(
  inicio,
  fim,
) {
  const a =
    new Date(
      inicio,
    );
  const b =
    new Date(
      fim,
    );

  const valor =
    Math.round(
      (
        b.getTime() -
        a.getTime()
      ) /
      60000,
    );

  return Number.isFinite(
    valor,
  ) &&
    valor > 0
    ? valor
    : 30;
}


function somarMinutos(
  hora,
  quantidade,
) {
  const [
    h,
    m,
  ] =
    hora
      .split(
        ":",
      )
      .map(
        Number,
      );

  const total =
    h * 60 +
    m +
    quantidade;

  return (
    `${String(
      Math.floor(
        total / 60,
      ),
    ).padStart(
      2,
      "0",
    )}:` +
    `${String(
      total % 60,
    ).padStart(
      2,
      "0",
    )}`
  );
}


async function conflito({
  request,
  profissionalId,
  inicio,
  fim,
  ignorarId = null,
}) {
  const dados =
    await api({
      request,
      metodo:
        "GET",
      caminho:
        "/api/agenda",
      query: {
        inicio,
        fim,
        profissionalId,
      },
    });

  const agendamentos =
    lista(
      dados,
      [
        "agendamentos",
      ],
    ).filter(
      (item) =>
        item?.id !== ignorarId &&
        STATUS_OCUPAM.has(
          texto(
            item?.status,
            80,
          ).toUpperCase(),
        ),
    );

  const bloqueios =
    lista(
      dados,
      [
        "bloqueios",
      ],
    );

  if (
    agendamentos.length
  ) {
    return "Já existe outro agendamento nesse horário.";
  }

  if (
    bloqueios.length
  ) {
    return "Esse horário está bloqueado.";
  }

  return "";
}


function comandoConfirmar(
  mensagem,
) {
  return /^(confirmar(?: ação| acao)?|confirmo|confirmado|pode confirmar|pode executar|executar|sim|sim,? pode)$/i.test(
    texto(
      mensagem,
      300,
    ),
  );
}


function comandoCancelar(
  mensagem,
) {
  return /^(cancelar(?: ação| acao)?|cancelar operação|cancelar operacao|desistir|não executar|nao executar|não|nao|deixa como está|deixa como esta|deixa assim|melhor não|melhor nao|não,? deixa como está|nao,? deixa como esta)$/i.test(
    texto(
      mensagem,
      300,
    ),
  );
}


function pendenciaDoContexto(
  request,
  acaoPendenteId,
) {
  if (
    acaoPendenteId &&
    PENDENCIAS.has(
      acaoPendenteId,
    )
  ) {
    return PENDENCIAS.get(
      acaoPendenteId,
    );
  }

  const usuarioId =
    request.usuario?.id;

  const areaAtual =
    area(
      request,
    );

  const candidatos =
    [
      ...PENDENCIAS.values(),
    ].filter(
      (item) =>
        item.usuarioId === usuarioId &&
        item.area === areaAtual,
    );

  return candidatos.length === 1
    ? candidatos[0]
    : null;
}


function criarPendencia(
  request,
  dados,
) {
  const item = {
    id:
      randomUUID(),
    usuarioId:
      request.usuario?.id,
    area:
      area(
        request,
      ),
    idempotencyKey:
      randomUUID(),
    expiraEm:
      Date.now() + TTL,
    ...dados,
  };

  PENDENCIAS.set(
    item.id,
    item,
  );

  return item;
}


function respostaConfirmacao(
  item,
) {
  const linhas = [
    item.tituloConfirmacao,
    "",
    ...item.resumo,
    "",
    "Nada foi alterado ainda.",
    'Se estiver correto, responda apenas "Confirmar".',
    'Para desistir, responda "Cancelar ação".',
  ];

  return {
    tratada:
      true,
    resposta:
      linhas.join(
        "\n",
      ),
    acaoPendente: {
      id:
        item.id,
      estado:
        "AGUARDANDO_CONFIRMACAO",
    },
  };
}


async function revisarPendenciaNatural({
  request,
  mensagem,
  item,
  historico = [],
}) {
  if (
    item.tipo !== "REAGENDAR"
  ) {
    return null;
  }

  const interpretacao =
    await interpretarAgendaComIa({
      mensagem,
      historico,
      contextoSessao: {
        intencao:
          "REAGENDAR",
        pacienteNome:
          item.pacienteNome ||
          "",
        profissionalNome:
          item.profissionalNome ||
          "",
        procedimento:
          item.procedimento ||
          "",
        dataOrigem:
          item.dataOrigem ||
          "",
        horaOrigem:
          item.horaOrigem ||
          "",
        novaData:
          item.novaData ||
          "",
        novaHora:
          item.novaHora ||
          "",
      },
    });

  const novaHora =
    normalizarHora(
      interpretacao.novaHora ||
      interpretacao.hora ||
      "",
    );

  const novaData =
    resolverData(
      interpretacao.novaData,
      item.novaData,
    );

  if (
    !novaHora &&
    !novaData
  ) {
    return null;
  }

  const dataFinal =
    novaData ||
    item.novaData;

  const horaFinal =
    novaHora ||
    item.novaHora;

  const duracao =
    minutosEntre(
      item.novoInicio,
      item.novoFim,
    );

  const fimHora =
    somarMinutos(
      horaFinal,
      duracao,
    );

  const novoInicio =
    `${dataFinal}T${horaFinal}:00-03:00`;

  const novoFim =
    `${dataFinal}T${fimHora}:00-03:00`;

  const conflitoAtual =
    await conflito({
      request,
      profissionalId:
        item.profissionalId,
      inicio:
        novoInicio,
      fim:
        novoFim,
      ignorarId:
        item.agendamentoId,
    });

  if (
    conflitoAtual
  ) {
    return {
      tratada:
        true,
      resposta:
        `Não alterei a ação pendente. ${conflitoAtual}`,
      acaoPendente: {
        id:
          item.id,
        estado:
          "AGUARDANDO_CONFIRMACAO",
      },
    };
  }

  item.novaData =
    dataFinal;
  item.novaHora =
    horaFinal;
  item.novoInicio =
    novoInicio;
  item.novoFim =
    novoFim;
  item.expiraEm =
    Date.now() + TTL;

  item.resumo = [
    `• Paciente: ${item.pacienteNome}`,
    `• Profissional: ${item.profissionalNome}`,
    `• Horário atual: ${dataBr(item.dataOrigem)} às ${item.horaOrigem}`,
    `• Novo horário: ${dataBr(item.novaData)} às ${item.novaHora}`,
    `• Procedimento: ${item.procedimento}`,
  ];

  PENDENCIAS.set(
    item.id,
    item,
  );

  return respostaConfirmacao(
    item,
  );
}


async function executarPendencia({
  request,
  mensagem,
  item,
}) {
  if (
    item.usuarioId !== request.usuario?.id ||
    item.area !== area(
      request,
    )
  ) {
    PENDENCIAS.delete(
      item.id,
    );

    return {
      tratada:
        true,
      resposta:
        "Essa ação não pertence ao contexto atual e foi descartada.",
      acaoPendente:
        null,
    };
  }

  if (
    comandoCancelar(
      mensagem,
    )
  ) {
    encerrarContextoTransacional(
      request,
    );

    PENDENCIAS.delete(
      item.id,
    );

    return {
      tratada:
        true,
      resposta:
        "Ação cancelada. Nenhum dado foi alterado.",
      acaoPendente:
        null,
    };
  }

  if (
    !comandoConfirmar(
      mensagem,
    )
  ) {
    return {
      tratada:
        true,
      resposta:
        'Há uma ação aguardando confirmação. Responda "Confirmar" ou "Cancelar ação".',
      acaoPendente: {
        id:
          item.id,
        estado:
          "AGUARDANDO_CONFIRMACAO",
      },
    };
  }

  if (
    !flagAtiva(
      "MA_ASSISTENTE_WRITE_ENABLED",
    )
  ) {
    return {
      tratada:
        true,
      resposta:
        "As ações de escrita da Ma estão desativadas neste ambiente.",
      acaoPendente: {
        id:
          item.id,
        estado:
          "AGUARDANDO_CONFIRMACAO",
      },
    };
  }

  if (
    item.tipo === "CRIAR"
  ) {
    const conflitoAtual =
      await conflito({
        request,
        profissionalId:
          item.profissionalId,
        inicio:
          item.inicio,
        fim:
          item.fim,
      });

    if (
      conflitoAtual
    ) {
      PENDENCIAS.delete(
        item.id,
      );

      return {
        tratada:
          true,
        resposta:
          `Não criei o agendamento. ${conflitoAtual}`,
        acaoPendente:
          null,
      };
    }

    const criado =
      await api({
        request,
        metodo:
          "POST",
        caminho:
          "/api/agendamentos",
        idempotencyKey:
          item.idempotencyKey,
        body:
          item.body,
      });

    if (
      !criado?.id
    ) {
      return {
        tratada:
          true,
        resposta:
          "O ERP não confirmou a criação do agendamento. A Ma não informou sucesso.",
        acaoPendente: {
          id:
            item.id,
          estado:
            "AGUARDANDO_CONFIRMACAO",
        },
      };
    }

    const verificado =
      await api({
        request,
        metodo:
          "GET",
        caminho:
          `/api/agendamentos/${encodeURIComponent(
            criado.id,
          )}`,
      });

    if (
      !verificado?.id ||
      verificado.id !== criado.id
    ) {
      PENDENCIAS.delete(
        item.id,
      );

      return {
        tratada:
          true,
        resposta:
          "O ERP recebeu a criação, mas a Ma não conseguiu confirmar o registro. Verifique a agenda antes de repetir.",
        acaoPendente:
          null,
        agendaAtualizada:
          true,
      };
    }

    guardarContextoUltimaAcaoAgenda(
      request,
      {
        acao:
          "CRIADO",
        pacienteNome:
          item.pacienteNome,
        profissionalNome:
          item.profissionalNome,
        data:
          dataLocal(
            item.inicio,
          ),
        hora:
          horaLocal(
            item.inicio,
          ),
        procedimento:
          item.procedimento,
        status:
          "AGENDADO",
      },
    );

    encerrarContextoTransacional(
      request,
    );

    PENDENCIAS.delete(
      item.id,
    );

    return {
      tratada:
        true,
      resposta: [
        "Agendamento criado e confirmado no ERP.",
        "",
        ...item.resumo,
      ].join(
        "\n",
      ),
      acaoPendente:
        null,
      agendaAtualizada:
        true,
    };
  }

  if (
    item.tipo === "REAGENDAR"
  ) {
    const conflitoAtual =
      await conflito({
        request,
        profissionalId:
          item.profissionalId,
        inicio:
          item.novoInicio,
        fim:
          item.novoFim,
        ignorarId:
          item.agendamentoId,
      });

    if (
      conflitoAtual
    ) {
      PENDENCIAS.delete(
        item.id,
      );

      return {
        tratada:
          true,
        resposta:
          `Não reagendei. ${conflitoAtual}`,
        acaoPendente:
          null,
      };
    }

    const atualizado =
      await api({
        request,
        metodo:
          "PUT",
        caminho:
          `/api/agendamentos/${encodeURIComponent(
            item.agendamentoId,
          )}`,
        idempotencyKey:
          item.idempotencyKey,
        body: {
          inicio:
            item.novoInicio,
          fim:
            item.novoFim,
        },
      });

    if (
      !atualizado?.id
    ) {
      return {
        tratada:
          true,
        resposta:
          "O ERP não confirmou o reagendamento.",
        acaoPendente: {
          id:
            item.id,
          estado:
            "AGUARDANDO_CONFIRMACAO",
        },
      };
    }

    const verificado =
      await api({
        request,
        metodo:
          "GET",
        caminho:
          `/api/agendamentos/${encodeURIComponent(
            item.agendamentoId,
          )}`,
      });

    if (
      !verificado?.id ||
      dataLocal(
        verificado.inicio,
      ) !== item.novaData ||
      horaLocal(
        verificado.inicio,
      ) !== item.novaHora
    ) {
      PENDENCIAS.delete(
        item.id,
      );

      return {
        tratada:
          true,
        resposta:
          "O ERP respondeu ao reagendamento, mas a Ma não conseguiu confirmar o novo horário. Verifique a agenda antes de repetir.",
        acaoPendente:
          null,
        agendaAtualizada:
          true,
      };
    }

    guardarContextoUltimaAcaoAgenda(
      request,
      {
        acao:
          "REAGENDADO",
        pacienteNome:
          item.pacienteNome,
        profissionalNome:
          item.profissionalNome,
        data:
          item.novaData,
        hora:
          item.novaHora,
        procedimento:
          item.procedimento,
        status:
          texto(
            verificado?.status,
            80,
          ) ||
          "AGENDADO",
      },
    );

    encerrarContextoTransacional(
      request,
    );

    PENDENCIAS.delete(
      item.id,
    );

    return {
      tratada:
        true,
      resposta: [
        "Agendamento reagendado e confirmado no ERP.",
        "",
        ...item.resumo,
      ].join(
        "\n",
      ),
      acaoPendente:
        null,
      agendaAtualizada:
        true,
    };
  }

  if (
    [
      "CANCELAR",
      "CONFIRMAR_PRESENCA",
      "MARCAR_ATENDIDO",
    ].includes(
      item.tipo,
    )
  ) {
    const body =
      item.tipo === "CANCELAR"
        ? {
            status:
              "CANCELADO",
            motivoCancelamento:
              item.motivo,
          }
        : item.tipo === "MARCAR_ATENDIDO"
          ? {
              status:
                "ATENDIDO",
            }
          : {
              status:
                "CONFIRMADO",
            };

    const atualizado =
      await api({
        request,
        metodo:
          "PATCH",
        caminho:
          `/api/agendamentos/${encodeURIComponent(
            item.agendamentoId,
          )}/status`,
        idempotencyKey:
          item.idempotencyKey,
        body,
      });

    if (
      !atualizado?.id
    ) {
      return {
        tratada:
          true,
        resposta:
          "O ERP não confirmou a alteração do agendamento.",
        acaoPendente: {
          id:
            item.id,
          estado:
            "AGUARDANDO_CONFIRMACAO",
        },
      };
    }

    const verificado =
      await api({
        request,
        metodo:
          "GET",
        caminho:
          `/api/agendamentos/${encodeURIComponent(
            item.agendamentoId,
          )}`,
      });

    const esperado =
      item.tipo === "CANCELAR"
        ? "CANCELADO"
        : item.tipo === "MARCAR_ATENDIDO"
          ? "ATENDIDO"
          : "CONFIRMADO";

    if (
      texto(
        verificado?.status,
        80,
      ).toUpperCase() !== esperado
    ) {
      PENDENCIAS.delete(
        item.id,
      );

      return {
        tratada:
          true,
        resposta:
          "O ERP respondeu à alteração, mas a Ma não conseguiu confirmar o novo status. Verifique a agenda.",
        acaoPendente:
          null,
        agendaAtualizada:
          true,
      };
    }

    guardarContextoUltimaAcaoAgenda(
      request,
      {
        acao:
          item.tipo === "CANCELAR"
            ? "CANCELADO"
            : "PRESENCA_CONFIRMADA",
        pacienteNome:
          item.pacienteNome,
        profissionalNome:
          item.profissionalNome,
        data:
          item.dataOrigem,
        hora:
          item.horaOrigem,
        procedimento:
          item.procedimento,
        status:
          esperado,
      },
    );

    encerrarContextoTransacional(
      request,
    );

    PENDENCIAS.delete(
      item.id,
    );

    return {
      tratada:
        true,
      resposta: [
        item.tipo === "CANCELAR"
          ? "Agendamento cancelado e confirmado no ERP."
          : "Status do agendamento atualizado no ERP.",
        "",
        ...item.resumo,
      ].join(
        "\n",
      ),
      acaoPendente:
        null,
      agendaAtualizada:
        true,
    };
  }

  PENDENCIAS.delete(
    item.id,
  );

  return {
    tratada:
      true,
    resposta:
      "Essa ação pendente não é mais válida.",
    acaoPendente:
      null,
  };
}


async function prepararCriacao({
  request,
  dados,
}) {
  const faltam = [];

  const data =
    resolverData(
      dados.data,
    );

  const hora =
    normalizarHora(
      dados.hora,
    );

  if (
    !dados.pacienteNome
  ) {
    faltam.push(
      "paciente",
    );
  }

  if (
    !data
  ) {
    faltam.push(
      "data",
    );
  }

  if (
    !hora
  ) {
    faltam.push(
      "horário",
    );
  }

  if (
    !dados.procedimento
  ) {
    faltam.push(
      "procedimento",
    );
  }

  const perfilAtual =
    perfil(
      request,
    );

  let profissional =
    null;

  if (
    perfilAtual === "PROFISSIONAL"
  ) {
    profissional = {
      ok:
        true,
      id:
        request.usuario?.id,
      nome:
        texto(
          request.usuario?.nome ||
          "Profissional logado",
          300,
        ),
    };
  } else if (
    dados.profissionalNome
  ) {
    profissional =
      await resolverProfissional(
        request,
        dados.profissionalNome,
      );

    if (
      !profissional.ok
    ) {
      return {
        resposta:
          profissional.mensagem,
      };
    }
  } else {
    faltam.push(
      "profissional",
    );
  }

  if (
    faltam.length
  ) {
    return {
      faltam,
      dados: {
        ...dados,
        data:
          data || dados.data,
        hora:
          hora || dados.hora,
      },
    };
  }

  const paciente =
    await resolverPaciente(
      request,
      dados.pacienteNome,
    );

  if (
    !paciente.ok
  ) {
    return {
      resposta:
        paciente.mensagem,
    };
  }

  const duracao =
    dados.duracaoMinutos ||
    30;

  const fimHora =
    somarMinutos(
      hora,
      duracao,
    );

  const inicio =
    `${data}T${hora}:00-03:00`;

  const fim =
    `${data}T${fimHora}:00-03:00`;

  const conflitoAtual =
    await conflito({
      request,
      profissionalId:
        profissional.id,
      inicio,
      fim,
    });

  if (
    conflitoAtual
  ) {
    return {
      resposta:
        `Não posso preparar esse horário: ${conflitoAtual}`,
    };
  }

  const procedimento =
    texto(
      dados.procedimento,
      300,
    );

  const tipo =
    normalizar(
      procedimento,
    ).includes(
      "avaliacao",
    )
      ? "AVALIACAO"
      : normalizar(
          procedimento,
        ).includes(
          "retorno",
        )
        ? "RETORNO"
        : "PROCEDIMENTO";

  const item =
    criarPendencia(
      request,
      {
        tipo:
          "CRIAR",
        tituloConfirmacao:
          "Confirme o novo agendamento:",
        pacienteNome:
          paciente.nome,
        profissionalNome:
          profissional.nome,
        profissionalId:
          profissional.id,
        inicio,
        fim,
        resumo: [
          `• Paciente: ${paciente.nome}`,
          `• Profissional: ${profissional.nome}`,
          `• Data: ${dataBr(data)}`,
          `• Horário: ${hora}`,
          `• Procedimento: ${procedimento}`,
          `• Duração: ${duracao} min`,
        ],
        body: {
          pacienteId:
            paciente.id,
          profissionalId:
            profissional.id,
          titulo:
            procedimento,
          procedimento,
          tipo,
          status:
            "AGENDADO",
          origem:
            "MANUAL",
          inicio,
          fim,
          cor:
            "#B38B49",
        },
      },
    );

  return {
    pendencia:
      item,
  };
}


async function prepararReagendamento({
  request,
  dados,
}) {
  const dataOrigem =
    resolverData(
      dados.dataOrigem,
    );

  const horaOrigem =
    normalizarHora(
      dados.horaOrigem,
    );

  const novaData =
    resolverData(
      dados.novaData,
      dataOrigem,
    );

  const novaHora =
    normalizarHora(
      dados.novaHora,
    );

  const faltam = [];

  if (
    !dados.pacienteNome
  ) {
    faltam.push(
      "paciente",
    );
  }

  if (
    !dataOrigem
  ) {
    faltam.push(
      "data do atendimento atual",
    );
  }

  if (
    !horaOrigem
  ) {
    faltam.push(
      "horário atual",
    );
  }

  if (
    !novaHora
  ) {
    faltam.push(
      "novo horário",
    );
  }

  if (
    faltam.length
  ) {
    return {
      faltam,
      dados: {
        ...dados,
        dataOrigem:
          dataOrigem || dados.dataOrigem,
        horaOrigem:
          horaOrigem || dados.horaOrigem,
        novaData:
          novaData || dados.novaData,
        novaHora:
          novaHora || dados.novaHora,
      },
    };
  }

  const localizado =
    await localizarAgendamento({
      request,
      pacienteNome:
        dados.pacienteNome,
      data:
        dataOrigem,
      hora:
        horaOrigem,
    });

  if (
    !localizado.ok
  ) {
    return {
      resposta:
        localizado.mensagem,
    };
  }

  const agendamento =
    localizado.agendamento;

  const duracao =
    minutosEntre(
      agendamento.inicio,
      agendamento.fim,
    );

  const fimHora =
    somarMinutos(
      novaHora,
      duracao,
    );

  const novoInicio =
    `${novaData}T${novaHora}:00-03:00`;

  const novoFim =
    `${novaData}T${fimHora}:00-03:00`;

  const conflitoAtual =
    await conflito({
      request,
      profissionalId:
        agendamento.profissionalId,
      inicio:
        novoInicio,
      fim:
        novoFim,
      ignorarId:
        agendamento.id,
    });

  if (
    conflitoAtual
  ) {
    return {
      resposta:
        `Não posso preparar o reagendamento: ${conflitoAtual}`,
    };
  }

  const pacienteNome =
    texto(
      agendamento.paciente?.nome ||
      localizado.paciente.nome,
      300,
    );

  const profissionalNome =
    texto(
      agendamento.profissional?.nome ||
      "Profissional",
      300,
    );

  const item =
    criarPendencia(
      request,
      {
        tipo:
          "REAGENDAR",
        tituloConfirmacao:
          "Confirme o reagendamento:",
        agendamentoId:
          agendamento.id,
        pacienteNome,
        profissionalId:
          agendamento.profissionalId,
        profissionalNome,
        dataOrigem,
        horaOrigem,
        procedimento:
          tipoHumano(agendamento),
        novaData,
        novaHora,
        novoInicio,
        novoFim,
        resumo: [
          `• Paciente: ${pacienteNome}`,
          `• Profissional: ${profissionalNome}`,
          `• Horário atual: ${dataBr(dataOrigem)} às ${horaOrigem}`,
          `• Novo horário: ${dataBr(novaData)} às ${novaHora}`,
          `• Procedimento: ${tipoHumano(agendamento)}`,
        ],
      },
    );

  return {
    pendencia:
      item,
  };
}


async function prepararStatus({
  request,
  dados,
  tipo,
}) {
  const dataOrigem =
    resolverData(
      dados.dataOrigem,
    );

  const horaOrigem =
    normalizarHora(
      dados.horaOrigem,
    );

  const faltam = [];

  if (
    !dados.pacienteNome
  ) {
    faltam.push(
      "paciente",
    );
  }

  if (
    !dataOrigem
  ) {
    faltam.push(
      "data do atendimento",
    );
  }

  if (
    !horaOrigem
  ) {
    faltam.push(
      "horário do atendimento",
    );
  }

  if (
    tipo === "CANCELAR" &&
    !dados.motivo
  ) {
    faltam.push(
      "motivo do cancelamento",
    );
  }

  if (
    faltam.length
  ) {
    return {
      faltam,
      dados: {
        ...dados,
        dataOrigem:
          dataOrigem || dados.dataOrigem,
        horaOrigem:
          horaOrigem || dados.horaOrigem,
      },
    };
  }

  const localizado =
    await localizarAgendamento({
      request,
      pacienteNome:
        dados.pacienteNome,
      data:
        dataOrigem,
      hora:
        horaOrigem,
    });

  if (
    !localizado.ok
  ) {
    return {
      resposta:
        localizado.mensagem,
    };
  }

  const agendamento =
    localizado.agendamento;

  const pacienteNome =
    texto(
      agendamento.paciente?.nome ||
      localizado.paciente.nome,
      300,
    );

  const profissionalNome =
    texto(
      agendamento.profissional?.nome ||
      "Profissional",
      300,
    );

  const resumo = [
    `• Paciente: ${pacienteNome}`,
    `• Profissional: ${profissionalNome}`,
    `• Data: ${dataBr(dataOrigem)}`,
    `• Horário: ${horaOrigem}`,
    `• Procedimento: ${tipoHumano(agendamento)}`,
  ];

  if (
    tipo === "CANCELAR"
  ) {
    resumo.push(
      `• Motivo: ${texto(
        dados.motivo,
        500,
      )}`,
    );
  }

  const item =
    criarPendencia(
      request,
      {
        tipo,
        tituloConfirmacao:
          tipo === "CANCELAR"
            ? "Confirme o cancelamento:"
            : tipo === "MARCAR_ATENDIDO"
              ? "Confirme a conclusão do atendimento:"
              : "Confirme a presença:",
        agendamentoId:
          agendamento.id,
        motivo:
          texto(
            dados.motivo,
            500,
          ),
        resumo,
      },
    );

  return {
    pendencia:
      item,
  };
}


async function profissionalConsulta({
  request,
  nome,
}) {
  if (
    perfil(
      request,
    ) === "PROFISSIONAL"
  ) {
    return {
      ok:
        true,
      id:
        request.usuario?.id,
      nome:
        texto(
          request.usuario?.nome ||
          "Profissional logado",
          300,
        ),
    };
  }

  if (
    nome
  ) {
    return resolverProfissional(
      request,
      nome,
    );
  }

  const profissionais =
    await listarProfissionais(
      request,
    );

  const clinicos =
    profissionais.filter(
      (item) =>
        texto(
          item?.perfil,
          80,
        ).toUpperCase() ===
        "PROFISSIONAL",
    );

  if (
    clinicos.length === 1
  ) {
    return {
      ok:
        true,
      id:
        clinicos[0].id,
      nome:
        texto(
          clinicos[0].nome,
          300,
        ),
    };
  }

  return {
    ok:
      false,
    mensagem:
      "Para qual profissional você quer consultar a agenda?",
  };
}


async function listarAgendaHumana({
  request,
  dados,
}) {
  const proximos =
    texto(
      dados.periodo,
      80,
    ).toUpperCase() ===
    "PROXIMOS";

  const data =
    resolverData(
      dados.data,
      hojeSaoPaulo(),
    );

  const inicioConsulta =
    proximos
      ? `${hojeSaoPaulo()}T00:00:00-03:00`
      : `${data}T00:00:00-03:00`;

  let fimData;

  if (
    proximos
  ) {
    const limite =
      new Date(
        `${hojeSaoPaulo()}T12:00:00-03:00`,
      );

    limite.setDate(
      limite.getDate() + 30,
    );

    fimData =
      new Intl.DateTimeFormat(
        "en-CA",
        {
          timeZone:
            "America/Sao_Paulo",
          year:
            "numeric",
          month:
            "2-digit",
          day:
            "2-digit",
        },
      ).format(
        limite,
      );
  } else {
    const diaSeguinte =
      new Date(
        `${data}T12:00:00-03:00`,
      );

    diaSeguinte.setDate(
      diaSeguinte.getDate() + 1,
    );

    fimData =
      new Intl.DateTimeFormat(
        "en-CA",
        {
          timeZone:
            "America/Sao_Paulo",
          year:
            "numeric",
          month:
            "2-digit",
          day:
            "2-digit",
        },
      ).format(
        diaSeguinte,
      );
  }

  const fimConsulta =
    `${fimData}T00:00:00-03:00`;

  let respostaApi;

  if (
    dados.escopo === "MINHA"
  ) {
    respostaApi =
      await api({
        request,
        metodo:
          "GET",
        caminho:
          "/api/agenda/minha",
        query: {
          inicio:
            inicioConsulta,
          fim:
            fimConsulta,
        },
      });
  } else {
    const profissional =
      await profissionalConsulta({
        request,
        nome:
          dados.profissionalNome,
      });

    if (
      !profissional.ok
    ) {
      return {
        tratada:
          true,
        resposta:
          profissional.mensagem,
        acaoPendente:
          null,
      };
    }

    respostaApi =
      await api({
        request,
        metodo:
          "GET",
        caminho:
          "/api/agenda",
        query: {
          inicio:
            inicioConsulta,
          fim:
            fimConsulta,
          profissionalId:
            profissional.id,
        },
      });
  }

  const filtroPaciente =
    normalizar(
      dados.pacienteNome,
    );

  let agendamentos =
    lista(
      respostaApi,
      [
        "agendamentos",
      ],
    )
      .filter(
        (item) =>
          texto(
            item?.status,
            80,
          ).toUpperCase() !==
          "CANCELADO",
      )
      .filter(
        (item) =>
          !filtroPaciente ||
          normalizar(
            item.paciente?.nome,
          ).includes(
            filtroPaciente,
          ) ||
          filtroPaciente.includes(
            normalizar(
              item.paciente?.nome,
            ),
          ),
      )
      .sort(
        (a, b) =>
          new Date(
            a.inicio,
          ).getTime() -
          new Date(
            b.inicio,
          ).getTime(),
      );

  if (
    proximos
  ) {
    const agora =
      Date.now();

    agendamentos =
      agendamentos.filter(
        (item) =>
          new Date(
            item.inicio,
          ).getTime() >=
          agora,
      );
  }

  if (
    !agendamentos.length
  ) {
    return {
      tratada:
        true,
      resposta:
        proximos
          ? dados.pacienteNome
            ? `Não encontrei próximos atendimentos para ${texto(
                dados.pacienteNome,
                200,
              )}.`
            : "Não encontrei próximos atendimentos."
          : `Não encontrei agendamentos em ${dataBr(data)}.`,
      acaoPendente:
        null,
    };
  }

  const exibidos =
    agendamentos.slice(
      0,
      proximos
        ? 15
        : 50,
    );

  guardarContextoAgenda(
    request,
    {
      tipo:
        "LISTA_AGENDA",
      periodo:
        proximos
          ? "PROXIMOS"
          : "DIA",
      escopo:
        dados.escopo ||
        "",
      pacienteNome:
        dados.pacienteNome ||
        "",
      itens:
        exibidos.map(
          (item) => ({
            pacienteNome:
              texto(
                item.paciente?.nome ||
                "Paciente",
                200,
              ),
            profissionalNome:
              texto(
                item.profissional?.nome ||
                "",
                200,
              ),
            data:
              dataLocal(
                item.inicio,
              ),
            hora:
              horaLocal(
                item.inicio,
              ),
            procedimento:
              tipoHumano(
                item,
              ),
            status:
              texto(
                item.status,
                80,
              ),
          }),
        ),
    },
  );

  const linhas =
    exibidos.map(
      (item) =>
        proximos
          ? `• ${dataBr(
              dataLocal(
                item.inicio,
              ),
            )} ${horaLocal(
              item.inicio,
            )}–${horaLocal(
              item.fim,
            )} — ${texto(
              item.paciente?.nome ||
              "Paciente",
              200,
            )} — ${tipoHumano(
              item,
            )} — ${statusHumano(
              item.status,
            )}`
          : `• ${horaLocal(
              item.inicio,
            )}–${horaLocal(
              item.fim,
            )} — ${texto(
              item.paciente?.nome ||
              "Paciente",
              200,
            )} — ${tipoHumano(
              item,
            )} — ${statusHumano(
              item.status,
            )}`,
    );

  return {
    tratada:
      true,
    resposta: [
      proximos
        ? dados.pacienteNome
          ? `Próximos atendimentos de ${texto(
              dados.pacienteNome,
              200,
            )}:`
          : "Seus próximos atendimentos:"
        : `Agenda de ${dataBr(data)}:`,
      "",
      ...linhas,
    ].join(
      "\n",
    ),
    acaoPendente:
      null,
  };
}


function minutos(
  hora,
) {
  const [
    h,
    m,
  ] =
    hora
      .split(
        ":",
      )
      .map(
        Number,
      );

  return h * 60 + m;
}


function horaDeMinutos(
  valor,
) {
  return (
    `${String(
      Math.floor(
        valor / 60,
      ),
    ).padStart(
      2,
      "0",
    )}:` +
    `${String(
      valor % 60,
    ).padStart(
      2,
      "0",
    )}`
  );
}


async function horariosLivres({
  request,
  dados,
}) {
  const data =
    resolverData(
      dados.data,
      hojeSaoPaulo(),
    );

  const profissional =
    await profissionalConsulta({
      request,
      nome:
        dados.profissionalNome,
    });

  if (
    !profissional.ok
  ) {
    return {
      tratada:
        true,
      resposta:
        profissional.mensagem,
      acaoPendente:
        null,
    };
  }

  const respostaApi =
    await api({
      request,
      metodo:
        "GET",
      caminho:
        "/api/agenda",
      query: {
        inicio:
          `${data}T00:00:00-03:00`,
        fim:
          `${data}T23:59:59-03:00`,
        profissionalId:
          profissional.id,
      },
    });

  const ocupados = [];

  for (
    const item of lista(
      respostaApi,
      [
        "agendamentos",
      ],
    )
  ) {
    if (
      STATUS_OCUPAM.has(
        texto(
          item?.status,
          80,
        ).toUpperCase(),
      )
    ) {
      ocupados.push({
        inicio:
          minutos(
            horaLocal(
              item.inicio,
            ),
          ),
        fim:
          minutos(
            horaLocal(
              item.fim,
            ),
          ),
      });
    }
  }

  for (
    const item of lista(
      respostaApi,
      [
        "bloqueios",
      ],
    )
  ) {
    ocupados.push({
      inicio:
        minutos(
          horaLocal(
            item.inicio,
          ),
        ),
      fim:
        minutos(
          horaLocal(
            item.fim,
          ),
        ),
    });
  }

  const periodo =
    texto(
      dados.periodo,
      80,
    ).toUpperCase();

  let inicioPeriodo =
    8 * 60;
  let fimPeriodo =
    18 * 60;

  if (
    periodo === "MANHA"
  ) {
    inicioPeriodo =
      8 * 60;
    fimPeriodo =
      12 * 60;
  } else if (
    periodo === "TARDE"
  ) {
    inicioPeriodo =
      13 * 60;
    fimPeriodo =
      18 * 60;
  } else if (
    periodo === "FIM_TARDE"
  ) {
    inicioPeriodo =
      16 * 60;
    fimPeriodo =
      18 * 60;
  } else if (
    periodo === "NOITE"
  ) {
    inicioPeriodo =
      18 * 60;
    fimPeriodo =
      21 * 60;
  }

  const horaMinima =
    normalizarHora(
      dados.hora,
    );

  if (
    horaMinima
  ) {
    inicioPeriodo =
      Math.max(
        inicioPeriodo,
        minutos(
          horaMinima,
        ),
      );
  }

  const livres = [];

  for (
    let inicio =
      inicioPeriodo;
    inicio + 30 <= fimPeriodo;
    inicio += 30
  ) {
    const fim =
      inicio + 30;

    const ocupado =
      ocupados.some(
        (item) =>
          inicio < item.fim &&
          fim > item.inicio,
      );

    if (
      !ocupado
    ) {
      livres.push(
        horaDeMinutos(
          inicio,
        ),
      );
    }
  }

  if (
    !livres.length
  ) {
    return {
      tratada:
        true,
      resposta:
        `Não encontrei horários livres para ${profissional.nome} em ${dataBr(data)}.`,
      acaoPendente:
        null,
    };
  }

  return {
    tratada:
      true,
    resposta: [
      `Horários livres para ${profissional.nome} em ${dataBr(data)}:`,
      "",
      livres
        .map(
          (hora) =>
            `• ${hora}`,
        )
        .join(
          "\n",
        ),
      "",
      "Considerando intervalos de 30 minutos e os bloqueios existentes.",
    ].join(
      "\n",
    ),
    acaoPendente:
      null,
  };
}


function guardarSessao(
  request,
  dados,
  faltam,
) {
  SESSOES.set(
    chaveContexto(
      request,
    ),
    {
      dados,
      faltam,
      expiraEm:
        Date.now() + TTL,
    },
  );
}


function respostaFaltantes(
  dados,
  faltam,
) {
  if (
    faltam.length === 1 &&
    faltam[0] === "profissional"
  ) {
    return "Qual é o profissional responsável?";
  }

  if (
    faltam.length === 1 &&
    faltam[0] === "motivo do cancelamento"
  ) {
    return "Qual é o motivo do cancelamento?";
  }

  return `Ainda preciso de: ${faltam.join(", ")}.`;
}


async function processarInterpretacao({
  request,
  interpretacao,
}) {
  if (
    interpretacao.intencao === "CRIAR"
  ) {
    const resultado =
      await prepararCriacao({
        request,
        dados:
          interpretacao,
      });

    if (
      resultado.resposta
    ) {
      return {
        tratada:
          true,
        resposta:
          resultado.resposta,
        acaoPendente:
          null,
      };
    }

    if (
      resultado.faltam
    ) {
      guardarSessao(
        request,
        resultado.dados,
        resultado.faltam,
      );

      return {
        tratada:
          true,
        resposta:
          respostaFaltantes(
            resultado.dados,
            resultado.faltam,
          ),
        acaoPendente:
          null,
      };
    }

    SESSOES.delete(
      chaveContexto(
        request,
      ),
    );

    return respostaConfirmacao(
      resultado.pendencia,
    );
  }

  if (
    interpretacao.intencao === "REAGENDAR"
  ) {
    const resultado =
      await prepararReagendamento({
        request,
        dados:
          interpretacao,
      });

    if (
      resultado.resposta
    ) {
      return {
        tratada:
          true,
        resposta:
          resultado.resposta,
        acaoPendente:
          null,
      };
    }

    if (
      resultado.faltam
    ) {
      guardarSessao(
        request,
        resultado.dados,
        resultado.faltam,
      );

      return {
        tratada:
          true,
        resposta:
          respostaFaltantes(
            resultado.dados,
            resultado.faltam,
          ),
        acaoPendente:
          null,
      };
    }

    SESSOES.delete(
      chaveContexto(
        request,
      ),
    );

    return respostaConfirmacao(
      resultado.pendencia,
    );
  }

  if (
    [
      "CANCELAR",
      "CONFIRMAR_PRESENCA",
      "MARCAR_ATENDIDO",
    ].includes(
      interpretacao.intencao,
    )
  ) {
    const resultado =
      await prepararStatus({
        request,
        dados:
          interpretacao,
        tipo:
          interpretacao.intencao,
      });

    if (
      resultado.resposta
    ) {
      return {
        tratada:
          true,
        resposta:
          resultado.resposta,
        acaoPendente:
          null,
      };
    }

    if (
      resultado.faltam
    ) {
      guardarSessao(
        request,
        resultado.dados,
        resultado.faltam,
      );

      return {
        tratada:
          true,
        resposta:
          respostaFaltantes(
            resultado.dados,
            resultado.faltam,
          ),
        acaoPendente:
          null,
      };
    }

    SESSOES.delete(
      chaveContexto(
        request,
      ),
    );

    return respostaConfirmacao(
      resultado.pendencia,
    );
  }

  if (
    interpretacao.intencao === "LISTAR_AGENDA"
  ) {
    return listarAgendaHumana({
      request,
      dados:
        interpretacao,
    });
  }

  if (
    interpretacao.intencao === "HORARIOS_LIVRES"
  ) {
    return horariosLivres({
      request,
      dados:
        interpretacao,
    });
  }

  return null;
}


export async function interpretarAgendaParaTeste({
  mensagem,
  historico = [],
  contextoSessao = null,
}) {
  return interpretarAgendaComIa({
    mensagem,
    historico,
    contextoSessao,
  });
}


export function interpretarCorrecaoPosAcaoParaTeste({
  mensagem,
  contexto,
}) {
  return interpretarCorrecaoPosAcao({
    mensagem,
    contexto,
  });
}


export function motivoCancelamentoInformadoParaTeste({
  motivo,
  mensagem,
}) {
  return motivoCancelamentoInformadoNoTurno({
    motivo,
    mensagem,
  });
}


export function aplicarContextoConversacionalParaTeste({
  interpretacao,
  contexto,
  mensagem,
}) {
  return aplicarContextoConversacional(
    interpretacao,
    contexto,
    mensagem,
  );
}


export function extrairPacienteFallbackParaTeste(
  mensagem,
) {
  return extrairPacienteFallback(
    mensagem,
  );
}


export function detectarIntencaoFallbackParaTeste(
  mensagem,
) {
  return detectarIntencaoFallback(
    mensagem,
  );
}


export function extrairDataTextoParaTeste(
  mensagem,
) {
  return extrairDataTexto(
    mensagem,
  );
}


export function resolverDataParaTeste(
  valor,
  fallback = "",
) {
  return resolverData(
    valor,
    fallback,
  );
}


export function aplicarDominanciaDoTurnoAtualParaTeste({
  interpretacao,
  mensagem,
}) {
  return aplicarDominanciaDoTurnoAtual(
    interpretacao,
    mensagem,
  );
}


export async function processarAgendaInteligente({
  request,
  mensagem,
  acaoPendenteId = null,
  historico = [],
}) {
  limparExpirados();

  const pendencia =
    pendenciaDoContexto(
      request,
      acaoPendenteId,
    );

  if (
    pendencia &&
    (
      comandoConfirmar(
        mensagem,
      ) ||
      comandoCancelar(
        mensagem,
      )
    )
  ) {
    return executarPendencia({
      request,
      mensagem,
      item:
        pendencia,
    });
  }

  if (
    pendencia &&
    acaoPendenteId
  ) {
    const revisao =
      await revisarPendenciaNatural({
        request,
        mensagem,
        item:
          pendencia,
        historico,
      });

    if (
      revisao
    ) {
      return revisao;
    }

    return {
      tratada:
        true,
      resposta:
        'Há uma ação aguardando confirmação. Você pode corrigir o novo horário, responder "Confirmar" ou "Cancelar ação".',
      acaoPendente: {
        id:
          pendencia.id,
        estado:
          "AGUARDANDO_CONFIRMACAO",
      },
    };
  }

  const chave =
    chaveContexto(
      request,
    );

  const sessao =
    SESSOES.get(
      chave,
    ) ||
    null;

  const contextoConversa =
    contextoAgendaAtual(
      request,
    );

  /*
   * Correcao natural logo apos uma acao ja confirmada.
   * Ex.:
   * "Na verdade deixa às 17:00."
   *
   * A origem passa a ser o horario REAL que acabou de ser
   * confirmado no ERP, e nao o horario anterior da operacao.
   * Isso cria uma NOVA pendencia e exige nova confirmacao.
   */
  if (
    !sessao &&
    contextoConversa
  ) {
    const correcaoPosAcao =
      interpretarCorrecaoPosAcao({
        mensagem,
        contexto:
          contextoConversa,
      });

    if (
      correcaoPosAcao
    ) {
      return processarInterpretacao({
        request,
        interpretacao:
          correcaoPosAcao,
      });
    }
  }

  if (
    !sessao &&
    !contextoConversa &&
    !pareceAgenda(
      mensagem,
    )
  ) {
    return null;
  }

  let interpretacao =
    await interpretarAgendaComIa({
      mensagem,
      historico,
      contextoSessao:
        sessao?.dados ||
        contextoConversa ||
        null,
    });

  if (
    !sessao &&
    contextoConversa
  ) {
    interpretacao =
      aplicarContextoConversacional(
        interpretacao,
        contextoConversa,
        mensagem,
      );
  }

  if (
    sessao
  ) {
    const intencaoAtualExplicita =
      detectarIntencaoFallback(
        mensagem,
      );

    if (
      intencaoAtualExplicita !== "OUTRO" &&
      intencaoAtualExplicita !== sessao.dados?.intencao
    ) {
      /*
       * O usuario iniciou um novo pedido explicito.
       * A sessao incompleta anterior nao pode sequestrar a conversa.
       */
      SESSOES.delete(
        chave,
      );
    } else {
    const faltam =
      sessao.faltam ||
      [];

    if (
      faltam.length === 1 &&
      faltam[0] === "profissional" &&
      !interpretacao.profissionalNome
    ) {
      interpretacao.profissionalNome =
        texto(
          mensagem,
          200,
        );
    }

    if (
      faltam.length === 1 &&
      faltam[0] === "motivo do cancelamento" &&
      !interpretacao.motivo
    ) {
      interpretacao.motivo =
        texto(
          mensagem,
          500,
        );
    }

    interpretacao =
      mesclarInterpretacao(
        sessao.dados,
        interpretacao,
      );
    }
  }

  if (
    interpretacao.intencao === "OUTRO"
  ) {
    return null;
  }

  return processarInterpretacao({
    request,
    interpretacao,
  });
}
