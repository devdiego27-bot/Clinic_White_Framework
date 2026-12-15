import prisma from "../lib/prisma-multiarea.js";

import {
  NOME_SISTEMA_GENERICO,
  identidadeClinicaDeContexto,
  nomeRealClinica,
  resolverIdentidadeClinica,
} from "../utils/nome-sistema.js";

const tiposMensagemPermitidos =
  new Set([
    "CONFIRMACAO",
    "LEMBRETE",
    "REAGENDAMENTO",
    "CANCELAMENTO",
  ]);

const timezoneClinica =
  process.env.CLINICA_TIMEZONE ||
  "America/Sao_Paulo";

// Genérico neutro só sem nome cadastrado; ambiente é override
// explícito (varredura 8).
export const nomeClinicaPadrao =
  process.env.NOME_CLINICA ||
  NOME_SISTEMA_GENERICO;

// Sem endereço presumido: só o override explícito por ambiente. O
// endereço da mensagem vem do cadastro da clínica (identidade).
export const enderecoClinica =
  process.env.ENDERECO_CLINICA ||
  null;

// Identidade da clínica para as mensagens (varredura 8): tenant +
// contexto cadastrado (ConfiguracaoClinica via autenticação); se o
// contexto não trouxer identidade, busca a ConfiguracaoClinica do
// banco; ambiente só como override; genérico/sem endereço por
// último — nunca nome/endereço da clínica original presumidos.
export async function obterIdentidadeClinicaMensagem(request) {
  const doContexto = identidadeClinicaDeContexto(request);
  let identidade = doContexto;

  if (
    !nomeRealClinica(doContexto.nome) ||
    !doContexto.enderecoCompleto
  ) {
    try {
      const configuracao =
        await prisma.configuracaoClinica.findUnique({
          where: { id: "principal" },
          select: {
            nomeClinica: true,
            nomeSistema: true,
            endereco: true,
            cidade: true,
            estado: true,
          },
        });
      const doBanco = resolverIdentidadeClinica({
        tenant: request?.tenant || null,
        configuracaoClinica: configuracao,
      });
      identidade = {
        nome: nomeRealClinica(doContexto.nome) || doBanco.nome,
        enderecoCompleto:
          doContexto.enderecoCompleto || doBanco.enderecoCompleto,
      };
    } catch {
      // Segue com contexto/ambiente.
    }
  }

  return {
    nome:
      nomeRealClinica(identidade.nome) ||
      nomeRealClinica(process.env.NOME_CLINICA) ||
      NOME_SISTEMA_GENERICO,
    endereco:
      identidade.enderecoCompleto ||
      enderecoClinica ||
      null,
  };
}

 const simbolos = {
  sorriso:
    "\u{1F60A}",

  coracaoAmarelo:
    "\u{1F49B}",

  profissional:
    "\u{1F469}\u200D\u2695\uFE0F",

  porta:
    "\u{1F6AA}",

  localizacao:
    "\u{1F4CD}",

  calendario:
    "\u{1F4C5}",

  relogio:
    "\u23F0",

  brilho:
    "\u2728",
}; 

function criarErro(
  mensagem,
  statusCode = 400,
) {
  const error =
    new Error(
      mensagem,
    );

  error.statusCode =
    statusCode;

  return error;
}

function normalizarTipoMensagem(
  valor,
) {
  const tipo =
    String(
      valor || "",
    )
      .trim()
      .toUpperCase();

  if (
    !tiposMensagemPermitidos.has(
      tipo,
    )
  ) {
    throw criarErro(
      "Tipo de mensagem inválido. Utilize CONFIRMACAO, LEMBRETE, REAGENDAMENTO ou CANCELAMENTO.",
    );
  }

  return tipo;
}

export function normalizarTelefoneWhatsApp(
  valor,
) {
  let telefone =
    String(
      valor || "",
    ).replace(
      /\D/g,
      "",
    );

  if (!telefone) {
    throw criarErro(
      "O paciente não possui WhatsApp ou telefone cadastrado.",
    );
  }

  if (
    telefone.startsWith(
      "0",
    )
  ) {
    telefone =
      telefone.slice(1);
  }

  if (
    telefone.length ===
      10 ||
    telefone.length ===
      11
  ) {
    telefone =
      `55${telefone}`;
  }

  if (
    telefone.length <
      12 ||
    telefone.length >
      13 ||
    !telefone.startsWith(
      "55",
    )
  ) {
    throw criarErro(
      "O número de WhatsApp do paciente é inválido. Cadastre o DDD e o número corretamente.",
    );
  }

  return telefone;
}

