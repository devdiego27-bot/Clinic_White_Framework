import prisma from "../lib/prisma.js";
import { obterAreaAtivaContexto } from "../lib/contexto-area-requisicao.js";
import {
  comSeloEscopoArea,
  registroLegadoDeOutraArea,
  resolverEscopoArea,
  whereEscopoArea,
} from "../lib/escopo-area.js";

const tiposFormaPagamento =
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

const camposPermitidos = {
  nome:
    "texto",

  tipo:
    "selecao",

  taxaPercentual:
    "decimal",

  prazoRecebimentoDias:
    "inteiro",

  observacoes:
    "texto_longo",

  ativo:
    "booleano",
};

export class ErroFormaPagamento extends Error {
  constructor(
    mensagem,
    {
      status = 400,
      codigo = "erro_forma_pagamento",
    } = {},
  ) {
    super(
      mensagem,
    );

    this.name =
      "ErroFormaPagamento";

    this.status =
      status;

    this.codigo =
      codigo;
  }
}

function converterValor(
  tipo,
  valor,
) {
  if (
    valor ===
    undefined
  ) {
    return undefined;
  }

  if (
    valor ===
    null
  ) {
    return null;
  }

  if (
    tipo ===
      "inteiro"
  ) {
    const texto =
      String(
        valor,
      ).trim();

    if (
      !texto
    ) {
      return null;
    }

    const numero =
      Number(
        texto,
      );

    if (
      !Number.isInteger(
        numero,
      ) ||
      numero < 0
    ) {
      throw new ErroFormaPagamento(
        "O prazo para recebimento deve ser um número inteiro igual ou maior que zero.",
        {
          codigo:
            "prazo_recebimento_invalido",
        },
      );
    }

    return numero;
  }

  if (
    tipo ===
      "decimal" ||
    tipo ===
      "moeda"
  ) {
    const texto =
      String(
        valor,
      )
        .trim()
        .replace(
          ",",
          ".",
        );

    if (
      !texto
    ) {
      return null;
    }

    const numero =
      Number(
        texto,
      );

    if (
      !Number.isFinite(
        numero,
      )
    ) {
      throw new ErroFormaPagamento(
        "A taxa percentual informada é inválida.",
        {
          codigo:
            "taxa_percentual_invalida",
        },
      );
    }

    return numero;
  }

  if (
    tipo ===
    "booleano"
  ) {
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

    throw new ErroFormaPagamento(
      "A situação informada é inválida.",
      {
        codigo:
          "situacao_invalida",
      },
    );
  }

  const texto =
    String(
      valor,
    ).trim();

  if (
    !texto &&
    tipo ===
      "texto_longo"
  ) {
    return null;
  }

  return texto;
}

function selecionarDados(
  entrada = {},
) {
  const dados = {};

  for (
    const [
      campo,
      tipo,
    ] of Object.entries(
      camposPermitidos,
    )
  ) {
    if (
      Object.prototype
        .hasOwnProperty
        .call(
          entrada,
          campo,
        )
    ) {
      dados[campo] =
        converterValor(
          tipo,
          entrada[
            campo
          ],
        );
    }
  }

  return dados;
}

function validarDados(
  dados,
  {
    parcial = false,
  } = {},
) {
  if (
    !parcial ||
    dados.nome !==
      undefined
  ) {
    if (
      typeof dados.nome !==
        "string" ||
      dados.nome.length <
        2
    ) {
      throw new ErroFormaPagamento(
        "Informe o nome da forma de pagamento.",
        {
          codigo:
            "nome_obrigatorio",
        },
      );
    }

    if (
      dados.nome.length >
      160
    ) {
      throw new ErroFormaPagamento(
        "O nome deve possuir no máximo 160 caracteres.",
        {
          codigo:
            "nome_muito_longo",
        },
      );
    }
  }

  if (
    !parcial ||
    dados.tipo !==
      undefined
  ) {
    if (
      !tiposFormaPagamento.has(
        dados.tipo,
      )
    ) {
      throw new ErroFormaPagamento(
        "O tipo da forma de pagamento é inválido.",
        {
          codigo:
            "tipo_invalido",
        },
      );
    }
  }

  if (
    dados.taxaPercentual !==
      undefined &&
    dados.taxaPercentual !==
      null &&
    (
      dados.taxaPercentual <
        0 ||
      dados.taxaPercentual >
        100
    )
  ) {
    throw new ErroFormaPagamento(
      "A taxa percentual deve estar entre 0 e 100.",
      {
        codigo:
          "taxa_fora_do_intervalo",
      },
    );
  }

  if (
    !parcial &&
    dados.ativo ===
      undefined
  ) {
    dados.ativo =
      true;
  }

  return dados;
}

