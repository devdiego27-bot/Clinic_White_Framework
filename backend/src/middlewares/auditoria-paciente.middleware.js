import prisma from "../lib/prisma.js";

import {
  registrarAuditoria,
} from "../utils/auditoria.js";

const camposAuditadosPaciente = [
  "id",
  "nome",
  "cpf",
  "rg",
  "dataNascimento",
  "sexo",
  "telefone",
  "whatsapp",
  "email",
  "instagram",
  "profissao",
  "estadoCivil",
  "cep",
  "rua",
  "numero",
  "bairro",
  "cidade",
  "estado",
  "complemento",
  "dataPrimeiroAtendimento",
  "ultimoAtendimento",
  "qtdProcedimentos",
  "valorTotalGasto",
  "ticketMedio",
  "procedimentosFavoritos",
];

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

function selecionarDadosPaciente(
  dados,
) {
  if (
    !dados ||
    typeof dados !==
      "object"
  ) {
    return null;
  }

  const resultado = {};

  for (
    const campo of camposAuditadosPaciente
  ) {
    if (
      propriedadeExiste(
        dados,
        campo,
      )
    ) {
      resultado[campo] =
        dados[campo];
    }
  }

  return Object.keys(
    resultado,
  ).length
    ? resultado
    : null;
}

function extrairIdDaRota(
  request,
) {
  const caminho =
    String(
      request.path ||
        "",
    ).trim();

  const correspondencia =
    caminho.match(
      /^\/([^/]+)\/?$/,
    );

  if (
    !correspondencia
  ) {
    return null;
  }

  return decodeURIComponent(
    correspondencia[1],
  );
}

function extrairPacienteResposta(
  corpoResposta,
) {
  if (
    !corpoResposta ||
    typeof corpoResposta !==
      "object"
  ) {
    return null;
  }

  if (
    corpoResposta.id
  ) {
    return corpoResposta;
  }

  if (
    corpoResposta.paciente &&
    typeof corpoResposta.paciente ===
      "object"
  ) {
    return corpoResposta
      .paciente;
  }

  if (
    corpoResposta.data &&
    typeof corpoResposta.data ===
      "object"
  ) {
    if (
      corpoResposta.data.id
    ) {
      return corpoResposta
        .data;
    }

    if (
      corpoResposta.data
        .paciente
    ) {
      return corpoResposta
        .data
        .paciente;
    }
  }

  return null;
}

function identificarOperacao(
  request,
) {
  const metodo =
    String(
      request.method ||
        "",
    )
      .trim()
      .toUpperCase();

  const caminho =
    String(
      request.path ||
        "/",
    ).trim();

  if (
    metodo ===
      "POST" &&
    (
      caminho === "/" ||
      caminho === ""
    )
  ) {
    return {
      acao:
        "CRIAR",

      entidadeId:
        null,
    };
  }

  const entidadeId =
    extrairIdDaRota(
      request,
    );

  if (
    !entidadeId
  ) {
    return null;
  }

  if (
    metodo ===
    "PUT"
  ) {
    return {
      acao:
        "EDITAR",

      entidadeId,
    };
  }

  if (
    metodo ===
    "DELETE"
  ) {
    return {
      acao:
        "EXCLUIR",

      entidadeId,
    };
  }

  return null;
}

async function buscarPaciente(
  pacienteId,
) {
  if (!pacienteId) {
    return null;
  }

  return prisma.paciente.findUnique({
    where: {
      id:
        pacienteId,
    },
  });
}

function obterNomePaciente(
  dadosNovos,
  dadosAnteriores,
) {
  return (
    dadosNovos?.nome ||
    dadosAnteriores?.nome ||
    "paciente não identificado"
  );
}

function criarDescricao({
  acao,
  usuarioNome,
  pacienteNome,
}) {
  if (
    acao ===
    "CRIAR"
  ) {
    return `${usuarioNome} cadastrou o paciente ${pacienteNome}.`;
  }

  if (
    acao ===
    "EDITAR"
  ) {
    return `${usuarioNome} alterou o cadastro do paciente ${pacienteNome}.`;
  }

  return `${usuarioNome} excluiu o paciente ${pacienteNome}.`;
}

export async function auditarOperacoesPaciente(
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

  let pacienteAnterior =
    null;

  try {
    if (
      operacao.entidadeId
    ) {
      pacienteAnterior =
        await buscarPaciente(
          operacao.entidadeId,
        );
    }
  } catch (error) {
    /*
     * Uma falha ao preparar a auditoria não deve
     * impedir a operação principal.
     */
    console.error(
      "Erro ao buscar paciente antes da auditoria:",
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
      void registrarAuditoriaPaciente({
        request,
        response,
        operacao,
        pacienteAnterior,
        corpoResposta,
      });
    },
  );

  return next();
}

async function registrarAuditoriaPaciente({
  request,
  response,
  operacao,
  pacienteAnterior,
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

    const pacienteResposta =
      extrairPacienteResposta(
        corpoResposta,
      );

    const pacienteId =
      operacao.entidadeId ||
      pacienteResposta?.id ||
      null;

    let pacienteNovo =
      null;

    if (
      operacao.acao !==
        "EXCLUIR" &&
      pacienteId
    ) {
      pacienteNovo =
        await buscarPaciente(
          pacienteId,
        );
    }

    if (
      !pacienteNovo &&
      pacienteResposta
    ) {
      pacienteNovo =
        pacienteResposta;
    }

    const dadosAnteriores =
      selecionarDadosPaciente(
        pacienteAnterior,
      );

    const dadosNovos =
      selecionarDadosPaciente(
        pacienteNovo,
      );

    const pacienteNome =
      obterNomePaciente(
        dadosNovos,
        dadosAnteriores,
      );

    const usuarioNome =
      request.usuario?.nome ||
      "Usuário não identificado";

    await registrarAuditoria({
      request,

      acao:
        operacao.acao,

      modulo:
        "PACIENTES",

      entidade:
        "Paciente",

      entidadeId:
        pacienteId,

      descricao:
        criarDescricao({
          acao:
            operacao.acao,

          usuarioNome,

          pacienteNome,
        }),

      dadosAnteriores:
        operacao.acao ===
        "CRIAR"
          ? null
          : dadosAnteriores,

      dadosNovos:
        operacao.acao ===
        "EXCLUIR"
          ? null
          : dadosNovos,
    });
  } catch (error) {
    console.error(
      "Erro ao registrar auditoria do paciente:",
      error,
    );
  }
}