import crypto from "node:crypto";

import { Prisma } from "@prisma/client";

import prisma from "../lib/prisma-multiarea.js";
import {
  consumirEstoqueDoProcedimento,
  estornarEstoqueDoProcedimento,
} from "../services/consumo-procedimento.service.js";
import {
  cancelarFinanceiroEProducaoHarmonizacao,
  registrarFinanceiroEProducaoHarmonizacao,
} from "../services/producao-profissional.service.js";

/*
 * EVOLUCAO_CLINICA_V2_BACKEND
 *
 * Regras:
 * - somente rascunhos podem ser editados ou excluídos;
 * - finalizações criam snapshot e hash SHA-256;
 * - evoluções finalizadas não podem ser alteradas;
 * - cancelamentos preservam o registro clínico.
 */

const TIPOS_PERMITIDOS = new Set([
  "AVALIACAO",
  "PROCEDIMENTO",
  "RETORNO",
  "INTERCORRENCIA",
  "OBSERVACAO",
]);

const CAMPOS_PERMITIDOS = [
  "data",
  "tipo",
  "titulo",
  "descricao",
  "produtosUtilizados",
  "fotos",
  "observacoes",
  "proximoRetorno",
  "procedimentoId",
  "quantidadeRealizada",
];

function criarErro(
  mensagem,
  status = 400,
  codigo = "ERRO_EVOLUCAO",
) {
  const erro = new Error(mensagem);

  erro.status = status;
  erro.statusCode = status;
  erro.codigo = codigo;

  return erro;
}

function responderErro(
  erro,
  response,
) {
  console.error(
    "Erro na Evolução Clínica:",
    {
      mensagem: erro?.message,
      codigo: erro?.codigo,
      status: erro?.status || erro?.statusCode,
    },
  );

  return response
    .status(
      erro?.status ||
      erro?.statusCode ||
      500,
    )
    .json({
      erro:
        erro?.message ||
        "Não foi possível concluir a operação da evolução clínica.",

      codigo:
        erro?.codigo ||
        "ERRO_INTERNO_EVOLUCAO",
    });
}

function possuiPropriedade(
  objeto,
  propriedade,
) {
  return Boolean(
    objeto &&
    typeof objeto === "object" &&
    Object.prototype.hasOwnProperty.call(
      objeto,
      propriedade,
    ),
  );
}

function texto(
  valor,
) {
  if (
    valor === null ||
    valor === undefined
  ) {
    return "";
  }

  return String(valor).trim();
}

function textoOpcional(
  valor,
) {
  const resultado = texto(valor);

  return resultado || null;
}

function dataOpcional(
  valor,
  nomeCampo,
) {
  if (
    valor === null ||
    valor === undefined ||
    valor === ""
  ) {
    return null;
  }

  const resultado = new Date(valor);

  if (
    Number.isNaN(
      resultado.getTime(),
    )
  ) {
    throw criarErro(
      `${nomeCampo} possui uma data inválida.`,
      400,
      "DATA_INVALIDA",
    );
  }

  return resultado;
}

function obterProfissional(
  request,
) {
  const id =
    request.usuario?.id ||
    null;

  const nome =
    textoOpcional(
      request.usuario?.nome,
    );

  if (
    !id ||
    !nome
  ) {
    throw criarErro(
      "Não foi possível identificar o profissional autenticado.",
      401,
      "PROFISSIONAL_NAO_IDENTIFICADO",
    );
  }

  return {
    id,
    nome,

    perfil:
      request.usuario?.perfil ||
      null,
  };
}

