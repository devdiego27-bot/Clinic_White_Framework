import {
  processarClinica,
} from "../clinica/ma-clinica.service.js";

import {
  randomUUID,
} from "node:crypto";


const pendentes =
  new Map();

const TTL_MS =
  10 * 60 * 1000;


function normalizar(
  valor,
) {
  return String(
    valor || "",
  )
    .normalize("NFD")
    .replace(
      /[\u0300-\u036f]/g,
      "",
    )
    .toLowerCase()
    .trim();
}


function limparPendentes() {
  const agora =
    Date.now();

  for (
    const [
      id,
      item,
    ] of pendentes
  ) {
    if (
      item.expiraEm <
      agora
    ) {
      pendentes.delete(id);
    }
  }
}


function cabecalhosRequest(
  request,
) {
  const headers = {};

  /*
   * Autenticacao original do usuario.
   */
  if (
    request.headers
      ?.authorization
  ) {
    headers.authorization =
      request.headers.authorization;
  }

  /*
   * CONTEXTO OFICIAL DO MARCELLA ERP.
   *
   * O controller de pacientes utiliza:
   * X-MarcellaERP-Area
   *
   * Nunca confiamos em uma area inventada pela Ma.
   * Primeiro reutilizamos o header ja validado da
   * requisicao original. Como fallback, usamos o
   * contexto de area definido pelo backend.
   */
  const area =
    request.headers
      ?.["x-marcellaerp-area"] ||
    request.areaAtiva ||
    request.contextoClinica
      ?.areaAtiva ||
    request.usuario
      ?.areaAtiva ||
    null;

  const areaNormalizada =
    String(
      area ||
      "",
    )
      .trim()
      .toUpperCase();

  if (
    [
      "HARMONIZACAO",
      "ODONTOLOGIA",
    ].includes(
      areaNormalizada,
    )
  ) {
    headers[
      "x-marcellaerp-area"
    ] =
      areaNormalizada;
  }

  return headers;
}

async function chamarApi(
  request,
  caminho,
  opcoes = {},
) {
  const porta =
    process.env.PORT ||
    "3334";

  const metodo =
    String(
      opcoes.method ||
      "GET",
    ).toUpperCase();

  const headers =
    cabecalhosRequest(
      request,
    );

  const configuracao = {
    method:
      metodo,

    headers,
  };

  if (
    opcoes.body !==
    undefined
  ) {
    headers[
      "content-type"
    ] =
      "application/json";

    configuracao.body =
      JSON.stringify(
        opcoes.body,
      );
  }

  const resposta =
    await fetch(
      `http://127.0.0.1:${porta}/api${caminho}`,
      configuracao,
    );

  const texto =
    await resposta.text();

  let dados = null;

  try {
    dados =
      texto
        ? JSON.parse(
            texto,
          )
        : null;
  } catch {
    dados =
      texto;
  }

  if (!resposta.ok) {
    const erro =
      new Error(
        dados?.erro ||
        dados?.mensagem ||
        `HTTP_${resposta.status}`,
      );

    erro.statusCode =
      resposta.status;

    erro.dados =
      dados;

    throw erro;
  }

  return dados;
}

function partesHoje() {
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
    )
      .formatToParts(
        new Date(),
      );

  const mapa =
    Object.fromEntries(
      partes.map(
        (parte) => [
          parte.type,
          parte.value,
        ],
      ),
    );

  return {
    ano:
      Number(mapa.year),

    mes:
      Number(mapa.month),

    dia:
      Number(mapa.day),
  };
}


function pad2(
  valor,
) {
  return String(valor)
    .padStart(
      2,
      "0",
    );
}


function dataYmd(
  data,
) {
  return (
    `${data.ano}-` +
    `${pad2(data.mes)}-` +
    `${pad2(data.dia)}`
  );
}


function adicionarDias(
  data,
  quantidade,
) {
  const base =
    new Date(
      `${dataYmd(data)}` +
      "T12:00:00-03:00",
    );

  base.setUTCDate(
    base.getUTCDate() +
    quantidade,
  );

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
    )
      .formatToParts(
        base,
      );

  const mapa =
    Object.fromEntries(
      partes.map(
        (parte) => [
          parte.type,
          parte.value,
        ],
      ),
    );

  return {
    ano:
      Number(mapa.year),

    mes:
      Number(mapa.month),

    dia:
      Number(mapa.day),
  };
}


function diaSemana(
  data,
) {
  const base =
    new Date(
      `${dataYmd(data)}` +
      "T12:00:00-03:00",
    );

  return base.getUTCDay();
}


function extrairData(
  texto,
) {
  const n =
    normalizar(texto);

  const hoje =
    partesHoje();

  if (
    /\bhoje\b/.test(n)
  ) {
    return hoje;
  }

  if (
    /\bamanha\b/.test(n)
  ) {
    return adicionarDias(
      hoje,
      1,
    );
  }

  const dataExplicita =
    n.match(
      /\b(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?\b/,
    );

  if (
    dataExplicita
  ) {
    return {
      dia:
        Number(
          dataExplicita[1],
        ),

      mes:
        Number(
          dataExplicita[2],
        ),

      ano:
        Number(
          dataExplicita[3] ||
          hoje.ano,
        ),
    };
  }

  const mapaDias = {
    domingo: 0,
    segunda: 1,
    terca: 2,
    quarta: 3,
    quinta: 4,
    sexta: 5,
    sabado: 6,
  };

  for (
    const [
      nome,
      alvo,
    ] of Object.entries(
      mapaDias,
    )
  ) {
    const regex =
      new RegExp(
        `\\b${nome}(?:-feira)?\\b`,
      );

    if (
      regex.test(n)
    ) {
      const atual =
        diaSemana(
          hoje,
        );

      let diferenca =
        alvo - atual;

      if (
        diferenca <= 0
      ) {
        diferenca += 7;
      }

      return adicionarDias(
        hoje,
        diferenca,
      );
    }
  }

  return null;
}


function extrairHora(
  texto,
) {
  const n =
    normalizar(texto);

  let match =
    n.match(
      /\b(?:as|a)\s+(\d{1,2})(?::(\d{2}))?\b/,
    );

  if (!match) {
    match =
      n.match(
        /\b(\d{1,2}):(\d{2})\b/,
      );
  }

  if (!match) {
    return null;
  }

  const hora =
    Number(match[1]);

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
    return null;
  }

  return {
    hora,
    minuto,
  };
}


function extrairNomePaciente(
  texto,
) {
  const match =
    String(
      texto ||
      "",
    ).match(
      /(?:agende|agenda|agendar|marque|marca|marcar)\s+(?:o|a)?\s*([^,]+?)(?=\s+(?:para|pra|hoje|amanhã|amanha|segunda|terça|terca|quarta|quinta|sexta|sábado|sabado|domingo|às|as)\b|$)/i,
    );

  return String(
    match?.[1] ||
    "",
  )
    .trim()
    .replace(
      /^(?:o|a)\s+/i,
      "",
    )
    .replace(
      /^paciente\s+/i,
      "",
    )
    .trim();
}


function extrairProcedimento(
  texto,
) {
  const n =
    normalizar(texto);

  const lista = [
    [
      "avaliacao",
      "AVALIAÇÃO",
      "AVALIACAO",
      30,
    ],

    [
      "consulta",
      "CONSULTA",
      "CONSULTA",
      30,
    ],

    [
      "retorno",
      "RETORNO",
      "RETORNO",
      30,
    ],

    [
      "extracao",
      "EXTRAÇÃO",
      "PROCEDIMENTO",
      60,
    ],

    [
      "exodontia",
      "EXTRAÇÃO",
      "PROCEDIMENTO",
      60,
    ],

    [
      "limpeza",
      "LIMPEZA",
      "PROCEDIMENTO",
      60,
    ],

    [
      "botox",
      "BOTOX",
      "PROCEDIMENTO",
      60,
    ],

    [
      "preenchimento",
      "PREENCHIMENTO",
      "PROCEDIMENTO",
      60,
    ],

    [
      "clareamento",
      "CLAREAMENTO",
      "PROCEDIMENTO",
      60,
    ],
  ];

  for (
    const [
      busca,
      nome,
      tipo,
      duracao,
    ] of lista
  ) {
    if (
      n.includes(busca)
    ) {
      return {
        nome,
        tipo,
        duracao,
      };
    }
  }

  return null;
}


function extrairDuracao(
  texto,
) {
  const n =
    normalizar(texto);

  const match =
    n.match(
      /\b(\d{1,3})\s*(?:min|minuto|minutos)\b/,
    );

  if (!match) {
    return null;
  }

  return Number(
    match[1],
  );
}


function extrairListaPacientes(
  dados,
) {
  /*
   * A API de pacientes pode responder
   * diretamente com array ou encapsulada
   * em objetos de paginacao.
   *
   * A Ma nao assume um formato unico.
   */

  if (
    Array.isArray(
      dados,
    )
  ) {
    return dados;
  }

  if (
    !dados ||
    typeof dados !==
      "object"
  ) {
    return [];
  }

  const chavesDiretas = [
    "pacientes",
    "itens",
    "items",
    "registros",
    "resultados",
    "rows",
    "lista",
  ];

  for (
    const chave of chavesDiretas
  ) {
    if (
      Array.isArray(
        dados[chave],
      )
    ) {
      return dados[chave];
    }
  }

  /*
   * Alguns endpoints possuem:
   *
   * {
   *   data: {
   *     pacientes: [...]
   *   }
   * }
   *
   * ou estruturas equivalentes.
   */
  const chavesObjetos = [
    "data",
    "dados",
    "resultado",
    "response",
  ];

  for (
    const chave of chavesObjetos
  ) {
    if (
      dados[chave] &&
      typeof dados[chave] ===
        "object"
    ) {
      const encontrados =
        extrairListaPacientes(
          dados[chave],
        );

      if (
        encontrados.length
      ) {
        return encontrados;
      }
    }
  }

  /*
   * Ultimo fallback seguro:
   * procura um array cujos objetos tenham
   * pelo menos id e nome.
   */
  for (
    const valor of
      Object.values(dados)
  ) {
    if (
      Array.isArray(valor) &&
      valor.some(
        (item) =>
          item &&
          typeof item ===
            "object" &&
          item.id &&
          (
            item.nome ||
            item.name
          ),
      )
    ) {
      return valor;
    }
  }

  return [];
}

async function buscarPaciente(
  request,
  nome,
) {
  const nomeLimpo =
    String(
      nome || "",
    ).trim();

  const busca =
    encodeURIComponent(
      nomeLimpo,
    );

  const dados =
    await chamarApi(
      request,
      `/pacientes?pesquisa=${busca}&pagina=1&limite=100`,
    );

  const lista =
    extrairListaPacientes(
      dados,
    );

  const alvo =
    normalizar(
      nomeLimpo,
    );

  /*
   * Primeiro procura correspondencia EXATA.
   * Ex.: "Diego Martins".
   */
  const exatos =
    lista.filter(
      (paciente) =>
        normalizar(
          paciente?.nome ||
          paciente?.name,
        ) === alvo,
    );

  if (
    exatos.length
  ) {
    return exatos.slice(
      0,
      10,
    );
  }

  /*
   * Depois procura correspondencia parcial.
   * Ex.: "Diego".
   */
  return lista
    .filter(
      (paciente) =>
        normalizar(
          paciente?.nome ||
          paciente?.name,
        ).includes(
          alvo,
        ),
    )
    .slice(
      0,
      10,
    );
}

function intencaoAgendar(
  texto,
) {
  return /\b(agende|agendar|marque|marcar)\b/.test(
    normalizar(
      texto,
    ),
  );
}


function intencaoConsultarAgenda(
  texto,
) {
  const n =
    normalizar(texto);

  return (
    /\b(agenda|agendamentos)\b/.test(
      n,
    ) &&
    !intencaoAgendar(
      texto,
    )
  );
}


function confirmacao(
  texto,
) {
  return /^(sim|confirmo|confirmar|confirma|pode|ok|certo|pode agendar)$/.test(
    normalizar(
      texto,
    ),
  );
}


function cancelamento(
  texto,
) {
  return /^(nao|cancelar|cancela|deixa|desiste)$/.test(
    normalizar(
      texto,
    ),
  );
}


function periodoConsulta(
  texto,
) {
  const n =
    normalizar(texto);

  const hoje =
    partesHoje();

  if (
    /\bhoje\b/.test(n)
  ) {
    return {
      titulo:
        "hoje",

      inicio:
        `${dataYmd(hoje)}T00:00:00-03:00`,

      fim:
        `${dataYmd(hoje)}T23:59:59-03:00`,
    };
  }

  if (
    /\bamanha\b/.test(n)
  ) {
    const amanha =
      adicionarDias(
        hoje,
        1,
      );

    return {
      titulo:
        "amanhã",

      inicio:
        `${dataYmd(amanha)}T00:00:00-03:00`,

      fim:
        `${dataYmd(amanha)}T23:59:59-03:00`,
    };
  }

  if (
    /\bmes\b/.test(n)
  ) {
    const primeiro = {
      ano:
        hoje.ano,

      mes:
        hoje.mes,

      dia:
        1,
    };

    const proximo =
      hoje.mes === 12
        ? {
            ano:
              hoje.ano + 1,

            mes:
              1,

            dia:
              1,
          }
        : {
            ano:
              hoje.ano,

            mes:
              hoje.mes + 1,

            dia:
              1,
          };

    const ultimo =
      adicionarDias(
        proximo,
        -1,
      );

    return {
      titulo:
        "este mês",

      inicio:
        `${dataYmd(primeiro)}T00:00:00-03:00`,

      fim:
        `${dataYmd(ultimo)}T23:59:59-03:00`,
    };
  }

  const atual =
    diaSemana(
      hoje,
    );

  const segunda =
    adicionarDias(
      hoje,
      atual === 0
        ? -6
        : 1 - atual,
    );

  const domingo =
    adicionarDias(
      segunda,
      6,
    );

  return {
    titulo:
      "esta semana",

    inicio:
      `${dataYmd(segunda)}T00:00:00-03:00`,

    fim:
      `${dataYmd(domingo)}T23:59:59-03:00`,
  };
}


