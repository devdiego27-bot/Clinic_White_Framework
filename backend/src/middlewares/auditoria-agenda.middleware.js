import prisma from "../lib/prisma-multiarea.js";

import {
  registrarAuditoria,
} from "../utils/auditoria.js";

function propriedadeExiste(
  objeto,
  propriedade,
) {
  return Object.prototype
    .hasOwnProperty.call(
      objeto,
      propriedade,
    );
}

function normalizarCaminho(
  valor,
) {
  const caminho =
    String(
      valor || "/",
    )
      .trim()
      .replace(
        /\/{2,}/g,
        "/",
      );

  if (
    caminho.length > 1 &&
    caminho.endsWith("/")
  ) {
    return caminho.slice(
      0,
      -1,
    );
  }

  return caminho;
}

function normalizarMetodo(
  valor,
) {
  return String(
    valor || "",
  )
    .trim()
    .toUpperCase();
}

function identificarOperacao(
  request,
) {
  const metodo =
    normalizarMetodo(
      request.method,
    );

  const caminho =
    normalizarCaminho(
      request.path,
    );

  if (
    metodo === "POST" &&
    caminho ===
      "/agendamentos"
  ) {
    return {
      tipo:
        "AGENDAMENTO",

      acaoInicial:
        "CRIAR",

      entidadeId:
        null,
    };
  }

  const statusAgendamento =
    caminho.match(
      /^\/agendamentos\/([^/]+)\/status$/,
    );

  if (
    metodo === "PATCH" &&
    statusAgendamento
  ) {
    return {
      tipo:
        "AGENDAMENTO",

      acaoInicial:
        "ALTERAR_STATUS",

      entidadeId:
        decodeURIComponent(
          statusAgendamento[1],
        ),
    };
  }

  const agendamento =
    caminho.match(
      /^\/agendamentos\/([^/]+)$/,
    );

  if (
    agendamento &&
    [
      "PUT",
      "DELETE",
    ].includes(
      metodo,
    )
  ) {
    return {
      tipo:
        "AGENDAMENTO",

      acaoInicial:
        metodo === "PUT"
          ? "EDITAR"
          : "EXCLUIR",

      entidadeId:
        decodeURIComponent(
          agendamento[1],
        ),
    };
  }

  if (
    metodo === "POST" &&
    caminho ===
      "/bloqueios-agenda"
  ) {
    return {
      tipo:
        "BLOQUEIO",

      acaoInicial:
        "CRIAR_BLOQUEIO",

      entidadeId:
        null,
    };
  }

  const bloqueio =
    caminho.match(
      /^\/bloqueios-agenda\/([^/]+)$/,
    );

  if (
    bloqueio &&
    [
      "PUT",
      "DELETE",
    ].includes(
      metodo,
    )
  ) {
    return {
      tipo:
        "BLOQUEIO",

      acaoInicial:
        metodo === "PUT"
          ? "EDITAR_BLOQUEIO"
          : "EXCLUIR_BLOQUEIO",

      entidadeId:
        decodeURIComponent(
          bloqueio[1],
        ),
    };
  }

  return null;
}

function normalizarValor(
  valor,
) {
  if (
    valor === undefined
  ) {
    return null;
  }

  if (
    valor instanceof Date
  ) {
    return valor.toISOString();
  }

  if (
    typeof valor ===
    "bigint"
  ) {
    return valor.toString();
  }

  if (
    Array.isArray(
      valor,
    )
  ) {
    return valor.map(
      normalizarValor,
    );
  }

  if (
    valor &&
    typeof valor ===
      "object"
  ) {
    /*
     * Conversão de Decimal do Prisma.
     */
    if (
      typeof valor.toFixed ===
        "function" &&
      valor.constructor?.name ===
        "Decimal"
    ) {
      return valor.toString();
    }

    const resultado = {};

    for (
      const [
        chave,
        conteudo,
      ] of Object.entries(
        valor,
      )
    ) {
      resultado[chave] =
        normalizarValor(
          conteudo,
        );
    }

    return resultado;
  }

  return valor;
}

