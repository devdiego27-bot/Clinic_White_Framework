import prisma from "../lib/prisma-multiarea.js";
import { obterAreaAtivaContexto } from "../lib/contexto-area-requisicao.js";
import { filtrarPorBuscaSemAcento } from "../utils/normalizacao-texto.js";
import {
  ErroCrudGenerico,
  atualizarProcedimento,
  buscarProcedimentoPorId,
  criarProcedimento,
  excluirProcedimento,
  listarProcedimentos,
} from "../services/procedimentos.service.js";

function responderErroConhecido(
  error,
  response,
  next,
) {
  if (
    error instanceof
      ErroCrudGenerico ||
    Number.isInteger(
      error?.status ||
      error?.statusCode,
    )
  ) {
    return response
      .status(
        error.status ||
        error.statusCode ||
        400,
      )
      .json({
        erro:
          error.message,

        codigo:
          error.codigo ||
          "ERRO_PROCEDIMENTO",

        detalhes:
          error.detalhes,
      });
  }

  return next(
    error,
  );
}

export async function listar(
  request,
  response,
  next,
) {
  try {
    const {
      pagina,
      limite,
      busca,
      ...filtros
    } =
      request.query;

    const resultado =
      await listarProcedimentos({
        pagina,
        limite,
        busca,
        filtros,
      });

    return response
      .status(200)
      .json(
        resultado,
      );
  }
  catch (error) {
    return responderErroConhecido(
      error,
      response,
      next,
    );
  }
}

export async function buscarPorId(
  request,
  response,
  next,
) {
  try {
    const item =
      await buscarProcedimentoPorId(
        request.params.id,
      );

    if (!item) {
      return response
        .status(404)
        .json({
          erro:
            "O registro solicitado não foi encontrado.",

          codigo:
            "registro_nao_encontrado",
        });
    }

    return response
      .status(200)
      .json({
        item,
      });
  }
  catch (error) {
    return responderErroConhecido(
      error,
      response,
      next,
    );
  }
}

export async function criar(
  request,
  response,
  next,
) {
  try {
    const item =
      await criarProcedimento(
        request.body,
      );

    return response
      .status(201)
      .json({
        mensagem:
          "Procedimento cadastrado com sucesso.",

        item,
      });
  }
  catch (error) {
    return responderErroConhecido(
      error,
      response,
      next,
    );
  }
}

export async function atualizar(
  request,
  response,
  next,
) {
  try {
    const item =
      await atualizarProcedimento(
        request.params.id,
        request.body,
      );

    if (!item) {
      return response
        .status(404)
        .json({
          erro:
            "O procedimento solicitado não foi encontrado.",

          codigo:
            "registro_nao_encontrado",
        });
    }

    return response
      .status(200)
      .json({
        mensagem:
          "Procedimento atualizado com sucesso.",

        item,
      });
  }
  catch (error) {
    return responderErroConhecido(
      error,
      response,
      next,
    );
  }
}

export async function excluir(
  request,
  response,
  next,
) {
  try {
    await excluirProcedimento(
      request.params.id,
    );

    return response
      .status(200)
      .json({
        mensagem:
          "Registro excluído com sucesso.",
      });
  }
  catch (error) {
    return responderErroConhecido(
      error,
      response,
      next,
    );
  }
}
// GET /api/procedimentos/busca?busca=&limite= — procedimentos ativos da
// área ativa (nome + valor + duração) para evolução, orçamento e agenda.
export async function buscarProcedimentosArea(request, response, next) {
  try {
    const busca = String(request.query.busca || "").trim();
    const limite = Math.min(100, Math.max(1, Number(request.query.limite) || 50));
    const areaSistema = obterAreaAtivaContexto();
    // Busca sem acento dos dois lados em memória; área/ativo no where.
    const encontrados = await prisma.procedimento.findMany({
      where: {
        ...(areaSistema ? { areaSistema } : {}),
        ativo: true,
        deletedAt: null,
      },
      select: {
        id: true,
        nome: true,
        categoria: true,
        descricao: true,
        valorPadrao: true,
        duracaoMinutos: true,
        areaSistema: true,
        controlaEstoque: true,
      },
      orderBy: [{ categoria: "asc" }, { nome: "asc" }],
      ...(busca ? {} : { take: limite }),
    });
    const procedimentos = filtrarPorBuscaSemAcento(encontrados, busca, [
      "nome",
      "categoria",
      "descricao",
    ]).slice(0, limite);
    return response.status(200).json({
      itens: procedimentos.map((procedimento) => ({
        ...procedimento,
        valorPadrao: Number(procedimento.valorPadrao),
      })),
    });
  } catch (error) {
    return responderErroConhecido(error, response, next);
  }
}