function prepararDados(
  body,
  {
    parcial = false,
  } = {},
) {
  const origem =
    body &&
    typeof body === "object"
      ? body
      : {};

  const dados = {};

  for (const campo of CAMPOS_PERMITIDOS) {
    if (
      possuiPropriedade(
        origem,
        campo,
      )
    ) {
      dados[campo] =
        origem[campo];
    }
  }

  if (
    !parcial ||
    possuiPropriedade(
      dados,
      "data",
    )
  ) {
    dados.data =
      dataOpcional(
        dados.data,
        "A data da evolução",
      ) ||
      new Date();
  }

  if (
    !parcial ||
    possuiPropriedade(
      dados,
      "tipo",
    )
  ) {
    const tipo =
      texto(
        dados.tipo,
      ).toUpperCase() ||
      "AVALIACAO";

    if (
      !TIPOS_PERMITIDOS.has(
        tipo,
      )
    ) {
      throw criarErro(
        "O tipo informado para a evolução clínica é inválido.",
        400,
        "TIPO_EVOLUCAO_INVALIDO",
      );
    }

    dados.tipo = tipo;
  }

  if (
    !parcial ||
    possuiPropriedade(
      dados,
      "descricao",
    )
  ) {
    const descricao =
      texto(
        dados.descricao,
      );

    if (descricao.length < 3) {
      throw criarErro(
        "Informe uma descrição clínica com pelo menos 3 caracteres.",
        400,
        "DESCRICAO_EVOLUCAO_INVALIDA",
      );
    }

    dados.descricao =
      descricao;
  }

  for (
    const campo of [
      "titulo",
      "produtosUtilizados",
      "fotos",
      "observacoes",
    ]
  ) {
    if (
      !parcial ||
      possuiPropriedade(
        dados,
        campo,
      )
    ) {
      dados[campo] =
        textoOpcional(
          dados[campo],
        );
    }
  }

  if (!parcial || possuiPropriedade(dados, "procedimentoId")) {
    dados.procedimentoId = textoOpcional(dados.procedimentoId);
  }

  if (!parcial || possuiPropriedade(dados, "quantidadeRealizada")) {
    const valor = dados.quantidadeRealizada ?? 1;
    try {
      dados.quantidadeRealizada = new Prisma.Decimal(valor).toDecimalPlaces(3);
    } catch {
      throw criarErro("A quantidade realizada deve ser um decimal valido.", 422, "QUANTIDADE_REALIZADA_INVALIDA");
    }
    if (dados.quantidadeRealizada.lessThanOrEqualTo(0)) {
      throw criarErro("A quantidade realizada deve ser maior que zero.", 422, "QUANTIDADE_REALIZADA_INVALIDA");
    }
  }

  if (
    !parcial ||
    possuiPropriedade(
      dados,
      "proximoRetorno",
    )
  ) {
    dados.proximoRetorno =
      dataOpcional(
        dados.proximoRetorno,
        "A data do próximo retorno",
      );
  }

  if (
    parcial &&
    Object.keys(dados).length === 0
  ) {
    throw criarErro(
      "Nenhum campo válido foi informado para atualização.",
      400,
      "DADOS_ATUALIZACAO_AUSENTES",
    );
  }

  return dados;
}

function ordenarObjeto(
  valor,
) {
  if (valor instanceof Date) {
    return valor.toISOString();
  }

  if (Array.isArray(valor)) {
    return valor.map(
      ordenarObjeto,
    );
  }

  if (
    valor &&
    typeof valor === "object"
  ) {
    return Object
      .keys(valor)
      .sort()
      .reduce(
        (
          acumulador,
          chave,
        ) => {
          acumulador[chave] =
            ordenarObjeto(
              valor[chave],
            );

          return acumulador;
        },
        {},
      );
  }

  return valor;
}

function gerarHashDocumento(
  snapshot,
) {
  const conteudo =
    JSON.stringify(
      ordenarObjeto(
        snapshot,
      ),
    );

  return crypto
    .createHash("sha256")
    .update(
      conteudo,
      "utf8",
    )
    .digest("hex");
}

async function buscarObrigatoria(
  id,
  opcoes = {},
  cliente = prisma,
) {
  const evolucao =
    await cliente
      .evolucaoClinica
      .findUnique({
        where: {
          id,
        },

        ...opcoes,
      });

  if (!evolucao) {
    throw criarErro(
      "Evolução clínica não encontrada.",
      404,
      "EVOLUCAO_NAO_ENCONTRADA",
    );
  }

  return evolucao;
}