function formatarAgendamento(
  item,
) {
  const inicio =
    new Date(
      item.inicio,
    );

  const dia =
    new Intl.DateTimeFormat(
      "pt-BR",
      {
        timeZone:
          "America/Sao_Paulo",

        weekday:
          "long",

        day:
          "2-digit",

        month:
          "2-digit",
      },
    ).format(inicio);

  const hora =
    new Intl.DateTimeFormat(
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
    ).format(inicio);

  return {
    dia:
      dia.charAt(0)
        .toUpperCase() +
      dia.slice(1),

    linha:
      `• ${hora} — ` +
      `${
        item?.paciente?.nome ||
        item?.titulo ||
        "Paciente"
      }` +
      `${
        item?.procedimento
          ? ` — ${item.procedimento}`
          : ""
      }` +
      `${
        item?.status
          ? ` (${String(
              item.status,
            ).replace(
              /_/g,
              " ",
            )})`
          : ""
      }`,
  };
}


async function consultarAgenda(
  request,
  texto,
) {
  const periodo =
    periodoConsulta(
      texto,
    );

  const params =
    new URLSearchParams({
      inicio:
        periodo.inicio,

      fim:
        periodo.fim,
    });

  /*
   * PROFISSIONAL consulta a propria agenda.
   * ADMIN/RECEPCAO mantem regras do endpoint oficial.
   */
  if (
    request.usuario
      ?.perfil ===
      "PROFISSIONAL"
  ) {
    params.set(
      "profissionalId",
      String(
        request.usuario.id,
      ),
    );
  }

  const dados =
    await chamarApi(
      request,
      `/agenda?${params.toString()}`,
    );

  const lista =
    Array.isArray(
      dados?.agendamentos,
    )
      ? dados.agendamentos
      : [];

  if (!lista.length) {
    return {
      tratada:
        true,

      resposta:
        `Você não tem agendamentos ${periodo.titulo}.`,
    };
  }

  const grupos =
    new Map();

  for (
    const item of lista
  ) {
    const formatado =
      formatarAgendamento(
        item,
      );

    if (
      !grupos.has(
        formatado.dia,
      )
    ) {
      grupos.set(
        formatado.dia,
        [],
      );
    }

    grupos
      .get(
        formatado.dia,
      )
      .push(
        formatado.linha,
      );
  }

  const resposta = [
    `Sua agenda de ${periodo.titulo}:`,
  ];

  for (
    const [
      dia,
      itens,
    ] of grupos
  ) {
    resposta.push(
      "",
      dia,
      ...itens,
    );
  }

  resposta.push(
    "",
    `${lista.length} agendamento${
      lista.length === 1
        ? ""
        : "s"
    } no total.`,
  );

  return {
    tratada:
      true,

    resposta:
      resposta.join("\n"),
  };
}


function inicioFim(
  pendente,
) {
  if (
    !pendente.data ||
    !pendente.hora ||
    !pendente.duracao
  ) {
    return null;
  }

  const inicio =
    new Date(
      `${dataYmd(
        pendente.data,
      )}` +
      `T${pad2(
        pendente.hora.hora,
      )}:${pad2(
        pendente.hora.minuto,
      )}:00-03:00`,
    );

  const fim =
    new Date(
      inicio.getTime() +
      pendente.duracao *
      60000,
    );

  return {
    inicio:
      inicio.toISOString(),

    fim:
      fim.toISOString(),
  };
}


async function verificarHorario(
  request,
  pendente,
) {
  const periodo =
    inicioFim(
      pendente,
    );

  if (!periodo) {
    return null;
  }

  const params =
    new URLSearchParams({
      inicio:
        periodo.inicio,

      fim:
        periodo.fim,
    });

  if (
    pendente.profissionalId
  ) {
    params.set(
      "profissionalId",
      pendente.profissionalId,
    );
  }

  const dados =
    await chamarApi(
      request,
      `/agenda?${params.toString()}`,
    );

  const ocupados =
    (
      Array.isArray(
        dados?.agendamentos,
      )
        ? dados.agendamentos
        : []
    ).filter(
      (item) =>
        [
          "AGENDADO",
          "CONFIRMADO",
          "EM_ATENDIMENTO",
        ].includes(
          item?.status,
        ),
    );

  const bloqueios =
    Array.isArray(
      dados?.bloqueios,
    )
      ? dados.bloqueios
      : [];

  return (
    ocupados.length ===
      0 &&
    bloqueios.length ===
      0
  );
}


async function completar(
  request,
  pendente,
  texto,
) {
  pendente.data =
    pendente.data ||
    extrairData(
      texto,
    );

  pendente.hora =
    pendente.hora ||
    extrairHora(
      texto,
    );

  const proc =
    extrairProcedimento(
      texto,
    );

  if (proc) {
    pendente.procedimento =
      proc.nome;

    pendente.tipo =
      proc.tipo;

    pendente.duracao =
      pendente.duracao ||
      proc.duracao;
  }

  pendente.duracao =
    pendente.duracao ||
    extrairDuracao(
      texto,
    );

  if (
    !pendente.pacienteNome
  ) {
    pendente.pacienteNome =
      extrairNomePaciente(
        texto,
      );
  }

  if (
    pendente.pacienteNome &&
    !pendente.pacienteId
  ) {
    const encontrados =
      await buscarPaciente(
        request,
        pendente.pacienteNome,
      );

    if (
      encontrados.length ===
      1
    ) {
      pendente.pacienteId =
        String(
          encontrados[0].id,
        );

      pendente.pacienteNome =
        String(
          encontrados[0].nome,
        );

      pendente.opcoes =
        null;

    } else if (
      encontrados.length >
      1
    ) {
      pendente.opcoes =
        encontrados.map(
          (item) => ({
            id:
              String(item.id),

            nome:
              String(
                item.nome ||
                "",
              ),
          }),
        );
    }
  }

  /*
   * PROFISSIONAL agenda para si.
   * Outros perfis ainda precisam informar/selecionar profissional.
   */
  if (
    request.usuario
      ?.perfil ===
      "PROFISSIONAL"
  ) {
    pendente.profissionalId =
      String(
        request.usuario.id,
      );

    pendente.profissionalNome =
      String(
        request.usuario.nome ||
        "Profissional",
      );
  }

  pendente.expiraEm =
    Date.now() +
    TTL_MS;
}


function faltantes(
  pendente,
) {
  const lista = [];

  if (
    !pendente.pacienteId
  ) {
    lista.push(
      "paciente",
    );
  }

  if (
    !pendente.data
  ) {
    lista.push(
      "data",
    );
  }

  if (
    !pendente.hora
  ) {
    lista.push(
      "horário",
    );
  }

  if (
    !pendente.procedimento
  ) {
    lista.push(
      "procedimento",
    );
  }

  if (
    !pendente.duracao
  ) {
    lista.push(
      "duração",
    );
  }

  if (
    !pendente.profissionalId
  ) {
    lista.push(
      "profissional",
    );
  }

  return lista;
}


function resumo(
  pendente,
) {
  const itens = [];

  if (
    pendente.pacienteNome
  ) {
    itens.push(
      `• Paciente: ${pendente.pacienteNome}`,
    );
  }

  if (
    pendente.data
  ) {
    itens.push(
      `• Data: ${pad2(
        pendente.data.dia,
      )}/${pad2(
        pendente.data.mes,
      )}/${pendente.data.ano}`,
    );
  }

  if (
    pendente.hora
  ) {
    itens.push(
      `• Horário: ${pad2(
        pendente.hora.hora,
      )}:${pad2(
        pendente.hora.minuto,
      )}`,
    );
  }

  if (
    pendente.procedimento
  ) {
    itens.push(
      `• Procedimento: ${pendente.procedimento}`,
    );
  }

  if (
    pendente.duracao
  ) {
    itens.push(
      `• Duração: ${pendente.duracao} min`,
    );
  }

  if (
    pendente.profissionalNome
  ) {
    itens.push(
      `• Profissional: ${pendente.profissionalNome}`,
    );
  }

  return itens.join(
    "\n",
  );
}


async function responderPendente(
  request,
  pendente,
) {
  if (
    pendente.opcoes
      ?.length >
      1 &&
    !pendente.pacienteId
  ) {
    return {
      tratada:
        true,

      resposta:
        "Encontrei mais de um paciente:\n\n" +
        pendente.opcoes
          .map(
            (item) =>
              `• ${item.nome}`,
          )
          .join("\n") +
        "\n\nMe diga o nome completo.",

      acaoPendente: {
        id:
          pendente.id,

        estado:
          "AGUARDANDO_PACIENTE",
      },
    };
  }

  const faltam =
    faltantes(
      pendente,
    );

  if (
    faltam.length
  ) {
    const jaTenho =
      resumo(
        pendente,
      );

    return {
      tratada:
        true,

      resposta:
        (
          jaTenho
            ? "Entendi. Já tenho:\n\n" +
              jaTenho +
              "\n\n"
            : "Entendi. "
        ) +
        `Ainda preciso de: ${faltam.join(", ")}.`,

      acaoPendente: {
        id:
          pendente.id,

        estado:
          "AGUARDANDO_DADOS",
      },
    };
  }

  const disponivel =
    await verificarHorario(
      request,
      pendente,
    );

  if (
    disponivel ===
    false
  ) {
    pendente.hora =
      null;

    pendente.estado =
      "AGUARDANDO_HORARIO";

    return {
      tratada:
        true,

      resposta:
        "Esse horário já está ocupado ou bloqueado. Me diga outro horário e eu verifico.",

      acaoPendente: {
        id:
          pendente.id,

        estado:
          "AGUARDANDO_HORARIO",
      },
    };
  }

  pendente.estado =
    "AGUARDANDO_CONFIRMACAO";

  return {
    tratada:
      true,

    resposta:
      "Encontrei o paciente e o horário está disponível:\n\n" +
      resumo(
        pendente,
      ) +
      "\n\nConfirma o agendamento?",

    acaoPendente: {
      id:
        pendente.id,

      estado:
        "AGUARDANDO_CONFIRMACAO",
    },
  };
}


