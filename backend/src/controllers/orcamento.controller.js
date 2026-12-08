import {
  Prisma,
} from "@prisma/client";

import prisma from "../lib/prisma-multiarea.js";

const statusPermitidos = new Set([
  "RASCUNHO",
  "ENVIADO",
  "APROVADO",
  "RECUSADO",
  "CANCELADO",
  "CONCLUIDO",
]);

const vistasPermitidas = new Set([
  "FRONTAL",
  "PERFIL_ESQUERDO",
  "PERFIL_DIREITO",
]);

function criarErroValidacao(
  mensagem,
) {
  const error = new Error(mensagem);

  error.statusCode = 400;

  return error;
}

function propriedadeExiste(
  objeto,
  propriedade,
) {
  return Object.prototype.hasOwnProperty.call(
    objeto,
    propriedade,
  );
}

function textoOuNull(valor) {
  if (
    valor === undefined ||
    valor === null
  ) {
    return null;
  }

  const texto = String(valor).trim();

  return texto || null;
}

function converterData(
  valor,
  nomeCampo,
  valorPadrao = null,
) {
  if (!valor) {
    return valorPadrao;
  }

  const data = new Date(valor);

  if (
    Number.isNaN(
      data.getTime(),
    )
  ) {
    throw criarErroValidacao(
      `${nomeCampo} inválida.`,
    );
  }

  return data;
}

function converterNumero(
  valor,
  nomeCampo,
  {
    valorPadrao = 0,
    minimo = 0,
    maximo = null,
  } = {},
) {
  if (
    valor === undefined ||
    valor === null ||
    valor === ""
  ) {
    return valorPadrao;
  }

  const numero = Number(valor);

  if (
    !Number.isFinite(numero)
  ) {
    throw criarErroValidacao(
      `${nomeCampo} deve ser um número válido.`,
    );
  }

  if (numero < minimo) {
    throw criarErroValidacao(
      `${nomeCampo} deve ser igual ou maior que ${minimo}.`,
    );
  }

  if (
    maximo !== null &&
    numero > maximo
  ) {
    throw criarErroValidacao(
      `${nomeCampo} deve ser igual ou menor que ${maximo}.`,
    );
  }

  return numero;
}

function converterInteiroPositivo(
  valor,
  nomeCampo,
  valorPadrao = 1,
) {
  if (
    valor === undefined ||
    valor === null ||
    valor === ""
  ) {
    return valorPadrao;
  }

  const numero = Number(valor);

  if (
    !Number.isInteger(numero) ||
    numero <= 0
  ) {
    throw criarErroValidacao(
      `${nomeCampo} deve ser um número inteiro maior que zero.`,
    );
  }

  return numero;
}

function converterDecimal(
  valor,
  nomeCampo,
  configuracao = {},
) {
  const numero = converterNumero(
    valor,
    nomeCampo,
    configuracao,
  );

  return new Prisma.Decimal(
    numero.toFixed(2),
  );
}

function normalizarStatus(valor) {
  const status = String(
    valor || "RASCUNHO",
  )
    .trim()
    .toUpperCase();

  if (
    !statusPermitidos.has(status)
  ) {
    throw criarErroValidacao(
      "Status do orçamento inválido.",
    );
  }

  return status;
}

function normalizarVista(valor) {
  const vista = String(
    valor || "FRONTAL",
  )
    .trim()
    .toUpperCase();

  if (
    !vistasPermitidas.has(vista)
  ) {
    throw criarErroValidacao(
      "Vista do mapa de aplicação inválida.",
    );
  }

  return vista;
}

function prepararItens(itens) {
  if (
    !Array.isArray(itens) ||
    itens.length === 0
  ) {
    throw criarErroValidacao(
      "Adicione pelo menos um procedimento ao orçamento.",
    );
  }

  return itens.map(
    (item, index) => {
      const procedimento =
        textoOuNull(
          item.procedimento,
        );

      if (!procedimento) {
        throw criarErroValidacao(
          `Informe o procedimento do item ${index + 1}.`,
        );
      }

      return {
        ordem:
          converterInteiroPositivo(
            item.ordem,
            `Ordem do item ${index + 1}`,
            index + 1,
          ),

        procedimento,

        descricao:
          textoOuNull(
            item.descricao,
          ),

        quantidade:
          converterDecimal(
            item.quantidade,
            `Quantidade do item ${index + 1}`,
            {
              valorPadrao: 1,
              minimo: 0.01,
            },
          ),

        valorUnitario:
          converterDecimal(
            item.valorUnitario,
            `Valor unitário do item ${index + 1}`,
            {
              valorPadrao: 0,
              minimo: 0,
            },
          ),
      };
    },
  );
}

