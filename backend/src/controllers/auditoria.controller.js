import prisma from "../lib/prisma.js";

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

function normalizarTexto(
  valor,
) {
  const texto =
    String(
      valor || "",
    ).trim();

  return texto || null;
}

function converterInteiro({
  valor,
  padrao,
  minimo,
  maximo,
}) {
  const numero =
    Number.parseInt(
      String(
        valor || "",
      ),
      10,
    );

  if (
    Number.isNaN(
      numero,
    )
  ) {
    return padrao;
  }

  return Math.min(
    Math.max(
      numero,
      minimo,
    ),
    maximo,
  );
}

function converterData(
  valor,
  nomeCampo,
) {
  if (!valor) {
    return null;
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
    throw criarErro(
      `A data informada em ${nomeCampo} é inválida.`,
    );
  }

  return data;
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

  return response
    .status(500)
    .json({
      erro:
        error.message ||
        "Não foi possível consultar a auditoria.",
    });
}


// Nome do registro afetado em linguagem da clínica, extraído do que
// foi gravado (nomeRegistro/nome/pacienteNome/título/descrição ou o
// nome entre aspas na descrição). ID interno nunca vira nome.
export function extrairNomeRegistroAuditoria(registro) {
  const dados = registro?.dadosNovos;
  const candidatos = [
    dados?.nomeRegistro,
    dados?.nome,
    dados?.pacienteNome,
    dados?.profissionalNome,
    dados?.procedimentoNome,
    dados?.titulo,
    dados?.referenteA,
  ];
  for (const candidato of candidatos) {
    if (typeof candidato === "string" && candidato.trim()) {
      return candidato.trim().slice(0, 160);
    }
  }
  const entreAspas = String(registro?.descricao || "").match(/[“"]([^”"]{2,160})[”"]/);
  return entreAspas ? entreAspas[1].trim() : null;
}

function enriquecerAuditoria(registro) {
  return {
    ...registro,
    nomeRegistro: extrairNomeRegistroAuditoria(registro),
  };
}

export async function listarAuditorias(
  request,
  response,
) {
  try {
    const pagina =
      converterInteiro({
        valor:
          request.query
            .pagina,

        padrao:
          1,

        minimo:
          1,

        maximo:
          100000,
      });

    const limite =
      converterInteiro({
        valor:
          request.query
            .limite,

        padrao:
          30,

        minimo:
          1,

        maximo:
          100,
      });

    const busca =
      normalizarTexto(
        request.query
          .busca,
      );

    const modulo =
      normalizarTexto(
        request.query
          .modulo,
      );

    const acao =
      normalizarTexto(
        request.query
          .acao,
      );

    const usuarioId =
      normalizarTexto(
        request.query
          .usuarioId,
      );

    const inicio =
      converterData(
        request.query
          .inicio,
        "inicio",
      );

    const fim =
      converterData(
        request.query
          .fim,
        "fim",
      );

    if (
      inicio &&
      fim &&
      inicio > fim
    ) {
      throw criarErro(
        "A data inicial não pode ser maior que a data final.",
      );
    }

    const where = {};

    if (modulo) {
      where.modulo =
        modulo.toUpperCase();
    }

    if (acao) {
      where.acao =
        acao.toUpperCase();
    }

    if (usuarioId) {
      where.usuarioId =
        usuarioId;
    }

    if (
      inicio ||
      fim
    ) {
      where.createdAt = {};

      if (inicio) {
        where.createdAt.gte =
          inicio;
      }

      if (fim) {
        where.createdAt.lte =
          fim;
      }
    }

    if (busca) {
      where.OR = [
        {
          usuarioNome: {
            contains:
              busca,

            mode:
              "insensitive",
          },
        },

        {
          usuarioEmail: {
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

        {
          modulo: {
            contains:
              busca,

            mode:
              "insensitive",
          },
        },

        {
          acao: {
            contains:
              busca,

            mode:
              "insensitive",
          },
        },

        {
          entidade: {
            contains:
              busca,

            mode:
              "insensitive",
          },
        },

        {
          entidadeId: {
            contains:
              busca,

            mode:
              "insensitive",
          },
        },
      ];
    }

    const [
      auditorias,
      total,
    ] =
      await prisma.$transaction([
        prisma.auditoria.findMany({
          where,

          orderBy: {
            createdAt:
              "desc",
          },

          skip:
            (pagina - 1) *
            limite,

          take:
            limite,
        }),

        prisma.auditoria.count({
          where,
        }),
      ]);

    return response.json({
      auditorias: auditorias.map(enriquecerAuditoria),

      paginacao: {
        pagina,
        limite,
        total,

        totalPaginas:
          Math.max(
            1,
            Math.ceil(
              total /
                limite,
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

export async function buscarAuditoria(
  request,
  response,
) {
  try {
    const auditoria =
      await prisma.auditoria.findUnique({
        where: {
          id:
            request.params.id,
        },
      });

    if (!auditoria) {
      throw criarErro(
        "Registro de auditoria não encontrado.",
        404,
      );
    }

    return response.json(
      enriquecerAuditoria(auditoria),
    );
  } catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}