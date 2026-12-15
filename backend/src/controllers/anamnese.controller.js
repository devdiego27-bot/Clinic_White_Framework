import crypto from "node:crypto";

import prisma from "../lib/prisma-multiarea.js";
import {
  anexarDivergenciasSaudeGeral,
  sincronizarSaudeGeralEntreAreas,
} from "../services/anamnese-saude-geral.service.js";

const CAMPOS_BOOLEANOS = [
  "diabetes",
  "hipertensao",
  "cardiopatias",
  "gestante",
  "lactante",
  "alergias",
  "epilepsia",
  "autoimunes",
  "herpes",
  "hiv",
  "hepatite",
  "cancer",
  "tabagismo",
  "consumoAlcool",
  "frontal",
  "glabela",
  "olheiras",
  "nariz",
  "malar",
  "bigodeChines",
  "mandibula",
  "queixo",
  "labios",
  "mento",
  "pescoco",
  "papada",
  "pele",
  "flacidez",
  "assimetria",
];

const CAMPOS_TEXTO = [
  "medicamentosUso",
  "cirurgiasAnteriores",
  "procedimentosEsteticos",
  "alergiasDescricao",
  "observacoes",
  "fototipo",
  "classificacaoGlogau",
];

const CAMPOS_SNAPSHOT = [
  "dataPreenchimento",
  ...CAMPOS_BOOLEANOS,
  ...CAMPOS_TEXTO,
];

function normalizarBooleano(
  valor,
) {
  if (
    valor === true ||
    valor === "true" ||
    valor === 1 ||
    valor === "1"
  ) {
    return true;
  }

  return false;
}

function normalizarTexto(
  valor,
) {
  if (
    valor === undefined
  ) {
    return undefined;
  }

  if (
    valor === null
  ) {
    return null;
  }

  const texto =
    String(
      valor,
    ).trim();

  return texto ||
    null;
}

function normalizarData(
  valor,
) {
  if (
    !valor
  ) {
    return new Date();
  }

  const data =
    new Date(
      valor,
    );

  if (
    Number.isNaN(
      data.getTime(),
    )
  ) {
    const erro =
      new Error(
        "A data de preenchimento é inválida.",
      );

    erro.statusCode =
      400;

    throw erro;
  }

  return data;
}

function prepararDados(
  corpo = {},
  parcial = false,
) {
  const dados = {};

  if (
    !parcial ||
    corpo.dataPreenchimento !==
      undefined
  ) {
    dados.dataPreenchimento =
      normalizarData(
        corpo.dataPreenchimento,
      );
  }

  for (
    const campo of
    CAMPOS_BOOLEANOS
  ) {
    if (
      parcial &&
      corpo[campo] ===
        undefined
    ) {
      continue;
    }

    dados[campo] =
      normalizarBooleano(
        corpo[campo],
      );
  }

  for (
    const campo of
    CAMPOS_TEXTO
  ) {
    if (
      parcial &&
      corpo[campo] ===
        undefined
    ) {
      continue;
    }

    dados[campo] =
      normalizarTexto(
        corpo[campo],
      );
  }

  return dados;
}

function tratarErro(
  error,
  response,
) {
  console.error(
    "Erro no módulo de anamnese:",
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
        ...(error.codigo ? { codigo: error.codigo } : {}),
        ...(error.detalhes ? { detalhes: error.detalhes } : {}),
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
          "Anamnese não encontrada.",
      });
  }

  return response
    .status(500)
    .json({
      erro:
        "Não foi possível concluir a operação com a anamnese.",
    });
}

function criarErro(
  mensagem,
  statusCode = 400,
) {
  const erro =
    new Error(
      mensagem,
    );

  erro.statusCode =
    statusCode;

  return erro;
}

function selecionarDadosSnapshot(
  anamnese,
) {
  const dados = {};

  for (
    const campo of
    CAMPOS_SNAPSHOT
  ) {
    dados[campo] =
      anamnese[campo] ??
      null;
  }

  return dados;
}

function montarSnapshot(
  anamnese,
) {
  return {
    versao:
      1,

    geradoEm:
      new Date()
        .toISOString(),

    paciente: {
      id:
        anamnese.paciente.id,

      nome:
        anamnese.paciente.nome,

      cpf:
        anamnese.paciente.cpf,

      rg:
        anamnese.paciente.rg,

      dataNascimento:
        anamnese.paciente
          .dataNascimento,

      telefone:
        anamnese.paciente
          .telefone,

      email:
        anamnese.paciente
          .email,
    },

    anamnese:
      selecionarDadosSnapshot(
        anamnese,
      ),
  };
}

