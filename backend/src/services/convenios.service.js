import prisma from "../lib/prisma-multiarea.js";
export class ErroConvenio extends Error {
  constructor(
    mensagem,
    {
      status = 400,
      codigo = "erro_convenio",
      detalhes = null,
    } = {},
  ) {
    super(mensagem);

    this.name = "ErroConvenio";
    this.status = status;
    this.codigo = codigo;
    this.detalhes = detalhes;
  }
}

function possuiCampo(
  objeto,
  campo,
) {
  return Object.prototype
    .hasOwnProperty
    .call(
      objeto,
      campo,
    );
}

function validarEntrada(
  entrada,
) {
  if (
    !entrada ||
    typeof entrada !== "object" ||
    Array.isArray(entrada)
  ) {
    throw new ErroConvenio(
      "Os dados do convênio são inválidos.",
      {
        codigo:
          "dados_invalidos",
      },
    );
  }
}

function normalizarTexto(
  valor,
  {
    obrigatorio = false,
    campo = "campo",
    maximo = 255,
  } = {},
) {
  if (
    valor === undefined
  ) {
    return undefined;
  }

  if (
    valor === null
  ) {
    if (obrigatorio) {
      throw new ErroConvenio(
        `${campo} é obrigatório.`,
        {
          codigo:
            "campo_obrigatorio",
        },
      );
    }

    return null;
  }

  const texto =
    String(valor)
      .trim();

  if (!texto) {
    if (obrigatorio) {
      throw new ErroConvenio(
        `${campo} é obrigatório.`,
        {
          codigo:
            "campo_obrigatorio",
        },
      );
    }

    return null;
  }

  if (
    texto.length >
    maximo
  ) {
    throw new ErroConvenio(
      `${campo} deve possuir no máximo ${maximo} caracteres.`,
      {
        codigo:
          "campo_muito_longo",
      },
    );
  }

  return texto;
}

function calcularDigitoCnpj(
  base,
  pesos,
) {
  const soma =
    base
      .split("")
      .reduce(
        (
          total,
          digito,
          indice,
        ) =>
          total +
          Number(digito) *
          pesos[indice],
        0,
      );

  const resto =
    soma % 11;

  return resto < 2
    ? 0
    : 11 - resto;
}

function cnpjValido(
  cnpj,
) {
  if (
    !/^\d{14}$/.test(cnpj) ||
    /^(\d)\1{13}$/.test(cnpj)
  ) {
    return false;
  }

  const primeiroDigito =
    calcularDigitoCnpj(
      cnpj.slice(0, 12),
      [
        5,
        4,
        3,
        2,
        9,
        8,
        7,
        6,
        5,
        4,
        3,
        2,
      ],
    );

  const segundoDigito =
    calcularDigitoCnpj(
      `${cnpj.slice(0, 12)}${primeiroDigito}`,
      [
        6,
        5,
        4,
        3,
        2,
        9,
        8,
        7,
        6,
        5,
        4,
        3,
        2,
      ],
    );

  return (
    Number(cnpj[12]) ===
      primeiroDigito &&
    Number(cnpj[13]) ===
      segundoDigito
  );
}

function normalizarCnpj(
  valor,
) {
  if (
    valor === undefined
  ) {
    return undefined;
  }

  if (
    valor === null ||
    String(valor).trim() === ""
  ) {
    return null;
  }

  const digitos =
    String(valor)
      .replace(/\D/g, "");

  if (
    digitos.length !== 14
  ) {
    throw new ErroConvenio(
      "O CNPJ deve possuir 14 dígitos.",
      {
        codigo:
          "cnpj_invalido",
      },
    );
  }

  if (
    !cnpjValido(digitos)
  ) {
    throw new ErroConvenio(
      "Informe um CNPJ válido.",
      {
        codigo:
          "cnpj_invalido",
      },
    );
  }

  return digitos;
}

function normalizarTelefone(
  valor,
) {
  if (
    valor === undefined
  ) {
    return undefined;
  }

  if (
    valor === null ||
    String(valor).trim() === ""
  ) {
    return null;
  }

  const digitos =
    String(valor)
      .replace(/\D/g, "");

  if (
    digitos.length !== 10 &&
    digitos.length !== 11
  ) {
    throw new ErroConvenio(
      "O telefone deve possuir 10 ou 11 dígitos.",
      {
        codigo:
          "telefone_invalido",
      },
    );
  }

  return digitos;
}

