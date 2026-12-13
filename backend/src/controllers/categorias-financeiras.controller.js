import prisma from "../lib/prisma.js";
import { obterAreaAtivaContexto } from "../lib/contexto-area-requisicao.js";
import {
  escopoVisivelNaArea,
  resolverEscopoArea,
  whereEscopoArea,
} from "../lib/escopo-area.js";

function andEscopo() {
  const escopo = whereEscopoArea(obterAreaAtivaContexto());
  return escopo.OR ? { AND: [escopo] } : {};
}

const tiposPermitidos =
  new Set([
    "RECEITA",
    "DESPESA",
  ]);

const naturezasPermitidas =
  new Set([
    "FIXA",
    "VARIAVEL",
    "ESTOQUE",
    "IMPOSTO",
    "FOLHA",
    "INVESTIMENTO",
    "OUTRA",
  ]);

const selecaoCategoria = {
  id: true,
  areaSistema: true,
  nome: true,
  descricao: true,
  tipo: true,
  natureza: true,
  categoriaPaiId: true,
  ativa: true,
  createdAt: true,
  updatedAt: true,

  categoriaPai: {
    select: {
      id: true,
      nome: true,
      tipo: true,
      natureza: true,
      ativa: true,
    },
  },

  subcategorias: {
    select: {
      id: true,
      nome: true,
      descricao: true,
      tipo: true,
      natureza: true,
      categoriaPaiId: true,
      ativa: true,
      areaSistema: true,
      createdAt: true,
      updatedAt: true,
    },

    // Subcategoria de outra área não vaza dentro da principal.
    where: andEscopo(),

    orderBy: {
      nome: "asc",
    },
  },

  _count: {
    select: {
      subcategorias: true,
      contasPagar: true,
    },
  },
};

function criarErro(
  mensagem,
  statusCode = 400,
) {
  const error =
    new Error(mensagem);

  error.statusCode =
    statusCode;

  return error;
}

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

function normalizarTexto(
  valor,
) {
  if (
    valor === undefined ||
    valor === null
  ) {
    return null;
  }

  const texto =
    String(valor).trim();

  return texto || null;
}

function normalizarTipo(
  valor,
) {
  const tipo =
    String(valor || "")
      .trim()
      .toUpperCase();

  if (
    !tiposPermitidos.has(
      tipo,
    )
  ) {
    throw criarErro(
      "O tipo da categoria deve ser RECEITA ou DESPESA.",
    );
  }

  return tipo;
}

function normalizarNatureza(
  valor,
) {
  const natureza =
    String(valor || "")
      .trim()
      .toUpperCase();

  if (
    !naturezasPermitidas.has(
      natureza,
    )
  ) {
    throw criarErro(
      "A natureza da categoria financeira é inválida.",
    );
  }

  return natureza;
}

function converterBooleano(
  valor,
) {
  if (
    typeof valor ===
    "boolean"
  ) {
    return valor;
  }

  const texto =
    String(valor || "")
      .trim()
      .toLowerCase();

  if (
    [
      "true",
      "1",
      "sim",
    ].includes(texto)
  ) {
    return true;
  }

  if (
    [
      "false",
      "0",
      "nao",
      "não",
    ].includes(texto)
  ) {
    return false;
  }

  throw criarErro(
    "O status da categoria é inválido.",
  );
}

async function buscarCategoriaOuFalhar(
  id,
) {
  const categoria =
    await prisma.categoriaFinanceira.findFirst({
      where: {
        id,
        ...andEscopo(),
      },

      select:
        selecaoCategoria,
    });

  if (!categoria) {
    throw criarErro(
      "Categoria financeira não encontrada.",
      404,
    );
  }

  return categoria;
}

async function verificarDuplicidade({
  nome,
  tipo,
  categoriaPaiId,
  categoriaIgnoradaId = null,
}) {
  const categoriaExistente =
    await prisma.categoriaFinanceira.findFirst({
      where: {
        ...andEscopo(),
        nome: {
          equals: nome,

          mode:
            "insensitive",
        },

        tipo,

        categoriaPaiId:
          categoriaPaiId || null,

        ...(categoriaIgnoradaId
          ? {
              id: {
                not:
                  categoriaIgnoradaId,
              },
            }
          : {}),
      },

      select: {
        id: true,
      },
    });

  if (categoriaExistente) {
    throw criarErro(
      "Já existe uma categoria com este nome, tipo e categoria principal.",
      409,
    );
  }
}

