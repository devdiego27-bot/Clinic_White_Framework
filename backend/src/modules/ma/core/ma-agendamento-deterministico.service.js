import {
  randomUUID,
} from "node:crypto";


const RASCUNHOS =
  new Map();

const PENDENCIAS =
  new Map();

const TTL =
  20 * 60 * 1000;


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
      request.areaAtiva ||
      request.headers?.[
        "x-marcellaerp-area"
      ] ||
      request.headers?.[
        "x-area-ativa"
      ] ||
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


function flagAtiva(
  nome,
) {
  return [
    "true",
    "1",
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
      process.env
        .MA_INTERNAL_API_BASE_URL ||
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


function headers(
  request,
  idempotencyKey = null,
) {
  const resultado = {
    "Content-Type":
      "application/json",
  };


  const authorization =
    texto(
      request.headers
        ?.authorization,
      5000,
    );


  if (
    authorization
  ) {
    resultado.Authorization =
      authorization;
  }


  const areaAtual =
    area(
      request,
    );


  if (
    areaAtual
  ) {
    resultado[
      "X-MarcellaERP-Area"
    ] =
      areaAtual;
  }


  if (
    idempotencyKey
  ) {
    resultado[
      "Idempotency-Key"
    ] =
      idempotencyKey;
  }


  return resultado;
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
    ] of
      Object.entries(
        query,
      )
  ) {
    if (
      valor !==
        undefined &&
      valor !==
        null &&
      valor !==
        ""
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
            headers(
              request,
              idempotencyKey,
            ),

          body:
            metodo ===
              "GET"
              ? undefined
              : JSON.stringify(
                  body ??
                  {},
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


function limparExpirados() {
  const agora =
    Date.now();


  for (
    const [
      chave,
      item,
    ] of
      RASCUNHOS
  ) {
    if (
      !item ||
      item.expiraEm <
        agora
    ) {
      RASCUNHOS.delete(
        chave,
      );
    }
  }


  for (
    const [
      chave,
      item,
    ] of
      PENDENCIAS
  ) {
    if (
      !item ||
      item.expiraEm <
        agora
    ) {
      PENDENCIAS.delete(
        chave,
      );
    }
  }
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


function comandoConfirmar(
  mensagem,
) {
  return /^(confirmar(?: acao| ação)?|confirmo|pode executar|pode fazer|executar agora|sim,? pode|sim)$/i.test(
    texto(
      mensagem,
      300,
    ),
  );
}


function comandoCancelar(
  mensagem,
) {
  return /^(cancelar(?: acao| ação)?|cancelar operacao|cancelar operação|não executar|nao executar|desistir)$/i.test(
    texto(
      mensagem,
      300,
    ),
  );
}


function ehNovoAgendamento(
  mensagem,
) {
  const n =
    normalizar(
      mensagem,
    );


  return (
    /\b(agende|agendar|marque|marcar)\b/.test(
      n,
    ) &&
    /\bpaciente\b/.test(
      n,
    )
  );
}


function extrairPaciente(
  mensagem,
) {
  const original =
    texto(
      mensagem,
      2000,
    );


  const match =
    original.match(
      /\bpaciente\s+(.+?)(?=\s+(?:hoje|amanh[ãa]|dia\s+\d{1,2}|às?\s+\d{1,2}|as\s+\d{1,2}|para\s+|com\s+(?:a\s+)?profissional\b)|[,.!?;]|$)/i,
    );


  return texto(
    match?.[1],
    200,
  );
}


function dataSaoPaulo(
  deslocamento = 0,
) {
  const agora =
    new Date();


  const partes =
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
    ).formatToParts(
      agora,
    );


  const obter =
    (
      tipo,
    ) =>
      partes.find(
        (
          item,
        ) =>
          item.type ===
          tipo,
      )?.value;


  const base =
    new Date(
      `${obter(
        "year",
      )}-${obter(
        "month",
      )}-${obter(
        "day",
      )}T12:00:00-03:00`,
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


function extrairData(
  mensagem,
) {
  const n =
    normalizar(
      mensagem,
    );


  if (
    /\bamanha\b/.test(
      n,
    )
  ) {
    return dataSaoPaulo(
      1,
    );
  }


  if (
    /\bhoje\b/.test(
      n,
    )
  ) {
    return dataSaoPaulo(
      0,
    );
  }


  const match =
    texto(
      mensagem,
      2000,
    ).match(
      /\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/,
    );


  if (
    !match
  ) {
    return "";
  }


  return (
    `${match[3]}-` +
    `${String(
      Number(
        match[2],
      ),
    ).padStart(
      2,
      "0",
    )}-` +
    `${String(
      Number(
        match[1],
      ),
    ).padStart(
      2,
      "0",
    )}`
  );
}


function extrairHora(
  mensagem,
) {
  const original =
    texto(
      mensagem,
      2000,
    );


  const match =
    original.match(
      /(?:^|\s)(?:às|as)\s+(\d{1,2})(?::(\d{2}))?(?:\s*h(?:oras?)?)?(?=\s|[.,!?;]|$)/i,
    ) ||
    original.match(
      /(?:^|\s)(\d{1,2})h(?:(\d{2}))?(?=\s|[.,!?;]|$)/i,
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


function extrairProcedimento(
  mensagem,
) {
  const original =
    texto(
      mensagem,
      2000,
    );


  const match =
    original.match(
      /\bpara\s+(.+?)(?=\s+com\s+(?:a\s+)?profissional\b|[.!?;]|$)/i,
    );


  return texto(
    match?.[1],
    300,
  ).replace(
    /^(uma|um)\s+/i,
    "",
  );
}


function extrairProfissional(
  mensagem,
) {
  const original =
    texto(
      mensagem,
      2000,
    );


  const match =
    original.match(
      /\b(?:com\s+(?:a\s+)?profissional|profissional\s*:?)\s+(.+?)(?=[.!?;]|$)/i,
    );


  return texto(
    match?.[1],
    200,
  );
}


function montarRascunho(
  mensagem,
) {
  return {
    pacienteNome:
      extrairPaciente(
        mensagem,
      ),

    profissionalNome:
      extrairProfissional(
        mensagem,
      ),

    data:
      extrairData(
        mensagem,
      ),

    hora:
      extrairHora(
        mensagem,
      ),

    procedimento:
      extrairProcedimento(
        mensagem,
      ),

    duracaoMinutos:
      30,
  };
}


function faltantes(
  item,
) {
  const lista = [];


  if (
    !item.pacienteNome
  ) {
    lista.push(
      "paciente",
    );
  }


  if (
    !item.data
  ) {
    lista.push(
      "data",
    );
  }


  if (
    !item.hora
  ) {
    lista.push(
      "horário",
    );
  }


  if (
    !item.procedimento
  ) {
    lista.push(
      "procedimento",
    );
  }


  if (
    !item.profissionalNome
  ) {
    lista.push(
      "profissional",
    );
  }


  return lista;
}


function dataBr(
  data,
) {
  const [
    ano,
    mes,
    dia,
  ] =
    String(
      data,
    ).split(
      "-",
    );


  return (
    ano &&
    mes &&
    dia
  )
    ? `${dia}/${mes}/${ano}`
    : data;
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
    h *
      60 +
    m +
    quantidade;


  return (
    `${String(
      Math.floor(
        total /
        60,
      ),
    ).padStart(
      2,
      "0",
    )}:` +
    `${String(
      total %
      60,
    ).padStart(
      2,
      "0",
    )}`
  );
}


function tipoAgendamento(
  procedimento,
) {
  const n =
    normalizar(
      procedimento,
    );


  if (
    /\bavaliacao\b/.test(
      n,
    )
  ) {
    return "AVALIACAO";
  }


  if (
    /\bretorno\b/.test(
      n,
    )
  ) {
    return "RETORNO";
  }


  if (
    /\bconsulta\b/.test(
      n,
    )
  ) {
    return "CONSULTA";
  }


  if (
    /\bmanutencao\b/.test(
      n,
    )
  ) {
    return "MANUTENCAO";
  }


  return "PROCEDIMENTO";
}


function lista(
  dados,
  nomes,
) {
  if (
    Array.isArray(
      dados,
    )
  ) {
    return dados;
  }


  for (
    const nome of nomes
  ) {
    if (
      Array.isArray(
        dados?.[nome],
      )
    ) {
      return dados[
        nome
      ];
    }
  }


  return [];
}


async function resolverPaciente(
  request,
  nome,
) {
  const dados =
    await api({
      request,

      metodo:
        "GET",

      caminho:
        "/api/pacientes",

      query: {
        pesquisa:
          nome,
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
      nome,
    );


  const exatos =
    pacientes.filter(
      (
        item,
      ) =>
        normalizar(
          item?.nome,
        ) ===
        alvo,
    );


  const parciais =
    pacientes.filter(
      (
        item,
      ) =>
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
    candidatos.length ===
      1 &&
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
    candidatos.length >
    1
  ) {
    return {
      ok:
        false,

      mensagem:
        `Encontrei mais de um paciente com esse nome: ${
          candidatos
            .slice(
              0,
              5,
            )
            .map(
              (
                item,
              ) =>
                texto(
                  item?.nome,
                  200,
                ),
            )
            .join(
              ", ",
            )
        }. Informe o nome completo.`,
    };
  }


  return {
    ok:
      false,

    mensagem:
      `Não encontrei o paciente ${texto(
        nome,
        200,
      )}.`,
  };
}


async function resolverProfissional(
  request,
  nome,
) {
  const dados =
    await api({
      request,

      metodo:
        "GET",

      caminho:
        "/api/agenda/profissionais",
    });


  const profissionais =
    lista(
      dados,
      [
        "profissionais",
        "itens",
      ],
    );


  const alvo =
    normalizar(
      nome,
    );


  const exatos =
    profissionais.filter(
      (
        item,
      ) =>
        normalizar(
          item?.nome,
        ) ===
        alvo,
    );


  const parciais =
    profissionais.filter(
      (
        item,
      ) =>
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
    candidatos.length ===
      1 &&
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
    candidatos.length >
    1
  ) {
    return {
      ok:
        false,

      mensagem:
        `Encontrei mais de um profissional: ${
          candidatos
            .slice(
              0,
              5,
            )
            .map(
              (
                item,
              ) =>
                texto(
                  item?.nome,
                  200,
                ),
            )
            .join(
              ", ",
            )
        }. Informe o nome completo.`,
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


async function verificarConflito(
  request,
  item,
) {
  const dados =
    await api({
      request,

      metodo:
        "GET",

      caminho:
        "/api/agenda",

      query: {
        inicio:
          item.inicio,

        fim:
          item.fim,

        profissionalId:
          item.profissionalId,
      },
    });


  const statusQueOcupam =
    new Set([
      "AGENDADO",
      "CONFIRMADO",
      "EM_ATENDIMENTO",
      "ATENDIDO",
    ]);


  const agendamentos =
    lista(
      dados,
      [
        "agendamentos",
      ],
    ).filter(
      (
        registro,
      ) =>
        statusQueOcupam.has(
          String(
            registro?.status ||
            "",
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
    return (
      `O horário ${item.hora} não está livre para ` +
      `${item.profissionalNome}.`
    );
  }


  if (
    bloqueios.length
  ) {
    return (
      `O horário ${item.hora} está bloqueado para ` +
      `${item.profissionalNome}.`
    );
  }


  return "";
}


async function prepararConfirmacao(
  request,
  rascunho,
) {
  const perfilAtual =
    perfil(
      request,
    );


  if (
    ![
      "ADMIN",
      "RECEPCAO",
      "PROFISSIONAL",
    ].includes(
      perfilAtual,
    )
  ) {
    return {
      tratada:
        true,

      resposta:
        "Seu perfil não possui permissão para criar agendamentos pela Ma.",

      acaoPendente:
        null,
    };
  }


  const paciente =
    await resolverPaciente(
      request,
      rascunho.pacienteNome,
    );


  if (
    !paciente.ok
  ) {
    return {
      tratada:
        true,

      resposta:
        paciente.mensagem,

      acaoPendente:
        null,
    };
  }


  const profissional =
    await resolverProfissional(
      request,
      rascunho.profissionalNome,
    );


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


  if (
    perfilAtual ===
      "PROFISSIONAL" &&
    profissional.id !==
      request.usuario?.id
  ) {
    return {
      tratada:
        true,

      resposta:
        "Seu perfil só pode criar agendamentos para a própria agenda.",

      acaoPendente:
        null,
    };
  }


  const fimHora =
    somarMinutos(
      rascunho.hora,
      rascunho.duracaoMinutos,
    );


  const item = {
    id:
      randomUUID(),

    usuarioId:
      request.usuario?.id,

    area:
      area(
        request,
      ),

    pacienteId:
      paciente.id,

    pacienteNome:
      paciente.nome,

    profissionalId:
      profissional.id,

    profissionalNome:
      profissional.nome,

    data:
      rascunho.data,

    hora:
      rascunho.hora,

    procedimento:
      rascunho.procedimento,

    inicio:
      `${rascunho.data}T${rascunho.hora}:00-03:00`,

    fim:
      `${rascunho.data}T${fimHora}:00-03:00`,

    idempotencyKey:
      randomUUID(),

    expiraEm:
      Date.now() +
      TTL,
  };


  const conflito =
    await verificarConflito(
      request,
      item,
    );


  if (
    conflito
  ) {
    return {
      tratada:
        true,

      resposta:
        conflito,

      acaoPendente:
        null,
    };
  }


  PENDENCIAS.set(
    item.id,
    item,
  );


  return {
    tratada:
      true,

    resposta: [
      "Confirme o agendamento:",
      "",
      `• Paciente: ${item.pacienteNome}`,
      `• Profissional: ${item.profissionalNome}`,
      `• Data: ${dataBr(item.data)}`,
      `• Horário: ${item.hora}`,
      `• Procedimento: ${item.procedimento}`,
      "• Duração: 30 min",
      "",
      "Nada foi alterado ainda.",
      'Para criar, responda "Confirmar ação".',
      'Para desistir, responda "Cancelar ação".',
    ].join(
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


function localizarPendente({
  request,
  acaoPendenteId,
}) {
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


  const encontrados =
    [
      ...PENDENCIAS.values(),
    ].filter(
      (
        item,
      ) =>
        item.usuarioId ===
          usuarioId &&
        item.area ===
          areaAtual,
    );


  return encontrados.length ===
    1
    ? encontrados[0]
    : null;
}


async function confirmarPendente({
  request,
  mensagem,
  item,
}) {
  if (
    item.usuarioId !==
      request.usuario?.id ||
    item.area !==
      area(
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
        "Esse agendamento pendente não pertence ao contexto atual.",

      acaoPendente:
        null,
    };
  }


  if (
    comandoCancelar(
      mensagem,
    )
  ) {
    PENDENCIAS.delete(
      item.id,
    );


    return {
      tratada:
        true,

      resposta:
        "Agendamento cancelado. Nenhum dado foi alterado.",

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
        'Há um agendamento aguardando confirmação. Responda "Confirmar ação" ou "Cancelar ação".',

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
        "As ações de escrita da Ma estão desativadas.",

      acaoPendente: {
        id:
          item.id,

        estado:
          "AGUARDANDO_CONFIRMACAO",
      },
    };
  }


  /*
   * Revalida o horário no instante da confirmação.
   */
  const conflito =
    await verificarConflito(
      request,
      item,
    );


  if (
    conflito
  ) {
    PENDENCIAS.delete(
      item.id,
    );


    return {
      tratada:
        true,

      resposta:
        `Não criei o agendamento. ${conflito}`,

      acaoPendente:
        null,
    };
  }


  let criado;


  try {
    criado =
      await api({
        request,

        metodo:
          "POST",

        caminho:
          "/api/agendamentos",

        idempotencyKey:
          item.idempotencyKey,

        body: {
          pacienteId:
            item.pacienteId,

          profissionalId:
            item.profissionalId,

          titulo:
            item.procedimento,

          procedimento:
            item.procedimento,

          tipo:
            tipoAgendamento(
              item.procedimento,
            ),

          status:
            "AGENDADO",

          origem:
            "MANUAL",

          inicio:
            item.inicio,

          fim:
            item.fim,

          cor:
            "#B38B49",
        },
      });
  } catch (
    erro
  ) {
    return {
      tratada:
        true,

      resposta:
        `Não consegui criar o agendamento: ${texto(
          erro?.message ||
          "erro operacional",
          600,
        )}`,

      acaoPendente: {
        id:
          item.id,

        estado:
          "AGUARDANDO_CONFIRMACAO",
      },
    };
  }


  /*
   * REGRA:
   * sem ID retornado = sem mensagem de sucesso.
   */
  if (
    !criado?.id
  ) {
    return {
      tratada:
        true,

      resposta:
        "O ERP não confirmou a criação. A Ma não informou sucesso.",

      acaoPendente: {
        id:
          item.id,

        estado:
          "AGUARDANDO_CONFIRMACAO",
      },
    };
  }


  let confirmado;


  try {
    confirmado =
      await api({
        request,

        metodo:
          "GET",

        caminho:
          `/api/agendamentos/${encodeURIComponent(
            criado.id,
          )}`,
      });
  } catch {
    PENDENCIAS.delete(
      item.id,
    );


    return {
      tratada:
        true,

      resposta:
        "O ERP recebeu a criação, mas a Ma não conseguiu confirmar o registro na agenda. Verifique a agenda antes de tentar novamente.",

      acaoPendente:
        null,

      agendaAtualizada:
        true,
    };
  }


  if (
    !confirmado?.id ||
    confirmado.id !==
      criado.id
  ) {
    PENDENCIAS.delete(
      item.id,
    );


    return {
      tratada:
        true,

      resposta:
        "A Ma não conseguiu confirmar o novo agendamento no ERP.",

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

    resposta: [
      "Agendamento criado e confirmado no ERP.",
      "",
      `• Paciente: ${item.pacienteNome}`,
      `• Profissional: ${item.profissionalNome}`,
      `• Data: ${dataBr(item.data)}`,
      `• Horário: ${item.hora}`,
      `• Procedimento: ${item.procedimento}`,
    ].join(
      "\n",
    ),

    acaoPendente:
      null,

    agendaAtualizada:
      true,
  };
}


export async function processarAgendamentoDeterministico({
  request,
  mensagem,
  acaoPendenteId = null,
}) {
  limparExpirados();


  const pendente =
    localizarPendente({
      request,
      acaoPendenteId,
    });


  if (
    pendente &&
    (
      acaoPendenteId ||
      comandoConfirmar(
        mensagem,
      ) ||
      comandoCancelar(
        mensagem,
      )
    )
  ) {
    return confirmarPendente({
      request,
      mensagem,
      item:
        pendente,
    });
  }


  const chave =
    chaveContexto(
      request,
    );


  let rascunho =
    RASCUNHOS.get(
      chave,
    )?.dados ||
    null;


  /*
   * Início de um novo agendamento.
   */
  if (
    !rascunho
  ) {
    if (
      !ehNovoAgendamento(
        mensagem,
      )
    ) {
      return null;
    }


    rascunho =
      montarRascunho(
        mensagem,
      );
  } else {
    /*
     * Cancelamento antes da confirmação.
     */
    if (
      comandoCancelar(
        mensagem,
      )
    ) {
      RASCUNHOS.delete(
        chave,
      );


      return {
        tratada:
          true,

        resposta:
          "Agendamento descartado. Nenhum dado foi alterado.",

        acaoPendente:
          null,
      };
    }


    const faltamAntes =
      faltantes(
        rascunho,
      );


    /*
     * Resposta natural ao pedido:
     * "Qual é o profissional responsável?"
     */
    if (
      faltamAntes.length ===
        1 &&
      faltamAntes[0] ===
        "profissional"
    ) {
      if (
        comandoConfirmar(
          mensagem,
        )
      ) {
        return {
          tratada:
            true,

          resposta:
            "Ainda preciso que você informe o profissional responsável.",

          acaoPendente:
            null,
        };
      }


      rascunho.profissionalNome =
        texto(
          mensagem,
          200,
        );
    } else if (
      ehNovoAgendamento(
        mensagem,
      )
    ) {
      rascunho =
        montarRascunho(
          mensagem,
        );
    } else {
      return null;
    }
  }


  const faltamAgora =
    faltantes(
      rascunho,
    );


  if (
    faltamAgora.length
  ) {
    RASCUNHOS.set(
      chave,
      {
        dados:
          rascunho,

        expiraEm:
          Date.now() +
          TTL,
      },
    );


    if (
      faltamAgora.length ===
        1 &&
      faltamAgora[0] ===
        "profissional"
    ) {
      return {
        tratada:
          true,

        resposta: [
          "Entendi o agendamento:",
          "",
          `• Paciente: ${rascunho.pacienteNome}`,
          `• Data: ${dataBr(rascunho.data)}`,
          `• Horário: ${rascunho.hora}`,
          `• Procedimento: ${rascunho.procedimento}`,
          "",
          "Qual é o profissional responsável?",
        ].join(
          "\n",
        ),

        acaoPendente:
          null,
      };
    }


    return {
      tratada:
        true,

      resposta:
        `Ainda preciso de: ${faltamAgora.join(
          ", ",
        )}.`,

      acaoPendente:
        null,
    };
  }


  RASCUNHOS.delete(
    chave,
  );


  return prepararConfirmacao(
    request,
    rascunho,
  );
}