function normalizarEmail(
  valor,
) {
  const email =
    normalizarTexto(
      valor,
      {
        campo:
          "E-mail",

        maximo:
          254,
      },
    );

  if (
    email === undefined ||
    email === null
  ) {
    return email;
  }

  const emailNormalizado =
    email.toLowerCase();

  const formatoValido =
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  if (
    !formatoValido.test(
      emailNormalizado,
    )
  ) {
    throw new ErroConvenio(
      "Informe um endereço de e-mail válido.",
      {
        codigo:
          "email_invalido",
      },
    );
  }

  return emailNormalizado;
}

function normalizarPercentual(
  valor,
) {
  if (
    valor === undefined
  ) {
    return undefined;
  }

  if (
    valor === null ||
    String(valor).trim() === ""
  ) {
    return null;
  }

  let texto =
    String(valor)
      .trim()
      .replace(/\s/g, "");

  if (
    texto.includes(",")
  ) {
    texto =
      texto
        .replace(/\./g, "")
        .replace(",", ".");
  }

  const percentual =
    Number(texto);

  if (
    !Number.isFinite(
      percentual,
    )
  ) {
    throw new ErroConvenio(
      "O percentual de repasse é inválido.",
      {
        codigo:
          "percentual_invalido",
      },
    );
  }

  if (
    percentual < 0 ||
    percentual > 100
  ) {
    throw new ErroConvenio(
      "O percentual de repasse deve estar entre 0 e 100.",
      {
        codigo:
          "percentual_fora_do_limite",
      },
    );
  }

  return percentual;
}

function normalizarBooleano(
  valor,
) {
  if (
    valor === undefined
  ) {
    return undefined;
  }

  if (
    valor === true ||
    valor === "true" ||
    valor === 1 ||
    valor === "1"
  ) {
    return true;
  }

  if (
    valor === false ||
    valor === "false" ||
    valor === 0 ||
    valor === "0"
  ) {
    return false;
  }

  throw new ErroConvenio(
    "A situação do convênio é inválida.",
    {
      codigo:
        "situacao_invalida",
    },
  );
}

function selecionarDados(
  entrada,
  {
    parcial = false,
  } = {},
) {
  validarEntrada(
    entrada,
  );

  const dados = {};

  if (
    !parcial ||
    possuiCampo(
      entrada,
      "nome",
    )
  ) {
    dados.nome =
      normalizarTexto(
        entrada.nome,
        {
          obrigatorio:
            true,

          campo:
            "O nome do convênio",

          maximo:
            160,
        },
      );
  }

  if (
    !parcial ||
    possuiCampo(
      entrada,
      "cnpj",
    )
  ) {
    dados.cnpj =
      normalizarCnpj(
        entrada.cnpj,
      );
  }

  if (
    !parcial ||
    possuiCampo(
      entrada,
      "telefone",
    )
  ) {
    dados.telefone =
      normalizarTelefone(
        entrada.telefone,
      );
  }

  if (
    !parcial ||
    possuiCampo(
      entrada,
      "email",
    )
  ) {
    dados.email =
      normalizarEmail(
        entrada.email,
      );
  }

  if (
    !parcial ||
    possuiCampo(
      entrada,
      "percentualRepasse",
    )
  ) {
    dados.percentualRepasse =
      normalizarPercentual(
        entrada.percentualRepasse,
      );
  }

  if (
    !parcial ||
    possuiCampo(
      entrada,
      "ativo",
    )
  ) {
    const ativo =
      normalizarBooleano(
        entrada.ativo,
      );

    dados.ativo =
      ativo === undefined
        ? true
        : ativo;
  }

  if (
    parcial &&
    Object.keys(dados).length ===
      0
  ) {
    throw new ErroConvenio(
      "Nenhum dado foi informado para atualização.",
      {
        codigo:
          "nenhum_dado_informado",
      },
    );
  }

  return dados;
}

function validarId(
  id,
) {
  const identificador =
    String(
      id || "",
    ).trim();

  if (!identificador) {
    throw new ErroConvenio(
      "O identificador do convênio não foi informado.",
      {
        codigo:
          "id_nao_informado",
      },
    );
  }

  return identificador;
}

function traduzirErroBanco(
  error,
) {
  if (
    error instanceof
    ErroConvenio
  ) {
    throw error;
  }

  if (
    error?.code ===
    "P2002"
  ) {
    const alvoOriginal =
      error.meta?.target;

    const alvos =
      Array.isArray(
        alvoOriginal,
      )
        ? alvoOriginal
        : [
            String(
              alvoOriginal || "",
            ),
          ];

    if (
      alvos.some(
        (
          alvo,
        ) =>
          alvo.includes(
            "cnpj",
          ),
      )
    ) {
      throw new ErroConvenio(
        "Já existe um convênio cadastrado com este CNPJ.",
        {
          status:
            409,

          codigo:
            "cnpj_duplicado",
        },
      );
    }

    if (
      alvos.some(
        (
          alvo,
        ) =>
          alvo.includes(
            "nome",
          ),
      )
    ) {
      throw new ErroConvenio(
        "Já existe um convênio cadastrado com este nome.",
        {
          status:
            409,

          codigo:
            "nome_duplicado",
        },
      );
    }

    throw new ErroConvenio(
      "Já existe um convênio com os dados informados.",
      {
        status:
          409,

        codigo:
          "convenio_duplicado",
      },
    );
  }

  if (
    error?.code ===
    "P2025"
  ) {
    throw new ErroConvenio(
      "Convênio não encontrado.",
      {
        status:
          404,

        codigo:
          "convenio_nao_encontrado",
      },
    );
  }

  throw error;
}