async function validarCategoriaPai({
  categoriaPaiId,
  tipo,
  categoriaAtualId = null,
}) {
  if (!categoriaPaiId) {
    return null;
  }

  if (
    categoriaAtualId &&
    categoriaPaiId ===
      categoriaAtualId
  ) {
    throw criarErro(
      "Uma categoria não pode ser vinculada a ela mesma.",
    );
  }

  const categoriaPai =
    await prisma.categoriaFinanceira.findUnique({
      where: {
        id:
          categoriaPaiId,
      },

      select: {
        id: true,
        nome: true,
        tipo: true,
        categoriaPaiId: true,
        ativa: true,
        areaSistema: true,
      },
    });

  if (
    categoriaPai &&
    !escopoVisivelNaArea(categoriaPai.areaSistema, obterAreaAtivaContexto())
  ) {
    throw criarErro(
      "A categoria principal informada pertence à outra área.",
      422,
    );
  }

  if (!categoriaPai) {
    throw criarErro(
      "A categoria principal informada não foi encontrada.",
      404,
    );
  }

  if (
    categoriaPai.tipo !==
    tipo
  ) {
    throw criarErro(
      "A categoria e sua categoria principal devem possuir o mesmo tipo.",
    );
  }

  if (
    categoriaAtualId
  ) {
    let categoriaAnalisada =
      categoriaPai;

    const categoriasVisitadas =
      new Set();

    while (
      categoriaAnalisada
    ) {
      if (
        categoriaAnalisada.id ===
        categoriaAtualId
      ) {
        throw criarErro(
          "Essa alteração criaria uma dependência circular entre categorias.",
        );
      }

      if (
        categoriasVisitadas.has(
          categoriaAnalisada.id,
        )
      ) {
        break;
      }

      categoriasVisitadas.add(
        categoriaAnalisada.id,
      );

      if (
        !categoriaAnalisada
          .categoriaPaiId
      ) {
        break;
      }

      categoriaAnalisada =
        await prisma.categoriaFinanceira.findUnique({
          where: {
            id:
              categoriaAnalisada
                .categoriaPaiId,
          },

          select: {
            id: true,
            categoriaPaiId: true,
          },
        });
    }
  }

  return categoriaPai;
}

function tratarErro(
  error,
  response,
) {
  console.error(error);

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
          "Categoria financeira não encontrada.",
      });
  }

  if (
    error.code ===
    "P2002"
  ) {
    return response
      .status(409)
      .json({
        erro:
          "Já existe uma categoria financeira com estes dados.",
      });
  }

  return response
    .status(500)
    .json({
      erro:
        error.message ||
        "Não foi possível concluir a operação com a categoria financeira.",
    });
}