async function executarAgendamentoReal(
  request,
  pendente,
) {
  if (
    process.env
      .MA_SECRETARIA_AGENDA_WRITE_ENABLED !==
    "true"
  ) {
    return {
      tratada:
        true,

      resposta:
        "A criação de agendamentos pela Ma está desativada.",

      acaoPendente: {
        id:
          pendente.id,

        estado:
          pendente.estado,
      },
    };
  }


  /*
   * Idempotencia:
   * uma mesma tarefa confirmada duas vezes
   * nao deve criar dois agendamentos.
   */
  if (
    pendente.agendamentoCriadoId
  ) {
    return {
      tratada:
        true,

      resposta:
        "Esse agendamento já foi criado anteriormente pela Ma.",

      acaoPendente: {
        id:
          pendente.id,

        estado:
          "EXECUTADO",
      },

      agendamentoId:
        pendente.agendamentoCriadoId,
    };
  }


  if (
    pendente.executando
  ) {
    return {
      tratada:
        true,

      resposta:
        "O agendamento já está sendo processado. Aguarde um instante.",

      acaoPendente: {
        id:
          pendente.id,

        estado:
          "EXECUTANDO",
      },
    };
  }


  const camposFaltantes =
    faltantes(
      pendente,
    );

  if (
    camposFaltantes.length
  ) {
    return {
      tratada:
        true,

      resposta:
        `Ainda faltam dados para criar o agendamento: ${camposFaltantes.join(", ")}.`,

      acaoPendente: {
        id:
          pendente.id,

        estado:
          "AGUARDANDO_DADOS",
      },
    };
  }


  /*
   * Confere novamente imediatamente
   * antes da gravacao.
   */
  const disponivel =
    await verificarHorario(
      request,
      pendente,
    );

  if (
    disponivel ===
    false
  ) {
    pendente.hora =
      null;

    pendente.estado =
      "AGUARDANDO_HORARIO";

    return {
      tratada:
        true,

      resposta:
        "Esse horário ficou ocupado ou bloqueado antes da confirmação. Nenhum agendamento foi criado. Me informe outro horário.",

      acaoPendente: {
        id:
          pendente.id,

        estado:
          "AGUARDANDO_HORARIO",
      },
    };
  }


  const periodo =
    inicioFim(
      pendente,
    );

  if (!periodo) {
    return {
      tratada:
        true,

      resposta:
        "Não consegui montar o período do agendamento. Nada foi alterado.",

      acaoPendente: {
        id:
          pendente.id,

        estado:
          "AGUARDANDO_DADOS",
      },
    };
  }


  const payload = {
    pacienteId:
      pendente.pacienteId,

    profissionalId:
      pendente.profissionalId,

    titulo:
      pendente.procedimento ||
      "ATENDIMENTO",

    procedimento:
      pendente.procedimento ||
      null,

    tipo:
      pendente.tipo ||
      "OUTRO",

    status:
      "AGENDADO",

    origem:
      "OUTRO",

    inicio:
      periodo.inicio,

    fim:
      periodo.fim,

    sala:
      null,

    observacoes:
      "Agendamento criado pela Ma após confirmação explícita do usuário.",

    cor:
      "#C6A96B",
  };


  pendente.executando =
    true;

  pendente.estado =
    "EXECUTANDO";


  try {
    /*
     * A Ma nao acessa banco diretamente.
     *
     * Toda criacao passa pela rota oficial:
     *
     * POST /api/agendamentos
     *
     * Portanto continuam valendo as regras
     * de autenticacao, permissao, area,
     * disponibilidade e auditoria do ERP.
     */
    const agendamento =
      await chamarApi(
        request,
        "/agendamentos",
        {
          method:
            "POST",

          body:
            payload,
        },
      );


    pendente.executando =
      false;

    pendente.estado =
      "EXECUTADO";

    pendente.agendamentoCriadoId =
      String(
        agendamento?.id ||
        "",
      );

    pendente.expiraEm =
      Date.now() +
      TTL_MS;


    const data =
      `${pad2(
        pendente.data.dia,
      )}/${pad2(
        pendente.data.mes,
      )}/${pendente.data.ano}`;

    const horario =
      `${pad2(
        pendente.hora.hora,
      )}:${pad2(
        pendente.hora.minuto,
      )}`;


    return {
      tratada:
        true,

      resposta:
        "Agendamento realizado com sucesso. ✅\n\n" +
        `• Paciente: ${pendente.pacienteNome}\n` +
        `• Data: ${data}\n` +
        `• Horário: ${horario}\n` +
        `• Procedimento: ${pendente.procedimento}\n` +
        `• Profissional: ${pendente.profissionalNome}\n\n` +
        "O atendimento já está registrado na agenda do Marcella ERP.",

      acaoPendente: {
        id:
          pendente.id,

        estado:
          "EXECUTADO",
      },

      agendamentoId:
        pendente.agendamentoCriadoId,
    };

  } catch (erro) {
    pendente.executando =
      false;

    pendente.estado =
      "AGUARDANDO_CONFIRMACAO";

    const mensagem =
      String(
        erro?.message ||
        "",
      ).trim();

    return {
      tratada:
        true,

      resposta:
        "Não consegui concluir o agendamento no ERP." +
        (
          mensagem
            ? `\n\nMotivo: ${mensagem}`
            : ""
        ) +
        "\n\nNenhum novo agendamento foi criado nesta tentativa.",

      acaoPendente: {
        id:
          pendente.id,

        estado:
          "AGUARDANDO_CONFIRMACAO",
      },
    };
  }
}


function intencaoRemarcar(
  texto,
) {
  const n =
    normalizar(
      texto,
    );

  return /\b(mude|mudar|remarque|remarcar|reagende|reagendar|troque|trocar)\b/.test(
    n,
  );
}


function intencaoHorarioLivre(
  texto,
) {
  const n =
    normalizar(
      texto,
    );

  return (
    /\b(horario|horarios)\b/.test(
      n,
    ) &&
    /\b(livre|livres|disponivel|disponiveis|vaga|vagas)\b/.test(
      n,
    )
  );
}


function extrairNomeRemarcacao(
  texto,
) {
  const original =
    String(
      texto || "",
    ).trim();

  const padroes = [
    /agendamento\s+de\s+(?:segunda|terça|terca|quarta|quinta|sexta|sábado|sabado|domingo)(?:-feira)?\s+(?:do|da|de)\s+(.+?)\s+para\b/i,

    /agendamento\s+(?:do|da|de)\s+(.+?)\s+para\b/i,

    /(?:remarque|remarcar|reagende|reagendar)\s+(?:o|a)?\s*(.+?)\s+para\b/i,
  ];

  for (
    const regex of padroes
  ) {
    const match =
      original.match(
        regex,
      );

    if (
      match?.[1]
    ) {
      return String(
        match[1],
      )
        .trim()
        .replace(
          /^paciente\s+/i,
          "",
        );
    }
  }

  return "";
}


function periodoDia(
  data,
) {
  return {
    inicio:
      `${dataYmd(data)}T00:00:00-03:00`,

    fim:
      `${dataYmd(data)}T23:59:59-03:00`,
  };
}


function minutosEntre(
  inicio,
  fim,
) {
  const a =
    new Date(inicio)
      .getTime();

  const b =
    new Date(fim)
      .getTime();

  return Math.max(
    1,
    Math.round(
      (b - a) /
      60000,
    ),
  );
}


function formatarHoraData(
  valor,
) {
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
    new Date(valor),
  );
}


async function buscarAgendamentoParaRemarcar(
  request,
  {
    pacienteId,
    data,
    profissionalId,
  },
) {
  const periodo =
    periodoDia(
      data,
    );

  const params =
    new URLSearchParams({
      inicio:
        periodo.inicio,

      fim:
        periodo.fim,

      pacienteId:
        pacienteId,
    });

  if (
    profissionalId
  ) {
    params.set(
      "profissionalId",
      profissionalId,
    );
  }

  const dados =
    await chamarApi(
      request,
      `/agenda?${params.toString()}`,
    );

  const lista =
    (
      Array.isArray(
        dados?.agendamentos,
      )
        ? dados.agendamentos
        : []
    ).filter(
      (item) =>
        ![
          "CANCELADO",
          "FALTOU",
        ].includes(
          String(
            item?.status ||
            "",
          ),
        ),
    );

  return lista;
}


async function horarioDisponivelRemarcacao(
  request,
  pendente,
) {
  const periodo =
    inicioFim(
      pendente,
    );

  if (!periodo) {
    return false;
  }

  const params =
    new URLSearchParams({
      inicio:
        periodo.inicio,

      fim:
        periodo.fim,
    });

  if (
    pendente.profissionalId
  ) {
    params.set(
      "profissionalId",
      pendente.profissionalId,
    );
  }

  const dados =
    await chamarApi(
      request,
      `/agenda?${params.toString()}`,
    );

  const conflitos =
    (
      Array.isArray(
        dados?.agendamentos,
      )
        ? dados.agendamentos
        : []
    ).filter(
      (item) =>
        String(
          item?.id ||
          "",
        ) !==
          String(
            pendente.agendamentoId ||
            "",
          ) &&
        [
          "AGENDADO",
          "CONFIRMADO",
          "EM_ATENDIMENTO",
        ].includes(
          String(
            item?.status ||
            "",
          ),
        ),
    );

  const bloqueios =
    Array.isArray(
      dados?.bloqueios,
    )
      ? dados.bloqueios
      : [];

  return (
    conflitos.length === 0 &&
    bloqueios.length === 0
  );
}


async function listarHorariosLivres(
  request,
  pendente,
) {
  if (
    !pendente?.data
  ) {
    return {
      tratada:
        true,

      resposta:
        "Para consultar os horários livres, me diga o dia.",

      acaoPendente: pendente
        ? {
            id:
              pendente.id,

            estado:
              pendente.estado,
          }
        : null,
    };
  }


  if (
    !pendente.profissionalId
  ) {
    return {
      tratada:
        true,

      resposta:
        "Para consultar os horários livres, preciso saber o profissional.",

      acaoPendente: pendente
        ? {
            id:
              pendente.id,

            estado:
              pendente.estado,
          }
        : null,
    };
  }


  const periodo =
    periodoDia(
      pendente.data,
    );

  const params =
    new URLSearchParams({
      inicio:
        periodo.inicio,

      fim:
        periodo.fim,

      profissionalId:
        pendente.profissionalId,
    });

  const dados =
    await chamarApi(
      request,
      `/agenda?${params.toString()}`,
    );

  const agendamentos =
    (
      Array.isArray(
        dados?.agendamentos,
      )
        ? dados.agendamentos
        : []
    ).filter(
      (item) =>
        String(
          item?.id ||
          "",
        ) !==
          String(
            pendente.agendamentoId ||
            "",
          ) &&
        [
          "AGENDADO",
          "CONFIRMADO",
          "EM_ATENDIMENTO",
        ].includes(
          String(
            item?.status ||
            "",
          ),
        ),
    );

  const bloqueios =
    Array.isArray(
      dados?.bloqueios,
    )
      ? dados.bloqueios
      : [];


  const duracao =
    Number(
      pendente.duracao ||
      30,
    );

  const base =
    `${dataYmd(
      pendente.data,
    )}T`;

  const horarios = [];


  /*
   * Grade atual da Agenda:
   * 08:00 ate 18:00.
   *
   * Teste em intervalos de 30 minutos.
   */
  for (
    let minutos = 8 * 60;
    minutos + duracao <=
      18 * 60;
    minutos += 30
  ) {
    const hora =
      Math.floor(
        minutos / 60,
      );

    const minuto =
      minutos % 60;

    const inicio =
      new Date(
        `${base}${pad2(
          hora,
        )}:${pad2(
          minuto,
        )}:00-03:00`,
      );

    const fim =
      new Date(
        inicio.getTime() +
        duracao *
        60000,
      );


    const conflito =
      agendamentos.some(
        (item) => {
          const a =
            new Date(
              item.inicio,
            );

          const b =
            new Date(
              item.fim,
            );

          return (
            inicio < b &&
            fim > a
          );
        },
      );


    const bloqueado =
      bloqueios.some(
        (item) => {
          const a =
            new Date(
              item.inicio,
            );

          const b =
            new Date(
              item.fim,
            );

          return (
            inicio < b &&
            fim > a
          );
        },
      );


    if (
      !conflito &&
      !bloqueado
    ) {
      horarios.push(
        `${pad2(
          hora,
        )}:${pad2(
          minuto,
        )}`,
      );
    }
  }


  if (
    horarios.length ===
    0
  ) {
    return {
      tratada:
        true,

      resposta:
        "Não encontrei horários livres nesse dia para esse profissional.",

      acaoPendente: pendente.id
        ? {
            id:
              pendente.id,

            estado:
              pendente.estado,
          }
        : null,
    };
  }


  return {
    tratada:
      true,

    resposta:
      "Tenho estes horários livres:\n\n" +
      horarios
        .slice(
          0,
          20,
        )
        .map(
          (hora) =>
            `• ${hora}`,
        )
        .join("\n") +
      "\n\nMe diga qual horário você prefere.",

    acaoPendente: pendente.id
      ? {
          id:
            pendente.id,

          estado:
            pendente.estado,
        }
      : null,
  };
}