function selecionarDadosAgendamento(
  agendamento,
) {
  if (!agendamento) {
    return null;
  }

  const campos = [
    "id",
    "pacienteId",
    "profissionalId",
    "titulo",
    "procedimento",
    "tipo",
    "status",
    "origem",
    "inicio",
    "fim",
    "sala",
    "observacoes",
    "cor",
    "confirmadoEm",
    "atendidoEm",
    "canceladoEm",
    "motivoCancelamento",
    "lembreteEnviadoEm",
    "confirmacaoEnviadaEm",
    "googleCalendarEventId",
    "createdAt",
    "updatedAt",
  ];

  const resultado = {};

  for (
    const campo of campos
  ) {
    if (
      propriedadeExiste(
        agendamento,
        campo,
      )
    ) {
      resultado[campo] =
        normalizarValor(
          agendamento[campo],
        );
    }
  }

  if (
    agendamento.paciente
  ) {
    resultado.paciente = {
      id:
        agendamento.paciente
          .id,

      nome:
        agendamento.paciente
          .nome,

      whatsapp:
        agendamento.paciente
          .whatsapp,

      telefone:
        agendamento.paciente
          .telefone,
    };
  }

  if (
    agendamento.profissional
  ) {
    resultado.profissional = {
      id:
        agendamento.profissional
          .id,

      nome:
        agendamento.profissional
          .nome,

      email:
        agendamento.profissional
          .email,
    };
  }

  return resultado;
}

function selecionarDadosBloqueio(
  bloqueio,
) {
  if (!bloqueio) {
    return null;
  }

  return normalizarValor(
    bloqueio,
  );
}

async function buscarAgendamento(
  id,
) {
  if (!id) {
    return null;
  }

  return prisma.agendamento.findUnique({
    where: {
      id,
    },

    include: {
      paciente: {
        select: {
          id: true,
          nome: true,
          whatsapp: true,
          telefone: true,
        },
      },

      profissional: {
        select: {
          id: true,
          nome: true,
          email: true,
        },
      },
    },
  });
}

async function buscarBloqueio(
  id,
) {
  if (!id) {
    return null;
  }

  return prisma.bloqueioAgenda.findUnique({
    where: {
      id,
    },
  });
}

async function buscarEntidade(
  tipo,
  id,
) {
  if (
    tipo ===
    "AGENDAMENTO"
  ) {
    return buscarAgendamento(
      id,
    );
  }

  return buscarBloqueio(
    id,
  );
}

function extrairObjetoEntidade(
  corpoResposta,
  tipo,
) {
  if (
    !corpoResposta ||
    typeof corpoResposta !==
      "object"
  ) {
    return null;
  }

  const nomesPossiveis =
    tipo ===
    "AGENDAMENTO"
      ? [
          "agendamento",
          "evento",
          "data",
        ]
      : [
          "bloqueio",
          "bloqueioAgenda",
          "data",
        ];

  if (
    corpoResposta.id
  ) {
    return corpoResposta;
  }

  for (
    const nome of nomesPossiveis
  ) {
    const valor =
      corpoResposta[nome];

    if (
      valor &&
      typeof valor ===
        "object"
    ) {
      if (
        valor.id
      ) {
        return valor;
      }

      if (
        tipo ===
          "AGENDAMENTO" &&
        valor.agendamento?.id
      ) {
        return valor
          .agendamento;
      }

      if (
        tipo ===
          "BLOQUEIO" &&
        valor.bloqueio?.id
      ) {
        return valor
          .bloqueio;
      }
    }
  }

  return null;
}

function valoresDataSaoDiferentes(
  primeiro,
  segundo,
) {
  if (
    !primeiro &&
    !segundo
  ) {
    return false;
  }

  const dataPrimeiro =
    primeiro
      ? new Date(
          primeiro,
        ).getTime()
      : null;

  const dataSegundo =
    segundo
      ? new Date(
          segundo,
        ).getTime()
      : null;

  return (
    dataPrimeiro !==
    dataSegundo
  );
}

function identificarReagendamento(
  dadosAnteriores,
  dadosNovos,
) {
  if (
    !dadosAnteriores ||
    !dadosNovos
  ) {
    return false;
  }

  return (
    valoresDataSaoDiferentes(
      dadosAnteriores.inicio,
      dadosNovos.inicio,
    ) ||
    valoresDataSaoDiferentes(
      dadosAnteriores.fim,
      dadosNovos.fim,
    )
  );
}