export async function listarCategoriasFinanceiras(
  request,
  response,
) {
  try {
    const busca =
      normalizarTexto(
        request.query.busca,
      );

    const tipoInformado =
      normalizarTexto(
        request.query.tipo,
      );

    const naturezaInformada =
      normalizarTexto(
        request.query.natureza,
      );

    const categoriaPaiId =
      normalizarTexto(
        request.query
          .categoriaPaiId,
      );

    const somentePrincipais =
      propriedadeExiste(
        request.query,
        "somentePrincipais",
      )
        ? converterBooleano(
            request.query
              .somentePrincipais,
          )
        : false;

    const ativaInformada =
      propriedadeExiste(
        request.query,
        "ativa",
      ) &&
      request.query.ativa !==
        "" &&
      request.query.ativa !==
        "TODAS"
        ? converterBooleano(
            request.query.ativa,
          )
        : null;

    const where = { ...andEscopo() };

    if (busca) {
      where.OR = [
        {
          nome: {
            contains:
              busca,

            mode:
              "insensitive",
          },
        },

        {
          descricao: {
            contains:
              busca,

            mode:
              "insensitive",
          },
        },
      ];
    }

    if (
      tipoInformado &&
      tipoInformado !==
        "TODOS"
    ) {
      where.tipo =
        normalizarTipo(
          tipoInformado,
        );
    }

    if (
      naturezaInformada &&
      naturezaInformada !==
        "TODAS"
    ) {
      where.natureza =
        normalizarNatureza(
          naturezaInformada,
        );
    }

    if (
      ativaInformada !==
      null
    ) {
      where.ativa =
        ativaInformada;
    }

    if (
      somentePrincipais
    ) {
      where.categoriaPaiId =
        null;
    } else if (
      categoriaPaiId
    ) {
      where.categoriaPaiId =
        categoriaPaiId;
    }

    const [
      categorias,
      total,
      ativas,
      despesas,
      receitas,
    ] =
      await Promise.all([
        prisma.categoriaFinanceira.findMany({
          where,

          select:
            selecaoCategoria,

          orderBy: [
            {
              tipo:
                "asc",
            },

            {
              categoriaPaiId:
                "asc",
            },

            {
              nome:
                "asc",
            },
          ],
        }),

        prisma.categoriaFinanceira.count({ where: andEscopo() }),

        prisma.categoriaFinanceira.count({
          where: {
            ...andEscopo(),
            ativa:
              true,
          },
        }),

        prisma.categoriaFinanceira.count({
          where: {
            ...andEscopo(),
            tipo:
              "DESPESA",

            ativa:
              true,
          },
        }),

        prisma.categoriaFinanceira.count({
          where: {
            ...andEscopo(),
            tipo:
              "RECEITA",

            ativa:
              true,
          },
        }),
      ]);

    return response.json({
      categorias,

      resumo: {
        total,
        ativas,

        inativas:
          total - ativas,

        despesas,
        receitas,
      },
    });
  } catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}

export async function buscarCategoriaFinanceira(
  request,
  response,
) {
  try {
    const categoria =
      await buscarCategoriaOuFalhar(
        request.params.id,
      );

    return response.json(
      categoria,
    );
  } catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}

export async function criarCategoriaFinanceira(
  request,
  response,
) {
  try {
    const nome =
      normalizarTexto(
        request.body.nome,
      );

    const descricao =
      normalizarTexto(
        request.body.descricao,
      );

    const tipo =
      normalizarTipo(
        request.body.tipo ||
          "DESPESA",
      );

    const natureza =
      normalizarNatureza(
        request.body.natureza ||
          "VARIAVEL",
      );

    const categoriaPaiId =
      normalizarTexto(
        request.body
          .categoriaPaiId,
      );

    const ativa =
      propriedadeExiste(
        request.body,
        "ativa",
      )
        ? converterBooleano(
            request.body.ativa,
          )
        : true;

    if (!nome) {
      throw criarErro(
        "Informe o nome da categoria financeira.",
      );
    }

    if (
      nome.length >
      120
    ) {
      throw criarErro(
        "O nome da categoria deve possuir no máximo 120 caracteres.",
      );
    }

    await validarCategoriaPai({
      categoriaPaiId,
      tipo,
    });

    await verificarDuplicidade({
      nome,
      tipo,
      categoriaPaiId,
    });

    const categoria =
      await prisma.categoriaFinanceira.create({
        data: {
          nome,
          descricao,
          tipo,
          natureza,
          categoriaPaiId,
          ativa,
          areaSistema: resolverEscopoArea({
            entrada: request.body || {},
            areaAtiva: obterAreaAtivaContexto(),
            criacao: true,
          }),
        },

        select:
          selecaoCategoria,
      });

    return response
      .status(201)
      .json(categoria);
  } catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}