async function prepararRemarcacao(
  request,
  texto,
  usuarioId,
) {
  const nome =
    extrairNomeRemarcacao(
      texto,
    );

  const data =
    extrairData(
      texto,
    );

  const novaHora =
    extrairHora(
      texto,
    );


  if (!nome) {
    return {
      tratada:
        true,

      resposta:
        "Qual é o paciente do agendamento que você quer remarcar?",
    };
  }


  if (!data) {
    return {
      tratada:
        true,

      resposta:
        "De qual dia é o agendamento que você quer remarcar?",
    };
  }


  if (!novaHora) {
    return {
      tratada:
        true,

      resposta:
        "Para qual horário você quer remarcar?",
    };
  }


  const pacientes =
    await buscarPaciente(
      request,
      nome,
    );


  if (
    pacientes.length ===
    0
  ) {
    return {
      tratada:
        true,

      resposta:
        `Não encontrei o paciente ${nome}.`,
    };
  }


  if (
    pacientes.length >
    1
  ) {
    return {
      tratada:
        true,

      resposta:
        "Encontrei mais de um paciente:\n\n" +
        pacientes
          .map(
            (item) =>
              `• ${item.nome}`,
          )
          .join("\n") +
        "\n\nMe informe o nome completo.",
    };
  }


  const paciente =
    pacientes[0];


  const perfil =
    String(
      request.usuario
        ?.perfil ||
      "",
    ).toUpperCase();


  let profissionalId =
    null;

  let profissionalNome =
    null;


  if (
    perfil ===
    "PROFISSIONAL"
  ) {
    profissionalId =
      String(
        request.usuario.id,
      );

    profissionalNome =
      String(
        request.usuario.nome ||
        "Profissional",
      );
  }


  const encontrados =
    await buscarAgendamentoParaRemarcar(
      request,
      {
        pacienteId:
          String(
            paciente.id,
          ),

        data,

        profissionalId,
      },
    );


  if (
    encontrados.length ===
    0
  ) {
    return {
      tratada:
        true,

      resposta:
        `Não encontrei um agendamento ativo de ${paciente.nome} nesse dia.`,
    };
  }


  if (
    encontrados.length >
    1
  ) {
    return {
      tratada:
        true,

      resposta:
        `Encontrei mais de um agendamento de ${paciente.nome} nesse dia:\n\n` +
        encontrados
          .map(
            (item) =>
              `• ${formatarHoraData(
                item.inicio,
              )} — ${
                item.procedimento ||
                item.titulo ||
                "Atendimento"
              }`,
          )
          .join("\n") +
        "\n\nMe diga qual deles você quer remarcar.",
    };
  }


  const atual =
    encontrados[0];

  const pendente = {
    id:
      randomUUID(),

    usuarioId,

    expiraEm:
      Date.now() +
      TTL_MS,

    estado:
      "AGUARDANDO_CONFIRMACAO",

    acao:
      "REMARCAR_AGENDAMENTO",

    agendamentoId:
      String(
        atual.id,
      ),

    pacienteId:
      String(
        atual.pacienteId ||
        paciente.id,
      ),

    pacienteNome:
      String(
        atual?.paciente?.nome ||
        paciente.nome ||
        nome,
      ),

    profissionalId:
      String(
        atual.profissionalId ||
        profissionalId ||
        "",
      ),

    profissionalNome:
      String(
        atual?.profissional?.nome ||
        profissionalNome ||
        "",
      ),

    procedimento:
      String(
        atual.procedimento ||
        atual.titulo ||
        "ATENDIMENTO",
      ),

    tipo:
      String(
        atual.tipo ||
        "OUTRO",
      ),

    data,

    hora:
      novaHora,

    duracao:
      minutosEntre(
        atual.inicio,
        atual.fim,
      ),

    horarioAnterior:
      formatarHoraData(
        atual.inicio,
      ),

    executando:
      false,

    remarcacaoExecutada:
      false,
  };


  pendentes.set(
    pendente.id,
    pendente,
  );


  const disponivel =
    await horarioDisponivelRemarcacao(
      request,
      pendente,
    );


  if (
    !disponivel
  ) {
    pendente.estado =
      "AGUARDANDO_HORARIO";

    pendente.hora =
      null;

    return {
      tratada:
        true,

      resposta:
        "Esse novo horário está realmente ocupado ou bloqueado. Posso consultar os horários livres desse dia para você.",

      acaoPendente: {
        id:
          pendente.id,

        estado:
          "AGUARDANDO_HORARIO",
      },
    };
  }


  return {
    tratada:
      true,

    resposta:
      "Encontrei o agendamento:\n\n" +
      `• Paciente: ${pendente.pacienteNome}\n` +
      `• Horário atual: ${pendente.horarioAnterior}\n` +
      `• Novo horário: ${pad2(
        novaHora.hora,
      )}:${pad2(
        novaHora.minuto,
      )}\n` +
      `• Procedimento: ${pendente.procedimento}\n` +
      `• Profissional: ${pendente.profissionalNome}\n\n` +
      "O novo horário está disponível. Confirma a remarcação?",

    acaoPendente: {
      id:
        pendente.id,

      estado:
        "AGUARDANDO_CONFIRMACAO",
    },
  };
}


async function executarRemarcacaoReal(
  request,
  pendente,
) {
  if (
    process.env
      .MA_SECRETARIA_AGENDA_WRITE_ENABLED !==
    "true"
  ) {
    return {
      tratada:
        true,

      resposta:
        "A remarcação pela Ma está desativada.",

      acaoPendente: {
        id:
          pendente.id,

        estado:
          pendente.estado,
      },
    };
  }


  if (
    pendente.remarcacaoExecutada
  ) {
    return {
      tratada:
        true,

      resposta:
        "Essa remarcação já foi realizada anteriormente.",

      acaoPendente: {
        id:
          pendente.id,

        estado:
          "EXECUTADO",
      },
    };
  }


  const disponivel =
    await horarioDisponivelRemarcacao(
      request,
      pendente,
    );


  if (
    !disponivel
  ) {
    pendente.hora =
      null;

    pendente.estado =
      "AGUARDANDO_HORARIO";

    return {
      tratada:
        true,

      resposta:
        "Esse horário ficou ocupado antes da confirmação. Nenhuma alteração foi feita. Posso consultar os horários livres.",

      acaoPendente: {
        id:
          pendente.id,

        estado:
          "AGUARDANDO_HORARIO",
      },
    };
  }


  const periodo =
    inicioFim(
      pendente,
    );


  if (!periodo) {
    return {
      tratada:
        true,

      resposta:
        "Não consegui montar o novo horário. Nenhuma alteração foi feita.",

      acaoPendente: {
        id:
          pendente.id,

        estado:
          "AGUARDANDO_HORARIO",
      },
    };
  }


  pendente.executando =
    true;

  pendente.estado =
    "EXECUTANDO";


  try {
    await chamarApi(
      request,
      `/agendamentos/${encodeURIComponent(
        pendente.agendamentoId,
      )}`,
      {
        method:
          "PUT",

        body: {
          inicio:
            periodo.inicio,

          fim:
            periodo.fim,
        },
      },
    );


    pendente.executando =
      false;

    pendente.remarcacaoExecutada =
      true;

    pendente.estado =
      "EXECUTADO";


    return {
      tratada:
        true,

      resposta:
        "Agendamento remarcado com sucesso. ✅\n\n" +
        `• Paciente: ${pendente.pacienteNome}\n` +
        `• Novo horário: ${pad2(
          pendente.hora.hora,
        )}:${pad2(
          pendente.hora.minuto,
        )}\n` +
        `• Procedimento: ${pendente.procedimento}\n\n` +
        "A alteração já está registrada na Agenda.",

      acaoPendente: {
        id:
          pendente.id,

        estado:
          "EXECUTADO",
      },
    };

  } catch (erro) {
    pendente.executando =
      false;

    pendente.estado =
      "AGUARDANDO_CONFIRMACAO";

    return {
      tratada:
        true,

      resposta:
        "Não consegui remarcar o agendamento.\n\n" +
        `Motivo: ${String(
          erro?.message ||
          "erro desconhecido",
        )}\n\n` +
        "Nenhuma alteração foi confirmada pela Ma.",

      acaoPendente: {
        id:
          pendente.id,

        estado:
          "AGUARDANDO_CONFIRMACAO",
      },
    };
  }
}


async function executarAcaoPendente(
  request,
  pendente,
) {

  if (
    pendente?.acao ===
    "CONFIRMAR_PRESENCA"
  ) {
    return executarConfirmacaoPresenca(
      request,
      pendente,
    );
  }



  if (
    pendente?.acao ===
    "CANCELAR_AGENDAMENTO"
  ) {
    return executarCancelamentoReal(
      request,
      pendente,
    );
  }


  if (
    pendente?.acao ===
    "REMARCAR_AGENDAMENTO"
  ) {
    return executarRemarcacaoReal(
      request,
      pendente,
    );
  }

  return executarAgendamentoReal(
    request,
    pendente,
  );
}


function intencaoCancelarAgendamento(
  texto,
) {
  const n =
    normalizar(
      texto,
    );

  return (
    /\b(cancele|cancelar|cancela|desmarque|desmarcar)\b/.test(
      n,
    ) &&
    /\b(agendamento|consulta|atendimento|horario)\b/.test(
      n,
    )
  );
}


function extrairNomeCancelamento(
  texto,
) {
  const original =
    String(
      texto || "",
    ).trim();


  const padroes = [
    /*
     * Cancele o agendamento do paciente Diego Martins
     * de sabado as 15:00
     */
    /(?:agendamento|consulta|atendimento)\s+(?:do|da|de)\s+(?:paciente\s+)?(.+?)(?=\s+(?:de|do|da|para|no|na|hoje|amanhã|amanha|segunda|terça|terca|quarta|quinta|sexta|sábado|sabado|domingo|às|as)\b|$)/i,

    /*
     * Cancele o paciente Diego Martins de sabado...
     */
    /(?:cancele|cancelar|cancela|desmarque|desmarcar)\s+(?:o|a)?\s*(?:agendamento\s+)?(?:do|da|de)?\s*(?:paciente\s+)?(.+?)(?=\s+(?:de|do|da|para|no|na|hoje|amanhã|amanha|segunda|terça|terca|quarta|quinta|sexta|sábado|sabado|domingo|às|as)\b|$)/i,
  ];


  for (
    const regex of padroes
  ) {
    const match =
      original.match(
        regex,
      );

    if (
      match?.[1]
    ) {
      return String(
        match[1],
      )
        .trim()
        .replace(
          /^(?:o|a)\s+/i,
          "",
        )
        .replace(
          /^paciente\s+/i,
          "",
        )
        .trim();
    }
  }


  return "";
}


function horaIgual(
  valorData,
  hora,
) {
  if (
    !valorData ||
    !hora
  ) {
    return false;
  }

  return (
    formatarHoraData(
      valorData,
    ) ===
    `${pad2(
      hora.hora,
    )}:${pad2(
      hora.minuto,
    )}`
  );
}


async function prepararCancelamentoPorTexto(
  request,
  texto,
  usuarioId,
) {
  const nome =
    extrairNomeCancelamento(
      texto,
    );

  const data =
    extrairData(
      texto,
    );

  const hora =
    extrairHora(
      texto,
    );


  if (!nome) {
    return {
      tratada:
        true,

      resposta:
        "Qual é o paciente do agendamento que você quer cancelar?",
    };
  }


  if (!data) {
    return {
      tratada:
        true,

      resposta:
        `De qual dia é o agendamento de ${nome} que você quer cancelar?`,
    };
  }


  const pacientes =
    await buscarPaciente(
      request,
      nome,
    );


  if (
    pacientes.length ===
    0
  ) {
    return {
      tratada:
        true,

      resposta:
        `Não encontrei o paciente ${nome}.`,
    };
  }


  if (
    pacientes.length >
    1
  ) {
    return {
      tratada:
        true,

      resposta:
        "Encontrei mais de um paciente:\n\n" +
        pacientes
          .map(
            (item) =>
              `• ${item.nome}`,
          )
          .join("\n") +
        "\n\nMe diga o nome completo.",
    };
  }


  const paciente =
    pacientes[0];


  const perfil =
    String(
      request.usuario
        ?.perfil ||
      "",
    ).toUpperCase();


  /*
   * PROFISSIONAL nunca pode cancelar
   * agendamento de outro profissional.
   */
  const profissionalId =
    perfil ===
    "PROFISSIONAL"
      ? String(
          request.usuario.id,
        )
      : null;


  let agendamentos =
    await buscarAgendamentoParaRemarcar(
      request,
      {
        pacienteId:
          String(
            paciente.id,
          ),

        data,

        profissionalId,
      },
    );


  /*
   * Se o usuario informou horario,
   * restringe ao horario exato.
   */
  if (
    hora
  ) {
    agendamentos =
      agendamentos.filter(
        (item) =>
          horaIgual(
            item.inicio,
            hora,
          ),
      );
  }


  if (
    agendamentos.length ===
    0
  ) {
    const horarioTexto =
      hora
        ? ` às ${pad2(
            hora.hora,
          )}:${pad2(
            hora.minuto,
          )}`
        : "";

    return {
      tratada:
        true,

      resposta:
        `Não encontrei um agendamento ativo de ${paciente.nome}${horarioTexto} nesse dia.`,
    };
  }


  if (
    agendamentos.length >
    1
  ) {
    return {
      tratada:
        true,

      resposta:
        `Encontrei mais de um agendamento de ${paciente.nome} nesse dia:\n\n` +
        agendamentos
          .map(
            (item) =>
              `• ${formatarHoraData(
                item.inicio,
              )} — ${
                item.procedimento ||
                item.titulo ||
                "Atendimento"
              }`,
          )
          .join("\n") +
        "\n\nMe diga qual horário você quer cancelar.",
    };
  }


  /*
   * Encontramos exatamente UM registro.
   * A partir daqui reutilizamos o fluxo seguro
   * que já existe:
   *
   * busca real -> motivo -> confirmacao -> PATCH.
   */
  return prepararCancelamentoPorId(
    request,
    String(
      agendamentos[0].id,
    ),
    usuarioId,
  );
}


function formatarDataCancelamento(
  valor,
) {
  return new Intl.DateTimeFormat(
    "pt-BR",
    {
      timeZone:
        "America/Sao_Paulo",

      day:
        "2-digit",

      month:
        "2-digit",

      year:
        "numeric",
    },
  ).format(
    new Date(valor),
  );
}


function resumoCancelamento(
  pendente,
) {
  const linhas = [];

  if (
    pendente.pacienteNome
  ) {
    linhas.push(
      `• Paciente: ${pendente.pacienteNome}`,
    );
  }

  if (
    pendente.dataFormatada
  ) {
    linhas.push(
      `• Data: ${pendente.dataFormatada}`,
    );
  }

  if (
    pendente.horaFormatada
  ) {
    linhas.push(
      `• Horário: ${pendente.horaFormatada}`,
    );
  }

  if (
    pendente.procedimento
  ) {
    linhas.push(
      `• Procedimento: ${pendente.procedimento}`,
    );
  }

  if (
    pendente.profissionalNome
  ) {
    linhas.push(
      `• Profissional: ${pendente.profissionalNome}`,
    );
  }

  if (
    pendente.motivoCancelamento
  ) {
    linhas.push(
      `• Motivo: ${pendente.motivoCancelamento}`,
    );
  }

  return linhas.join(
    "\n",
  );
}