export async function listarEvolucoes(
  request,
  response,
) {
  try {
    const pacienteId =
      texto(
        request.params.pacienteId,
      );

    if (!pacienteId) {
      throw criarErro(
        "O paciente não foi informado.",
        400,
        "PACIENTE_NAO_INFORMADO",
      );
    }

    const paciente =
      await prisma
        .paciente
        .findUnique({
          where: {
            id: pacienteId,
          },

          select: {
            id: true,
          },
        });

    if (!paciente) {
      throw criarErro(
        "Paciente não encontrado.",
        404,
        "PACIENTE_NAO_ENCONTRADO",
      );
    }

    const evolucoes =
      await prisma
        .evolucaoClinica
        .findMany({
          where: {
            pacienteId,
          },

          orderBy: [
            {
              data: "desc",
            },

            {
              createdAt: "desc",
            },
          ],
        });

    return response.json(
      evolucoes,
    );
  }
  catch (erro) {
    return responderErro(
      erro,
      response,
    );
  }
}

export async function buscarEvolucao(
  request,
  response,
) {
  try {
    const evolucao =
      await buscarObrigatoria(
        request.params.id,
        {
          include: {
            paciente: {
              select: {
                id: true,
                nome: true,
                cpf: true,
                dataNascimento: true,
              },
            },
          },
        },
      );

    return response.json(
      evolucao,
    );
  }
  catch (erro) {
    return responderErro(
      erro,
      response,
    );
  }
}

export async function criarEvolucao(
  request,
  response,
) {
  try {
    const pacienteId =
      texto(
        request.params.pacienteId,
      );

    if (!pacienteId) {
      throw criarErro(
        "O paciente não foi informado.",
        400,
        "PACIENTE_NAO_INFORMADO",
      );
    }

    const paciente =
      await prisma
        .paciente
        .findUnique({
          where: {
            id: pacienteId,
          },

          select: {
            id: true,
          },
        });

    if (!paciente) {
      throw criarErro(
        "Paciente não encontrado.",
        404,
        "PACIENTE_NAO_ENCONTRADO",
      );
    }

    const profissional =
      obterProfissional(
        request,
      );

    const dados =
      prepararDados(
        request.body,
      );

    const evolucao =
      await prisma
        .evolucaoClinica
        .create({
          data: {
            pacienteId,
            ...dados,

            status: "RASCUNHO",

            profissionalId:
              profissional.id,

            profissionalNome:
              profissional.nome,
          },
        });

    return response
      .status(201)
      .json(evolucao);
  }
  catch (erro) {
    return responderErro(
      erro,
      response,
    );
  }
}

export async function atualizarEvolucao(
  request,
  response,
) {
  try {
    const atual =
      await buscarObrigatoria(
        request.params.id,
      );

    if (
      atual.status !==
      "RASCUNHO"
    ) {
      throw criarErro(
        "Somente evoluções em rascunho podem ser editadas.",
        409,
        "EVOLUCAO_BLOQUEADA",
      );
    }

    const dados =
      prepararDados(
        request.body,
        {
          parcial: true,
        },
      );

    const resultado =
      await prisma
        .evolucaoClinica
        .updateMany({
          where: {
            id: atual.id,
            status: "RASCUNHO",
          },

          data: dados,
        });

    if (resultado.count !== 1) {
      throw criarErro(
        "A evolução foi alterada por outro usuário e não pode mais ser editada.",
        409,
        "EVOLUCAO_ALTERADA_CONCORRENTEMENTE",
      );
    }

    const atualizada =
      await buscarObrigatoria(
        atual.id,
      );

    return response.json(
      atualizada,
    );
  }
  catch (erro) {
    return responderErro(
      erro,
      response,
    );
  }
}