function obterPrimeiroNome(
  nome,
) {
  const nomeNormalizado =
    String(
      nome ||
      "paciente",
    ).trim();

  return (
    nomeNormalizado
      .split(/\s+/)[0] ||
    "paciente"
  );
}

function capitalizarTexto(
  valor,
) {
  if (!valor) {
    return valor;
  }

  return (
    valor.charAt(0).toUpperCase() +
    valor.slice(1)
  );
}

export function formatarDataAtendimento(
  valor,
) {
  const texto =
    new Intl.DateTimeFormat(
      "pt-BR",
      {
        weekday:
          "long",

        day:
          "2-digit",

        month:
          "long",

        year:
          "numeric",

        timeZone:
          timezoneClinica,
      },
    ).format(
      new Date(valor),
    );

  return capitalizarTexto(
    texto,
  );
}

export function formatarHoraAtendimento(
  valor,
) {
  return new Intl.DateTimeFormat(
    "pt-BR",
    {
      hour:
        "2-digit",

      minute:
        "2-digit",

      hour12:
        false,

      timeZone:
        timezoneClinica,
    },
  ).format(
    new Date(valor),
  );
}

function obterDescricaoAtendimento(
  agendamento,
) {
  return (
    agendamento.procedimento ||
    agendamento.titulo ||
    "seu atendimento"
  );
}

function criarRodapeMensagem(
  agendamento,
  endereco = null,
) {
  const linhas = [];

  if (
    agendamento.profissional
      ?.nome
  ) {
    linhas.push(
      `${simbolos.profissional} Profissional: ${agendamento.profissional.nome}`,
    );
  }

  if (
    agendamento.sala
  ) {
    linhas.push(
      `${simbolos.porta} Local: ${agendamento.sala}`,
    );
  }

  // Sem endereço cadastrado, a linha some (nada presumido).
  if (
    endereco
  ) {
    linhas.push(
      `${simbolos.localizacao} ${endereco}`,
    );
  }

  return linhas.length >
    0
    ? `\n\n${linhas.join(
        "\n",
      )}`
    : "";
}

function criarMensagemConfirmacao(
  agendamento,
  nomeClinica,
  endereco = null,
) {
  const primeiroNome =
    obterPrimeiroNome(
      agendamento.paciente
        .nome,
    );

  const data =
    formatarDataAtendimento(
      agendamento.inicio,
    );

  const hora =
    formatarHoraAtendimento(
      agendamento.inicio,
    );

  const descricao =
    obterDescricaoAtendimento(
      agendamento,
    );

  return [
    `Olá, ${primeiroNome}! Tudo bem? ${simbolos.sorriso}`,
    "",
    `Aqui é da *${nomeClinica}*.`,
    "",
    `Seu horário está reservado para *${data}*, às *${hora}*, para *${descricao}*.`,
    "",
    `Você consegue confirmar sua presença? ${simbolos.coracaoAmarelo}`,
    criarRodapeMensagem(
      agendamento,
      endereco,
    ),
  ].join("\n");
}

function criarMensagemLembrete(
  agendamento,
  nomeClinica,
  endereco = null,
) {
  const primeiroNome =
    obterPrimeiroNome(
      agendamento.paciente
        .nome,
    );

  const data =
    formatarDataAtendimento(
      agendamento.inicio,
    );

  const hora =
    formatarHoraAtendimento(
      agendamento.inicio,
    );

  const descricao =
    obterDescricaoAtendimento(
      agendamento,
    );

  return [
    `Olá, ${primeiroNome}! ${simbolos.sorriso}`,
    "",
    `Passando para lembrar que seu atendimento na *${nomeClinica}* está marcado para *${data}*, às *${hora}*.`,
    "",
    `Procedimento: *${descricao}*.`,
    "",
    `Estamos te aguardando! Caso precise reagendar, pedimos que nos avise com antecedência. ${simbolos.brilho}`,
    criarRodapeMensagem(
      agendamento,
      endereco,
    ),
  ].join("\n");
}