async function prepararCancelamentoPorId(
  request,
  agendamentoId,
  usuarioId,
) {
  if (
    !agendamentoId
  ) {
    return {
      tratada:
        true,

      resposta:
        "Não consegui identificar qual agendamento você quer cancelar.",
    };
  }


  /*
   * Consulta novamente o registro real
   * antes de preparar a alteração.
   */
  const agendamento =
    await chamarApi(
      request,
      `/agendamentos/${encodeURIComponent(
        agendamentoId,
      )}`,
    );


  if (
    !agendamento
  ) {
    return {
      tratada:
        true,

      resposta:
        "Agendamento não encontrado.",
    };
  }


  const status =
    String(
      agendamento.status ||
      "",
    ).toUpperCase();


  if (
    status ===
    "CANCELADO"
  ) {
    return {
      tratada:
        true,

      resposta:
        "Esse agendamento já está cancelado.",
    };
  }


  if (
    [
      "ATENDIDO",
      "FALTOU",
    ].includes(
      status,
    )
  ) {
    return {
      tratada:
        true,

      resposta:
        `Esse agendamento está com status ${status.replace(
          /_/g,
          " ",
        )}. Não vou cancelá-lo automaticamente.`,
    };
  }


  const pendente = {
    id:
      randomUUID(),

    usuarioId,

    expiraEm:
      Date.now() +
      TTL_MS,

    acao:
      "CANCELAR_AGENDAMENTO",

    estado:
      "AGUARDANDO_MOTIVO_CANCELAMENTO",

    agendamentoId:
      String(
        agendamento.id,
      ),

    pacienteId:
      String(
        agendamento.pacienteId ||
        "",
      ),

    pacienteNome:
      String(
        agendamento
          ?.paciente
          ?.nome ||
        "Paciente",
      ),

    profissionalId:
      agendamento.profissionalId
        ? String(
            agendamento.profissionalId,
          )
        : null,

    profissionalNome:
      String(
        agendamento
          ?.profissional
          ?.nome ||
        "",
      ),

    procedimento:
      String(
        agendamento.procedimento ||
        agendamento.titulo ||
        "ATENDIMENTO",
      ),

    dataFormatada:
      formatarDataCancelamento(
        agendamento.inicio,
      ),

    horaFormatada:
      formatarHoraData(
        agendamento.inicio,
      ),

    motivoCancelamento:
      null,

    executando:
      false,

    cancelamentoExecutado:
      false,
  };


  pendentes.set(
    pendente.id,
    pendente,
  );


  return {
    tratada:
      true,

    resposta:
      "Certo. Vou preparar o cancelamento:\n\n" +
      resumoCancelamento(
        pendente,
      ) +
      "\n\nQual é o motivo do cancelamento?",

    acaoPendente: {
      id:
        pendente.id,

      estado:
        "AGUARDANDO_MOTIVO_CANCELAMENTO",
    },
  };
}


async function executarCancelamentoReal(
  request,
  pendente,
) {
  if (
    process.env
      .MA_SECRETARIA_AGENDA_WRITE_ENABLED !==
    "true"
  ) {
    return {
      tratada:
        true,

      resposta:
        "O cancelamento pela Ma está desativado.",

      acaoPendente: {
        id:
          pendente.id,

        estado:
          pendente.estado,
      },
    };
  }


  if (
    pendente.cancelamentoExecutado
  ) {
    return {
      tratada:
        true,

      resposta:
        "Esse cancelamento já foi realizado.",

      acaoPendente: {
        id:
          pendente.id,

        estado:
          "EXECUTADO",
      },
    };
  }


  if (
    !pendente.motivoCancelamento
  ) {
    return {
      tratada:
        true,

      resposta:
        "Informe o motivo do cancelamento.",

      acaoPendente: {
        id:
          pendente.id,

        estado:
          "AGUARDANDO_MOTIVO_CANCELAMENTO",
      },
    };
  }


  if (
    pendente.executando
  ) {
    return {
      tratada:
        true,

      resposta:
        "O cancelamento já está sendo processado.",

      acaoPendente: {
        id:
          pendente.id,

        estado:
          "EXECUTANDO",
      },
    };
  }


  pendente.executando =
    true;

  pendente.estado =
    "EXECUTANDO";


  try {
    /*
     * Cancelar preserva o registro.
     *
     * Nao usamos DELETE.
     */
    await chamarApi(
      request,
      `/agendamentos/${encodeURIComponent(
        pendente.agendamentoId,
      )}/status`,
      {
        method:
          "PATCH",

        body: {
          status:
            "CANCELADO",

          motivoCancelamento:
            pendente.motivoCancelamento,
        },
      },
    );


    pendente.executando =
      false;

    pendente.cancelamentoExecutado =
      true;

    pendente.estado =
      "EXECUTADO";


    return {
      tratada:
        true,

      resposta:
        "Agendamento cancelado com sucesso. ✅\n\n" +
        resumoCancelamento(
          pendente,
        ) +
        "\n\nO histórico do agendamento foi preservado.",

      acaoPendente: {
        id:
          pendente.id,

        estado:
          "EXECUTADO",
      },
    };

  } catch (erro) {

    pendente.executando =
      false;

    pendente.estado =
      "AGUARDANDO_CONFIRMACAO";


    return {
      tratada:
        true,

      resposta:
        "Não consegui cancelar o agendamento.\n\n" +
        `Motivo: ${String(
          erro?.message ||
          "erro desconhecido",
        )}\n\n` +
        "Nenhuma alteração foi concluída.",

      acaoPendente: {
        id:
          pendente.id,

        estado:
          "AGUARDANDO_CONFIRMACAO",
      },
    };
  }
}


function intencaoPendentesConfirmacao(
  texto,
) {
  const n =
    normalizar(
      texto,
    );

  return (
    /\b(quem|quais|pacientes)\b/.test(
      n,
    ) &&
    /\b(nao confirmou|nao confirmaram|sem confirmacao|pendente de confirmacao|pendentes de confirmacao)\b/.test(
      n,
    )
  );
}


function intencaoConfirmarPresenca(
  texto,
) {
  const n =
    normalizar(
      texto,
    );

  return (
    /\b(confirme|confirmar|confirma)\b/.test(
      n,
    ) &&
    /\b(presenca|agendamento|consulta|paciente)\b/.test(
      n,
    )
  );
}


function extrairNomeConfirmacao(
  texto,
) {
  const original =
    String(
      texto || "",
    ).trim();

  const padroes = [
    /(?:presenca|agendamento|consulta)\s+(?:do|da|de)\s+(?:paciente\s+)?(.+?)(?=\s+(?:de|do|da|para|no|na|hoje|amanhã|amanha|segunda|terça|terca|quarta|quinta|sexta|sábado|sabado|domingo|às|as)\b|$)/i,

    /(?:confirme|confirmar|confirma)\s+(?:a\s+presenca\s+)?(?:do|da|de)?\s*(?:paciente\s+)?(.+?)(?=\s+(?:de|do|da|para|no|na|hoje|amanhã|amanha|segunda|terça|terca|quarta|quinta|sexta|sábado|sabado|domingo|às|as)\b|$)/i,
  ];

  for (
    const regex of padroes
  ) {
    const match =
      original.match(
        regex,
      );

    if (
      match?.[1]
    ) {
      return String(
        match[1],
      )
        .trim()
        .replace(
          /^paciente\s+/i,
          "",
        );
    }
  }

  return "";
}


async function listarPendentesConfirmacao(
  request,
  texto,
) {
  const periodo =
    periodoConsulta(
      texto,
    );

  const params =
    new URLSearchParams({
      inicio:
        periodo.inicio,

      fim:
        periodo.fim,

      status:
        "AGENDADO",
    });


  if (
    request.usuario
      ?.perfil ===
      "PROFISSIONAL"
  ) {
    params.set(
      "profissionalId",
      String(
        request.usuario.id,
      ),
    );
  }


  const dados =
    await chamarApi(
      request,
      `/agenda?${params.toString()}`,
    );


  const lista =
    (
      Array.isArray(
        dados?.agendamentos,
      )
        ? dados.agendamentos
        : []
    ).filter(
      (item) =>
        String(
          item?.status ||
          "",
        ) ===
        "AGENDADO",
    );


  if (
    lista.length ===
    0
  ) {
    return {
      tratada:
        true,

      resposta:
        `Não há pacientes pendentes de confirmação ${periodo.titulo}.`,
    };
  }


  const linhas =
    lista
      .sort(
        (a, b) =>
          new Date(
            a.inicio,
          ).getTime() -
          new Date(
            b.inicio,
          ).getTime(),
      )
      .map(
        (item) =>
          `• ${formatarHoraData(
            item.inicio,
          )} — ${
            item?.paciente?.nome ||
            item?.titulo ||
            "Paciente"
          }`,
      );


  return {
    tratada:
      true,

    resposta:
      `Pendentes de confirmação ${periodo.titulo}:\n\n` +
      linhas.join("\n") +
      `\n\n${lista.length} paciente${
        lista.length === 1
          ? ""
          : "s"
      } pendente${
        lista.length === 1
          ? ""
          : "s"
      }.`,
  };
}


async function prepararConfirmacaoPresenca(
  request,
  texto,
  usuarioId,
) {
  const nome =
    extrairNomeConfirmacao(
      texto,
    );

  const data =
    extrairData(
      texto,
    );

  const hora =
    extrairHora(
      texto,
    );


  if (!nome) {
    return {
      tratada:
        true,

      resposta:
        "Qual paciente você quer confirmar?",
    };
  }


  if (!data) {
    return {
      tratada:
        true,

      resposta:
        `De qual dia é o agendamento de ${nome}?`,
    };
  }


  const pacientes =
    await buscarPaciente(
      request,
      nome,
    );


  if (
    pacientes.length ===
    0
  ) {
    return {
      tratada:
        true,

      resposta:
        `Não encontrei o paciente ${nome}.`,
    };
  }


  if (
    pacientes.length >
    1
  ) {
    return {
      tratada:
        true,

      resposta:
        "Encontrei mais de um paciente:\n\n" +
        pacientes
          .map(
            (item) =>
              `• ${item.nome}`,
          )
          .join("\n") +
        "\n\nMe informe o nome completo.",
    };
  }


  const paciente =
    pacientes[0];

  const perfil =
    String(
      request.usuario
        ?.perfil ||
      "",
    ).toUpperCase();

  const profissionalId =
    perfil ===
    "PROFISSIONAL"
      ? String(
          request.usuario.id,
        )
      : null;


  let agendamentos =
    await buscarAgendamentoParaRemarcar(
      request,
      {
        pacienteId:
          String(
            paciente.id,
          ),

        data,

        profissionalId,
      },
    );


  if (hora) {
    agendamentos =
      agendamentos.filter(
        (item) =>
          horaIgual(
            item.inicio,
            hora,
          ),
      );
  }


  if (
    agendamentos.length ===
    0
  ) {
    return {
      tratada:
        true,

      resposta:
        `Não encontrei agendamento ativo de ${paciente.nome} nesse período.`,
    };
  }


  if (
    agendamentos.length >
    1
  ) {
    return {
      tratada:
        true,

      resposta:
        `Encontrei mais de um agendamento de ${paciente.nome}:\n\n` +
        agendamentos
          .map(
            (item) =>
              `• ${formatarHoraData(
                item.inicio,
              )} — ${
                item.procedimento ||
                item.titulo ||
                "Atendimento"
              }`,
          )
          .join("\n") +
        "\n\nMe diga qual horário.",
    };
  }


  const agendamento =
    agendamentos[0];


  if (
    String(
      agendamento.status ||
      "",
    ) ===
    "CONFIRMADO"
  ) {
    return {
      tratada:
        true,

      resposta:
        `${paciente.nome} já está com presença confirmada.`,
    };
  }


  const pendente = {
    id:
      randomUUID(),

    usuarioId,

    expiraEm:
      Date.now() +
      TTL_MS,

    acao:
      "CONFIRMAR_PRESENCA",

    estado:
      "AGUARDANDO_CONFIRMACAO",

    agendamentoId:
      String(
        agendamento.id,
      ),

    pacienteNome:
      String(
        agendamento
          ?.paciente
          ?.nome ||
        paciente.nome,
      ),

    dataFormatada:
      formatarDataCancelamento(
        agendamento.inicio,
      ),

    horaFormatada:
      formatarHoraData(
        agendamento.inicio,
      ),

    procedimento:
      String(
        agendamento.procedimento ||
        agendamento.titulo ||
        "ATENDIMENTO",
      ),

    executando:
      false,

    confirmacaoExecutada:
      false,
  };


  pendentes.set(
    pendente.id,
    pendente,
  );


  return {
    tratada:
      true,

    resposta:
      "Vou confirmar este agendamento:\n\n" +
      `• Paciente: ${pendente.pacienteNome}\n` +
      `• Data: ${pendente.dataFormatada}\n` +
      `• Horário: ${pendente.horaFormatada}\n` +
      `• Procedimento: ${pendente.procedimento}\n\n` +
      "Confirma a presença?",

    acaoPendente: {
      id:
        pendente.id,

      estado:
        "AGUARDANDO_CONFIRMACAO",
    },
  };
}