export async function excluirEvolucao(
  request,
  response,
) {
  try {
    const atual =
      await buscarObrigatoria(
        request.params.id,
      );

    if (
      atual.status !==
      "RASCUNHO"
    ) {
      throw criarErro(
        "Somente evoluções em rascunho podem ser excluídas.",
        409,
        "EVOLUCAO_BLOQUEADA",
      );
    }

    const resultado =
      await prisma
        .evolucaoClinica
        .deleteMany({
          where: {
            id: atual.id,
            status: "RASCUNHO",
          },
        });

    if (resultado.count !== 1) {
      throw criarErro(
        "A evolução foi alterada por outro usuário e não pode mais ser excluída.",
        409,
        "EVOLUCAO_ALTERADA_CONCORRENTEMENTE",
      );
    }

    return response
      .status(204)
      .send();
  }
  catch (erro) {
    return responderErro(
      erro,
      response,
    );
  }
}

export async function finalizarEvolucao(
  request,
  response,
) {
  try {
    const finalizada = await prisma.$transaction(async (cliente) => {
    const evolucao =
      await buscarObrigatoria(
        request.params.id,
        {
          include: {
            paciente: {
              select: {
                id: true,
                nome: true,
                cpf: true,
                dataNascimento: true,
              },
            },
          },
        },
        cliente,
      );

    if (
      evolucao.status !==
      "RASCUNHO"
    ) {
      throw criarErro(
        "Somente evoluções em rascunho podem ser finalizadas.",
        409,
        "EVOLUCAO_NAO_ELEGIVEL",
      );
    }

    if (
      texto(
        evolucao.descricao,
      ).length < 3
    ) {
      throw criarErro(
        "A evolução não possui uma descrição clínica válida.",
        400,
        "DESCRICAO_EVOLUCAO_INVALIDA",
      );
    }

    const profissional =
      obterProfissional(
        request,
      );

    if (evolucao.tipo === "PROCEDIMENTO" && !evolucao.procedimentoId) {
      throw criarErro("Selecione o procedimento realizado antes de finalizar a evolucao.", 422, "PROCEDIMENTO_OBRIGATORIO");
    }

    const agora = new Date();

    const snapshot = {
      versao: 2,
      tipoRegistro: "EVOLUCAO_CLINICA",

      paciente: {
        id:
          evolucao.paciente.id,

        nome:
          evolucao.paciente.nome,

        cpf:
          evolucao.paciente.cpf,

        dataNascimento:
          evolucao.paciente
            .dataNascimento
            ?.toISOString() ||
          null,
      },

      profissional: {
        id:
          profissional.id,

        nome:
          profissional.nome,

        perfil:
          profissional.perfil,
      },

      evolucao: {
        id:
          evolucao.id,

        pacienteId:
          evolucao.pacienteId,

        data:
          evolucao.data
            .toISOString(),

        tipo:
          evolucao.tipo,

        titulo:
          evolucao.titulo,

        descricao:
          evolucao.descricao,

        procedimentoId:
          evolucao.procedimentoId,

        quantidadeRealizada:
          evolucao.quantidadeRealizada?.toString() || null,

        produtosUtilizados:
          evolucao.produtosUtilizados,

        fotos:
          evolucao.fotos,

        observacoes:
          evolucao.observacoes,

        proximoRetorno:
          evolucao.proximoRetorno
            ?.toISOString() ||
          null,

        criadaEm:
          evolucao.createdAt
            .toISOString(),

        atualizadaEm:
          evolucao.updatedAt
            .toISOString(),
      },

      finalizadaEm:
        agora.toISOString(),
    };

    const hashDocumento =
      gerarHashDocumento(
        snapshot,
      );

    /*
     * Baixa automática de estoque (decisão do Diego, 2026-12-12):
     * lançou o procedimento na evolução e finalizou, baixa os insumos
     * da ficha na área da evolução — Odontologia e Harmonização.
     * Saldo insuficiente não bloqueia: baixa parcial + pendência
     * registrada. Na Odontologia, o dedupe por paciente+procedimento
     * no mesmo dia evita baixar de novo quando o item do plano de
     * tratamento também é concluído (e vice-versa).
     */
    let baixaEstoque = null;
    if (evolucao.tipo === "PROCEDIMENTO") {
      if (evolucao.areaSistema === "HARMONIZACAO") {
        await registrarFinanceiroEProducaoHarmonizacao({
          cliente,
          evolucao,
          profissional,
        });
      }

      const resultadoBaixa = await consumirEstoqueDoProcedimento({
        cliente,
        areaSistema: evolucao.areaSistema,
        usuario: request.usuario,
        procedimentoId: evolucao.procedimentoId,
        quantidadeRealizada: evolucao.quantidadeRealizada ?? 1,
        origemTipo: `${evolucao.areaSistema}_EVOLUCAO`,
        origemRegistroId: evolucao.id,
        pacienteId: evolucao.pacienteId,
        pacienteNome: evolucao.paciente?.nome || null,
      });
      baixaEstoque = {
        movimentacoes: resultadoBaixa.movimentacoes.length,
        pendencias: resultadoBaixa.pendencias || [],
        idempotente: resultadoBaixa.idempotente,
      };
    }

    const resultado =
      await cliente
        .evolucaoClinica
        .updateMany({
          where: {
            id: evolucao.id,
            status: "RASCUNHO",
          },

          data: {
            status: "FINALIZADA",
            finalizadaEm: agora,
            dadosSnapshot: snapshot,
            hashDocumento,

            profissionalId:
              profissional.id,

            profissionalNome:
              profissional.nome,
          },
        });

    if (resultado.count !== 1) {
      throw criarErro(
        "A evolução foi alterada por outro usuário e não pôde ser finalizada.",
        409,
        "EVOLUCAO_ALTERADA_CONCORRENTEMENTE",
      );
    }

    const registroFinalizado = await buscarObrigatoria(evolucao.id, {}, cliente);
    return { ...registroFinalizado, baixaEstoque };
    }, { timeout: 60_000 });

    return response.json(finalizada);
  }
  catch (erro) {
    return responderErro(
      erro,
      response,
    );
  }
}