function gerarHashSnapshot(
  snapshot,
) {
  return crypto
    .createHash(
      "sha256",
    )
    .update(
      JSON.stringify(
        snapshot,
      ),
      "utf8",
    )
    .digest(
      "hex",
    );
}

async function buscarAnamneseCompleta(
  id,
) {
  return prisma
    .anamnese
    .findUnique({
      where: {
        id,
      },

      include: {
        fotos:
          true,

        paciente: {
          select: {
            id:
              true,

            nome:
              true,

            cpf:
              true,

            rg:
              true,

            dataNascimento:
              true,

            telefone:
              true,

            email:
              true,
          },
        },
      },
    });
}

export async function listarAnamneses(
  request,
  response,
) {
  try {
    const anamneses =
      await prisma
        .anamnese
        .findMany({
          where: {
            pacienteId:
              request.params
                .pacienteId,
          },

          include: {
            fotos:
              true,
          },

          orderBy: [
            {
              dataPreenchimento:
                "desc",
            },

            {
              createdAt:
                "desc",
            },
          ],
        });

    return response.json(
      await anexarDivergenciasSaudeGeral(anamneses, {
        pacienteId: request.params.pacienteId,
        areaAtual: "HARMONIZACAO",
      }),
    );
  }
  catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}

export async function buscarAnamnese(
  request,
  response,
) {
  try {
    const anamnese =
      await buscarAnamneseCompleta(
        request.params.id,
      );

    if (
      !anamnese
    ) {
      return response
        .status(404)
        .json({
          erro:
            "Anamnese não encontrada.",
        });
    }

    return response.json(
      anamnese,
    );
  }
  catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}

export async function criarAnamnese(
  request,
  response,
) {
  try {
    const paciente =
      await prisma
        .paciente
        .findUnique({
          where: {
            id:
              request.params
                .pacienteId,
          },

          select: {
            id:
              true,
          },
        });

    if (
      !paciente
    ) {
      return response
        .status(404)
        .json({
          erro:
            "Paciente não encontrado.",
        });
    }

    const dados =
      prepararDados(
        request.body,
      );

    const anamnese =
      await prisma
        .anamnese
        .create({
          data: {
            pacienteId:
              request.params
                .pacienteId,

            status:
              "RASCUNHO",

            ...dados,
          },

          include: {
            fotos:
              true,
          },
        });

    const saudeGeral = await sincronizarSaudeGeralEntreAreas({
      pacienteId: request.params.pacienteId,
      areaOrigem: "HARMONIZACAO",
      registroAnterior: null,
      registroAtual: anamnese,
    });

    return response
      .status(201)
      .json({
        ...anamnese,
        saudeGeral,
      });
  }
  catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}

export async function atualizarAnamnese(
  request,
  response,
) {
  try {
    const existente =
      await prisma
        .anamnese
        .findUnique({
          where: {
            id:
              request.params.id,
          },

          // Registro inteiro: a saúde geral compartilhada compara
          // com o valor anterior para sincronizar só o que mudou
          // (varredura 13).
        });

    if (
      !existente
    ) {
      throw criarErro(
        "Anamnese não encontrada.",
        404,
      );
    }

    if (
      existente.status !==
      "RASCUNHO"
    ) {
      throw criarErro(
        "Somente anamneses em rascunho podem ser alteradas.",
        409,
      );
    }

    const dados =
      prepararDados(
        request.body,
        true,
      );

    const anamnese =
      await prisma
        .anamnese
        .update({
          where: {
            id:
              request.params.id,
          },

          data:
            dados,

          include: {
            fotos:
              true,
          },
        });

    const saudeGeral = await sincronizarSaudeGeralEntreAreas({
      pacienteId: existente.pacienteId,
      areaOrigem: "HARMONIZACAO",
      registroAnterior: existente,
      registroAtual: anamnese,
    });

    return response.json({
      ...anamnese,
      saudeGeral,
    });
  }
  catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}

export async function excluirAnamnese(
  request,
  response,
) {
  try {
    const existente =
      await prisma
        .anamnese
        .findUnique({
          where: {
            id:
              request.params.id,
          },

          select: {
            id:
              true,

            status:
              true,
          },
        });

    if (
      !existente
    ) {
      throw criarErro(
        "Anamnese não encontrada.",
        404,
      );
    }

    if (
      existente.status !==
      "RASCUNHO"
    ) {
      throw criarErro(
        "Somente anamneses em rascunho podem ser excluídas.",
        409,
      );
    }

    await prisma
      .anamnese
      .delete({
        where: {
          id:
            request.params.id,
        },
      });

    return response
      .status(204)
      .send();
  }
  catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}