async function executarConfirmacaoPresenca(
  request,
  pendente,
) {
  if (
    pendente.confirmacaoExecutada
  ) {
    return {
      tratada:
        true,

      resposta:
        "Essa presença já foi confirmada.",

      acaoPendente: {
        id:
          pendente.id,

        estado:
          "EXECUTADO",
      },
    };
  }


  pendente.executando =
    true;

  pendente.estado =
    "EXECUTANDO";


  try {
    await chamarApi(
      request,
      `/agendamentos/${encodeURIComponent(
        pendente.agendamentoId,
      )}/status`,
      {
        method:
          "PATCH",

        body: {
          status:
            "CONFIRMADO",
        },
      },
    );


    pendente.executando =
      false;

    pendente.confirmacaoExecutada =
      true;

    pendente.estado =
      "EXECUTADO";


    return {
      tratada:
        true,

      resposta:
        "Presença confirmada com sucesso. ✅\n\n" +
        `• Paciente: ${pendente.pacienteNome}\n` +
        `• Data: ${pendente.dataFormatada}\n` +
        `• Horário: ${pendente.horaFormatada}`,

      acaoPendente: {
        id:
          pendente.id,

        estado:
          "EXECUTADO",
      },
    };

  } catch (erro) {
    pendente.executando =
      false;

    pendente.estado =
      "AGUARDANDO_CONFIRMACAO";

    return {
      tratada:
        true,

      resposta:
        "Não consegui confirmar a presença.\n\n" +
        `Motivo: ${String(
          erro?.message ||
          "erro desconhecido",
        )}`,

      acaoPendente: {
        id:
          pendente.id,

        estado:
          "AGUARDANDO_CONFIRMACAO",
      },
    };
  }
}


function intencaoConsultarCancelamentos(
  texto,
) {
  const n =
    normalizar(
      texto,
    );

  const cancelamento =
    /\b(cancelou|cancelaram|cancelado|cancelados|cancelamento|cancelamentos)\b/.test(
      n,
    );

  const consulta =
    /\b(quantos|quantas|quem|quais|lista|listar|tivemos|teve)\b/.test(
      n,
    );

  return (
    cancelamento &&
    consulta
  );
}


async function consultarCancelamentos(
  request,
  texto,
) {
  const periodo =
    periodoConsulta(
      texto,
    );

  const params =
    new URLSearchParams({
      inicio:
        periodo.inicio,

      fim:
        periodo.fim,

      status:
        "CANCELADO",
    });


  /*
   * Profissional consulta somente a propria agenda.
   */
  if (
    String(
      request.usuario?.perfil ||
      "",
    ).toUpperCase() ===
    "PROFISSIONAL"
  ) {
    params.set(
      "profissionalId",
      String(
        request.usuario.id,
      ),
    );
  }


  const dados =
    await chamarApi(
      request,
      `/agenda?${params.toString()}`,
    );


  const cancelados =
    (
      Array.isArray(
        dados?.agendamentos,
      )
        ? dados.agendamentos
        : []
    )
      .filter(
        (item) =>
          String(
            item?.status ||
            "",
          ).toUpperCase() ===
          "CANCELADO",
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
    cancelados.length ===
    0
  ) {
    return {
      tratada:
        true,

      resposta:
        `Não há agendamentos cancelados ${periodo.titulo}.`,
    };
  }


  /*
   * Conta pacientes unicos.
   */
  const pacientes =
    new Map();

  for (
    const item of cancelados
  ) {
    const chave =
      String(
        item.pacienteId ||
        item?.paciente?.id ||
        item?.paciente?.nome ||
        item.id,
      );

    pacientes.set(
      chave,
      item?.paciente?.nome ||
      item?.titulo ||
      "Paciente",
    );
  }


  const quantidadePacientes =
    pacientes.size;

  const quantidadeCancelamentos =
    cancelados.length;


  const n =
    normalizar(
      texto,
    );


  /*
   * Perguntas de quantidade.
   */
  if (
    /\b(quantos|quantas)\b/.test(
      n,
    )
  ) {
    let resposta =
      `${periodo.titulo.charAt(0).toUpperCase()}${periodo.titulo.slice(1)}, ` +
      `há ${quantidadeCancelamentos} agendamento${
        quantidadeCancelamentos === 1
          ? ""
          : "s"
      } cancelado${
        quantidadeCancelamentos === 1
          ? ""
          : "s"
      } envolvendo ${quantidadePacientes} paciente${
        quantidadePacientes === 1
          ? ""
          : "s"
      }.`;


    /*
     * Se o numero for pequeno, mostra tambem quem foi.
     */
    if (
      quantidadeCancelamentos <=
      10
    ) {
      resposta +=
        "\n\n" +
        cancelados
          .map(
            (item) => {
              const nome =
                item?.paciente?.nome ||
                item?.titulo ||
                "Paciente";

              const hora =
                formatarHoraData(
                  item.inicio,
                );

              const motivo =
                String(
                  item?.motivoCancelamento ||
                  "",
                ).trim();

              return (
                `• ${hora} — ${nome}` +
                (
                  motivo
                    ? ` — ${motivo}`
                    : ""
                )
              );
            },
          )
          .join("\n");
    }


    return {
      tratada:
        true,

      resposta,
    };
  }


  /*
   * Perguntas "quem cancelou?" / "quais cancelamentos?"
   *
   * Nao afirmamos quem tomou a decisao de cancelar,
   * porque o ERP registra o status e o motivo,
   * mas nem sempre o autor da solicitacao.
   */
  const linhas =
    cancelados.map(
      (item) => {
        const nome =
          item?.paciente?.nome ||
          item?.titulo ||
          "Paciente";

        const hora =
          formatarHoraData(
            item.inicio,
          );

        const motivo =
          String(
            item?.motivoCancelamento ||
            "",
          ).trim();

        return (
          `• ${hora} — ${nome}` +
          (
            motivo
              ? ` — Motivo: ${motivo}`
              : ""
          )
        );
      },
    );


  return {
    tratada:
      true,

    resposta:
      `Agendamentos cancelados ${periodo.titulo}:\n\n` +
      linhas.join("\n") +
      `\n\nTotal: ${quantidadeCancelamentos}.`,
  };
}


/*
 * ==========================================================
 * POLITICA DE PRIVACIDADE DA MA
 *
 * ADMIN:
 * - pode consultar dados gerais
 * - pode consultar qualquer profissional
 * - pode usar relatorios/metricas gerais
 *
 * PROFISSIONAL:
 * - somente sua propria agenda
 * - somente seus proprios agendamentos
 * - nunca acessa dados de outro profissional
 *
 * DEMAIS PERFIS:
 * - nao possuem consultas gerenciais pela Ma
 * ==========================================================
 */

function maPerfilUsuario(
  request,
) {
  return String(
    request.usuario?.perfil ||
    "",
  )
    .trim()
    .toUpperCase();
}


function maConsultaRestritaAdmin(
  texto,
) {
  const n =
    normalizar(
      texto,
    );


  /*
   * Consulta de outros profissionais,
   * equipe ou disponibilidade geral.
   */
  const multiprofissional =
    /\b(profissional|profissionais|dentista|dentistas|equipe|clinica)\b/.test(
      n,
    );


  /*
   * Consultas gerenciais e agregadas.
   */
  const perguntaGerencial =
    /\b(quantos|quantas|quem|quais|resumo|total|estatistica|estatisticas)\b/.test(
      n,
    ) &&
    /\b(paciente|pacientes|agendamento|agendamentos|atendimento|atendimentos|atendido|atendidos|confirmado|confirmados|cancelado|cancelados|cancelamento|cancelamentos|faltou|faltaram|falta|faltas)\b/.test(
      n,
    );


  return (
    multiprofissional ||
    perguntaGerencial
  );
}


function maIntencaoConsultaPropria(
  texto,
) {
  const n =
    normalizar(
      texto,
    );

  const primeiraPessoa =
    /\b(eu|minha|minhas|meu|meus|tenho|meus pacientes|minha agenda)\b/.test(
      n,
    );

  const consulta =
    /\b(quantos|quantas|quem|quais|resumo|total)\b/.test(
      n,
    );

  const agenda =
    /\b(paciente|pacientes|agenda|agendamento|agendamentos|atendimento|atendimentos|confirmado|confirmados|cancelado|cancelados|faltou|faltaram|atendido|atendidos|agendado|agendados)\b/.test(
      n,
    );

  return (
    primeiraPessoa &&
    consulta &&
    agenda
  );
}


async function maMencionaOutroProfissional(
  request,
  texto,
) {
  const perfil =
    maPerfilUsuario(
      request,
    );

  if (
    perfil !==
    "PROFISSIONAL"
  ) {
    return false;
  }


  const profissionais =
    await chamarApi(
      request,
      "/agenda/profissionais",
    );


  if (
    !Array.isArray(
      profissionais,
    )
  ) {
    return false;
  }


  const n =
    normalizar(
      texto,
    );


  for (
    const profissional of profissionais
  ) {
    if (
      String(
        profissional.id,
      ) ===
      String(
        request.usuario.id,
      )
    ) {
      continue;
    }


    const nome =
      normalizar(
        profissional.nome,
      );


    if (!nome) {
      continue;
    }


    /*
     * Nome completo.
     */
    if (
      n.includes(
        nome,
      )
    ) {
      return true;
    }


    /*
     * Primeiro nome.
     * Ex.: "Camila".
     */
    const primeiroNome =
      nome
        .split(/\s+/)
        .filter(Boolean)[0];


    if (
      primeiroNome &&
      primeiroNome.length >=
        4
    ) {
      const regex =
        new RegExp(
          `\\b${primeiroNome.replace(
            /[.*+?^${}()|[\]\\]/g,
            "\\$&",
          )}\\b`,
        );

      if (
        regex.test(
          n,
        )
      ) {
        return true;
      }
    }
  }


  return false;
}


function maStatusConsultaPropria(
  texto,
) {
  const n =
    normalizar(
      texto,
    );

  if (
    /\b(cancelado|cancelados|cancelaram)\b/.test(
      n,
    )
  ) {
    return "CANCELADO";
  }

  if (
    /\b(confirmado|confirmados)\b/.test(
      n,
    )
  ) {
    return "CONFIRMADO";
  }

  if (
    /\b(atendido|atendidos)\b/.test(
      n,
    )
  ) {
    return "ATENDIDO";
  }

  if (
    /\b(faltou|faltaram|faltas)\b/.test(
      n,
    )
  ) {
    return "FALTOU";
  }

  return null;
}


async function maConsultarDadosProprios(
  request,
  texto,
) {
  const periodo =
    periodoConsulta(
      texto,
    );


  /*
   * IMPORTANTE:
   *
   * profissionalId nunca vem do texto.
   * Sempre vem do usuario autenticado.
   */
  const profissionalId =
    String(
      request.usuario.id,
    );


  const params =
    new URLSearchParams({
      inicio:
        periodo.inicio,

      fim:
        periodo.fim,

      profissionalId,

      status:
        "TODOS",
    });


  const dados =
    await chamarApi(
      request,
      `/agenda?${params.toString()}`,
    );


  const lista =
    Array.isArray(
      dados?.agendamentos,
    )
      ? dados.agendamentos
      : [];


  const status =
    maStatusConsultaPropria(
      texto,
    );


  let filtrados =
    lista;


  if (
    status
  ) {
    filtrados =
      lista.filter(
        (item) =>
          String(
            item.status ||
            "",
          ).toUpperCase() ===
          status,
      );
  } else {
    /*
     * "Tenho agendado"
     *
     * Considera compromissos ativos.
     */
    filtrados =
      lista.filter(
        (item) =>
          [
            "AGENDADO",
            "CONFIRMADO",
            "EM_ATENDIMENTO",
          ].includes(
            String(
              item.status ||
              "",
            ).toUpperCase(),
          ),
      );
  }


  const pacientes =
    new Set(
      filtrados.map(
        (item) =>
          String(
            item.pacienteId ||
            item?.paciente?.id ||
            item.id,
          ),
      ),
    );


  const n =
    normalizar(
      texto,
    );


  if (
    /\b(paciente|pacientes)\b/.test(
      n,
    )
  ) {
    return {
      tratada:
        true,

      resposta:
        `${periodo.titulo.charAt(0).toUpperCase()}${periodo.titulo.slice(1)}, ` +
        `você tem ${pacientes.size} paciente${
          pacientes.size === 1
            ? ""
            : "s"
        } e ${filtrados.length} agendamento${
          filtrados.length === 1
            ? ""
            : "s"
        } correspondente${
          filtrados.length === 1
            ? ""
            : "s"
        }.`,
    };
  }


  const contagem = {
    AGENDADO: 0,
    CONFIRMADO: 0,
    EM_ATENDIMENTO: 0,
    ATENDIDO: 0,
    FALTOU: 0,
    CANCELADO: 0,
  };


  for (
    const item of lista
  ) {
    const chave =
      String(
        item.status ||
        "",
      ).toUpperCase();

    if (
      Object.prototype
        .hasOwnProperty.call(
          contagem,
          chave,
        )
    ) {
      contagem[chave] +=
        1;
    }
  }


  return {
    tratada:
      true,

    resposta:
      `Resumo da sua agenda ${periodo.titulo}:\n\n` +
      `• Agendados: ${contagem.AGENDADO}\n` +
      `• Confirmados: ${contagem.CONFIRMADO}\n` +
      `• Em atendimento: ${contagem.EM_ATENDIMENTO}\n` +
      `• Atendidos: ${contagem.ATENDIDO}\n` +
      `• Faltas: ${contagem.FALTOU}\n` +
      `• Cancelados: ${contagem.CANCELADO}`,
  };
}


