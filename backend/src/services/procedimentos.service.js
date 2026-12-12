import {
  ErroCrudGenerico,
  criarCrudGenerico,
} from "../modules/construtor-ia/runtime/crud-generico.js";
import prisma from "../lib/prisma.js";
import {
  atualizarProducoesPrevistasDoProcedimento,
} from "./repasse-procedimento.js";

// Categorias aceitas no cadastro de procedimento. Precisa cobrir TODAS as
// opções que o frontend exibe (categoriasHarmonizacao +
// categoriasOdontologia em frontend/src/pages/Procedimentos/index.tsx):
// faltavam Periodontia, Prótese dentária, Implantodontia, Ortodontia,
// Odontopediatria, Radiologia odontológica e Urgência odontológica, que
// apareciam na tela mas eram recusadas ao salvar. O campo `categoria` é
// String no Prisma, então basta esta lista — sem migration.
export const CATEGORIAS_PROCEDIMENTO = [
  "Harmonização facial",
  "Toxina botulínica",
  "Preenchimento",
  "Bioestimulador",
  "Fios de PDO",
  "Microagulhamento",
  "Peeling",
  "Clareamento",
  "Dentística",
  "Endodontia",
  "Cirurgia",
  "Limpeza e prevenção",
  "Avaliação",
  "Periodontia",
  "Prótese dentária",
  "Implantodontia",
  "Ortodontia",
  "Odontopediatria",
  "Radiologia odontológica",
  "Urgência odontológica",
  "Outro",
];

const TIPOS_REPASSE =
  new Set([
    "NENHUM",
    "PERCENTUAL",
    "VALOR_FIXO",
  ]);

const BASES_CALCULO =
  new Set([
    "VALOR_COBRADO",
    "VALOR_TABELA",
  ]);