function criarMensagemReagendamento(
  agendamento,
  nomeClinica,
  endereco = null,
) {
  const primeiroNome =
    obterPrimeiroNome(
      agendamento.paciente
        .nome,
    );

  const data =
    formatarDataAtendimento(
      agendamento.inicio,
    );

  const hora =
    formatarHoraAtendimento(
      agendamento.inicio,
    );

  const descricao =
    obterDescricaoAtendimento(
      agendamento,
    );

  return [
    `Olá, ${primeiroNome}! Tudo bem? ${simbolos.sorriso}`,
    "",
    `Seu atendimento na *${nomeClinica}* foi reagendado.`,
    "",
    `${simbolos.calendario} Nova data: *${data}*`,
    `${simbolos.relogio} Novo horário: *${hora}*`,
    `${simbolos.brilho} Atendimento: *${descricao}*`,
    "",
    `Pode nos confirmar se o novo horário está bom para você? ${simbolos.coracaoAmarelo}`,
    criarRodapeMensagem(
      agendamento,
      endereco,
    ),
  ].join("\n");
}

function criarMensagemCancelamento(
  agendamento,
  nomeClinica,
) {
  const primeiroNome =
    obterPrimeiroNome(
      agendamento.paciente
        .nome,
    );

  const data =
    formatarDataAtendimento(
      agendamento.inicio,
    );

  const hora =
    formatarHoraAtendimento(
      agendamento.inicio,
    );

  return [
    `Olá, ${primeiroNome}! Tudo bem?`,
    "",
    `Estamos entrando em contato para informar que seu atendimento na *${nomeClinica}*, marcado para *${data}*, às *${hora}*, foi cancelado.`,
    "",
    agendamento
      .motivoCancelamento
      ? `Motivo: ${agendamento.motivoCancelamento}`
      : "Caso queira, podemos ajudar a escolher um novo dia e horário.",
    "",
    `Ficamos à disposição. ${simbolos.coracaoAmarelo}`,
  ].join("\n");
}

export function criarMensagem(
  tipo,
  agendamento,
  nomeClinica,
  endereco = null,
) {
  if (
    tipo ===
    "CONFIRMACAO"
  ) {
    return criarMensagemConfirmacao(
      agendamento,
      nomeClinica,
      endereco,
    );
  }

  if (
    tipo ===
    "LEMBRETE"
  ) {
    return criarMensagemLembrete(
      agendamento,
      nomeClinica,
      endereco,
    );
  }

  if (
    tipo ===
    "REAGENDAMENTO"
  ) {
    return criarMensagemReagendamento(
      agendamento,
      nomeClinica,
      endereco,
    );
  }

  return criarMensagemCancelamento(
    agendamento,
    nomeClinica,
  );
}

export async function buscarAgendamentoCompleto(
  id,
) {
  const agendamento =
    await prisma.agendamento.findUnique({
      where: {
        id,
      },

      include: {
        paciente: {
          select: {
            id: true,
            nome: true,
            telefone: true,
            whatsapp: true,
          },
        },

        profissional: {
          select: {
            id: true,
            nome: true,
          },
        },
      },
    });

  if (!agendamento) {
    throw criarErro(
      "Agendamento não encontrado.",
      404,
    );
  }

  return agendamento;
}

function obterDataEnvio(
  agendamento,
  tipo,
) {
  if (
    tipo ===
    "CONFIRMACAO"
  ) {
    return agendamento
      .confirmacaoEnviadaEm;
  }

  if (
    tipo ===
    "LEMBRETE"
  ) {
    return agendamento
      .lembreteEnviadoEm;
  }

  return null;
}

function tratarErro(
  error,
  response,
) {
  console.error(
    error,
  );

  if (
    error.statusCode
  ) {
    return response
      .status(
        error.statusCode,
      )
      .json({
        erro:
          error.message,
      });
  }

  if (
    error.code ===
    "P2025"
  ) {
    return response
      .status(404)
      .json({
        erro:
          "Agendamento não encontrado.",
      });
  }

  return response
    .status(500)
    .json({
      erro:
        error.message ||
        "Não foi possível preparar a mensagem do WhatsApp.",
    });
}

export async function obterMensagemWhatsAppAgendamento(
  request,
  response,
) {
  try {
    const tipo =
      normalizarTipoMensagem(
        request.query.tipo,
      );

    const agendamento =
      await buscarAgendamentoCompleto(
        request.params.id,
      );

    const telefone =
      normalizarTelefoneWhatsApp(
        agendamento.paciente
          .whatsapp ||
          agendamento.paciente
            .telefone,
      );

    const identidadeMensagem =
      await obterIdentidadeClinicaMensagem(
        request,
      );

    const mensagem =
      criarMensagem(
        tipo,
        agendamento,
        identidadeMensagem.nome,
        identidadeMensagem.endereco,
      );

    const url =
      `https://wa.me/${telefone}?text=${encodeURIComponent(
        mensagem,
      )}`;

    return response.json({
      agendamentoId:
        agendamento.id,

      tipo,

      paciente: {
        id:
          agendamento.paciente
            .id,

        nome:
          agendamento.paciente
            .nome,
      },

      telefone,

      mensagem,

      url,

      enviadoEm:
        obterDataEnvio(
          agendamento,
          tipo,
        ),

      podeMarcarEnviado:
        tipo ===
          "CONFIRMACAO" ||
        tipo ===
          "LEMBRETE",
    });
  } catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}