/*
 * ==========================================================
 * MA - GERENCIAL ADMIN
 *
 * Acesso cruzado entre profissionais:
 * EXCLUSIVO PARA ADMIN.
 * ==========================================================
 */

function maAdminEhConsultaGerencial(
  texto,
) {
  const n =
    normalizar(
      texto,
    );

  const consulta =
    /\b(quantos|quantas|quem|quais|qual|resumo|total|ranking|mais|menos)\b/.test(
      n,
    );

  const assunto =
    /\b(paciente|pacientes|agenda|agendamento|agendamentos|atendimento|atendimentos|profissional|profissionais|dentista|dentistas|confirmado|confirmados|cancelado|cancelados|faltou|faltaram|falta|faltas|atendido|atendidos|horario|horarios|livre|livres|disponivel|disponiveis)\b/.test(
      n,
    );

  return (
    consulta &&
    assunto
  );
}


async function maAdminProfissionais(
  request,
) {
  const dados =
    await chamarApi(
      request,
      "/agenda/profissionais",
    );

  return Array.isArray(
    dados,
  )
    ? dados
    : [];
}


function maAdminEscaparRegex(
  valor,
) {
  return String(
    valor || "",
  ).replace(
    /[.*+?^${}()|[\]\\]/g,
    "\\$&",
  );
}


async function maAdminResolverProfissional(
  request,
  texto,
) {
  const profissionais =
    await maAdminProfissionais(
      request,
    );

  const n =
    normalizar(
      texto,
    );

  const encontrados = [];


  for (
    const profissional of profissionais
  ) {
    const nome =
      normalizar(
        profissional.nome,
      );

    if (!nome) {
      continue;
    }


    if (
      n.includes(
        nome,
      )
    ) {
      encontrados.push({
        profissional,
        pontos:
          1000 +
          nome.length,
      });

      continue;
    }


    const tokens =
      nome
        .split(/\s+/)
        .filter(
          (token) =>
            token.length >=
            4,
        );


    let pontos = 0;

    for (
      const token of tokens
    ) {
      const regex =
        new RegExp(
          `\\b${maAdminEscaparRegex(
            token,
          )}\\b`,
        );

      if (
        regex.test(n)
      ) {
        pontos +=
          token.length;
      }
    }


    if (
      pontos >
      0
    ) {
      encontrados.push({
        profissional,
        pontos,
      });
    }
  }


  encontrados.sort(
    (a, b) =>
      b.pontos -
      a.pontos,
  );


  if (
    encontrados.length ===
    0
  ) {
    return {
      profissional:
        null,

      ambiguos:
        [],
    };
  }


  const maior =
    encontrados[0]
      .pontos;

  const melhores =
    encontrados.filter(
      (item) =>
        item.pontos ===
        maior,
    );


  if (
    melhores.length >
    1
  ) {
    return {
      profissional:
        null,

      ambiguos:
        melhores.map(
          (item) =>
            item.profissional,
        ),
    };
  }


  return {
    profissional:
      melhores[0]
        .profissional,

    ambiguos:
      [],
  };
}


function maAdminStatusSolicitado(
  texto,
) {
  const n =
    normalizar(
      texto,
    );

  if (
    /\b(cancelado|cancelados|cancelaram|cancelamento|cancelamentos)\b/.test(
      n,
    )
  ) {
    return "CANCELADO";
  }

  if (
    /\b(faltou|faltaram|falta|faltas)\b/.test(
      n,
    )
  ) {
    return "FALTOU";
  }

  if (
    /\b(atendido|atendidos)\b/.test(
      n,
    )
  ) {
    return "ATENDIDO";
  }

  if (
    /\b(confirmado|confirmados)\b/.test(
      n,
    )
  ) {
    return "CONFIRMADO";
  }

  if (
    /\b(agendado|agendados)\b/.test(
      n,
    )
  ) {
    return "AGENDADO";
  }

  return null;
}


function maAdminNomeStatus(
  status,
) {
  const mapa = {
    AGENDADO:
      "agendados",

    CONFIRMADO:
      "confirmados",

    EM_ATENDIMENTO:
      "em atendimento",

    ATENDIDO:
      "atendidos",

    FALTOU:
      "faltas",

    CANCELADO:
      "cancelados",
  };

  return (
    mapa[status] ||
    status
  );
}


async function maAdminBuscarAgenda(
  request,
  texto,
) {
  const periodo =
    periodoConsulta(
      texto,
    );

  const resolucao =
    await maAdminResolverProfissional(
      request,
      texto,
    );


  if (
    resolucao.ambiguos.length >
    1
  ) {
    return {
      erroAmbiguidade:
        true,

      resposta:
        "Encontrei mais de um profissional:\n\n" +
        resolucao.ambiguos
          .map(
            (item) =>
              `• ${item.nome}`,
          )
          .join("\n") +
        "\n\nMe diga qual profissional.",
    };
  }


  const params =
    new URLSearchParams({
      inicio:
        periodo.inicio,

      fim:
        periodo.fim,

      status:
        "TODOS",
    });


  if (
    resolucao.profissional
      ?.id
  ) {
    params.set(
      "profissionalId",
      String(
        resolucao
          .profissional
          .id,
      ),
    );
  }


  const dados =
    await chamarApi(
      request,
      `/agenda?${params.toString()}`,
    );


  return {
    periodo,

    profissional:
      resolucao.profissional,

    agendamentos:
      Array.isArray(
        dados?.agendamentos,
      )
        ? dados.agendamentos
        : [],

    bloqueios:
      Array.isArray(
        dados?.bloqueios,
      )
        ? dados.bloqueios
        : [],
  };
}


async function maAdminRankingProfissionais(
  request,
  texto,
) {
  const periodo =
    periodoConsulta(
      texto,
    );

  const profissionais =
    await maAdminProfissionais(
      request,
    );


  const resultados =
    await Promise.all(
      profissionais.map(
        async (
          profissional,
        ) => {
          const params =
            new URLSearchParams({
              inicio:
                periodo.inicio,

              fim:
                periodo.fim,

              profissionalId:
                String(
                  profissional.id,
                ),

              status:
                "TODOS",
            });


          const dados =
            await chamarApi(
              request,
              `/agenda?${params.toString()}`,
            );


          const agenda =
            (
              Array.isArray(
                dados?.agendamentos,
              )
                ? dados.agendamentos
                : []
            );


          const ativos =
            agenda.filter(
              (item) =>
                ![
                  "CANCELADO",
                  "FALTOU",
                ].includes(
                  String(
                    item.status ||
                    "",
                  ).toUpperCase(),
                ),
            );


          const pacientes =
            new Set(
              ativos.map(
                (item) =>
                  String(
                    item.pacienteId ||
                    item?.paciente?.id ||
                    item.id,
                  ),
              ),
            );


          return {
            profissional,
            agendamentos:
              ativos.length,
            pacientes:
              pacientes.size,
          };
        },
      ),
    );


  resultados.sort(
    (a, b) =>
      b.agendamentos -
      a.agendamentos,
  );


  if (
    resultados.length ===
    0
  ) {
    return {
      tratada:
        true,

      resposta:
        "Não encontrei profissionais para comparar.",
    };
  }


  return {
    tratada:
      true,

    resposta:
      `Ranking de agenda ${periodo.titulo}:\n\n` +
      resultados
        .map(
          (
            item,
            indice,
          ) =>
            `${indice + 1}. ${item.profissional.nome} — ` +
            `${item.agendamentos} agendamento${
              item.agendamentos === 1
                ? ""
                : "s"
            } — ` +
            `${item.pacientes} paciente${
              item.pacientes === 1
                ? ""
                : "s"
            }`,
        )
        .join("\n"),
  };
}


async function maAdminProfissionaisLivres(
  request,
  texto,
) {
  const data =
    extrairData(
      texto,
    );

  const hora =
    extrairHora(
      texto,
    );

  const duracao =
    extrairDuracao(
      texto,
    ) ||
    30;


  if (!data) {
    return {
      tratada:
        true,

      resposta:
        "Informe o dia que você quer consultar.",
    };
  }


  if (!hora) {
    return {
      tratada:
        true,

      resposta:
        "Informe o horário que você quer consultar.",
    };
  }


  const profissionais =
    await maAdminProfissionais(
      request,
    );


  const inicio =
    new Date(
      `${dataYmd(
        data,
      )}T${pad2(
        hora.hora,
      )}:${pad2(
        hora.minuto,
      )}:00-03:00`,
    );

  const fim =
    new Date(
      inicio.getTime() +
      duracao *
      60000,
    );


  const resultado =
    await Promise.all(
      profissionais.map(
        async (
          profissional,
        ) => {
          const params =
            new URLSearchParams({
              inicio:
                inicio.toISOString(),

              fim:
                fim.toISOString(),

              profissionalId:
                String(
                  profissional.id,
                ),

              status:
                "TODOS",
            });


          const dados =
            await chamarApi(
              request,
              `/agenda?${params.toString()}`,
            );


          const conflitos =
            (
              Array.isArray(
                dados?.agendamentos,
              )
                ? dados.agendamentos
                : []
            ).filter(
              (item) =>
                [
                  "AGENDADO",
                  "CONFIRMADO",
                  "EM_ATENDIMENTO",
                ].includes(
                  String(
                    item.status ||
                    "",
                  ).toUpperCase(),
                ),
            );


          const bloqueios =
            Array.isArray(
              dados?.bloqueios,
            )
              ? dados.bloqueios
              : [];


          return {
            profissional,
            livre:
              conflitos.length ===
                0 &&
              bloqueios.length ===
                0,
          };
        },
      ),
    );


  const livres =
    resultado.filter(
      (item) =>
        item.livre,
    );


  const horario =
    `${pad2(
      hora.hora,
    )}:${pad2(
      hora.minuto,
    )}`;


  if (
    livres.length ===
    0
  ) {
    return {
      tratada:
        true,

      resposta:
        `Nenhum profissional está disponível às ${horario} para ${duracao} minutos.`,
    };
  }


  return {
    tratada:
      true,

    resposta:
      `Profissionais disponíveis às ${horario}:\n\n` +
      livres
        .map(
          (item) =>
            `• ${item.profissional.nome}`,
        )
        .join("\n") +
      `\n\nDuração considerada: ${duracao} min.`,
  };
}


async function maAdminResumo(
  request,
  texto,
) {
  const consulta =
    await maAdminBuscarAgenda(
      request,
      texto,
    );


  if (
    consulta.erroAmbiguidade
  ) {
    return {
      tratada:
        true,

      resposta:
        consulta.resposta,
    };
  }


  const lista =
    consulta.agendamentos;

  const profissionalTexto =
    consulta.profissional
      ?.nome
      ? ` de ${consulta.profissional.nome}`
      : "";


  const status =
    maAdminStatusSolicitado(
      texto,
    );


  if (
    status
  ) {
    const filtrados =
      lista.filter(
        (item) =>
          String(
            item.status ||
            "",
          ).toUpperCase() ===
          status,
      );


    const linhas =
      filtrados
        .slice(
          0,
          20,
        )
        .map(
          (item) =>
            `• ${formatarHoraData(
              item.inicio,
            )} — ${
              item?.paciente?.nome ||
              item.titulo ||
              "Paciente"
            }` +
            (
              status ===
                "CANCELADO" &&
              item.motivoCancelamento
                ? ` — ${item.motivoCancelamento}`
                : ""
            ),
        );


    return {
      tratada:
        true,

      resposta:
        `${consulta.periodo.titulo.charAt(0).toUpperCase()}${consulta.periodo.titulo.slice(1)}, ` +
        `há ${filtrados.length} agendamento${
          filtrados.length === 1
            ? ""
            : "s"
        } ${maAdminNomeStatus(
          status,
        )}${profissionalTexto}.` +
        (
          linhas.length
            ? "\n\n" +
              linhas.join("\n")
            : ""
        ),
    };
  }


  const ativos =
    lista.filter(
      (item) =>
        ![
          "CANCELADO",
          "FALTOU",
        ].includes(
          String(
            item.status ||
            "",
          ).toUpperCase(),
        ),
    );


  const pacientes =
    new Set(
      ativos.map(
        (item) =>
          String(
            item.pacienteId ||
            item?.paciente?.id ||
            item.id,
          ),
      ),
    );


  const n =
    normalizar(
      texto,
    );


  if (
    /\b(paciente|pacientes)\b/.test(
      n,
    ) &&
    /\b(quantos|quantas)\b/.test(
      n,
    )
  ) {
    return {
      tratada:
        true,

      resposta:
        `${consulta.periodo.titulo.charAt(0).toUpperCase()}${consulta.periodo.titulo.slice(1)}, ` +
        `há ${pacientes.size} paciente${
          pacientes.size === 1
            ? ""
            : "s"
        } com ${ativos.length} agendamento${
          ativos.length === 1
            ? ""
            : "s"
        } ativo${
          ativos.length === 1
            ? ""
            : "s"
        }${profissionalTexto}.`,
    };
  }


  const contagem = {
    AGENDADO: 0,
    CONFIRMADO: 0,
    EM_ATENDIMENTO: 0,
    ATENDIDO: 0,
    FALTOU: 0,
    CANCELADO: 0,
  };


  for (
    const item of lista
  ) {
    const chave =
      String(
        item.status ||
        "",
      ).toUpperCase();

    if (
      Object.prototype
        .hasOwnProperty.call(
          contagem,
          chave,
        )
    ) {
      contagem[chave] +=
        1;
    }
  }


  return {
    tratada:
      true,

    resposta:
      `Resumo da agenda ${consulta.periodo.titulo}${profissionalTexto}:\n\n` +
      `• Total: ${lista.length}\n` +
      `• Pacientes ativos: ${pacientes.size}\n` +
      `• Agendados: ${contagem.AGENDADO}\n` +
      `• Confirmados: ${contagem.CONFIRMADO}\n` +
      `• Em atendimento: ${contagem.EM_ATENDIMENTO}\n` +
      `• Atendidos: ${contagem.ATENDIDO}\n` +
      `• Faltas: ${contagem.FALTOU}\n` +
      `• Cancelados: ${contagem.CANCELADO}`,
  };
}


