import {
  Prisma,
} from "@prisma/client";

import {
  listarProfissionaisRecibo,
  prepararDocumentoRecibo,
} from "../services/recibos-documentos.service.js";

import { identidadeClinicaDeContexto } from "../utils/nome-sistema.js";
import { registrarAuditoria } from "../utils/auditoria.js";

function responderErro(
  error,
  response,
) {
  if (
    error instanceof
      Prisma.PrismaClientKnownRequestError &&
    error.code ===
      "P2002"
  ) {
    return response
      .status(409)
      .json({
        erro:
          "O recibo já possui um documento vinculado.",

        codigo:
          "DOCUMENTO_RECIBO_DUPLICADO",
      });
  }

  const status =
    Number(
      error?.statusCode,
    ) ||
    500;

  if (
    status >= 500
  ) {
    console.error(
      "Erro nos documentos de recibos:",
      error,
    );
  }

  return response
    .status(
      status,
    )
    .json({
      erro:
        status >= 500
          ? "Não foi possível concluir a operação documental do recibo."
          : error.message,

      ...(error?.codigo
        ? {
            codigo:
              error.codigo,
          }
        : {}),
    });
}

function areaAtiva(
  request,
) {
  const area =
    String(
      request.areaAtiva ||
        request.usuario
          ?.areaAtiva ||
        "",
    )
      .trim()
      .toUpperCase();

  if (
    area !==
      "HARMONIZACAO" &&
    area !==
      "ODONTOLOGIA"
  ) {
    const erro =
      new Error(
        "Área clínica inválida ou não informada.",
      );

    erro.statusCode =
      400;

    throw erro;
  }

  return area;
}

export async function listarProfissionaisParaRecibo(
  request,
  response,
) {
  try {
    const profissionais =
      await listarProfissionaisRecibo(
        areaAtiva(
          request,
        ),
      );

    return response.json({
      profissionais,
    });
  } catch (
    error
  ) {
    return responderErro(
      error,
      response,
    );
  }
}

export async function prepararDocumentoDoRecibo(
  request,
  response,
) {
  try {
    const reciboId =
      String(
        request.params
          .id ||
        "",
      ).trim();

    const profissionalId =
      String(
        request.body
          ?.profissionalId ||
        "",
      ).trim();

    if (
      !reciboId
    ) {
      return response
        .status(422)
        .json({
          erro:
            "Recibo não informado.",
        });
    }

    // Profissional opcional (varredura 18): sem seleção o PDF do
    // recibo emitido sai com a identidade da clínica; cadastro
    // incompleto/sem acesso também não bloqueia.

    if (
      profissionalId &&
      request.usuario?.perfil === "PROFISSIONAL" &&
      request.usuario?.id !== profissionalId
    ) {
      return response
        .status(403)
        .json({
          erro:
            "O profissional só pode preparar o recibo em seu próprio nome.",
        });
    }

    const resultado =
      await prepararDocumentoRecibo({
        reciboId,

        profissionalId,

        area:
          areaAtiva(
            request,
          ),

        // Identidade real da clínica (tenant + cadastro) para o
        // cabeçalho do recibo — nunca nomeSistema genérico/cidade
        // presumida (varredura 8).
        identidadeClinica:
          identidadeClinicaDeContexto(
            request,
            areaAtiva(request),
          ),
      });

    // Uma entrada de auditoria por ação (varredura 9): preparar o
    // documento pela primeira vez audita uma vez, com descrição
    // própria; baixar o PDF de novo (documento já preparado,
    // resposta idempotente) não gera entrada nova — antes cada
    // clique virava um "cadastrou recibo" do middleware geral e o
    // recibo acumulava 4 entradas para criar/emitir/baixar.
    if (resultado.criado) {
      await registrarAuditoria({
        request,
        acao: "PREPARAR_DOCUMENTO",
        modulo: "RECIBOS",
        entidade: "ReciboPagamento",
        entidadeId: reciboId,
        descricao: resultado.recibo?.numero
          ? `Documento do recibo ${resultado.recibo.numero} preparado para PDF.`
          : "Documento do recibo preparado para PDF.",
        dadosNovos: {
          reciboId,
          numero: resultado.recibo?.numero || null,
          documentoId: resultado.documento?.id || null,
          profissionalId: profissionalId || null,
        },
      });
    } else if (request && typeof request === "object") {
      request.auditoriaSuprimida = true;
    }

    return response
      .status(
        resultado.criado
          ? 201
          : 200,
      )
      .json({
        mensagem:
          resultado.criado
            ? "Documento do recibo preparado com sucesso."
            : "O documento do recibo já estava preparado.",

        recibo:
          resultado.recibo,

        documento:
          resultado.documento,

        criado:
          resultado.criado,

        avisoCadastroProfissional:
          resultado.avisoCadastroProfissional || null,
      });
  } catch (
    error
  ) {
    return responderErro(
      error,
      response,
    );
  }
}