function obterAcaoPorStatus(
  status,
) {
  const acoesPorStatus = {
    AGENDADO:
      "REABRIR_AGENDAMENTO",

    CONFIRMADO:
      "CONFIRMAR",

    EM_ATENDIMENTO:
      "INICIAR_ATENDIMENTO",

    ATENDIDO:
      "CONCLUIR_ATENDIMENTO",

    FALTOU:
      "REGISTRAR_FALTA",

    CANCELADO:
      "CANCELAR",
  };

  return (
    acoesPorStatus[
      status
    ] ||
    "ALTERAR_STATUS"
  );
}

function determinarAcaoFinal({
  operacao,
  dadosAnteriores,
  dadosNovos,
  request,
}) {
  if (
    operacao.tipo ===
      "BLOQUEIO"
  ) {
    return operacao
      .acaoInicial;
  }

  if (
    operacao.acaoInicial ===
      "EDITAR" &&
    identificarReagendamento(
      dadosAnteriores,
      dadosNovos,
    )
  ) {
    return "REAGENDAR";
  }

  if (
    operacao.acaoInicial ===
    "ALTERAR_STATUS"
  ) {
    const novoStatus =
      dadosNovos?.status ||
      request.body?.status ||
      null;

    return obterAcaoPorStatus(
      novoStatus,
    );
  }

  return operacao
    .acaoInicial;
}

function obterNomePaciente(
  dadosAnteriores,
  dadosNovos,
) {
  return (
    dadosNovos?.paciente
      ?.nome ||
    dadosAnteriores?.paciente
      ?.nome ||
    "paciente não identificado"
  );
}

function obterDescricaoBloqueio(
  dadosAnteriores,
  dadosNovos,
) {
  return (
    dadosNovos?.titulo ||
    dadosNovos?.descricao ||
    dadosNovos?.motivo ||
    dadosAnteriores?.titulo ||
    dadosAnteriores?.descricao ||
    dadosAnteriores?.motivo ||
    "bloqueio de horário"
  );
}

function criarDescricaoAgendamento({
  acao,
  usuarioNome,
  pacienteNome,
}) {
  const descricoes = {
    CRIAR:
      `${usuarioNome} criou um agendamento para ${pacienteNome}.`,

    EDITAR:
      `${usuarioNome} alterou o agendamento de ${pacienteNome}.`,

    REAGENDAR:
      `${usuarioNome} reagendou o atendimento de ${pacienteNome}.`,

    CONFIRMAR:
      `${usuarioNome} confirmou o agendamento de ${pacienteNome}.`,

    INICIAR_ATENDIMENTO:
      `${usuarioNome} iniciou o atendimento de ${pacienteNome}.`,

    CONCLUIR_ATENDIMENTO:
      `${usuarioNome} concluiu o atendimento de ${pacienteNome}.`,

    REGISTRAR_FALTA:
      `${usuarioNome} registrou a falta de ${pacienteNome}.`,

    CANCELAR:
      `${usuarioNome} cancelou o agendamento de ${pacienteNome}.`,

    REABRIR_AGENDAMENTO:
      `${usuarioNome} retornou o agendamento de ${pacienteNome} para agendado.`,

    ALTERAR_STATUS:
      `${usuarioNome} alterou o status do agendamento de ${pacienteNome}.`,

    EXCLUIR:
      `${usuarioNome} excluiu o agendamento de ${pacienteNome}.`,
  };

  return (
    descricoes[
      acao
    ] ||
    `${usuarioNome} realizou uma alteração no agendamento de ${pacienteNome}.`
  );
}

function criarDescricaoBloqueio({
  acao,
  usuarioNome,
  bloqueioDescricao,
}) {
  const descricoes = {
    CRIAR_BLOQUEIO:
      `${usuarioNome} criou o bloqueio ${bloqueioDescricao}.`,

    EDITAR_BLOQUEIO:
      `${usuarioNome} alterou o bloqueio ${bloqueioDescricao}.`,

    EXCLUIR_BLOQUEIO:
      `${usuarioNome} excluiu o bloqueio ${bloqueioDescricao}.`,
  };

  return (
    descricoes[
      acao
    ] ||
    `${usuarioNome} realizou uma operação em um bloqueio da agenda.`
  );
}