export async function cancelarEvolucao(
  request,
  response,
) {
  try {
    const motivo =
      texto(
        request.body?.motivo,
      );

    if (motivo.length < 5) {
      throw criarErro(
        "Informe um motivo de cancelamento com pelo menos 5 caracteres.",
        400,
        "MOTIVO_CANCELAMENTO_INVALIDO",
      );
    }

    const cancelada = await prisma.$transaction(async (cliente) => {
    const evolucao =
      await buscarObrigatoria(
        request.params.id,
        {},
        cliente,
      );

    if (
      ![
        "FINALIZADA",
        "ASSINADA",
      ].includes(
        evolucao.status,
      )
    ) {
      throw criarErro(
        "Somente evoluções finalizadas ou assinadas podem ser canceladas.",
        409,
        "EVOLUCAO_NAO_ELEGIVEL",
      );
    }

    if (evolucao.tipo === "PROCEDIMENTO") {
      await estornarEstoqueDoProcedimento({
        cliente,
        areaSistema: evolucao.areaSistema,
        usuario: request.usuario,
        origemTipo: `${evolucao.areaSistema}_EVOLUCAO`,
        origemRegistroId: evolucao.id,
        observacao: motivo,
      });

      if (evolucao.areaSistema === "HARMONIZACAO") {
        await cancelarFinanceiroEProducaoHarmonizacao({
          cliente,
          evolucaoId: evolucao.id,
          motivo,
        });
      }
    }

    const resultado =
      await cliente
        .evolucaoClinica
        .updateMany({
          where: {
            id: evolucao.id,

            status: {
              in: [
                "FINALIZADA",
                "ASSINADA",
              ],
            },
          },

          data: {
            status: "CANCELADA",
            canceladaEm: new Date(),
            motivoCancelamento: motivo,
          },
        });

    if (resultado.count !== 1) {
      throw criarErro(
        "A evolução foi alterada por outro usuário e não pôde ser cancelada.",
        409,
        "EVOLUCAO_ALTERADA_CONCORRENTEMENTE",
      );
    }

    return buscarObrigatoria(evolucao.id, {}, cliente);
    }, { timeout: 60_000 });

    return response.json(cancelada);
  }
  catch (erro) {
    return responderErro(
      erro,
      response,
    );
  }
}