export async function atualizarCategoriaFinanceira(
  request,
  response,
) {
  try {
    const categoriaAtual =
      await buscarCategoriaOuFalhar(
        request.params.id,
      );

    const nome =
      propriedadeExiste(
        request.body,
        "nome",
      )
        ? normalizarTexto(
            request.body.nome,
          )
        : categoriaAtual.nome;

    const descricao =
      propriedadeExiste(
        request.body,
        "descricao",
      )
        ? normalizarTexto(
            request.body
              .descricao,
          )
        : categoriaAtual
            .descricao;

    const tipo =
      propriedadeExiste(
        request.body,
        "tipo",
      )
        ? normalizarTipo(
            request.body.tipo,
          )
        : categoriaAtual.tipo;

    const natureza =
      propriedadeExiste(
        request.body,
        "natureza",
      )
        ? normalizarNatureza(
            request.body
              .natureza,
          )
        : categoriaAtual
            .natureza;

    const categoriaPaiId =
      propriedadeExiste(
        request.body,
        "categoriaPaiId",
      )
        ? normalizarTexto(
            request.body
              .categoriaPaiId,
          )
        : categoriaAtual
            .categoriaPaiId;

    const ativa =
      propriedadeExiste(
        request.body,
        "ativa",
      )
        ? converterBooleano(
            request.body.ativa,
          )
        : categoriaAtual.ativa;

    if (!nome) {
      throw criarErro(
        "Informe o nome da categoria financeira.",
      );
    }

    if (
      nome.length >
      120
    ) {
      throw criarErro(
        "O nome da categoria deve possuir no máximo 120 caracteres.",
      );
    }

    if (
      categoriaAtual
        .subcategorias.length >
        0 &&
      tipo !==
        categoriaAtual.tipo
    ) {
      throw criarErro(
        "Não é possível alterar o tipo de uma categoria que possui subcategorias.",
      );
    }

    await validarCategoriaPai({
      categoriaPaiId,
      tipo,

      categoriaAtualId:
        categoriaAtual.id,
    });

    await verificarDuplicidade({
      nome,
      tipo,
      categoriaPaiId,

      categoriaIgnoradaId:
        categoriaAtual.id,
    });

    const categoria =
      await prisma.categoriaFinanceira.update({
        where: {
          id:
            categoriaAtual.id,
        },

        data: {
          nome,
          descricao,
          tipo,
          natureza,
          categoriaPaiId,
          ativa,
          ...(propriedadeExiste(request.body, "areaSistema")
            ? {
                areaSistema: resolverEscopoArea({
                  entrada: request.body,
                  areaAtiva: obterAreaAtivaContexto(),
                  escopoAtual: categoriaAtual.areaSistema ?? null,
                  criacao: false,
                }),
              }
            : {}),
        },

        select:
          selecaoCategoria,
      });

    return response.json(
      categoria,
    );
  } catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}

export async function alterarStatusCategoriaFinanceira(
  request,
  response,
) {
  try {
    if (
      !propriedadeExiste(
        request.body,
        "ativa",
      )
    ) {
      throw criarErro(
        "Informe se a categoria deve ficar ativa ou inativa.",
      );
    }

    const categoriaAtual =
      await buscarCategoriaOuFalhar(
        request.params.id,
      );

    const ativa =
      converterBooleano(
        request.body.ativa,
      );

    const categoria =
      await prisma.categoriaFinanceira.update({
        where: {
          id:
            categoriaAtual.id,
        },

        data: {
          ativa,
        },

        select:
          selecaoCategoria,
      });

    return response.json({
      mensagem:
        ativa
          ? "Categoria ativada com sucesso."
          : "Categoria desativada com sucesso.",

      categoria,
    });
  } catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}

export async function excluirCategoriaFinanceira(
  request,
  response,
) {
  try {
    const categoria =
      await buscarCategoriaOuFalhar(
        request.params.id,
      );

    if (
      categoria._count
        .subcategorias >
      0
    ) {
      throw criarErro(
        "A categoria possui subcategorias e não pode ser excluída.",
        409,
      );
    }

    if (
      categoria._count
        .contasPagar >
      0
    ) {
      throw criarErro(
        "A categoria já está vinculada a contas a pagar. Desative-a em vez de excluí-la.",
        409,
      );
    }

    await prisma.categoriaFinanceira.delete({
      where: {
        id:
          categoria.id,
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