export async function auditarOperacoesAgenda(
  request,
  response,
  next,
) {
  const operacao =
    identificarOperacao(
      request,
    );

  if (!operacao) {
    return next();
  }

  let entidadeAnterior =
    null;

  try {
    if (
      operacao.entidadeId
    ) {
      entidadeAnterior =
        await buscarEntidade(
          operacao.tipo,
          operacao.entidadeId,
        );
    }
  } catch (error) {
    /*
     * Uma falha na preparação da auditoria não deve
     * bloquear a operação principal.
     */
    console.error(
      "Erro ao buscar dados anteriores da agenda:",
      error,
    );
  }

  let corpoResposta =
    null;

  const jsonOriginal =
    response.json.bind(
      response,
    );

  response.json = (
    corpo,
  ) => {
    corpoResposta =
      corpo;

    return jsonOriginal(
      corpo,
    );
  };

  response.once(
    "finish",
    () => {
      void registrarAuditoriaAgenda({
        request,
        response,
        operacao,
        entidadeAnterior,
        corpoResposta,
      });
    },
  );

  return next();
}

async function registrarAuditoriaAgenda({
  request,
  response,
  operacao,
  entidadeAnterior,
  corpoResposta,
}) {
  try {
    if (
      response.statusCode <
        200 ||
      response.statusCode >=
        300
    ) {
      return;
    }

    const entidadeResposta =
      extrairObjetoEntidade(
        corpoResposta,
        operacao.tipo,
      );

    const entidadeId =
      operacao.entidadeId ||
      entidadeResposta?.id ||
      null;

    let entidadeNova =
      null;

    if (
      operacao.acaoInicial !==
        "EXCLUIR" &&
      operacao.acaoInicial !==
        "EXCLUIR_BLOQUEIO" &&
      entidadeId
    ) {
      try {
        entidadeNova =
          await buscarEntidade(
            operacao.tipo,
            entidadeId,
          );
      } catch (error) {
        console.error(
          "Erro ao buscar dados novos da agenda:",
          error,
        );
      }
    }

    if (
      !entidadeNova &&
      entidadeResposta
    ) {
      entidadeNova =
        entidadeResposta;
    }

    const dadosAnteriores =
      operacao.tipo ===
        "AGENDAMENTO"
        ? selecionarDadosAgendamento(
            entidadeAnterior,
          )
        : selecionarDadosBloqueio(
            entidadeAnterior,
          );

    const dadosNovos =
      operacao.tipo ===
        "AGENDAMENTO"
        ? selecionarDadosAgendamento(
            entidadeNova,
          )
        : selecionarDadosBloqueio(
            entidadeNova,
          );

    const acao =
      determinarAcaoFinal({
        operacao,
        dadosAnteriores,
        dadosNovos,
        request,
      });

    const usuarioNome =
      request.usuario?.nome ||
      "Usuário não identificado";

    let descricao;

    if (
      operacao.tipo ===
      "AGENDAMENTO"
    ) {
      descricao =
        criarDescricaoAgendamento({
          acao,
          usuarioNome,

          pacienteNome:
            obterNomePaciente(
              dadosAnteriores,
              dadosNovos,
            ),
        });
    } else {
      descricao =
        criarDescricaoBloqueio({
          acao,
          usuarioNome,

          bloqueioDescricao:
            obterDescricaoBloqueio(
              dadosAnteriores,
              dadosNovos,
            ),
        });
    }

    await registrarAuditoria({
      request,

      acao,

      modulo:
        "AGENDA",

      entidade:
        operacao.tipo ===
          "AGENDAMENTO"
          ? "Agendamento"
          : "BloqueioAgenda",

      entidadeId,

      descricao,

      dadosAnteriores:
        [
          "CRIAR",
          "CRIAR_BLOQUEIO",
        ].includes(
          acao,
        )
          ? null
          : dadosAnteriores,

      dadosNovos:
        [
          "EXCLUIR",
          "EXCLUIR_BLOQUEIO",
        ].includes(
          acao,
        )
          ? null
          : dadosNovos,
    });
  } catch (error) {
    console.error(
      "Erro ao registrar auditoria da agenda:",
      error,
    );
  }
}