function prepararPontosAplicacao(
  pontos,
) {
  if (
    pontos === undefined ||
    pontos === null
  ) {
    return [];
  }

  if (!Array.isArray(pontos)) {
    throw criarErroValidacao(
      "Os pontos de aplicação devem ser enviados em uma lista.",
    );
  }

  const numerosUtilizados =
    new Set();

  return pontos.map(
    (ponto, index) => {
      const numero =
        converterInteiroPositivo(
          ponto.numero,
          `Número do ponto ${index + 1}`,
          index + 1,
        );

      if (
        numerosUtilizados.has(
          numero,
        )
      ) {
        throw criarErroValidacao(
          `O número ${numero} foi utilizado em mais de um ponto.`,
        );
      }

      numerosUtilizados.add(
        numero,
      );

      const produto =
        textoOuNull(
          ponto.produto,
        );

      if (!produto) {
        throw criarErroValidacao(
          `Informe o produto do ponto ${numero}.`,
        );
      }

      const unidade =
        textoOuNull(
          ponto.unidade,
        );

      if (!unidade) {
        throw criarErroValidacao(
          `Informe a unidade do ponto ${numero}.`,
        );
      }

      return {
        numero,

        vista:
          normalizarVista(
            ponto.vista,
          ),

        posicaoX:
          converterDecimal(
            ponto.posicaoX,
            `Posição horizontal do ponto ${numero}`,
            {
              valorPadrao: 50,
              minimo: 0,
              maximo: 100,
            },
          ),

        posicaoY:
          converterDecimal(
            ponto.posicaoY,
            `Posição vertical do ponto ${numero}`,
            {
              valorPadrao: 50,
              minimo: 0,
              maximo: 100,
            },
          ),

        regiao:
          textoOuNull(
            ponto.regiao,
          ),

        produto,

        marca:
          textoOuNull(
            ponto.marca,
          ),

        quantidade:
          converterDecimal(
            ponto.quantidade,
            `Quantidade do ponto ${numero}`,
            {
              valorPadrao: 0,
              minimo: 0,
            },
          ),

        unidade,

        lote:
          textoOuNull(
            ponto.lote,
          ),

        observacao:
          textoOuNull(
            ponto.observacao,
          ),

        cor:
          textoOuNull(
            ponto.cor,
          ) || "#B38B49",
      };
    },
  );
}

function prepararDados(body) {
  return {
    data:
      converterData(
        body.data,
        "Data do orçamento",
        new Date(),
      ),

    validade:
      converterData(
        body.validade,
        "Validade do orçamento",
        null,
      ),

    status:
      normalizarStatus(
        body.status,
      ),

    titulo:
      textoOuNull(
        body.titulo,
      ),

    desconto:
      converterDecimal(
        body.desconto,
        "Desconto",
        {
          valorPadrao: 0,
          minimo: 0,
        },
      ),

    acrescimo:
      converterDecimal(
        body.acrescimo,
        "Acréscimo",
        {
          valorPadrao: 0,
          minimo: 0,
        },
      ),

    formaPagamento:
      textoOuNull(
        body.formaPagamento,
      ),

    parcelas:
      converterInteiroPositivo(
        body.parcelas,
        "Quantidade de parcelas",
        1,
      ),

    observacoes:
      textoOuNull(
        body.observacoes,
      ),

    itens:
      prepararItens(
        body.itens,
      ),

    pontosAplicacao:
      prepararPontosAplicacao(
        body.pontosAplicacao,
      ),
  };
}