async function maAdminProcessarConsulta(
  request,
  texto,
) {
  const n =
    normalizar(
      texto,
    );


  /*
   * Disponibilidade geral da equipe.
   */
  if (
    /\b(profissional|profissionais|dentista|dentistas)\b/.test(
      n,
    ) &&
    /\b(livre|livres|disponivel|disponiveis)\b/.test(
      n,
    )
  ) {
    return maAdminProfissionaisLivres(
      request,
      texto,
    );
  }


  /*
   * Ranking.
   */
  if (
    /\b(ranking|mais agendamentos|mais pacientes|maior agenda|mais atendimentos)\b/.test(
      n,
    )
  ) {
    return maAdminRankingProfissionais(
      request,
      texto,
    );
  }


  return maAdminResumo(
    request,
    texto,
  );
}


export async function processarSecretaria({
  request,
  mensagem,
  acaoPendenteId,
}) {

  /*
   * MA_CLINICA_INTEGRACAO_V2
   */
  const respostaClinica =
    await processarClinica({
      request,
      mensagem,
      acaoPendenteId,
    });

  if (
    respostaClinica
      ?.tratada
  ) {
    return respostaClinica;
  }

  limparPendentes();

  const texto =
    String(
      mensagem ||
      "",
    ).trim();

  if (!texto) {
    return {
      tratada:
        false,
    };
  }

  const usuarioId =
    String(
      request.usuario?.id ||
      "",
    );


  /*
   * MA_ADMIN_GERENCIAL_COMPLETO
   *
   * Acesso cruzado EXCLUSIVO do ADMIN.
   */
  if (
    maPerfilUsuario(
      request,
    ) ===
      "ADMIN" &&
    maAdminEhConsultaGerencial(
      texto,
    )
  ) {
    return maAdminProcessarConsulta(
      request,
      texto,
    );
  }


  /*
   * MA_PROFISSIONAL_DADOS_PROPRIOS
   *
   * PROFISSIONAL pode consultar apenas
   * informacoes vinculadas ao proprio ID.
   */
  if (
    maPerfilUsuario(
      request,
    ) ===
      "PROFISSIONAL" &&
    maIntencaoConsultaPropria(
      texto,
    )
  ) {
    const mencionaOutro =
      await maMencionaOutroProfissional(
        request,
        texto,
      );


    if (
      mencionaOutro
    ) {
      return {
        tratada:
          true,

        tipo:
          "ACESSO_RESTRITO",

        resposta:
          "Você só pode consultar informações da sua própria agenda.",
      };
    }


    return maConsultarDadosProprios(
      request,
      texto,
    );
  }


  /*
   * MA_PRIVACIDADE_ADMIN_ONLY
   *
   * IMPORTANTE:
   * retornamos tratada=true para impedir
   * fallback para a IA de suporte.
   */
  if (
    maConsultaRestritaAdmin(
      texto,
    ) &&
    maPerfilUsuario(
      request,
    ) !==
      "ADMIN"
  ) {
    return {
      tratada:
        true,

      tipo:
        "ACESSO_RESTRITO",

      resposta:
        "Essa consulta é restrita ao perfil Administrador.",
    };
  }


  /*
   * MA_CANCELAMENTO_REFERENCIA
   *
   * "Cancele esse agendamento"
   * usa o ultimo agendamento executado
   * dentro desta conversa.
   */
  if (
    acaoPendenteId &&
    intencaoCancelarAgendamento(
      texto,
    )
  ) {
    const anterior =
      pendentes.get(
        String(
          acaoPendenteId,
        ),
      );

    if (
      anterior &&
      anterior.usuarioId ===
        usuarioId &&
      anterior.estado ===
        "EXECUTADO"
    ) {
      const agendamentoId =
        anterior.agendamentoId ||
        anterior.agendamentoCriadoId ||
        null;

      if (
        agendamentoId
      ) {
        return prepararCancelamentoPorId(
          request,
          agendamentoId,
          usuarioId,
        );
      }
    }
  }


  /*
   * MA_LIMPA_TAREFA_EXECUTADA
   *
   * Depois de concluir uma tarefa, uma nova frase
   * operacional deve iniciar uma NOVA intencao.
   *
   * Isso evita reutilizar, por exemplo, o horario
   * 08:00 de um agendamento que acabou de ser criado.
   */
  if (
    acaoPendenteId
  ) {
    const anterior =
      pendentes.get(
        String(
          acaoPendenteId,
        ),
      );

    if (
      anterior?.estado ===
        "EXECUTADO" &&
      !confirmacao(
        texto,
      ) &&
      !cancelamento(
        texto,
      )
    ) {
      pendentes.delete(
        String(
          acaoPendenteId,
        ),
      );

      acaoPendenteId =
        null;
    }
  }

  if (
    acaoPendenteId
  ) {
    const pendente =
      pendentes.get(
        String(
          acaoPendenteId,
        ),
      );

    if (
      pendente &&
      pendente.usuarioId ===
        usuarioId
    ) {
      /*
       * MA_CANCELAMENTO_PENDENTE
       */
      if (
        pendente.acao ===
        "CANCELAR_AGENDAMENTO"
      ) {
        const resposta =
          normalizar(
            texto,
          );


        /*
         * Desistencia.
         */
        if (
          /^(nao|deixa|desiste|voltar|volta)$/.test(
            resposta,
          )
        ) {
          pendentes.delete(
            pendente.id,
          );

          return {
            tratada:
              true,

            resposta:
              "Certo. O agendamento não será cancelado.",

            acaoPendente:
              null,
          };
        }


        /*
         * Captura motivo.
         */
        if (
          pendente.estado ===
          "AGUARDANDO_MOTIVO_CANCELAMENTO"
        ) {
          const motivo =
            String(
              texto ||
              "",
            ).trim();


          if (
            motivo.length <
            3
          ) {
            return {
              tratada:
                true,

              resposta:
                "Informe o motivo do cancelamento.",

              acaoPendente: {
                id:
                  pendente.id,

                estado:
                  "AGUARDANDO_MOTIVO_CANCELAMENTO",
              },
            };
          }


          pendente.motivoCancelamento =
            motivo;

          pendente.estado =
            "AGUARDANDO_CONFIRMACAO";


          return {
            tratada:
              true,

            resposta:
              "Confirme o cancelamento:\n\n" +
              resumoCancelamento(
                pendente,
              ) +
              "\n\nConfirma o cancelamento?",

            acaoPendente: {
              id:
                pendente.id,

              estado:
                "AGUARDANDO_CONFIRMACAO",
            },
          };
        }


        /*
         * Confirmacao explicita.
         */
        if (
          pendente.estado ===
            "AGUARDANDO_CONFIRMACAO" &&
          confirmacao(
            texto,
          )
        ) {
          return executarAcaoPendente(
            request,
            pendente,
          );
        }


        if (
          pendente.estado ===
          "AGUARDANDO_CONFIRMACAO"
        ) {
          return {
            tratada:
              true,

            resposta:
              "Confirma o cancelamento? Responda Sim ou Não.",

            acaoPendente: {
              id:
                pendente.id,

              estado:
                "AGUARDANDO_CONFIRMACAO",
            },
          };
        }


        if (
          pendente.estado ===
          "EXECUTADO"
        ) {
          return {
            tratada:
              true,

            resposta:
              "Esse cancelamento já foi concluído.",

            acaoPendente: {
              id:
                pendente.id,

              estado:
                "EXECUTADO",
            },
          };
        }
      }


      /*
       * MA_HORARIOS_LIVRES_PENDENTE
       */
      if (
        intencaoHorarioLivre(
          texto,
        )
      ) {
        return listarHorariosLivres(
          request,
          pendente,
        );
      }


      if (
        cancelamento(
          texto,
        )
      ) {
        pendentes.delete(
          pendente.id,
        );

        return {
          tratada:
            true,

          resposta:
            "Certo. Cancelei essa preparação. Nada foi alterado.",

          acaoPendente:
            null,
        };
      }

      if (
        confirmacao(
          texto,
        ) &&
        pendente.estado ===
          "AGUARDANDO_CONFIRMACAO"
      ) {
        return executarAcaoPendente(
          request,
          pendente,
        );
      }


      if (
        confirmacao(
          texto,
        ) &&
        pendente.estado ===
          "EXECUTADO"
      ) {
        return executarAcaoPendente(
          request,
          pendente,
        );
      }

      if (
        pendente.opcoes
          ?.length &&
        !pendente.pacienteId
      ) {
        const alvo =
          normalizar(
            texto,
          );

        const encontrados =
          pendente.opcoes
            .filter(
              (item) =>
                normalizar(
                  item.nome,
                ).includes(
                  alvo,
                ),
            );

        if (
          encontrados.length ===
          1
        ) {
          pendente.pacienteId =
            encontrados[0].id;

          pendente.pacienteNome =
            encontrados[0].nome;

          pendente.opcoes =
            null;
        }
      }

      await completar(
        request,
        pendente,
        texto,
      );

      return responderPendente(
        request,
        pendente,
      );
    }
  }

  /*
   * MA_CONSULTA_CANCELAMENTOS
   */
  if (
    intencaoConsultarCancelamentos(
      texto,
    )
  ) {
    return consultarCancelamentos(
      request,
      texto,
    );
  }


  /*
   * MA_CONFIRMACOES_SECRETARIA
   */
  if (
    intencaoPendentesConfirmacao(
      texto,
    )
  ) {
    return listarPendentesConfirmacao(
      request,
      texto,
    );
  }


  if (
    intencaoConfirmarPresenca(
      texto,
    )
  ) {
    return prepararConfirmacaoPresenca(
      request,
      texto,
      usuarioId,
    );
  }


  /*
   * MA_CANCELAMENTO_POR_BUSCA
   *
   * Exemplos:
   *
   * "Cancele o agendamento do Diego de sabado as 15:00"
   * "Cancele a consulta do paciente Diego Martins de sabado"
   */
  if (
    intencaoCancelarAgendamento(
      texto,
    )
  ) {
    return prepararCancelamentoPorTexto(
      request,
      texto,
      usuarioId,
    );
  }


  /*
   * MA_INTENCAO_REMARCAR
   */
  if (
    intencaoRemarcar(
      texto,
    )
  ) {
    return prepararRemarcacao(
      request,
      texto,
      usuarioId,
    );
  }


  if (
    intencaoHorarioLivre(
      texto,
    )
  ) {
    const data =
      extrairData(
        texto,
      );

    const perfil =
      String(
        request.usuario?.perfil ||
        "",
      ).toUpperCase();

    const contexto = {
      id:
        null,

      estado:
        "CONSULTA",

      data,

      duracao:
        30,

      profissionalId:
        perfil ===
        "PROFISSIONAL"
          ? String(
              request.usuario.id,
            )
          : null,

      agendamentoId:
        null,
    };

    return listarHorariosLivres(
      request,
      contexto,
    );
  }


  if (
    intencaoConsultarAgenda(
      texto,
    )
  ) {
    return consultarAgenda(
      request,
      texto,
    );
  }

  if (
    !intencaoAgendar(
      texto,
    )
  ) {
    return {
      tratada:
        false,
    };
  }

  const proc =
    extrairProcedimento(
      texto,
    );

  const pendente = {
    id:
      randomUUID(),

    usuarioId,

    expiraEm:
      Date.now() +
      TTL_MS,

    estado:
      "PREPARANDO",

    pacienteNome:
      extrairNomePaciente(
        texto,
      ),

    pacienteId:
      null,

    opcoes:
      null,

    data:
      extrairData(
        texto,
      ),

    hora:
      extrairHora(
        texto,
      ),

    procedimento:
      proc?.nome ||
      null,

    tipo:
      proc?.tipo ||
      "OUTRO",

    duracao:
      extrairDuracao(
        texto,
      ) ||
      proc?.duracao ||
      null,

    profissionalId:
      null,

    profissionalNome:
      null,
  };

  pendentes.set(
    pendente.id,
    pendente,
  );

  await completar(
    request,
    pendente,
    texto,
  );

  return responderPendente(
    request,
    pendente,
  );
}