export async function listarConvenios({
  pagina = 1,
  limite = 10,
  busca = "",
} = {}) {
  const paginaSegura =
    Math.max(
      1,
      Number.parseInt(
        String(pagina),
        10,
      ) || 1,
    );

  const limiteSeguro =
    Math.min(
      100,
      Math.max(
        1,
        Number.parseInt(
          String(limite),
          10,
        ) || 10,
      ),
    );

  const termo =
    String(
      busca || "",
    )
      .trim()
      .slice(
        0,
        120,
      );

  const digitos =
    termo.replace(
      /\D/g,
      "",
    );

  const filtrosPesquisa =
    termo
      ? [
          {
            nome: {
              contains:
                termo,

              mode:
                "insensitive",
            },
          },

          {
            email: {
              contains:
                termo,

              mode:
                "insensitive",
            },
          },

          {
            cnpj: {
              contains:
                digitos || termo,
            },
          },

          {
            telefone: {
              contains:
                digitos || termo,
            },
          },
        ]
      : [];

  const where = {
    deletedAt:
      null,

    ...(filtrosPesquisa.length >
    0
      ? {
          OR:
            filtrosPesquisa,
        }
      : {}),
  };

  const [
    itens,
    total,
  ] =
    await Promise.all([
      prisma.convenio.findMany({
        where,

        orderBy: [
          {
            ativo:
              "desc",
          },

          {
            nome:
              "asc",
          },
        ],

        skip:
          (
            paginaSegura -
            1
          ) *
          limiteSeguro,

        take:
          limiteSeguro,
      }),

      prisma.convenio.count({
        where,
      }),
    ]);

  return {
    itens,

    paginacao: {
      pagina:
        paginaSegura,

      limite:
        limiteSeguro,

      total,

      totalPaginas:
        Math.max(
          1,
          Math.ceil(
            total /
            limiteSeguro,
          ),
        ),
    },
  };
}

export async function buscarConvenioPorId(
  id,
) {
  const identificador =
    validarId(
      id,
    );

  return prisma.convenio.findFirst({
    where: {
      id:
        identificador,

      deletedAt:
        null,
    },
  });
}

export async function criarConvenio(
  entrada,
) {
  try {
    const dados =
      selecionarDados(
        entrada,
      );

    return await prisma
      .convenio
      .create({
        data:
          dados,
      });
  } catch (error) {
    traduzirErroBanco(
      error,
    );
  }
}

export async function atualizarConvenio(
  id,
  entrada,
) {
  const identificador =
    validarId(
      id,
    );

  try {
    const existente =
      await prisma
        .convenio
        .findFirst({
          where: {
            id:
              identificador,

            deletedAt:
              null,
          },

          select: {
            id:
              true,
          },
        });

    if (!existente) {
      throw new ErroConvenio(
        "Convênio não encontrado.",
        {
          status:
            404,

          codigo:
            "convenio_nao_encontrado",
        },
      );
    }

    const dados =
      selecionarDados(
        entrada,
        {
          parcial:
            true,
        },
      );

    return await prisma
      .convenio
      .update({
        where: {
          id:
            identificador,
        },

        data:
          dados,
      });
  } catch (error) {
    traduzirErroBanco(
      error,
    );
  }
}

export async function excluirConvenio(
  id,
) {
  const identificador =
    validarId(
      id,
    );

  try {
    const existente =
      await prisma
        .convenio
        .findFirst({
          where: {
            id:
              identificador,

            deletedAt:
              null,
          },

          select: {
            id:
              true,
          },
        });

    if (!existente) {
      throw new ErroConvenio(
        "Convênio não encontrado.",
        {
          status:
            404,

          codigo:
            "convenio_nao_encontrado",
        },
      );
    }

    return await prisma
      .convenio
      .update({
        where: {
          id:
            identificador,
        },

        data: {
          deletedAt:
            new Date(),

          ativo:
            false,
        },
      });
  } catch (error) {
    traduzirErroBanco(
      error,
    );
  }
}