function serializarOrcamento(
  orcamento,
) {
  const itens =
    orcamento.itens.map(
      (item) => ({
        ...item,

        quantidade:
          Number(
            item.quantidade,
          ),

        valorUnitario:
          Number(
            item.valorUnitario,
          ),
      }),
    );

  const pontosAplicacao =
    orcamento.pontosAplicacao.map(
      (ponto) => ({
        ...ponto,

        posicaoX:
          Number(
            ponto.posicaoX,
          ),

        posicaoY:
          Number(
            ponto.posicaoY,
          ),

        quantidade:
          Number(
            ponto.quantidade,
          ),
      }),
    );

  const desconto =
    Number(
      orcamento.desconto,
    );

  const acrescimo =
    Number(
      orcamento.acrescimo,
    );

  const subtotal =
    itens.reduce(
      (total, item) =>
        total +
        item.quantidade *
          item.valorUnitario,
      0,
    );

  const total =
    Math.max(
      0,
      subtotal -
        desconto +
        acrescimo,
    );

  const parcelas =
    orcamento.parcelas > 0
      ? orcamento.parcelas
      : 1;

  const valorParcela =
    total / parcelas;

  return {
    ...orcamento,

    desconto,
    acrescimo,
    subtotal,
    total,
    valorParcela,

    itens,
    pontosAplicacao,
  };
}

function tratarErro(
  error,
  response,
) {
  console.error(error);

  if (error.statusCode) {
    return response
      .status(
        error.statusCode,
      )
      .json({
        erro: error.message,
      });
  }

  if (
    error.code === "P2025"
  ) {
    return response
      .status(404)
      .json({
        erro:
          "Orçamento não encontrado.",
      });
  }

  if (
    error.code === "P2003"
  ) {
    return response
      .status(400)
      .json({
        erro:
          "Paciente inválido ou inexistente.",
      });
  }

  if (
    error.code === "P2002"
  ) {
    return response
      .status(400)
      .json({
        erro:
          "Existem pontos de aplicação com o mesmo número.",
      });
  }

  return response
    .status(500)
    .json({
      erro:
        error.message ||
        "Erro interno do servidor.",
    });
}