function camposFaltantesFinalizacao(anamnese) {
  const temTexto = CAMPOS_TEXTO.some(
    (campo) => String(anamnese[campo] ?? "").trim(),
  );
  const temMarcacao = CAMPOS_BOOLEANOS.some(
    (campo) => anamnese[campo] === true,
  );
  return temTexto || temMarcacao
    ? []
    : ["pelo menos um campo clínico (texto ou marcação) da anamnese"];
}

export async function finalizarAnamnese(
  request,
  response,
) {
  try {
    const existente =
      await buscarAnamneseCompleta(
        request.params.id,
      );

    if (
      !existente
    ) {
      throw criarErro(
        "Anamnese não encontrada.",
        404,
      );
    }

    if (
      existente.status ===
      "CANCELADA"
    ) {
      throw criarErro(
        "Uma anamnese cancelada não pode ser finalizada.",
        409,
      );
    }

    if (
      existente.status ===
      "ASSINADA"
    ) {
      throw criarErro(
        "A anamnese já foi assinada e não pode ser finalizada novamente.",
        409,
      );
    }

    if (
      existente.status ===
      "FINALIZADA"
    ) {
      return response.json(
        existente,
      );
    }

    // Salvar + finalizar numa chamada só: grava os campos atuais da
    // tela antes de fechar (não finaliza versão antiga do rascunho).
    let registroAtual = existente;
    const corpo =
      request.body &&
      typeof request.body === "object"
        ? request.body
        : {};
    const { finalizar: _finalizar, ...camposSalvar } = corpo;
    if (Object.keys(camposSalvar).length) {
      registroAtual = await prisma.anamnese.update({
        where: { id: existente.id },
        data: prepararDados(camposSalvar, true),
        include: {
          fotos: true,
          paciente: {
            select: {
              id: true, nome: true, cpf: true, rg: true,
              dataNascimento: true, telefone: true, email: true,
            },
          },
        },
      });
    }

    const faltantes = camposFaltantesFinalizacao(registroAtual);
    if (faltantes.length) {
      const erro = criarErro(
        `Não foi possível finalizar a anamnese: falta preencher ${faltantes.join(", ")}.`,
        422,
      );
      erro.codigo = "ANAMNESE_INCOMPLETA";
      erro.detalhes = { faltantes };
      throw erro;
    }

    const snapshot =
      montarSnapshot(
        registroAtual,
      );

    const hashDocumento =
      gerarHashSnapshot(
        snapshot,
      );

    const anamnese =
      await prisma
        .anamnese
        .update({
          where: {
            id:
              registroAtual.id,
          },

          data: {
            status:
              "FINALIZADA",

            finalizadaEm:
              new Date(),

            dadosSnapshot:
              snapshot,

            hashDocumento,
          },

          include: {
            fotos:
              true,

            paciente: {
              select: {
                id:
                  true,

                nome:
                  true,

                cpf:
                  true,

                rg:
                  true,

                dataNascimento:
                  true,

                telefone:
                  true,

                email:
                  true,
              },
            },
          },
        });

    const saudeGeral = await sincronizarSaudeGeralEntreAreas({
      pacienteId: existente.pacienteId,
      areaOrigem: "HARMONIZACAO",
      registroAnterior: existente,
      registroAtual: anamnese,
    });

    return response.json({
      ...anamnese,
      saudeGeral,
    });
  }
  catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}

export async function cancelarAnamnese(
  request,
  response,
) {
  try {
    const motivo =
      normalizarTexto(
        request.body
          ?.motivo,
      );

    if (
      !motivo ||
      motivo.length <
        5
    ) {
      throw criarErro(
        "Informe o motivo do cancelamento com pelo menos 5 caracteres.",
        400,
      );
    }

    const existente =
      await prisma
        .anamnese
        .findUnique({
          where: {
            id:
              request.params.id,
          },
        });

    if (
      !existente
    ) {
      throw criarErro(
        "Anamnese não encontrada.",
        404,
      );
    }

    if (
      existente.status ===
      "CANCELADA"
    ) {
      return response.json(
        existente,
      );
    }

    const anamnese =
      await prisma
        .anamnese
        .update({
          where: {
            id:
              existente.id,
          },

          data: {
            status:
              "CANCELADA",

            canceladaEm:
              new Date(),

            motivoCancelamento:
              motivo,
          },

          include: {
            fotos:
              true,
          },
        });

    return response.json(
      anamnese,
    );
  }
  catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}
