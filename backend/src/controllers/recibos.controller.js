import {
  Prisma,
} from "@prisma/client";

import prisma from "../lib/prisma-multiarea.js";

import {
  registrarAuditoria,
} from "../utils/auditoria.js";

import { limparTextoFinanceiroVisivel } from "../services/cobranca-unica.service.js";
import {
  formaPagamentoParaEnum,
  validarFormaPagamentoCadastrada,
} from "../services/orcamento-unificado.service.js";
import {
  analisarDuplicadosRecibos,
  buscarReciboAtivoExistente,
  chaveVinculoRecibo,
  criarReciboIdempotente,
  resumirRecibosAtivos,
  validarVinculoRecibo,
} from "../services/recibos-idempotencia.service.js";

const FORMAS_PAGAMENTO =
  new Set([
    "DINHEIRO",
    "PIX",
    "CARTAO_CREDITO",
    "CARTAO_DEBITO",
    "BOLETO",
    "TRANSFERENCIA",
    "CHEQUE",
    "MISTO",
    "OUTRO",
  ]);

function erroHttp(
  mensagem,
  statusCode = 400,
  codigo = null,
) {
  const error =
    new Error(
      mensagem,
    );

  error.statusCode =
    statusCode;

  error.codigo =
    codigo;

  return error;
}