export async function listarOrcamentosPaciente(
  request,
  response,
) {
  try {
    const orcamentos =
      await prisma.orcamento.findMany({
        where: {
          pacienteId:
            request.params
              .pacienteId,
        },

        include: {
          itens: {
            orderBy: [
              {
                ordem: "asc",
              },
              {
                createdAt: "asc",
              },
            ],
          },

          pontosAplicacao: {
            orderBy: {
              numero: "asc",
            },
          },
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
      orcamentos.map(
        serializarOrcamento,
      ),
    );
  } catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}

export async function listarOrcamentosGeral(
  request,
  response,
) {
  try {
    const statusFiltro = String(
      request.query.status || "",
    )
      .trim()
      .toUpperCase();

    if (
      statusFiltro &&
      !statusPermitidos.has(
        statusFiltro,
      )
    ) {
      throw criarErroValidacao(
        "Status do orçamento inválido.",
      );
    }

    const busca = String(
      request.query.busca || "",
    ).trim();

    const pagina = Math.max(
      1,
      Number(
        request.query.pagina,
      ) || 1,
    );

    const limite = Math.min(
      100,
      Math.max(
        1,
        Number(
          request.query.limite,
        ) || 20,
      ),
    );

    const where = {};

    if (statusFiltro) {
      where.status =
        statusFiltro;
    }

    if (busca) {
      where.paciente = {
        nome: {
          contains: busca,
          mode: "insensitive",
        },
      };
    }

    const [
      total,
      orcamentos,
    ] = await Promise.all([
      prisma.orcamento.count({
        where,
      }),

      prisma.orcamento.findMany({
        where,

        include: {
          paciente: {
            select: {
              id: true,
              nome: true,
              telefone: true,
              whatsapp: true,
            },
          },

          itens: {
            orderBy: [
              {
                ordem: "asc",
              },
              {
                createdAt: "asc",
              },
            ],
          },

          pontosAplicacao: {
            orderBy: {
              numero: "asc",
            },
          },
        },

        orderBy: [
          {
            data: "desc",
          },
          {
            createdAt: "desc",
          },
        ],

        skip:
          (pagina - 1) *
          limite,

        take: limite,
      }),
    ]);

    return response.json({
      itens: orcamentos.map(
        serializarOrcamento,
      ),

      paginacao: {
        pagina,
        limite,
        total,
        totalPaginas:
          Math.max(
            1,
            Math.ceil(
              total / limite,
            ),
          ),
      },
    });
  } catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}

export async function buscarOrcamento(
  request,
  response,
) {
  try {
    const orcamento =
      await prisma.orcamento.findUnique({
        where: {
          id:
            request.params.id,
        },

        include: {
          paciente: {
            select: {
              id: true,
              nome: true,
              cpf: true,
              rg: true,
              telefone: true,
              whatsapp: true,
              email: true,
              dataNascimento: true,
            },
          },

          itens: {
            orderBy: [
              {
                ordem: "asc",
              },
              {
                createdAt: "asc",
              },
            ],
          },

          pontosAplicacao: {
            orderBy: {
              numero: "asc",
            },
          },
        },
      });

    if (!orcamento) {
      return response
        .status(404)
        .json({
          erro:
            "Orçamento não encontrado.",
        });
    }

    return response.json(
      serializarOrcamento(
        orcamento,
      ),
    );
  } catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}

export async function criarOrcamento(
  request,
  response,
) {
  try {
    const pacienteId =
      request.params
        .pacienteId;

    const paciente =
      await prisma.paciente.findUnique({
        where: {
          id: pacienteId,
        },

        select: {
          id: true,
        },
      });

    if (!paciente) {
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

    const {
      itens,
      pontosAplicacao,
      ...dadosOrcamento
    } = dados;

    const orcamento =
      await prisma.orcamento.create({
        data: {
          pacienteId,

          ...dadosOrcamento,

          itens: {
            create: itens,
          },

          pontosAplicacao: {
            create:
              pontosAplicacao,
          },
        },

        include: {
          itens: {
            orderBy: [
              {
                ordem: "asc",
              },
              {
                createdAt: "asc",
              },
            ],
          },

          pontosAplicacao: {
            orderBy: {
              numero: "asc",
            },
          },
        },
      });

    return response
      .status(201)
      .json(
        serializarOrcamento(
          orcamento,
        ),
      );
  } catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}

export async function atualizarOrcamento(
  request,
  response,
) {
  try {
    const dados =
      prepararDados(
        request.body,
      );

    const {
      itens,
      pontosAplicacao,
      ...dadosOrcamento
    } = dados;

    const orcamento =
      await prisma.orcamento.update({
        where: {
          id:
            request.params.id,
        },

        data: {
          ...dadosOrcamento,

          itens: {
            deleteMany: {},
            create: itens,
          },

          pontosAplicacao: {
            deleteMany: {},
            create:
              pontosAplicacao,
          },
        },

        include: {
          itens: {
            orderBy: [
              {
                ordem: "asc",
              },
              {
                createdAt: "asc",
              },
            ],
          },

          pontosAplicacao: {
            orderBy: {
              numero: "asc",
            },
          },
        },
      });

    return response.json(
      serializarOrcamento(
        orcamento,
      ),
    );
  } catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}

export async function atualizarStatusOrcamento(
  request,
  response,
) {
  try {
    if (
      !propriedadeExiste(
        request.body,
        "status",
      )
    ) {
      throw criarErroValidacao(
        "Informe o novo status do orçamento.",
      );
    }

    const status =
      normalizarStatus(
        request.body.status,
      );

    const orcamento =
      await prisma.orcamento.update({
        where: {
          id:
            request.params.id,
        },

        data: {
          status,
        },

        include: {
          itens: {
            orderBy: [
              {
                ordem: "asc",
              },
              {
                createdAt: "asc",
              },
            ],
          },

          pontosAplicacao: {
            orderBy: {
              numero: "asc",
            },
          },
        },
      });

    return response.json(
      serializarOrcamento(
        orcamento,
      ),
    );
  } catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}

export async function excluirOrcamento(
  request,
  response,
) {
  try {
    await prisma.orcamento.delete({
      where: {
        id:
          request.params.id,
      },
    });

    return response
      .status(204)
      .send();
  } catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}