function normalizarFiltroAtivo(
  valor,
) {
  if (
    valor === undefined ||
    valor === null ||
    valor === ""
  ) {
    return undefined;
  }

  if (
    valor === true ||
    valor === "true" ||
    valor === "1"
  ) {
    return true;
  }

  if (
    valor === false ||
    valor === "false" ||
    valor === "0"
  ) {
    return false;
  }

  throw new ErroFormaPagamento(
    "O filtro de situação é inválido.",
    {
      codigo:
        "filtro_ativo_invalido",
    },
  );
}

function tratarErroPrisma(
  error,
) {
  if (
    error?.code ===
    "P2002"
  ) {
    throw new ErroFormaPagamento(
      "Já existe uma forma de pagamento com estes dados.",
      {
        status:
          409,

        codigo:
          "forma_pagamento_duplicada",
      },
    );
  }

  if (
    error?.code ===
    "P2025"
  ) {
    throw new ErroFormaPagamento(
      "A forma de pagamento não foi encontrada.",
      {
        status:
          404,

        codigo:
          "forma_pagamento_nao_encontrada",
      },
    );
  }

  throw error;
}

export async function listarFormasPagamento({
  pagina = 1,
  limite = 20,
  busca = "",
  tipo = "",
  ativo,
  todasAreas = false,
} = {}) {
  const paginaSegura =
    Math.max(
      1,
      Number(
        pagina,
      ) ||
      1,
    );

  const limiteSeguro =
    Math.min(
      100,
      Math.max(
        1,
        Number(
          limite,
        ) ||
        20,
      ),
    );

  const termo =
    String(
      busca ||
      "",
    ).trim();

  const tipoNormalizado =
    String(
      tipo ||
      "",
    ).trim();

  if (
    tipoNormalizado &&
    !tiposFormaPagamento.has(
      tipoNormalizado,
    )
  ) {
    throw new ErroFormaPagamento(
      "O filtro de tipo é inválido.",
      {
        codigo:
          "filtro_tipo_invalido",
      },
    );
  }

  const ativoNormalizado =
    normalizarFiltroAtivo(
      ativo,
    );

  // Dropdown de pagamento/fechamento (todasAreas, varredura 7):
  // "todas" = área ativa + Ambas. Forma somente da outra área NÃO
  // aparece no dropdown desta área (antes vazava). Cadastro/gestão
  // usa o mesmo escopo; Ambas vai com selo.
  const escopo = whereEscopoArea(obterAreaAtivaContexto());
  const where = {
    deletedAt:
      null,

    ...(escopo.OR ? { AND: [escopo] } : {}),

    ...(tipoNormalizado
      ? {
          tipo:
            tipoNormalizado,
        }
      : {}),

    ...(ativoNormalizado !==
      undefined
      ? {
          ativo:
            ativoNormalizado,
        }
      : {}),

    ...(termo
      ? {
          OR: [
            {
              nome: {
                contains:
                  termo,

                mode:
                  "insensitive",
              },
            },

            {
              tipo: {
                contains:
                  termo,

                mode:
                  "insensitive",
              },
            },

            {
              observacoes: {
                contains:
                  termo,

                mode:
                  "insensitive",
              },
            },
          ],
        }
      : {}),
  };

  // Varredura 9: forma legada Ambas cujo nome prova a outra área
  // ("Pix Odonto") não entra nesta área; Ambas genérica entra com
  // selo. Filtro em memória + paginação depois, para total/página
  // não mentirem (cadastro de formas é pequeno).
  const encontradas = await prisma.formaPagamento.findMany({
    where,
    orderBy: [{ ativo: "desc" }, { nome: "asc" }],
  });
  const visiveis = encontradas.filter(
    (item) => !registroLegadoDeOutraArea(item, obterAreaAtivaContexto()),
  );
  const total = visiveis.length;
  const itens = visiveis.slice(
    (paginaSegura - 1) * limiteSeguro,
    paginaSegura * limiteSeguro,
  );

  return {
    itens: itens.map((item) =>
      comSeloEscopoArea(item, obterAreaAtivaContexto()),
    ),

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

export async function buscarFormaPagamentoPorId(
  id,
) {
  // Escopo área ativa + Ambas (varredura 7: antes referenciava
  // variável inexistente e quebrava editar/excluir forma).
  // Legado Ambas de nome da outra área também fica fora (v9).
  const escopo = whereEscopoArea(obterAreaAtivaContexto());
  const forma = await prisma.formaPagamento.findFirst({
    where: {
      id,
      deletedAt: null,
      ...(escopo.OR ? { AND: [escopo] } : {}),
    },
  });
  if (!forma || registroLegadoDeOutraArea(forma, obterAreaAtivaContexto())) {
    return null;
  }
  return comSeloEscopoArea(forma, obterAreaAtivaContexto());
}

export async function criarFormaPagamento(
  entrada,
) {
  const dados =
    validarDados(
      selecionarDados(
        entrada,
      ),
    );
  // Forma de pagamento é da clínica (financeiro), não de uma área
  // clínica: sem escolha explícita de "somente esta área", nasce
  // compartilhada (Ambas) e aparece nos dropdowns das duas áreas.
  const areaInformada = entrada && Object.prototype.hasOwnProperty.call(entrada, "areaSistema")
    ? String(entrada.areaSistema ?? "").trim()
    : "";
  dados.areaSistema = areaInformada
    ? resolverEscopoArea({
        entrada: entrada || {},
        areaAtiva: obterAreaAtivaContexto(),
        criacao: true,
      })
    : null;

  try {
    return await prisma
      .formaPagamento
      .create({
        data:
          dados,
      });
  } catch (error) {
    tratarErroPrisma(
      error,
    );
  }
}

export async function atualizarFormaPagamento(
  id,
  entrada,
) {
  const dados =
    validarDados(
      selecionarDados(
        entrada,
      ),
      {
        parcial:
          true,
      },
    );

  const existente = await buscarFormaPagamentoPorId(id);
  if (!existente) {
    throw new ErroFormaPagamento(
      "A forma de pagamento não foi encontrada.",
      { status: 404, codigo: "forma_pagamento_nao_encontrada" },
    );
  }
  if (
    entrada &&
    Object.prototype.hasOwnProperty.call(entrada, "areaSistema")
  ) {
    dados.areaSistema = resolverEscopoArea({
      entrada,
      areaAtiva: obterAreaAtivaContexto(),
      escopoAtual: existente.areaSistema ?? null,
      criacao: false,
    });
  }

  if (
    Object.keys(
      dados,
    ).length ===
    0
  ) {
    throw new ErroFormaPagamento(
      "Nenhum dado válido foi informado para atualização.",
      {
        codigo:
          "nenhum_dado_atualizacao",
      },
    );
  }

  try {
    return await prisma
      .formaPagamento
      .update({
        where: {
          id,
        },

        data:
          dados,
      });
  } catch (error) {
    tratarErroPrisma(
      error,
    );
  }
}

export async function excluirFormaPagamento(
  id,
) {
  const existente = await buscarFormaPagamentoPorId(id);
  if (!existente) {
    throw new ErroFormaPagamento(
      "A forma de pagamento não foi encontrada.",
      { status: 404, codigo: "forma_pagamento_nao_encontrada" },
    );
  }
  try {
    return await prisma
      .formaPagamento
      .update({
        where: {
          id,
        },

        data: {
          deletedAt:
            new Date(),
        },
      });
  } catch (error) {
    tratarErroPrisma(
      error,
    );
  }
}