function responderErro(
  error,
  response,
) {
  if (
    error instanceof
      Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  ) {
    return response
      .status(409)
      .json({
        erro:
          "Já existe um registro que conflita com esta operação.",
        codigo:
          "CONFLITO_RECIBO",
      });
  }

  const status =
    Number(
      error?.statusCode,
    ) || 500;

  if (status >= 500) {
    console.error(
      "Erro no módulo de recibos:",
      error,
    );
  }

  return response
    .status(status)
    .json({
      erro:
        status >= 500
          ? "Não foi possível concluir a operação do recibo."
          : error.message,

      ...(error?.codigo
        ? {
            codigo:
              error.codigo,
          }
        : {}),

      ...(error?.reciboExistente
        ? { reciboExistente: serializarRecibo(error.reciboExistente) }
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
    area !== "HARMONIZACAO" &&
    area !== "ODONTOLOGIA"
  ) {
    throw erroHttp(
      "Área clínica inválida ou não informada.",
      400,
      "AREA_INVALIDA",
    );
  }

  return area;
}

function textoObrigatorio(
  valor,
  nome,
  limite = 500,
) {
  const texto =
    String(
      valor ?? "",
    ).trim();

  if (!texto) {
    throw erroHttp(
      `${nome} é obrigatório.`,
      422,
    );
  }

  if (
    texto.length >
    limite
  ) {
    throw erroHttp(
      `${nome} excede o limite de ${limite} caracteres.`,
      422,
    );
  }

  return texto;
}

function textoOpcional(
  valor,
  limite = 2000,
) {
  if (
    valor === undefined ||
    valor === null
  ) {
    return null;
  }

  const texto =
    String(valor)
      .trim();

  if (!texto) {
    return null;
  }

  if (
    texto.length >
    limite
  ) {
    throw erroHttp(
      `O texto excede o limite de ${limite} caracteres.`,
      422,
    );
  }

  return texto;
}

function normalizarFormaPagamento(
  valor,
) {
  const forma =
    String(
      valor ?? "",
    )
      .trim()
      .toUpperCase();

  if (
    !FORMAS_PAGAMENTO
      .has(
        forma,
      )
  ) {
    throw erroHttp(
      "Forma de pagamento inválida.",
      422,
    );
  }

  return forma;
}

function converterData(
  valor,
) {
  if (
    valor === undefined ||
    valor === null ||
    valor === ""
  ) {
    return new Date();
  }

  let data;

  if (
    /^\d{4}-\d{2}-\d{2}$/
      .test(
        String(valor),
      )
  ) {
    data =
      new Date(
        `${valor}T12:00:00-03:00`,
      );
  } else {
    data =
      new Date(valor);
  }

  if (
    Number.isNaN(
      data.getTime(),
    )
  ) {
    throw erroHttp(
      "Data de pagamento inválida.",
      422,
    );
  }

  return data;
}

function valorDecimal(
  valor,
) {
  let texto =
    String(
      valor ?? "",
    )
      .trim()
      .replace(/\s/g, "");

  if (
    texto.includes(",") &&
    texto.includes(".")
  ) {
    texto =
      texto
        .replace(/\./g, "")
        .replace(",", ".");
  } else if (
    texto.includes(",")
  ) {
    texto =
      texto.replace(
        ",",
        ".",
      );
  }

  if (
    !/^\d+(\.\d{1,2})?$/
      .test(texto)
  ) {
    throw erroHttp(
      "Valor do recibo inválido.",
      422,
    );
  }

  const decimal =
    new Prisma.Decimal(
      texto,
    );

  if (
    decimal.lte(0)
  ) {
    throw erroHttp(
      "O valor do recibo deve ser maior que zero.",
      422,
    );
  }

  return decimal;
}

function serializarRecibo(
  recibo,
  contextoDuplicados = null,
) {
  if (!recibo) {
    return null;
  }
  const excedente = contextoDuplicados?.idsExcedentes?.has(recibo.id) || false;
  return {
    ...recibo,

    // Nome cadastrado sempre devolvido (coluna, pagamento ou
    // snapshot); nunca só o tipo/"Outro" quando há nome.
    formaPagamentoNome:
      recibo.formaPagamentoNome ||
      recibo.pagamentoReceber?.formaPagamentoNome ||
      recibo.dadosSnapshot?.formaPagamentoNome ||
      null,

    referenteA:
      limparTextoFinanceiroVisivel(recibo.referenteA) || recibo.referenteA,

    valor:
      Number(
        recibo.valor,
      ),

    duplicadoLegado: excedente,
    alertaDuplicado: excedente
      ? "Recibo ativo duplicado para a mesma parcela/pagamento (legado). Cancele este excedente; ele não entra no valor ativo."
      : null,
    chaveVinculo: chaveVinculoRecibo(recibo),
  };
}

const incluirRecibo = {
  paciente: {
    select: {
      id: true,
      nome: true,
      cpf: true,
      telefone: true,
      whatsapp: true,
      email: true,
    },
  },

  pagamentoReceber: {
    select: {
      id: true,
      contaReceberId: true,
      parcelaId: true,
      dataPagamento: true,
      valor: true,
      formaPagamento: true,
      formaPagamentoNome: true,
      numeroDocumento: true,
      observacoes: true,
      estornado: true,
      dataEstorno: true,
    },
  },

  documentoEmitido: {
    select: {
      id: true,
      profissionalId: true,
      titulo: true,
      conteudoHtml: true,
      status: true,
      pdfUrl: true,
      nomeArquivo: true,
      hashDocumento: true,
      assinadoProfissionalEm: true,
      emitidoEm: true,

      profissional: {
        select: {
          id: true,
          nome: true,
          profissao: true,
          conselhoProfissional: true,
          numeroRegistroProfissional: true,
          ufRegistroProfissional: true,
          especialidadeProfissional: true,
        },
      },
    },
  },

  criadoPor: {
    select: {
      id: true,
      nome: true,
      email: true,
    },
  },

  canceladoPor: {
    select: {
      id: true,
      nome: true,
      email: true,
    },
  },
};

async function buscarRecibo(
  id,
  area,
) {
  const recibo =
    await prisma
      .reciboPagamento
      .findFirst({
        where: {
          id,
          areaSistema:
            area,
        },

        include:
          incluirRecibo,
      });

  if (!recibo) {
    throw erroHttp(
      "Recibo não encontrado.",
      404,
      "RECIBO_NAO_ENCONTRADO",
    );
  }

  return recibo;
}

function obterAnoAtualBrasil() {
  return Number(
    new Intl.DateTimeFormat(
      "pt-BR",
      {
        year:
          "numeric",

        timeZone:
          "America/Sao_Paulo",
      },
    ).format(
      new Date(),
    ),
  );
}

async function proximaNumeracao(
  transaction,
) {
  const ano =
    obterAnoAtualBrasil();

  const sequencia =
    await transaction
      .reciboPagamentoSequencia
      .upsert({
        where: {
          ano,
        },

        create: {
          ano,
          ultimoNumero:
            1,
        },

        update: {
          ultimoNumero: {
            increment:
              1,
          },
        },
      });

  const sequencial =
    sequencia
      .ultimoNumero;

  const numero =
    `REC-${ano}-${String(
      sequencial,
    ).padStart(
      6,
      "0",
    )}`;

  return {
    ano,
    sequencial,
    numero,
  };
}

export async function listarRecibosPaciente(
  request,
  response,
) {
  try {
    const area =
      areaAtiva(
        request,
      );

    const pacienteId =
      String(
        request.params
          .pacienteId ||
          "",
      ).trim();

    if (!pacienteId) {
      throw erroHttp(
        "Paciente não informado.",
        422,
      );
    }

    const paciente =
      await prisma
        .paciente
        .findUnique({
          where: {
            id:
              pacienteId,
          },

          select: {
            id: true,
            nome: true,

            areasAtendimento: {
              select: {
                areaSistema:
                  true,
              },
            },
          },
        });

    if (!paciente) {
      throw erroHttp(
        "Paciente não encontrado.",
        404,
      );
    }

    const possuiArea =
      paciente
        .areasAtendimento
        .some(
          (
            item,
          ) =>
            item.areaSistema ===
            area,
        );

    if (!possuiArea) {
      throw erroHttp(
        "Paciente não pertence ao ambiente clínico ativo.",
        404,
      );
    }

    const recibos =
      await prisma
        .reciboPagamento
        .findMany({
          where: {
            pacienteId,
            areaSistema:
              area,
          },

          include:
            incluirRecibo,

          orderBy: [
            {
              dataPagamento:
                "desc",
            },
            {
              createdAt:
                "desc",
            },
          ],
        });

    const contextoDuplicados = analisarDuplicadosRecibos(recibos);
    return response.json({
      paciente: {
        id:
          paciente.id,

        nome:
          paciente.nome,
      },

      // Contador/valor ativo sem dobrar excedente legado + alerta.
      resumo: resumirRecibosAtivos(recibos),

      recibos: recibos.map((recibo) =>
        serializarRecibo(recibo, contextoDuplicados),
      ),
    });
  } catch (error) {
    return responderErro(
      error,
      response,
    );
  }
}

export async function buscarReciboPorId(
  request,
  response,
) {
  try {
    const recibo =
      await buscarRecibo(
        request.params.id,
        areaAtiva(
          request,
        ),
      );

    return response.json({
      recibo:
        serializarRecibo(
          recibo,
        ),
    });
  } catch (error) {
    return responderErro(
      error,
      response,
    );
  }
}

export async function criarReciboPorPagamento(
  request,
  response,
) {
  try {
    const area =
      areaAtiva(
        request,
      );

    const pagamentoId =
      String(
        request.params
          .pagamentoId ||
          "",
      ).trim();

    const pagamento =
      await prisma
        .pagamentoReceber
        .findUnique({
          where: {
            id:
              pagamentoId,
          },

          include: {
            contaReceber: {
              include: {
                paciente: {
                  select: {
                    id: true,
                    nome: true,
                    cpf: true,
                  },
                },
              },
            },
          },
        });

    if (!pagamento) {
      throw erroHttp(
        "Pagamento não encontrado.",
        404,
        "PAGAMENTO_NAO_ENCONTRADO",
      );
    }

    if (
      pagamento.estornado
    ) {
      throw erroHttp(
        "Não é possível gerar recibo para um pagamento estornado.",
        409,
        "PAGAMENTO_ESTORNADO",
      );
    }

    if (
      pagamento
        .contaReceber
        .areaSistema !==
      area
    ) {
      throw erroHttp(
        "Pagamento não pertence ao ambiente clínico ativo.",
        404,
      );
    }

    // Idempotente por parcela: recibo já gerado pela parcela (ou por
    // outro pagamento dela) é o mesmo recibo, não um segundo.
    const existente = await buscarReciboAtivoExistente(prisma, {
      parcelaId: pagamento.parcelaId || null,
      pagamentoIds: [pagamento.id],
      include: incluirRecibo,
    });

    if (existente) {
      return response.json({
        recibo: serializarRecibo(existente),
        idempotente: true,
        jaExistia: true,
        mensagem:
          "Já existia um recibo ativo para esta parcela/pagamento; o recibo existente foi mantido e nenhum novo recibo foi criado.",
      });
    }

    const referenteA =
      limparTextoFinanceiroVisivel(
        textoOpcional(request.body?.referenteA, 500) ||
          pagamento.contaReceber.descricao,
      ) || "Pagamento recebido";

    const criacao = await criarReciboIdempotente(prisma, {
      parcelaId: pagamento.parcelaId || null,
      pagamentoIds: [pagamento.id],
      include: incluirRecibo,
      dados: {
            areaSistema:
              area,

            tipo:
              "PAGAMENTO",

            status:
              "RASCUNHO",

            pacienteId:
              pagamento
                .contaReceber
                .pacienteId,

            pagamentoReceberId:
              pagamento.id,

            valor:
              pagamento.valor,

            dataPagamento:
              pagamento
                .dataPagamento,

            formaPagamento:
              pagamento
                .formaPagamento,

            formaPagamentoNome:
              pagamento.formaPagamentoNome || null,

            referenteA,

            observacoes:
              textoOpcional(
                request.body
                  ?.observacoes,
              ),

            criadoPorId:
              request.usuario.id,

            dadosSnapshot: {
              origem:
                "PAGAMENTO_RECEBER",

              pagamento: {
                id:
                  pagamento.id,

                contaReceberId:
                  pagamento
                    .contaReceberId,

                parcelaId:
                  pagamento
                    .parcelaId,

                valor:
                  String(
                    pagamento
                      .valor,
                  ),

                dataPagamento:
                  pagamento
                    .dataPagamento,

                formaPagamento:
                  pagamento
                    .formaPagamento,

                numeroDocumento:
                  pagamento
                    .numeroDocumento,
              },

              conta: {
                id:
                  pagamento
                    .contaReceber.id,

                descricao:
                  pagamento
                    .contaReceber
                    .descricao,
              },

              paciente: {
                id:
                  pagamento
                    .contaReceber
                    .paciente.id,

                nome:
                  pagamento
                    .contaReceber
                    .paciente.nome,

                cpf:
                  pagamento
                    .contaReceber
                    .paciente.cpf,
              },
            },
      },
    });
    const recibo = criacao.recibo;
    if (criacao.jaExistia) {
      return response.json({
        recibo: serializarRecibo(recibo),
        idempotente: true,
        jaExistia: true,
        mensagem:
          "Já existia um recibo ativo para esta parcela/pagamento; o recibo existente foi mantido e nenhum novo recibo foi criado.",
      });
    }

    await registrarAuditoria({
      request,

      acao:
        "CRIAR",

      modulo:
        "RECIBOS",

      entidade:
        "ReciboPagamento",

      entidadeId:
        recibo.id,

      descricao:
        "Recibo criado a partir de pagamento recebido.",

      dadosNovos: {
        id:
          recibo.id,

        tipo:
          recibo.tipo,

        status:
          recibo.status,

        pacienteId:
          recibo.pacienteId,

        pagamentoReceberId:
          recibo
            .pagamentoReceberId,

        valor:
          Number(
            recibo.valor,
          ),

        referenteA:
          recibo.referenteA,
      },
    });

    return response
      .status(201)
      .json({
        recibo:
          serializarRecibo(
            recibo,
          ),
      });
  } catch (error) {
    return responderErro(
      error,
      response,
    );
  }
}

// Recibo da parcela paga (varredura 5): idempotente. Se qualquer
// pagamento da parcela já tem recibo ativo, devolve o existente;
// senão cria um recibo pelo total pago da parcela, vinculado ao
// último pagamento (snapshot lista todos).
export async function criarReciboPorParcela(request, response) {
  try {
    const area = areaAtiva(request);
    const parcelaId = String(request.params.parcelaId || "").trim();
    const parcela = await prisma.parcelaReceber.findUnique({
      where: { id: parcelaId },
      include: {
        contaReceber: {
          include: {
            paciente: { select: { id: true, nome: true, cpf: true } },
          },
        },
        pagamentos: {
          where: { estornado: false },
          orderBy: [{ dataPagamento: "asc" }, { createdAt: "asc" }],
        },
      },
    });
    if (!parcela || parcela.contaReceber.areaSistema !== area) {
      throw erroHttp("Parcela não encontrada.", 404, "PARCELA_NAO_ENCONTRADA");
    }
    if (!parcela.pagamentos.length) {
      throw erroHttp(
        "Esta parcela ainda não possui pagamento registrado para gerar recibo.",
        422,
        "PARCELA_SEM_PAGAMENTO",
      );
    }
    const existenteParcela = await buscarReciboAtivoExistente(prisma, {
      parcelaId: parcela.id,
      pagamentoIds: parcela.pagamentos.map((pag) => pag.id),
      include: incluirRecibo,
    });
    if (existenteParcela) {
      return response.json({
        recibo: serializarRecibo(existenteParcela),
        idempotente: true,
        jaExistia: true,
        mensagem:
          "Já existia um recibo ativo para esta parcela/pagamento; o recibo existente foi mantido e nenhum novo recibo foi criado.",
      });
    }
    const totalCentavos = parcela.pagamentos.reduce(
      (total, pag) => total + Math.round(Number(pag.valor) * 100),
      0,
    );
    const ultimo = parcela.pagamentos[parcela.pagamentos.length - 1];
    const descricaoLimpa =
      limparTextoFinanceiroVisivel(parcela.contaReceber.descricao) ||
      "Pagamento recebido";
    const referenteA =
      limparTextoFinanceiroVisivel(request.body?.referenteA) ||
      `Parcela ${parcela.numero} de ${parcela.contaReceber.numeroParcelas} — ${descricaoLimpa}`;
    const criacaoParcela = await criarReciboIdempotente(prisma, {
      parcelaId: parcela.id,
      pagamentoIds: parcela.pagamentos.map((pag) => pag.id),
      include: incluirRecibo,
      dados: {
          areaSistema: area,
          tipo: "PAGAMENTO",
          status: "RASCUNHO",
          pacienteId: parcela.contaReceber.pacienteId,
          pagamentoReceberId: ultimo.id,
          valor: totalCentavos / 100,
          dataPagamento: ultimo.dataPagamento,
          formaPagamento: ultimo.formaPagamento,
          formaPagamentoNome: ultimo.formaPagamentoNome || null,
          referenteA,
          observacoes: textoOpcional(request.body?.observacoes),
          criadoPorId: request.usuario.id,
          dadosSnapshot: {
            origem: "PARCELA_RECEBER",
            parcela: {
              id: parcela.id,
              numero: parcela.numero,
              numeroParcelas: parcela.contaReceber.numeroParcelas,
            },
            pagamentos: parcela.pagamentos.map((pag) => ({
              id: pag.id,
              valor: String(pag.valor),
              dataPagamento: pag.dataPagamento,
              formaPagamento: pag.formaPagamento,
            })),
            conta: { id: parcela.contaReceber.id, descricao: descricaoLimpa },
            paciente: {
              id: parcela.contaReceber.paciente.id,
              nome: parcela.contaReceber.paciente.nome,
              cpf: parcela.contaReceber.paciente.cpf,
            },
          },
      },
    });
    const recibo = criacaoParcela.recibo;
    if (criacaoParcela.jaExistia) {
      return response.json({
        recibo: serializarRecibo(recibo),
        idempotente: true,
        jaExistia: true,
        mensagem:
          "Já existia um recibo ativo para esta parcela/pagamento; o recibo existente foi mantido e nenhum novo recibo foi criado.",
      });
    }
    await registrarAuditoria({
      request,
      acao: "CRIAR",
      modulo: "RECIBOS",
      entidade: "ReciboPagamento",
      entidadeId: recibo.id,
      descricao: "Recibo criado a partir de parcela paga.",
      dadosNovos: {
        id: recibo.id,
        tipo: recibo.tipo,
        status: recibo.status,
        pacienteId: recibo.pacienteId,
        pagamentoReceberId: recibo.pagamentoReceberId,
        valor: Number(recibo.valor),
        referenteA: recibo.referenteA,
      },
    });
    return response.status(201).json({ recibo: serializarRecibo(recibo) });
  } catch (error) {
    return responderErro(error, response);
  }
}

export async function criarReciboManual(
  request,
  response,
) {
  try {
    const area =
      areaAtiva(
        request,
      );

    const pacienteId =
      textoObrigatorio(
        request.body
          ?.pacienteId,
        "Paciente",
        100,
      );

    const paciente =
      await prisma
        .paciente
        .findUnique({
          where: {
            id:
              pacienteId,
          },

          select: {
            id: true,
            nome: true,
            cpf: true,

            areasAtendimento: {
              select: {
                areaSistema:
                  true,
              },
            },
          },
        });

    if (!paciente) {
      throw erroHttp(
        "Paciente não encontrado.",
        404,
      );
    }

    if (
      !paciente
        .areasAtendimento
        .some(
          (
            item,
          ) =>
            item.areaSistema ===
            area,
        )
    ) {
      throw erroHttp(
        "Paciente não pertence ao ambiente clínico ativo.",
        404,
      );
    }

    // Forma cadastrada aceita pelo nome/tipo e validada; o recibo
    // grava o enum correspondente e o nome no snapshot.
    let formaPagamentoEnum;
    let formaPagamentoNome = null;
    try {
      const forma = await validarFormaPagamentoCadastrada(
        prisma,
        request.body?.formaPagamentoNome || request.body?.formaPagamento,
        { areaSistema: area },
      );
      if (!forma) throw erroHttp("Forma de pagamento inválida.", 422);
      formaPagamentoNome = forma.nome;
      formaPagamentoEnum = formaPagamentoParaEnum(forma.tipo || forma.nome);
    } catch (erro) {
      throw erroHttp(
        erro.message || "Forma de pagamento inválida.",
        erro.statusCode || 422,
        erro.codigo || "FORMA_PAGAMENTO_RECIBO_INVALIDA",
      );
    }

    // Vínculo opcional enviado pela tela (parcela/pagamento): antes
    // era ignorado e o recibo manual duplicava o da parcela.
    // Todos os nomes de vínculo que a tela/API já usou: ignorar um
    // deles criava o recibo manual avulso duplicando o da parcela.
    const parcelaVinculoId =
      textoOpcional(request.body?.parcelaId, 100) ||
      textoOpcional(request.body?.parcelaReceberId, 100);
    const pagamentoVinculoId =
      textoOpcional(request.body?.pagamentoReceberId, 100) ||
      textoOpcional(request.body?.pagamentoId, 100);
    const contaVinculoId =
      textoOpcional(request.body?.contaReceberId, 100) ||
      textoOpcional(request.body?.contaId, 100);
    let parcelaVinculo = null;
    let pagamentoVinculo = null;
    if (pagamentoVinculoId) {
      pagamentoVinculo = await prisma.pagamentoReceber.findUnique({
        where: { id: pagamentoVinculoId },
        include: { contaReceber: { select: { pacienteId: true, areaSistema: true } } },
      });
      if (!pagamentoVinculo || pagamentoVinculo.contaReceber.pacienteId !== pacienteId ||
          pagamentoVinculo.contaReceber.areaSistema !== area || pagamentoVinculo.estornado) {
        throw erroHttp("Pagamento vinculado não encontrado para este paciente nesta área.", 404, "PAGAMENTO_VINCULO_INVALIDO");
      }
    }
    if (parcelaVinculoId || pagamentoVinculo?.parcelaId) {
      parcelaVinculo = await prisma.parcelaReceber.findUnique({
        where: { id: parcelaVinculoId || pagamentoVinculo.parcelaId },
        include: {
          contaReceber: { select: { pacienteId: true, areaSistema: true } },
          pagamentos: { where: { estornado: false }, select: { id: true } },
        },
      });
      if (!parcelaVinculo || parcelaVinculo.contaReceber.pacienteId !== pacienteId ||
          parcelaVinculo.contaReceber.areaSistema !== area) {
        throw erroHttp("Parcela vinculada não encontrada para este paciente nesta área.", 404, "PARCELA_VINCULO_INVALIDA");
      }
    }
    if (!parcelaVinculo && !pagamentoVinculo && contaVinculoId) {
      const contaVinculo = await prisma.contaReceber.findUnique({
        where: { id: contaVinculoId },
        include: {
          parcelas: {
            include: { pagamentos: { where: { estornado: false } } },
            orderBy: { numero: "asc" },
          },
        },
      });
      if (!contaVinculo || contaVinculo.pacienteId !== pacienteId ||
          contaVinculo.areaSistema !== area) {
        throw erroHttp("Conta vinculada não encontrada para este paciente nesta área.", 404, "CONTA_VINCULO_INVALIDA");
      }
      const parcelasPagas = contaVinculo.parcelas.filter(
        (parcela) => parcela.pagamentos.length > 0,
      );
      if (parcelasPagas.length === 1) {
        parcelaVinculo = parcelasPagas[0];
      } else if (parcelasPagas.length > 1) {
        throw erroHttp(
          "Esta conta tem mais de uma parcela paga: informe a parcela (parcelaId) do recibo para não duplicar.",
          422,
          "PARCELA_VINCULO_OBRIGATORIA",
        );
      }
    }
    const criacaoManual = await criarReciboIdempotente(prisma, {
      // Pagamentos da parcela entram na busca: recibo legado só com
      // pagamento também bloqueia o manual vinculado à parcela.
      pagamentoIds: pagamentoVinculo
        ? [pagamentoVinculo.id]
        : parcelaVinculo?.pagamentos?.map((pag) => pag.id) || [],
      parcelaId: parcelaVinculo?.id || null,
      include: incluirRecibo,
      dados: {
            areaSistema:
              area,

            tipo:
              parcelaVinculo || pagamentoVinculo ? "PAGAMENTO" : "MANUAL",

            status:
              "RASCUNHO",

            pacienteId,

            pagamentoReceberId: pagamentoVinculo?.id || null,

            valor:
              valorDecimal(
                request.body
                  ?.valor,
              ),

            dataPagamento:
              converterData(
                request.body
                  ?.dataPagamento,
              ),

            formaPagamento: formaPagamentoEnum,
            formaPagamentoNome,

            referenteA:
              limparTextoFinanceiroVisivel(
                textoObrigatorio(
                  request.body
                    ?.referenteA,
                  "Referência",
                  500,
                ),
              ) || "Pagamento recebido",

            observacoes:
              textoOpcional(
                request.body
                  ?.observacoes,
              ),

            criadoPorId:
              request.usuario.id,

            dadosSnapshot: {
              origem:
                "MANUAL",

              formaPagamentoNome,

              ...(parcelaVinculo ? { parcela: { id: parcelaVinculo.id, numero: parcelaVinculo.numero } } : {}),
              ...(pagamentoVinculo ? { pagamento: { id: pagamentoVinculo.id, parcelaId: pagamentoVinculo.parcelaId } } : {}),

              paciente: {
                id:
                  paciente.id,

                nome:
                  paciente.nome,

                cpf:
                  paciente.cpf,
              },
            },
      },
    });
    const recibo = criacaoManual.recibo;
    if (criacaoManual.jaExistia) {
      return response.json({
        recibo: serializarRecibo(recibo),
        idempotente: true,
        jaExistia: true,
        mensagem:
          "Já existia um recibo ativo para esta parcela/pagamento; o recibo existente foi mantido e nenhum novo recibo foi criado.",
      });
    }

    await registrarAuditoria({
      request,

      acao:
        "CRIAR",

      modulo:
        "RECIBOS",

      entidade:
        "ReciboPagamento",

      entidadeId:
        recibo.id,

      descricao:
        "Recibo manual criado.",

      dadosNovos: {
        id:
          recibo.id,

        tipo:
          recibo.tipo,

        status:
          recibo.status,

        pacienteId:
          recibo.pacienteId,

        valor:
          Number(
            recibo.valor,
          ),

        referenteA:
          recibo.referenteA,
      },
    });

    return response
      .status(201)
      .json({
        recibo:
          serializarRecibo(
            recibo,
          ),
      });
  } catch (error) {
    return responderErro(
      error,
      response,
    );
  }
}

export async function emitirRecibo(
  request,
  response,
) {
  try {
    const area =
      areaAtiva(
        request,
      );

    const atual =
      await buscarRecibo(
        request.params.id,
        area,
      );

    if (
      atual.status ===
      "CANCELADO"
    ) {
      throw erroHttp(
        "Recibo cancelado não pode ser emitido.",
        409,
        "RECIBO_CANCELADO",
      );
    }

    if (
      atual.status ===
        "EMITIDO" ||
      atual.status ===
        "ASSINADO"
    ) {
      return response.json({
        recibo:
          serializarRecibo(
            atual,
          ),

        jaEmitido:
          true,
      });
    }

    // Excedente legado duplicado não emite um segundo número para a
    // mesma parcela/pagamento: cancele o excedente.
    const outroAtivo = await buscarReciboAtivoExistente(prisma, {
      parcelaId: atual.parcelaReceberId || atual.pagamentoReceber?.parcelaId || null,
      pagamentoIds: atual.pagamentoReceberId ? [atual.pagamentoReceberId] : [],
      ignorarReciboId: atual.id,
    });
    if (outroAtivo) {
      throw erroHttp(
        `Já existe o recibo ativo ${outroAtivo.numero || "(rascunho)"} para esta parcela/pagamento. ` +
          "Este recibo é um excedente duplicado: cancele-o em vez de emitir.",
        409,
        "RECIBO_DUPLICADO_LEGADO",
      );
    }

    if (
      atual.pagamentoReceberId
    ) {
      const pagamento =
        await prisma
          .pagamentoReceber
          .findUnique({
            where: {
              id:
                atual
                  .pagamentoReceberId,
            },

            select: {
              estornado:
                true,
            },
          });

      if (
        !pagamento ||
        pagamento.estornado
      ) {
        throw erroHttp(
          "O pagamento vinculado foi estornado e este recibo não pode ser emitido.",
          409,
          "PAGAMENTO_ESTORNADO",
        );
      }
    }

    const atualizado = await prisma.$transaction(async (transaction) => {
      // Reivindica a emissão: só quem muda RASCUNHO -> EMITIDO gera
      // número; concorrente recebe o recibo já emitido.
      const reivindicado = await transaction.reciboPagamento.updateMany({
        where: { id: atual.id, status: "RASCUNHO" },
        data: { status: "EMITIDO", emitidoEm: new Date() },
      });
      if (reivindicado.count === 0) {
        return transaction.reciboPagamento.findFirst({
          where: { id: atual.id },
          include: incluirRecibo,
        });
      }
      const numeracao = await proximaNumeracao(transaction);
      return transaction.reciboPagamento.update({
        where: { id: atual.id },
        data: {
          numero: numeracao.numero,
          ano: numeracao.ano,
          sequencial: numeracao.sequencial,
        },
        include: incluirRecibo,
      });
    });

    await registrarAuditoria({
      request,

      acao:
        "EMITIR",

      modulo:
        "RECIBOS",

      entidade:
        "ReciboPagamento",

      entidadeId:
        atualizado.id,

      descricao:
        `Recibo ${atualizado.numero} emitido.`,

      dadosAnteriores: {
        status:
          atual.status,

        numero:
          atual.numero,
      },

      dadosNovos: {
        status:
          atualizado.status,

        numero:
          atualizado.numero,

        emitidoEm:
          atualizado.emitidoEm,
      },
    });

    return response.json({
      recibo:
        serializarRecibo(
          atualizado,
        ),
    });
  } catch (error) {
    return responderErro(
      error,
      response,
    );
  }
}

export async function cancelarRecibo(
  request,
  response,
) {
  try {
    const area =
      areaAtiva(
        request,
      );

    const atual =
      await buscarRecibo(
        request.params.id,
        area,
      );

    if (
      atual.status ===
      "CANCELADO"
    ) {
      throw erroHttp(
        "Este recibo já está cancelado.",
        409,
        "RECIBO_JA_CANCELADO",
      );
    }

    const motivo =
      textoObrigatorio(
        request.body
          ?.motivo,
        "Motivo do cancelamento",
        1000,
      );

    const atualizado =
      await prisma
        .reciboPagamento
        .update({
          where: {
            id:
              atual.id,
          },

          data: {
            status:
              "CANCELADO",

            canceladoEm:
              new Date(),

            canceladoPorId:
              request.usuario.id,

            motivoCancelamento:
              motivo,
          },

          include:
            incluirRecibo,
        });

    await registrarAuditoria({
      request,

      acao:
        "CANCELAR",

      modulo:
        "RECIBOS",

      entidade:
        "ReciboPagamento",

      entidadeId:
        atualizado.id,

      descricao:
        atualizado.numero
          ? `Recibo ${atualizado.numero} cancelado.`
          : "Rascunho de recibo cancelado.",

      dadosAnteriores: {
        status:
          atual.status,

        numero:
          atual.numero,
      },

      dadosNovos: {
        status:
          atualizado.status,

        numero:
          atualizado.numero,

        canceladoEm:
          atualizado
            .canceladoEm,

        motivoCancelamento:
          atualizado
            .motivoCancelamento,
      },
    });

    return response.json({
      recibo:
        serializarRecibo(
          atualizado,
        ),
    });
  } catch (error) {
    return responderErro(
      error,
      response,
    );
  }
}

// Edição/vínculo posterior do recibo manual (varredura 7): vincular
// um avulso a uma parcela/pagamento, mover para outra parcela ou
// corrigir valor/referência/forma — sempre com um recibo ativo por
// vínculo. Se o destino já tem recibo ativo, recusa 409 identificando
// o existente; nada é criado, apagado ou fundido.
export async function atualizarReciboManual(request, response) {
  try {
    const area = areaAtiva(request);
    const atual = await buscarRecibo(request.params.id, area);
    if (atual.status === "CANCELADO") {
      throw erroHttp("Recibo cancelado não pode ser editado.", 409, "RECIBO_CANCELADO");
    }
    const parcelaDestinoId =
      textoOpcional(request.body?.parcelaId, 100) ||
      textoOpcional(request.body?.parcelaReceberId, 100);
    const pagamentoDestinoId =
      textoOpcional(request.body?.pagamentoReceberId, 100) ||
      textoOpcional(request.body?.pagamentoId, 100);
    const desvincular = request.body?.desvincular === true;

    let parcelaDestino = null;
    let pagamentoDestino = null;
    if (pagamentoDestinoId) {
      pagamentoDestino = await prisma.pagamentoReceber.findUnique({
        where: { id: pagamentoDestinoId },
        include: { contaReceber: { select: { pacienteId: true, areaSistema: true } } },
      });
      if (!pagamentoDestino || pagamentoDestino.contaReceber.pacienteId !== atual.pacienteId ||
          pagamentoDestino.contaReceber.areaSistema !== area || pagamentoDestino.estornado) {
        throw erroHttp("Pagamento vinculado não encontrado para este paciente nesta área.", 404, "PAGAMENTO_VINCULO_INVALIDO");
      }
    }
    if (parcelaDestinoId || pagamentoDestino?.parcelaId) {
      parcelaDestino = await prisma.parcelaReceber.findUnique({
        where: { id: parcelaDestinoId || pagamentoDestino.parcelaId },
        include: {
          contaReceber: { select: { pacienteId: true, areaSistema: true } },
          pagamentos: { where: { estornado: false }, select: { id: true } },
        },
      });
      if (!parcelaDestino || parcelaDestino.contaReceber.pacienteId !== atual.pacienteId ||
          parcelaDestino.contaReceber.areaSistema !== area) {
        throw erroHttp("Parcela vinculada não encontrada para este paciente nesta área.", 404, "PARCELA_VINCULO_INVALIDA");
      }
    }

    const dados = {};
    if (desvincular) {
      dados.parcelaReceberId = null;
      dados.pagamentoReceberId = null;
      dados.tipo = "MANUAL";
    } else if (parcelaDestino || pagamentoDestino) {
      await validarVinculoRecibo(prisma, {
        reciboId: atual.id,
        parcelaId: parcelaDestino?.id || null,
        pagamentoIds: pagamentoDestino
          ? [pagamentoDestino.id]
          : parcelaDestino?.pagamentos?.map((pag) => pag.id) || [],
        include: incluirRecibo,
      });
      dados.parcelaReceberId = parcelaDestino?.id || null;
      if (pagamentoDestino) dados.pagamentoReceberId = pagamentoDestino.id;
      dados.tipo = "PAGAMENTO";
    }
    if (request.body?.valor !== undefined) dados.valor = valorDecimal(request.body.valor);
    if (request.body?.referenteA !== undefined) {
      dados.referenteA =
        limparTextoFinanceiroVisivel(textoObrigatorio(request.body.referenteA, "Referência", 500)) ||
        "Pagamento recebido";
    }
    if (request.body?.observacoes !== undefined) {
      dados.observacoes = textoOpcional(request.body.observacoes);
    }
    if (request.body?.dataPagamento !== undefined) {
      dados.dataPagamento = converterData(request.body.dataPagamento);
    }
    const formaInformada = request.body?.formaPagamentoNome || request.body?.formaPagamento;
    if (formaInformada) {
      const forma = await validarFormaPagamentoCadastrada(prisma, formaInformada, {
        areaSistema: area,
      });
      if (!forma) throw erroHttp("Forma de pagamento inválida.", 422);
      dados.formaPagamento = formaPagamentoParaEnum(forma.tipo || forma.nome);
      dados.formaPagamentoNome = forma.nome;
    }
    if (!Object.keys(dados).length) {
      throw erroHttp("Nenhum dado válido foi informado para atualização.", 422);
    }

    let atualizado;
    try {
      atualizado = await prisma.reciboPagamento.update({
        where: { id: atual.id },
        data: dados,
        include: incluirRecibo,
      });
    } catch (erro) {
      if (erro?.code === "P2002") {
        throw erroHttp(
          "Esta parcela/pagamento já possui um recibo ativo. Cancele o excedente antes de vincular outro.",
          409,
          "RECIBO_ATIVO_JA_EXISTE",
        );
      }
      throw erro;
    }
    await registrarAuditoria({
      request,
      acao: "EDITAR",
      modulo: "RECIBOS",
      entidade: "ReciboPagamento",
      entidadeId: atualizado.id,
      descricao: "Recibo manual editado/vinculado.",
      dadosAnteriores: {
        parcelaReceberId: atual.parcelaReceberId,
        pagamentoReceberId: atual.pagamentoReceberId,
        valor: Number(atual.valor),
      },
      dadosNovos: {
        parcelaReceberId: atualizado.parcelaReceberId,
        pagamentoReceberId: atualizado.pagamentoReceberId,
        valor: Number(atualizado.valor),
        formaPagamentoNome: atualizado.formaPagamentoNome,
      },
    });
    return response.json({ recibo: serializarRecibo(atualizado) });
  } catch (error) {
    return responderErro(error, response);
  }
}