function criarErroValidacao(
  mensagem,
  codigo,
) {
  const erro =
    new Error(
      mensagem,
    );

  erro.status = 400;
  erro.statusCode = 400;
  erro.codigo =
    codigo ||
    "REPASSE_PROCEDIMENTO_INVALIDO";

  return erro;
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

function normalizarEnum(
  valor,
  permitidos,
  nomeCampo,
) {
  const resultado =
    String(
      valor ?? "",
    )
      .trim()
      .toUpperCase();

  if (
    !permitidos.has(
      resultado,
    )
  ) {
    throw criarErroValidacao(
      `${nomeCampo} inválido.`,
      "ENUM_REPASSE_INVALIDO",
    );
  }

  return resultado;
}

function normalizarDecimalOpcional(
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

  const texto =
    String(valor)
      .trim()
      .replace(",", ".");

  const numero =
    Number(texto);

  if (
    !Number.isFinite(
      numero,
    )
  ) {
    throw criarErroValidacao(
      `${nomeCampo} deve ser numérico.`,
      "VALOR_REPASSE_INVALIDO",
    );
  }

  return numero;
}

export function normalizarDadosRepasse(
  entrada,
  atual = null,
) {
  const origem =
    entrada &&
    typeof entrada === "object"
      ? entrada
      : {};

  const dados = {
    ...origem,
  };

  const tipo =
    normalizarEnum(
      possuiPropriedade(
        origem,
        "tipoRepasseProfissional",
      )
        ? origem
            .tipoRepasseProfissional
        : atual
            ?.tipoRepasseProfissional ||
          "NENHUM",
      TIPOS_REPASSE,
      "Tipo de repasse",
    );

  const baseCalculo =
    normalizarEnum(
      possuiPropriedade(
        origem,
        "baseCalculoRepasseProfissional",
      )
        ? origem
            .baseCalculoRepasseProfissional
        : atual
            ?.baseCalculoRepasseProfissional ||
          "VALOR_COBRADO",
      BASES_CALCULO,
      "Base de cálculo do repasse",
    );

  let percentual =
    possuiPropriedade(
      origem,
      "percentualRepasseProfissional",
    )
      ? normalizarDecimalOpcional(
          origem
            .percentualRepasseProfissional,
          "Percentual do repasse",
        )
      : atual
          ?.percentualRepasseProfissional ===
          null ||
        atual
          ?.percentualRepasseProfissional ===
          undefined
        ? null
        : Number(
            atual
              .percentualRepasseProfissional,
          );

  let valorFixo =
    possuiPropriedade(
      origem,
      "valorFixoRepasseProfissional",
    )
      ? normalizarDecimalOpcional(
          origem
            .valorFixoRepasseProfissional,
          "Valor fixo do repasse",
        )
      : atual
          ?.valorFixoRepasseProfissional ===
          null ||
        atual
          ?.valorFixoRepasseProfissional ===
          undefined
        ? null
        : Number(
            atual
              .valorFixoRepasseProfissional,
          );

  // Tipo não informado mas percentual/valor fixo informado: a
  // intenção é o repasse informado, não "Sem repasse" (o percentual
  // era descartado em silêncio). Tipo NENHUM explícito é respeitado.
  let tipoEfetivo = tipo;
  if (
    tipoEfetivo === "NENHUM" &&
    !possuiPropriedade(origem, "tipoRepasseProfissional")
  ) {
    if (percentual !== null && percentual > 0) tipoEfetivo = "PERCENTUAL";
    else if (valorFixo !== null && valorFixo > 0) tipoEfetivo = "VALOR_FIXO";
  }

  if (
    tipoEfetivo ===
    "NENHUM"
  ) {
    percentual = null;
    valorFixo = null;
  }

  if (
    tipoEfetivo ===
    "PERCENTUAL"
  ) {
    if (
      percentual === null ||
      percentual <= 0 ||
      percentual > 100
    ) {
      throw criarErroValidacao(
        "Informe um percentual de repasse maior que 0 e menor ou igual a 100.",
        "PERCENTUAL_REPASSE_INVALIDO",
      );
    }

    valorFixo = null;
  }

  if (
    tipoEfetivo ===
    "VALOR_FIXO"
  ) {
    if (
      valorFixo === null ||
      valorFixo <= 0
    ) {
      throw criarErroValidacao(
        "Informe um valor fixo de repasse maior que zero.",
        "VALOR_FIXO_REPASSE_INVALIDO",
      );
    }

    percentual = null;
  }

  dados.tipoRepasseProfissional =
    tipoEfetivo;

  dados.baseCalculoRepasseProfissional =
    baseCalculo;

  dados.percentualRepasseProfissional =
    percentual;

  dados.valorFixoRepasseProfissional =
    valorFixo;

  return dados;
}

const crud =
  criarCrudGenerico(
    {
      titulo:
        "Procedimentos",

      clientePrisma:
        "procedimento",

      campos: [
        {
          nome:
            "nome",
          rotulo:
            "Nome do procedimento",
          tipo:
            "texto",
          obrigatorio:
            true,
          unico:
            true,
          opcoes:
            [],
        },

        {
          nome:
            "categoria",
          rotulo:
            "Categoria",
          tipo:
            "selecao",
          obrigatorio:
            true,
          unico:
            false,
          opcoes:
            CATEGORIAS_PROCEDIMENTO,
        },

        {
          nome:
            "descricao",
          rotulo:
            "Descrição",
          tipo:
            "texto_longo",
          obrigatorio:
            false,
          unico:
            false,
          opcoes:
            [],
        },

        {
          nome:
            "valorPadrao",
          rotulo:
            "Valor padrão",
          tipo:
            "moeda",
          obrigatorio:
            true,
          unico:
            false,
          opcoes:
            [],
        },

        {
          nome:
            "custoEstimado",
          rotulo:
            "Custo estimado",
          tipo:
            "moeda",
          obrigatorio:
            false,
          unico:
            false,
          opcoes:
            [],
        },

        {
          nome:
            "tipoRepasseProfissional",
          rotulo:
            "Tipo de repasse profissional",
          tipo:
            "selecao",
          obrigatorio:
            true,
          unico:
            false,
          opcoes: [
            "NENHUM",
            "PERCENTUAL",
            "VALOR_FIXO",
          ],
        },

        {
          nome:
            "percentualRepasseProfissional",
          rotulo:
            "Percentual do repasse",
          tipo:
            "decimal",
          obrigatorio:
            false,
          unico:
            false,
          opcoes:
            [],
        },

        {
          nome:
            "valorFixoRepasseProfissional",
          rotulo:
            "Valor fixo do repasse",
          tipo:
            "moeda",
          obrigatorio:
            false,
          unico:
            false,
          opcoes:
            [],
        },

        {
          nome:
            "baseCalculoRepasseProfissional",
          rotulo:
            "Base de cálculo do repasse",
          tipo:
            "selecao",
          obrigatorio:
            true,
          unico:
            false,
          opcoes: [
            "VALOR_COBRADO",
            "VALOR_TABELA",
          ],
        },

        {
          nome:
            "duracaoMinutos",
          rotulo:
            "Duração em minutos",
          tipo:
            "inteiro",
          obrigatorio:
            true,
          unico:
            false,
          opcoes:
            [],
        },

        {
          nome:
            "prazoRetornoDias",
          rotulo:
            "Retorno em dias",
          tipo:
            "inteiro",
          obrigatorio:
            false,
          unico:
            false,
          opcoes:
            [],
        },

        {
          nome:
            "controlaEstoque",
          rotulo:
            "Controla estoque",
          tipo:
            "booleano",
          obrigatorio:
            true,
          unico:
            false,
          opcoes:
            [],
        },

        {
          nome:
            "ativo",
          rotulo:
            "Procedimento ativo",
          tipo:
            "booleano",
          obrigatorio:
            true,
          unico:
            false,
          opcoes:
            [],
        },
      ],

      camposPesquisa: [
        "nome",
        "categoria",
        "descricao",
      ],

      camposFiltro: [
        "categoria",
        "controlaEstoque",
        "ativo",
      ],

      exclusaoLogica:
        true,

      campoOrdenacao:
        "nome",
    },
  );

export {
  ErroCrudGenerico,
};

export function listarProcedimentos(
  parametros,
) {
  return crud.listar(
    parametros,
  );
}

export function buscarProcedimentoPorId(
  id,
) {
  return crud.buscarPorId(
    id,
  );
}

export function criarProcedimento(
  entrada,
) {
  return crud.criar(
    normalizarDadosRepasse(
      entrada,
    ),
  );
}

export async function atualizarProcedimento(
  id,
  entrada,
) {
  const atual =
    await crud.buscarPorId(
      id,
    );

  if (!atual) {
    return null;
  }

  const dados =
    normalizarDadosRepasse(
      entrada,
      atual,
    );

  const atualizado = await crud.atualizar(
    id,
    dados,
  );

  // Repasse configurado/correto agora vale para as produções ainda
  // previstas deste procedimento (antes elas ficavam com o snapshot
  // antigo, ex.: "Sem repasse" mesmo após salvar 30%).
  await atualizarProducoesPrevistasDoProcedimento(prisma, atualizado);

  return atualizado;
}

export function excluirProcedimento(
  id,
) {
  return crud.excluir(
    id,
  );
}