export async function marcarMensagemWhatsAppEnviada(
  request,
  response,
) {
  try {
    const tipo =
      normalizarTipoMensagem(
        request.body.tipo,
      );

    if (
      tipo !==
        "CONFIRMACAO" &&
      tipo !==
        "LEMBRETE"
    ) {
      throw criarErro(
        "Somente confirmações e lembretes possuem controle de envio.",
      );
    }

    const agendamentoCompleto =
      await buscarAgendamentoCompleto(
        request.params.id,
      );

    const agora =
      new Date();

    // Histórico reconciliado (varredura 13): envio registrado pela
    // Central/Agenda grava a MESMA MensagemWhatsApp do módulo
    // WhatsApp — antes só o timestamp no agendamento mudava e o
    // histórico do WhatsApp não enxergava o envio. Clique repetido
    // em seguida (mesmo agendamento+tipo, menos de 2 minutos) é o
    // mesmo envio: não duplica histórico nem timestamp.
    const recente = await prisma.mensagemWhatsApp.findFirst({
      where: {
        agendamentoId: agendamentoCompleto.id,
        tipo,
        status: "ENVIADO",
        enviadoEm: { gte: new Date(agora.getTime() - 2 * 60 * 1000) },
      },
      orderBy: { enviadoEm: "desc" },
    }).catch(() => null);
    if (recente) {
      return response.json({
        mensagem:
          tipo === "CONFIRMACAO"
            ? "Envio da confirmação já estava registrado."
            : "Envio do lembrete já estava registrado.",
        tipo,
        idempotente: true,
        agendamento: {
          id: agendamentoCompleto.id,
          confirmacaoEnviadaEm: agendamentoCompleto.confirmacaoEnviadaEm,
          lembreteEnviadoEm: agendamentoCompleto.lembreteEnviadoEm,
          updatedAt: agendamentoCompleto.updatedAt,
        },
        mensagemWhatsAppId: recente.id,
      });
    }

    const identidadeMensagem =
      await obterIdentidadeClinicaMensagem(
        request,
      );
    const conteudo = criarMensagem(
      tipo,
      agendamentoCompleto,
      identidadeMensagem.nome,
      identidadeMensagem.endereco,
    );
    const telefone = normalizarTelefoneWhatsApp(
      agendamentoCompleto.paciente.whatsapp ||
        agendamentoCompleto.paciente.telefone,
    );

    const dados =
      tipo ===
      "CONFIRMACAO"
        ? {
            confirmacaoEnviadaEm:
              agora,
          }
        : {
            lembreteEnviadoEm:
              agora,
          };

    // Transação interativa: a forma em array quebra no proxy
    // multi-área ("All elements of the array need to be Prisma
    // Client promises"), provado em Postgres real na varredura 13.
    const { agendamento, registroHistorico } = await prisma.$transaction(
      async (tx) => {
        const agendamentoAtualizado = await tx.agendamento.update({
        where: {
          id:
            request.params.id,
        },

        data:
          dados,

        select: {
          id: true,
          confirmacaoEnviadaEm:
            true,
          lembreteEnviadoEm:
            true,
          updatedAt:
            true,
        },
        });
        const historicoCriado = await tx.mensagemWhatsApp.create({
        data: {
          pacienteId: agendamentoCompleto.pacienteId,
          agendamentoId: agendamentoCompleto.id,
          tipo,
          telefone,
          conteudo,
          status: "ENVIADO",
          enviadoEm: agora,
          modoEnvio: "manual",
        },
        select: { id: true },
        });
        return {
          agendamento: agendamentoAtualizado,
          registroHistorico: historicoCriado,
        };
      },
    );

    return response.json({
      mensagem:
        tipo ===
        "CONFIRMACAO"
          ? "Envio da confirmação registrado com sucesso."
          : "Envio do lembrete registrado com sucesso.",

      tipo,

      agendamento,

      mensagemWhatsAppId: registroHistorico.id,
    });
  } catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}
