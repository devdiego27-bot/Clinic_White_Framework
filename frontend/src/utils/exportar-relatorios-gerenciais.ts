import type {
  jsPDF,
} from "jspdf";

import type {
  RelatoriosGerenciais,
} from "../types/relatorios-gerenciais";

type FuncaoAutoTable =
  typeof import(
    "jspdf-autotable"
  )["autoTable"];

type DocumentoPdf =
  jsPDF & {
    lastAutoTable?: {
      finalY: number;
    };
  };

type ValorPlanilha =
  | string
  | number
  | boolean
  | null;

type LinhaPlanilha =
  Record<
    string,
    ValorPlanilha
  >;

type LinhaTabelaPdf =
  Array<
    string |
    number
  >;

const CORES = {
  dourado: [
    198,
    169,
    107,
  ] as [
    number,
    number,
    number,
  ],

  verde: [
    111,
    122,
    114,
  ] as [
    number,
    number,
    number,
  ],

  cinza: [
    185,
    188,
    179,
  ] as [
    number,
    number,
    number,
  ],

  claro: [
    248,
    246,
    241,
  ] as [
    number,
    number,
    number,
  ],

  branco: [
    255,
    255,
    255,
  ] as [
    number,
    number,
    number,
  ],
};

function formatarMoeda(
  valor: number,
) {
  return new Intl.NumberFormat(
    "pt-BR",
    {
      style:
        "currency",

      currency:
        "BRL",
    },
  ).format(
    Number(
      valor ||
      0,
    ),
  );
}

function formatarNumero(
  valor: number,
) {
  return new Intl.NumberFormat(
    "pt-BR",
    {
      maximumFractionDigits:
        3,
    },
  ).format(
    Number(
      valor ||
      0,
    ),
  );
}

function formatarPercentual(
  valor: number,
) {
  return `${new Intl.NumberFormat(
    "pt-BR",
    {
      minimumFractionDigits:
        1,

      maximumFractionDigits:
        1,
    },
  ).format(
    Number(
      valor ||
      0,
    ),
  )}%`;
}

function formatarData(
  valor:
    | string
    | null
    | undefined,
) {
  if (!valor) {
    return "N\u00e3o informada";
  }

  return new Intl.DateTimeFormat(
    "pt-BR",
    {
      timeZone:
        "UTC",
    },
  ).format(
    new Date(
      valor,
    ),
  );
}

function formatarDataHora(
  valor:
    | string
    | null
    | undefined,
) {
  if (!valor) {
    return "N\u00e3o informada";
  }

  return new Intl.DateTimeFormat(
    "pt-BR",
    {
      dateStyle:
        "short",

      timeStyle:
        "short",
    },
  ).format(
    new Date(
      valor,
    ),
  );
}

function formatarEnum(
  valor:
    | string
    | null
    | undefined,
) {
  if (!valor) {
    return "N\u00e3o informado";
  }

  return String(
    valor,
  )
    .toLowerCase()
    .split("_")
    .map(
      (
        parte,
      ) =>
        parte.charAt(0)
          .toUpperCase() +
        parte.slice(1),
    )
    .join(" ");
}

function criarNomeBase(
  relatorio:
    RelatoriosGerenciais,
) {
  return [
    "relatorios-gerenciais",
    relatorio
      .filtros
      .dataInicio,
    "a",
    relatorio
      .filtros
      .dataFim,
  ].join("-");
}

function corpoOuMensagem(
  linhas:
    LinhaTabelaPdf[],
  quantidadeColunas:
    number,
) {
  if (
    linhas.length >
    0
  ) {
    return linhas;
  }

  return [
    Array.from(
      {
        length:
          quantidadeColunas,
      },
      (
        _,
        indice,
      ) =>
        indice ===
        0
          ? "Nenhum registro encontrado."
          : "",
    ),
  ];
}

function obterPosicaoFinal(
  documento:
    DocumentoPdf,
) {
  return documento
    .lastAutoTable
    ?.finalY ||
    22;
}

function adicionarTabela(
  documento:
    DocumentoPdf,
  autoTable:
    FuncaoAutoTable,
  titulo:
    string,
  cabecalho:
    string[],
  linhas:
    LinhaTabelaPdf[],
) {
  let posicaoY =
    obterPosicaoFinal(
      documento,
    ) +
    10;

  const alturaPagina =
    documento
      .internal
      .pageSize
      .getHeight();

  if (
    posicaoY >
    alturaPagina -
      30
  ) {
    documento.addPage();

    posicaoY =
      20;
  }

  documento.setFont(
    "helvetica",
    "bold",
  );

  documento.setFontSize(
    12,
  );

  documento.setTextColor(
    ...CORES.verde,
  );

  documento.text(
    titulo,
    12,
    posicaoY,
  );

  autoTable(
    documento,
    {
      startY:
        posicaoY +
        4,

      head: [
        cabecalho,
      ],

      body:
        corpoOuMensagem(
          linhas,
          cabecalho.length,
        ),

      theme:
        "grid",

      margin: {
        left:
          12,

        right:
          12,

        bottom:
          15,
      },

      styles: {
        font:
          "helvetica",

        fontSize:
          7,

        cellPadding:
          2.2,

        textColor:
          CORES.verde,

        lineColor:
          [
            222,
            219,
            211,
          ],

        lineWidth:
          0.15,

        overflow:
          "linebreak",
      },

      headStyles: {
        fillColor:
          CORES.dourado,

        textColor:
          CORES.branco,

        fontStyle:
          "bold",
      },

      alternateRowStyles: {
        fillColor:
          CORES.claro,
      },
    },
  );
}

function iniciaisNomeClinica(nome: string): string {
  const palavras = nome
    .split(/\s+/)
    .filter(Boolean);

  return (
    palavras
      .slice(0, 2)
      .map((palavra) => palavra[0]?.toUpperCase() || "")
      .join("") || "CL"
  );
}

// Nome usado nos cabeçalhos de impressão do Excel: sem "&" e aspas
// (são códigos de formatação do cabeçalho) e com tamanho limitado.
function sanitizarNomeCabecalhoExcel(nome: string): string {
  return nome
    .replace(/[&"]/g, "")
    .trim()
    .slice(0, 40) || "Sistema da clínica";
}

function adicionarCabecalhoPdf(
  documento:
    DocumentoPdf,
  relatorio:
    RelatoriosGerenciais,
  nomeClinica:
    string = "Sistema da clínica",
) {
  const larguraPagina =
    documento
      .internal
      .pageSize
      .getWidth();

  documento.setFillColor(
    ...CORES.dourado,
  );

  documento.roundedRect(
    12,
    10,
    19,
    19,
    4,
    4,
    "F",
  );

  documento.setTextColor(
    ...CORES.branco,
  );

  documento.setFont(
    "helvetica",
    "bold",
  );

  documento.setFontSize(
    10,
  );

  documento.text(
    iniciaisNomeClinica(nomeClinica),
    21.5,
    21.5,
    {
      align:
        "center",
    },
  );

  documento.setTextColor(
    ...CORES.verde,
  );

  documento.setFontSize(
    19,
  );

  documento.text(
    nomeClinica,
    37,
    17,
  );

  documento.setFontSize(
    13,
  );

  documento.text(
    "Relat\u00f3rios Gerenciais",
    37,
    25,
  );

  documento.setFont(
    "helvetica",
    "normal",
  );

  documento.setFontSize(
    8,
  );

  documento.text(
    `Per\u00edodo: ${formatarData(
      relatorio
        .filtros
        .dataInicio,
    )} a ${formatarData(
      relatorio
        .filtros
        .dataFim,
    )}`,
    larguraPagina -
      12,
    17,
    {
      align:
        "right",
    },
  );

  documento.text(
    `Gerado em: ${formatarDataHora(
      relatorio.geradoEm,
    )}`,
    larguraPagina -
      12,
    23,
    {
      align:
        "right",
    },
  );

  documento.setDrawColor(
    ...CORES.dourado,
  );

  documento.setLineWidth(
    0.4,
  );

  documento.line(
    12,
    33,
    larguraPagina -
      12,
    33,
  );
}

function adicionarRodapesPdf(
  documento:
    DocumentoPdf,
  nomeClinica:
    string = "Sistema da clínica",
) {
  const quantidadePaginas =
    documento
      .getNumberOfPages();

  for (
    let pagina = 1;
    pagina <=
    quantidadePaginas;
    pagina++
  ) {
    documento.setPage(
      pagina,
    );

    const larguraPagina =
      documento
        .internal
        .pageSize
        .getWidth();

    const alturaPagina =
      documento
        .internal
        .pageSize
        .getHeight();

    documento.setFont(
      "helvetica",
      "normal",
    );

    documento.setFontSize(
      7,
    );

    documento.setTextColor(
      ...CORES.verde,
    );

    documento.text(
      `${nomeClinica} \u2022 Relat\u00f3rio gerencial confidencial`,
      12,
      alturaPagina -
        7,
    );

    documento.text(
      `P\u00e1gina ${pagina} de ${quantidadePaginas}`,
      larguraPagina -
        12,
      alturaPagina -
        7,
      {
        align:
          "right",
      },
    );
  }
}

export async function exportarRelatorioPdf(
  relatorio:
    RelatoriosGerenciais,
  nomeClinica:
    string = "Sistema da clínica",
) {
  const [
    moduloJsPdf,
    moduloAutoTable,
  ] =
    await Promise.all([
      import(
        "jspdf"
      ),

      import(
        "jspdf-autotable"
      ),
    ]);

  const documento =
    new moduloJsPdf.jsPDF({
      orientation:
        "landscape",

      unit:
        "mm",

      format:
        "a4",

      compress:
        true,
    }) as DocumentoPdf;

  const autoTable =
    moduloAutoTable.autoTable;

  adicionarCabecalhoPdf(
    documento,
    relatorio,
    nomeClinica,
  );

  autoTable(
    documento,
    {
      startY:
        40,

      head: [
        [
          "Indicador",
          "Valor",
          "Indicador",
          "Valor",
        ],
      ],

      body: [
        [
          "Receitas",
          formatarMoeda(
            relatorio
              .resumo
              .receitas,
          ),
          "Despesas",
          formatarMoeda(
            relatorio
              .resumo
              .despesas,
          ),
        ],

        [
          "Resultado",
          formatarMoeda(
            relatorio
              .resumo
              .resultado,
          ),
          "Contas a receber",
          formatarMoeda(
            relatorio
              .resumo
              .contasReceberAbertas,
          ),
        ],

        [
          "Contas a pagar",
          formatarMoeda(
            relatorio
              .resumo
              .contasPagarAbertas,
          ),
          "Novos pacientes",
          formatarNumero(
            relatorio
              .resumo
              .novosPacientes,
          ),
        ],

        [
          "Atendimentos",
          formatarNumero(
            relatorio
              .resumo
              .atendimentos,
          ),
          "Taxa de comparecimento",
          formatarPercentual(
            relatorio
              .resumo
              .taxaComparecimento,
          ),
        ],

        [
          "Convers\u00e3o de or\u00e7amentos",
          formatarPercentual(
            relatorio
              .resumo
              .taxaConversaoOrcamentos,
          ),
          "Valor aprovado",
          formatarMoeda(
            relatorio
              .resumo
              .valorAprovado,
          ),
        ],

        [
          "NPS m\u00e9dio",
          relatorio
            .resumo
            .npsMedio ===
          null
            ? "--"
            : formatarNumero(
                relatorio
                  .resumo
                  .npsMedio,
              ),
          "Valor atual do estoque",
          formatarMoeda(
            relatorio
              .resumo
              .valorAtualEstoque,
          ),
        ],
      ],

      theme:
        "grid",

      margin: {
        left:
          12,

        right:
          12,

        bottom:
          15,
      },

      styles: {
        fontSize:
          8,

        cellPadding:
          3,

        textColor:
          CORES.verde,

        lineColor:
          [
            222,
            219,
            211,
          ],
      },

      headStyles: {
        fillColor:
          CORES.dourado,

        textColor:
          CORES.branco,
      },

      alternateRowStyles: {
        fillColor:
          CORES.claro,
      },
    },
  );

  adicionarTabela(
    documento,
    autoTable,
    "Evolu\u00e7\u00e3o mensal",
    [
      "M\u00eas",
      "Receitas",
      "Despesas",
      "Resultado",
      "Novos pacientes",
      "Atendimentos",
    ],
    relatorio
      .evolucaoMensal
      .map(
        (
          item,
        ) => [
          item.chave,
          formatarMoeda(
            item.receitas,
          ),
          formatarMoeda(
            item.despesas,
          ),
          formatarMoeda(
            item.resultado,
          ),
          item.novosPacientes,
          item.atendimentos,
        ],
      ),
  );

  adicionarTabela(
    documento,
    autoTable,
    "Recebimentos",
    [
      "Data",
      "Paciente",
      "Descri\u00e7\u00e3o",
      "Forma",
      "Documento",
      "Valor",
    ],
    relatorio
      .financeiro
      .recebimentos
      .map(
        (
          item,
        ) => [
          formatarData(
            item.dataPagamento,
          ),
          item.paciente.nome,
          item.descricao,
          formatarEnum(
            item.formaPagamento,
          ),
          item.numeroDocumento ||
            "",
          formatarMoeda(
            item.valor,
          ),
        ],
      ),
  );

  adicionarTabela(
    documento,
    autoTable,
    "Pagamentos",
    [
      "Data",
      "Descri\u00e7\u00e3o",
      "Categoria",
      "Fornecedor",
      "Forma",
      "Valor",
    ],
    relatorio
      .financeiro
      .pagamentos
      .map(
        (
          item,
        ) => [
          formatarData(
            item.dataPagamento,
          ),
          item.descricao,
          item.categoria
            ?.nome ||
            "N\u00e3o informada",
          item.fornecedor
            ?.nomeFantasia ||
            item.fornecedor
              ?.razaoSocial ||
            "N\u00e3o informado",
          formatarEnum(
            item.formaPagamento,
          ),
          formatarMoeda(
            item.valor,
          ),
        ],
      ),
  );

  adicionarTabela(
    documento,
    autoTable,
    "Contas a receber em aberto",
    [
      "Vencimento",
      "Paciente",
      "Descri\u00e7\u00e3o",
      "Parcela",
      "Status",
      "Saldo",
    ],
    relatorio
      .financeiro
      .contasReceberAbertas
      .map(
        (
          item,
        ) => [
          formatarData(
            item.vencimento,
          ),
          item.paciente.nome,
          item.descricao,
          item.numero,
          formatarEnum(
            item.status,
          ),
          formatarMoeda(
            item.saldo,
          ),
        ],
      ),
  );

  adicionarTabela(
    documento,
    autoTable,
    "Contas a pagar em aberto",
    [
      "Vencimento",
      "Descri\u00e7\u00e3o",
      "Categoria",
      "Fornecedor",
      "Status",
      "Saldo",
    ],
    relatorio
      .financeiro
      .contasPagarAbertas
      .map(
        (
          item,
        ) => [
          formatarData(
            item.vencimento,
          ),
          item.descricao,
          item.categoria
            ?.nome ||
            "N\u00e3o informada",
          item.fornecedor
            ?.nomeFantasia ||
            item.fornecedor
              ?.razaoSocial ||
            "N\u00e3o informado",
          formatarEnum(
            item.status,
          ),
          formatarMoeda(
            item.saldo,
          ),
        ],
      ),
  );

  adicionarTabela(
    documento,
    autoTable,
    "Pacientes cadastrados",
    [
      "Cadastro",
      "Paciente",
      "Cidade",
      "Status",
      "Classifica\u00e7\u00e3o",
      "Origem",
      "Respons\u00e1vel",
      "NPS",
    ],
    relatorio
      .pacientes
      .itens
      .map(
        (
          item,
        ) => [
          formatarData(
            item.createdAt,
          ),
          item.nome,
          item.cidade ||
            "",
          formatarEnum(
            item.statusPaciente,
          ),
          formatarEnum(
            item.classificacaoPaciente,
          ),
          item.origemPaciente
            ?.nome ||
            "N\u00e3o informada",
          item
            .responsavelAtendimento
            ?.nome ||
            "N\u00e3o definido",
          item.nps ===
          null
            ? "--"
            : item.nps,
        ],
      ),
  );

  adicionarTabela(
    documento,
    autoTable,
    "Agenda",
    [
      "Data e hora",
      "Paciente",
      "Procedimento",
      "Profissional",
      "Tipo",
      "Status",
      "Sala",
    ],
    relatorio
      .agenda
      .itens
      .map(
        (
          item,
        ) => [
          formatarDataHora(
            item.inicio,
          ),
          item.paciente.nome,
          item.procedimento ||
            item.titulo,
          item.profissional
            ?.nome ||
            "N\u00e3o definido",
          formatarEnum(
            item.tipo,
          ),
          formatarEnum(
            item.status,
          ),
          item.sala ||
            "",
        ],
      ),
  );

  adicionarTabela(
    documento,
    autoTable,
    "Or\u00e7amentos",
    [
      "Data",
      "Paciente",
      "T\u00edtulo",
      "Status",
      "Forma de pagamento",
      "Parcelas",
      "Valor",
    ],
    relatorio
      .orcamentos
      .itens
      .map(
        (
          item,
        ) => [
          formatarData(
            item.data,
          ),
          item.paciente.nome,
          item.titulo ||
            "Or\u00e7amento",
          formatarEnum(
            item.status,
          ),
          item.formaPagamento ||
            "N\u00e3o informada",
          item.parcelas,
          formatarMoeda(
            item.valor,
          ),
        ],
      ),
  );

  adicionarTabela(
    documento,
    autoTable,
    "Procedimentos",
    [
      "Procedimento",
      "Categoria",
      "Atendimentos",
      "Qtd. or\u00e7ada",
      "Valor or\u00e7ado",
      "Custo estimado",
      "Margem estimada",
    ],
    relatorio
      .procedimentos
      .ranking
      .map(
        (
          item,
        ) => [
          item.nome,
          item.categoria ||
            "N\u00e3o informada",
          item.atendimentos,
          formatarNumero(
            item.quantidadeOrcada,
          ),
          formatarMoeda(
            item.valorOrcado,
          ),
          item.custoEstimado ===
          null
            ? "--"
            : formatarMoeda(
                item.custoEstimado,
              ),
          item.margemEstimada ===
          null
            ? "--"
            : formatarMoeda(
                item.margemEstimada,
              ),
        ],
      ),
  );

  adicionarTabela(
    documento,
    autoTable,
    "Posi\u00e7\u00e3o do estoque",
    [
      "Produto",
      "Categoria",
      "Marca",
      "Estoque",
      "M\u00ednimo",
      "Custo unit\u00e1rio",
      "Valor total",
      "Validade",
      "Situa\u00e7\u00e3o",
    ],
    relatorio
      .estoque
      .produtos
      .map(
        (
          item,
        ) => [
          item.nome,
          item.categoria,
          item.marca ||
            "",
          `${formatarNumero(
            item.estoqueAtual,
          )} ${item.unidadeMedida}`,
          formatarNumero(
            item.estoqueMinimo,
          ),
          formatarMoeda(
            item.custoUnitario,
          ),
          formatarMoeda(
            item.valorEstoque,
          ),
          formatarData(
            item.dataValidade,
          ),
          item.abaixoMinimo
            ? "Abaixo do m\u00ednimo"
            : "Regular",
        ],
      ),
  );

  // MARCELLAERP_PRODUCAO_REPASSES_PDF
  {
    const producaoRepasses =
      relatorio.producaoRepasses;

    const moedaProducaoRepasses =
      new Intl.NumberFormat("pt-BR", {
        style: "currency",
        currency: "BRL",
      });

    const dataProducaoRepasses =
      new Intl.DateTimeFormat("pt-BR");

    const formatarStatusProducao =
      (valor: string) =>
        valor
          .replaceAll("_", " ")
          .toLowerCase()
          .replace(
            /^./,
            (letra) =>
              letra.toUpperCase(),
          );

    documento.addPage();
    documento.setFontSize(16);
    documento.text(
      "Produ\u00e7\u00e3o e Repasses",
      14,
      20,
    );

    documento.setFontSize(9);
    documento.text(
      `Ambiente: ${
        producaoRepasses.areaSistema ===
        "ODONTOLOGIA"
          ? "Odontologia"
          : "Harmoniza\u00e7\u00e3o"
      }`,
      14,
      27,
    );

    autoTable(documento, {
      startY: 32,
      head: [[
        "Indicador",
        "Valor",
      ]],
      body: [
        [
          "Produ\u00e7\u00f5es",
          String(
            producaoRepasses
              .resumo
              .quantidade,
          ),
        ],
        [
          "Produ\u00e7\u00e3o cobrada",
          moedaProducaoRepasses.format(
            producaoRepasses
              .resumo
              .valorCobrado,
          ),
        ],
        [
          "Repasse bruto",
          moedaProducaoRepasses.format(
            producaoRepasses
              .resumo
              .valorRepasse,
          ),
        ],
        [
          "Custos profissionais",
          moedaProducaoRepasses.format(
            producaoRepasses
              .resumo
              .valorCustosProfissionais,
          ),
        ],
        [
          "Repasse l\u00edquido",
          moedaProducaoRepasses.format(
            producaoRepasses
              .resumo
              .valorRepasseLiquido,
          ),
        ],
        [
          "Valor pago",
          moedaProducaoRepasses.format(
            producaoRepasses
              .resumo
              .valorPago,
          ),
        ],
        [
          "Valor pendente",
          moedaProducaoRepasses.format(
            producaoRepasses
              .resumo
              .valorPendente,
          ),
        ],
        [
          "Compensado",
          moedaProducaoRepasses.format(
            producaoRepasses
              .resumo
              .valorCompensado,
          ),
        ],
        [
          "Saldo da cl\u00ednica ap\u00f3s repasse",
          moedaProducaoRepasses.format(
            producaoRepasses
              .resumo
              .saldoClinicaAposRepasseLiquido,
          ),
        ],
      ],
      theme: "grid",
      styles: {
        fontSize: 8,
        cellPadding: 2,
      },
      margin: {
        left: 14,
        right: 14,
      },
    });

    const statusRepasse = [
      "PREVISTO",
      "LIBERADO",
      "EM_FECHAMENTO",
      "PAGO",
      "COMPENSADO",
      "CANCELADO",
    ] as const;

    autoTable(documento, {
      startY:
        (documento
          .lastAutoTable
          ?.finalY ?? 32) +
        8,
      head: [[
        "Status",
        "Qtd.",
        "Repasse bruto",
        "Custos",
        "Repasse l\u00edquido",
      ]],
      body:
        statusRepasse.map(
          (status) => {
            const item =
              producaoRepasses
                .porStatus[
                  status
                ];

            return [
              formatarStatusProducao(
                status,
              ),
              String(
                item.quantidade,
              ),
              moedaProducaoRepasses.format(
                item.valorRepasse,
              ),
              moedaProducaoRepasses.format(
                item
                  .valorCustosProfissionais,
              ),
              moedaProducaoRepasses.format(
                item
                  .valorRepasseLiquido,
              ),
            ];
          },
        ),
      theme: "grid",
      styles: {
        fontSize: 7,
      },
      margin: {
        left: 14,
        right: 14,
      },
    });

    documento.addPage();
    documento.setFontSize(13);
    documento.text(
      "Produ\u00e7\u00e3o por profissional",
      14,
      20,
    );

    autoTable(documento, {
      startY: 26,
      head: [[
        "Profissional",
        "Qtd.",
        "Produ\u00e7\u00e3o",
        "Repasse",
        "Custos",
        "L\u00edquido",
      ]],
      body:
        producaoRepasses
          .porProfissional
          .map(
            (item) => [
              item
                .profissionalNome,
              String(
                item.quantidade,
              ),
              moedaProducaoRepasses.format(
                item.valorCobrado,
              ),
              moedaProducaoRepasses.format(
                item.valorRepasse,
              ),
              moedaProducaoRepasses.format(
                item
                  .valorCustosProfissionais,
              ),
              moedaProducaoRepasses.format(
                item
                  .valorRepasseLiquido,
              ),
            ],
          ),
      theme: "grid",
      styles: {
        fontSize: 7,
      },
    });

    documento.addPage();
    documento.setFontSize(13);
    documento.text(
      "Produ\u00e7\u00e3o por procedimento",
      14,
      20,
    );

    autoTable(documento, {
      startY: 26,
      head: [[
        "Procedimento",
        "Qtd.",
        "Produ\u00e7\u00e3o",
        "Repasse",
        "Custos",
        "L\u00edquido",
      ]],
      body:
        producaoRepasses
          .porProcedimento
          .map(
            (item) => [
              item
                .procedimentoNome,
              String(
                item.quantidade,
              ),
              moedaProducaoRepasses.format(
                item.valorCobrado,
              ),
              moedaProducaoRepasses.format(
                item.valorRepasse,
              ),
              moedaProducaoRepasses.format(
                item
                  .valorCustosProfissionais,
              ),
              moedaProducaoRepasses.format(
                item
                  .valorRepasseLiquido,
              ),
            ],
          ),
      theme: "grid",
      styles: {
        fontSize: 7,
      },
    });

    documento.addPage();
    documento.setFontSize(13);
    documento.text(
      "Fechamentos de repasse",
      14,
      20,
    );

    documento.setFontSize(8);
    documento.text(
      "Fechamento financeiro global por profissional e per\u00edodo.",
      14,
      26,
    );

    autoTable(documento, {
      startY: 31,
      head: [[
        "N.",
        "Profissional",
        "Per\u00edodo",
        "Status",
        "L\u00edquido",
        "A pagar",
        "Saldo transportado",
      ]],
      body:
        producaoRepasses
          .fechamentos
          .itens
          .map(
            (item) => [
              String(
                item.numero,
              ),
              item
                .profissionalNome,
              `${
                dataProducaoRepasses.format(
                  new Date(
                    item.periodoInicio,
                  ),
                )
              } - ${
                dataProducaoRepasses.format(
                  new Date(
                    item.periodoFim,
                  ),
                )
              }`,
              formatarStatusProducao(
                item.status,
              ),
              moedaProducaoRepasses.format(
                item.valorLiquidoPeriodo,
              ),
              moedaProducaoRepasses.format(
                item.valorPagar,
              ),
              moedaProducaoRepasses.format(
                item.saldoTransportado,
              ),
            ],
          ),
      theme: "grid",
      styles: {
        fontSize: 6.5,
      },
    });

    documento.addPage();
    documento.setFontSize(13);
    documento.text(
      "Produ\u00e7\u00f5es cl\u00ednicas",
      14,
      20,
    );

    autoTable(documento, {
      startY: 26,
      head: [[
        "Data",
        "Paciente",
        "Profissional",
        "Procedimento",
        "Status",
        "Produ\u00e7\u00e3o",
        "Repasse",
        "Custos",
        "L\u00edquido",
      ]],
      body:
        producaoRepasses
          .producoes
          .map(
            (item) => [
              dataProducaoRepasses.format(
                new Date(
                  item.produzidoEm,
                ),
              ),
              item.pacienteNome,
              item.profissionalNome,
              item.procedimentoNome,
              formatarStatusProducao(
                item.statusRepasse,
              ),
              moedaProducaoRepasses.format(
                item.valorCobrado,
              ),
              moedaProducaoRepasses.format(
                item.valorRepasse,
              ),
              moedaProducaoRepasses.format(
                item
                  .valorCustosProfissionais,
              ),
              moedaProducaoRepasses.format(
                item
                  .valorRepasseLiquido,
              ),
            ],
          ),
      theme: "grid",
      styles: {
        fontSize: 6,
      },
    });
  }
  adicionarRodapesPdf(
    documento,
    nomeClinica,
  );

  documento.save(
    `${criarNomeBase(
      relatorio,
    )}.pdf`,
  );
}

type PastaTrabalhoExcel =
  import(
    "exceljs"
  ).Workbook;

type PlanilhaExcel =
  import(
    "exceljs"
  ).Worksheet;

const COR_EXCEL_DOURADO =
  "FFC6A96B";

const COR_EXCEL_VERDE =
  "FF6F7A72";

const COR_EXCEL_CLARO =
  "FFF8F6F1";

const COR_EXCEL_BRANCO =
  "FFFFFFFF";

const COR_EXCEL_BORDA =
  "FFE0DDD5";

function normalizarValorExcel(
  valor:
    ValorPlanilha,
): ValorPlanilha {
  if (
    typeof valor !==
    "string"
  ) {
    return valor;
  }

  /*
   * Impede que textos vindos dos cadastros sejam
   * interpretados como formulas pelo Excel.
   */
  if (
    /^[=+@]/.test(
      valor,
    )
  ) {
    return `'${valor}`;
  }

  return valor;
}

function cabecalhoEhMoeda(
  cabecalho:
    string,
) {
  return (
    /receita|despesa|resultado|valor|saldo|custo|margem/i.test(
      cabecalho,
    ) &&
    !/quantidade|qtd/i.test(
      cabecalho,
    )
  );
}

function estilizarPlanilha(
  planilha:
    PlanilhaExcel,
  nome:
    string,
  cabecalhos:
    string[],
  nomeClinica:
    string = "Sistema da clínica",
) {
  planilha.views = [
    {
      state:
        "frozen",

      ySplit:
        1,
    },
  ];

  planilha.properties.defaultRowHeight =
    18;

  planilha.getRow(
    1,
  ).height =
    27;

  planilha.getRow(
    1,
  ).eachCell(
    (
      celula,
    ) => {
      celula.font = {
        name:
          "Aptos",

        size:
          11,

        bold:
          true,

        color: {
          argb:
            COR_EXCEL_BRANCO,
        },
      };

      celula.fill = {
        type:
          "pattern",

        pattern:
          "solid",

        fgColor: {
          argb:
            COR_EXCEL_DOURADO,
        },
      };

      celula.alignment = {
        vertical:
          "middle",

        horizontal:
          "center",

        wrapText:
          true,
      };

      celula.border = {
        top: {
          style:
            "thin",

          color: {
            argb:
              COR_EXCEL_DOURADO,
          },
        },

        left: {
          style:
            "thin",

          color: {
            argb:
              COR_EXCEL_DOURADO,
          },
        },

        bottom: {
          style:
            "thin",

          color: {
            argb:
              COR_EXCEL_DOURADO,
          },
        },

        right: {
          style:
            "thin",

          color: {
            argb:
              COR_EXCEL_DOURADO,
          },
        },
      };
    },
  );

  planilha.eachRow(
    (
      linha,
      numeroLinha,
    ) => {
      if (
        numeroLinha ===
        1
      ) {
        return;
      }

      linha.eachCell(
        {
          includeEmpty:
            true,
        },
        (
          celula,
        ) => {
          celula.font = {
            name:
              "Aptos",

            size:
              10,

            color: {
              argb:
                COR_EXCEL_VERDE,
            },
          };

          celula.alignment = {
            vertical:
              "middle",

            horizontal:
              "left",

            wrapText:
              true,
          };

          celula.border = {
            top: {
              style:
                "thin",

              color: {
                argb:
                  COR_EXCEL_BORDA,
              },
            },

            left: {
              style:
                "thin",

              color: {
                argb:
                  COR_EXCEL_BORDA,
              },
            },

            bottom: {
              style:
                "thin",

              color: {
                argb:
                  COR_EXCEL_BORDA,
              },
            },

            right: {
              style:
                "thin",

              color: {
                argb:
                  COR_EXCEL_BORDA,
              },
            },
          };

          if (
            numeroLinha %
              2 ===
            0
          ) {
            celula.fill = {
              type:
                "pattern",

              pattern:
                "solid",

              fgColor: {
                argb:
                  COR_EXCEL_CLARO,
              },
            };
          }
        },
      );
    },
  );

  cabecalhos.forEach(
    (
      cabecalho,
      indice,
    ) => {
      if (
        nome ===
          "Resumo" &&
        cabecalho ===
          "Valor"
      ) {
        return;
      }

      if (
        !cabecalhoEhMoeda(
          cabecalho,
        )
      ) {
        return;
      }

      const coluna =
        planilha.getColumn(
          indice +
            1,
        );

      coluna.eachCell(
        {
          includeEmpty:
            false,
        },
        (
          celula,
          numeroLinha,
        ) => {
          if (
            numeroLinha >
            1
          ) {
            celula.numFmt =
              '"R$" #,##0.00;[Red]-"R$" #,##0.00';
          }
        },
      );
    },
  );

  if (
    nome ===
    "Resumo"
  ) {
    for (
      let numeroLinha = 2;
      numeroLinha <=
      planilha.rowCount;
      numeroLinha++
    ) {
      const indicador =
        String(
          planilha
            .getCell(
              numeroLinha,
              1,
            )
            .value ||
            "",
        );

      const celulaValor =
        planilha.getCell(
          numeroLinha,
          2,
        );

      if (
        /taxa|convers/i.test(
          indicador,
        )
      ) {
        celulaValor.numFmt =
          '0.0"%"';
      }
      else if (
        /receita|despesa|resultado|contas|valor/i.test(
          indicador,
        )
      ) {
        celulaValor.numFmt =
          '"R$" #,##0.00;[Red]-"R$" #,##0.00';
      }
    }
  }

  if (
    cabecalhos.length >
    0
  ) {
    planilha.autoFilter = {
      from: {
        row:
          1,

        column:
          1,
      },

      to: {
        row:
          1,

        column:
          cabecalhos.length,
      },
    };
  }

  planilha.pageSetup = {
    orientation:
      cabecalhos.length >
      6
        ? "landscape"
        : "portrait",

    paperSize:
      9,

    fitToPage:
      true,

    fitToWidth:
      1,

    fitToHeight:
      0,

    margins: {
      left:
        0.3,

      right:
        0.3,

      top:
        0.5,

      bottom:
        0.5,

      header:
        0.2,

      footer:
        0.2,
    },
  };

  planilha.headerFooter = {
    oddHeader:
      `&L&"Aptos,Bold"&14${sanitizarNomeCabecalhoExcel(nomeClinica)}&CRelatÃ³rio Gerencial`,

    oddFooter:
      "&LDocumento confidencial&C&P de &N&R&D &T",
  };
}

function adicionarPlanilha(
  pastaTrabalho:
    PastaTrabalhoExcel,
  nome:
    string,
  linhas:
    LinhaPlanilha[],
  larguras:
    number[],
  nomeClinica:
    string = "Sistema da clínica",
) {
  const linhasNormalizadas =
    linhas.length >
    0
      ? linhas
      : [
          {
            Mensagem:
              "Nenhum registro encontrado.",
          },
        ];

  const cabecalhos =
    Object.keys(
      linhasNormalizadas[
        0
      ],
    );

  const planilha =
    pastaTrabalho.addWorksheet(
      nome.slice(
        0,
        31,
      ),
      {
        properties: {
          tabColor: {
            argb:
              COR_EXCEL_DOURADO,
          },
        },
      },
    );

  planilha.columns =
    cabecalhos.map(
      (
        cabecalho,
        indice,
      ) => ({
        header:
          cabecalho,

        key:
          cabecalho,

        width:
          larguras[
            indice
          ] ||
          18,
      }),
    );

  for (
    const linha of
    linhasNormalizadas
  ) {
    const linhaSegura:
      LinhaPlanilha =
      {};

    for (
      const cabecalho of
      cabecalhos
    ) {
      linhaSegura[
        cabecalho
      ] =
        normalizarValorExcel(
          linha[
            cabecalho
          ] ??
          null,
        );
    }

    planilha.addRow(
      linhaSegura,
    );
  }

  estilizarPlanilha(
    planilha,
    nome,
    cabecalhos,
    nomeClinica,
  );
}
export async function exportarRelatorioExcel(
  relatorio:
    RelatoriosGerenciais,
  nomeClinica:
    string = "Sistema da clínica",
) {
  const ExcelJS =
    await import(
      "exceljs"
    );

  const pastaTrabalho =
    new ExcelJS.Workbook();
  // MARCELLAERP_PRODUCAO_REPASSES_EXCEL
  const abaProducaoRepasses = pastaTrabalho.addWorksheet(
    "Produ\u00e7\u00e3o e Repasses",
  );

  const formatoMoedaProducao =
    '"R$" #,##0.00;[Red]-"R$" #,##0.00';

  const linhasCabecalhoProducao:
    number[] =
    [];

  abaProducaoRepasses
    .addRow([
      "Produ\u00e7\u00e3o e Repasses",
    ]);

  abaProducaoRepasses.mergeCells(
    "A1:I1",
  );

  abaProducaoRepasses.getRow(
    1,
  ).font = {
    bold: true,
    size: 16,
  };

  abaProducaoRepasses.addRow([
    "Ambiente",
    relatorio
      .producaoRepasses
      .areaSistema ===
    "ODONTOLOGIA"
      ? "Odontologia"
      : "Harmoniza\u00e7\u00e3o",
  ]);

  abaProducaoRepasses.addRow([]);

  linhasCabecalhoProducao.push(
    abaProducaoRepasses.addRow([
      "Resumo",
      "Valor",
    ]).number,
  );

  abaProducaoRepasses.addRow([
    "Produ\u00e7\u00f5es",
    relatorio
      .producaoRepasses
      .resumo
      .quantidade,
  ]);

  for (
    const [
      rotulo,
      valor,
    ] of [
      [
        "Produ\u00e7\u00e3o cobrada",
        relatorio.producaoRepasses.resumo.valorCobrado,
      ],
      [
        "Repasse bruto",
        relatorio.producaoRepasses.resumo.valorRepasse,
      ],
      [
        "Custos profissionais",
        relatorio.producaoRepasses.resumo.valorCustosProfissionais,
      ],
      [
        "Repasse l\u00edquido",
        relatorio.producaoRepasses.resumo.valorRepasseLiquido,
      ],
      [
        "Pago",
        relatorio.producaoRepasses.resumo.valorPago,
      ],
      [
        "Pendente",
        relatorio.producaoRepasses.resumo.valorPendente,
      ],
      [
        "Compensado",
        relatorio.producaoRepasses.resumo.valorCompensado,
      ],
      [
        "Saldo da cl\u00ednica ap\u00f3s repasse",
        relatorio.producaoRepasses.resumo.saldoClinicaAposRepasseLiquido,
      ],
    ] as const
  ) {
    const linha =
      abaProducaoRepasses.addRow([
        rotulo,
        valor,
      ]);

    linha.getCell(
      2,
    ).numFmt =
      formatoMoedaProducao;
  }

  abaProducaoRepasses.addRow([]);

  linhasCabecalhoProducao.push(
    abaProducaoRepasses.addRow([
      "Status",
      "Qtd.",
      "Produ\u00e7\u00e3o",
      "Repasse bruto",
      "Custos",
      "Repasse l\u00edquido",
    ]).number,
  );

  for (
    const status of [
      "PREVISTO",
      "LIBERADO",
      "EM_FECHAMENTO",
      "PAGO",
      "COMPENSADO",
      "CANCELADO",
    ] as const
  ) {
    const item =
      relatorio
        .producaoRepasses
        .porStatus[
          status
        ];

    const linha =
      abaProducaoRepasses.addRow([
        status
          .replaceAll("_", " "),
        item.quantidade,
        item.valorCobrado,
        item.valorRepasse,
        item.valorCustosProfissionais,
        item.valorRepasseLiquido,
      ]);

    for (
      const coluna of
      [3, 4, 5, 6]
    ) {
      linha.getCell(
        coluna,
      ).numFmt =
        formatoMoedaProducao;
    }
  }

  abaProducaoRepasses.addRow([]);

  linhasCabecalhoProducao.push(
    abaProducaoRepasses.addRow([
      "Profissional",
      "Qtd.",
      "Produ\u00e7\u00e3o",
      "Repasse",
      "Custos",
      "L\u00edquido",
    ]).number,
  );

  for (
    const item of
    relatorio
      .producaoRepasses
      .porProfissional
  ) {
    const linha =
      abaProducaoRepasses.addRow([
        item.profissionalNome,
        item.quantidade,
        item.valorCobrado,
        item.valorRepasse,
        item.valorCustosProfissionais,
        item.valorRepasseLiquido,
      ]);

    for (
      const coluna of
      [3, 4, 5, 6]
    ) {
      linha.getCell(
        coluna,
      ).numFmt =
        formatoMoedaProducao;
    }
  }

  abaProducaoRepasses.addRow([]);

  linhasCabecalhoProducao.push(
    abaProducaoRepasses.addRow([
      "Procedimento",
      "Qtd.",
      "Produ\u00e7\u00e3o",
      "Repasse",
      "Custos",
      "L\u00edquido",
    ]).number,
  );

  for (
    const item of
    relatorio
      .producaoRepasses
      .porProcedimento
  ) {
    const linha =
      abaProducaoRepasses.addRow([
        item.procedimentoNome,
        item.quantidade,
        item.valorCobrado,
        item.valorRepasse,
        item.valorCustosProfissionais,
        item.valorRepasseLiquido,
      ]);

    for (
      const coluna of
      [3, 4, 5, 6]
    ) {
      linha.getCell(
        coluna,
      ).numFmt =
        formatoMoedaProducao;
    }
  }

  abaProducaoRepasses.addRow([]);

  linhasCabecalhoProducao.push(
    abaProducaoRepasses.addRow([
      "N.",
      "Profissional",
      "Per\u00edodo inicial",
      "Per\u00edodo final",
      "Status",
      "L\u00edquido",
      "Saldo anterior",
      "A pagar",
      "Saldo transportado",
    ]).number,
  );

  for (
    const item of
    relatorio
      .producaoRepasses
      .fechamentos
      .itens
  ) {
    const linha =
      abaProducaoRepasses.addRow([
        item.numero,
        item.profissionalNome,
        new Date(
          item.periodoInicio,
        ),
        new Date(
          item.periodoFim,
        ),
        item.status
          .replaceAll("_", " "),
        item.valorLiquidoPeriodo,
        item.saldoAnterior,
        item.valorPagar,
        item.saldoTransportado,
      ]);

    linha.getCell(3).numFmt =
      "dd/mm/yyyy";

    linha.getCell(4).numFmt =
      "dd/mm/yyyy";

    for (
      const coluna of
      [6, 7, 8, 9]
    ) {
      linha.getCell(
        coluna,
      ).numFmt =
        formatoMoedaProducao;
    }
  }

  abaProducaoRepasses.addRow([]);

  linhasCabecalhoProducao.push(
    abaProducaoRepasses.addRow([
      "Data",
      "Paciente",
      "Profissional",
      "Procedimento",
      "Status",
      "Produ\u00e7\u00e3o",
      "Repasse",
      "Custos",
      "L\u00edquido",
    ]).number,
  );

  for (
    const item of
    relatorio
      .producaoRepasses
      .producoes
  ) {
    const linha =
      abaProducaoRepasses.addRow([
        new Date(
          item.produzidoEm,
        ),
        item.pacienteNome,
        item.profissionalNome,
        item.procedimentoNome,
        item.statusRepasse
          .replaceAll("_", " "),
        item.valorCobrado,
        item.valorRepasse,
        item.valorCustosProfissionais,
        item.valorRepasseLiquido,
      ]);

    linha.getCell(1).numFmt =
      "dd/mm/yyyy";

    for (
      const coluna of
      [6, 7, 8, 9]
    ) {
      linha.getCell(
        coluna,
      ).numFmt =
        formatoMoedaProducao;
    }
  }

  for (
    const numeroLinha of
    linhasCabecalhoProducao
  ) {
    abaProducaoRepasses
      .getRow(
        numeroLinha,
      ).font = {
        bold: true,
      };
  }

  abaProducaoRepasses.columns = [
    { width: 28 },
    { width: 24 },
    { width: 18 },
    { width: 18 },
    { width: 20 },
    { width: 18 },
    { width: 18 },
    { width: 18 },
    { width: 20 },
  ];

  abaProducaoRepasses.views = [
    {
      state: "frozen",
      ySplit: 2,
    },
  ];

  pastaTrabalho.creator =
    nomeClinica;

  pastaTrabalho.lastModifiedBy =
    nomeClinica;

  pastaTrabalho.created =
    new Date();

  pastaTrabalho.modified =
    new Date();

  pastaTrabalho.company =
    nomeClinica;

  pastaTrabalho.subject =
    "RelatÃ³rios Gerenciais";

  pastaTrabalho.title =
    `RelatÃ³rios Gerenciais - ${nomeClinica}`;

  pastaTrabalho.description =
    "RelatÃ³rio gerencial gerado pelo sistema.";

  pastaTrabalho.calcProperties.fullCalcOnLoad =
    true;

  adicionarPlanilha(

    pastaTrabalho,
    "Resumo",
    [
      {
        Indicador:
          "Per\u00edodo inicial",

        Valor:
          formatarData(
            relatorio
              .filtros
              .dataInicio,
          ),
      },

      {
        Indicador:
          "Per\u00edodo final",

        Valor:
          formatarData(
            relatorio
              .filtros
              .dataFim,
          ),
      },

      {
        Indicador:
          "Receitas",

        Valor:
          relatorio
            .resumo
            .receitas,
      },

      {
        Indicador:
          "Despesas",

        Valor:
          relatorio
            .resumo
            .despesas,
      },

      {
        Indicador:
          "Resultado",

        Valor:
          relatorio
            .resumo
            .resultado,
      },

      {
        Indicador:
          "Contas a receber",

        Valor:
          relatorio
            .resumo
            .contasReceberAbertas,
      },

      {
        Indicador:
          "Contas a pagar",

        Valor:
          relatorio
            .resumo
            .contasPagarAbertas,
      },

      {
        Indicador:
          "Novos pacientes",

        Valor:
          relatorio
            .resumo
            .novosPacientes,
      },

      {
        Indicador:
          "Atendimentos",

        Valor:
          relatorio
            .resumo
            .atendimentos,
      },

      {
        Indicador:
          "Taxa de comparecimento",

        Valor:
          relatorio
            .resumo
            .taxaComparecimento,
      },

      {
        Indicador:
          "Convers\u00e3o de or\u00e7amentos",

        Valor:
          relatorio
            .resumo
            .taxaConversaoOrcamentos,
      },

      {
        Indicador:
          "Valor aprovado",

        Valor:
          relatorio
            .resumo
            .valorAprovado,
      },

      {
        Indicador:
          "NPS m\u00e9dio",

        Valor:
          relatorio
            .resumo
            .npsMedio,
      },

      {
        Indicador:
          "Valor atual do estoque",

        Valor:
          relatorio
            .resumo
            .valorAtualEstoque,
      },
    ],
    [
      34,
      22,
    ],
    nomeClinica
  );

  adicionarPlanilha(

    pastaTrabalho,
    "Evolucao mensal",
    relatorio
      .evolucaoMensal
      .map(
        (
          item,
        ) => ({
          Mes:
            item.chave,

          Receitas:
            item.receitas,

          Despesas:
            item.despesas,

          Resultado:
            item.resultado,

          "Novos pacientes":
            item.novosPacientes,

          Atendimentos:
            item.atendimentos,
        }),
      ),
    [
      14,
      18,
      18,
      18,
      18,
      16,
    ],
    nomeClinica
  );

  adicionarPlanilha(

    pastaTrabalho,
    "Recebimentos",
    relatorio
      .financeiro
      .recebimentos
      .map(
        (
          item,
        ) => ({
          Data:
            formatarData(
              item.dataPagamento,
            ),

          Paciente:
            item.paciente.nome,

          Descricao:
            item.descricao,

          Forma:
            formatarEnum(
              item.formaPagamento,
            ),

          Documento:
            item.numeroDocumento,

          Valor:
            item.valor,
        }),
      ),
    [
      14,
      30,
      38,
      22,
      20,
      18,
    ],
    nomeClinica
  );

  adicionarPlanilha(

    pastaTrabalho,
    "Pagamentos",
    relatorio
      .financeiro
      .pagamentos
      .map(
        (
          item,
        ) => ({
          Data:
            formatarData(
              item.dataPagamento,
            ),

          Descricao:
            item.descricao,

          Categoria:
            item.categoria
              ?.nome ||
            "N\u00e3o informada",

          Fornecedor:
            item.fornecedor
              ?.nomeFantasia ||
            item.fornecedor
              ?.razaoSocial ||
            "N\u00e3o informado",

          Forma:
            formatarEnum(
              item.formaPagamento,
            ),

          Documento:
            item.numeroDocumento,

          Valor:
            item.valor,
        }),
      ),
    [
      14,
      38,
      28,
      30,
      22,
      20,
      18,
    ],
    nomeClinica
  );

  adicionarPlanilha(

    pastaTrabalho,
    "Contas a receber",
    relatorio
      .financeiro
      .contasReceberAbertas
      .map(
        (
          item,
        ) => ({
          Vencimento:
            formatarData(
              item.vencimento,
            ),

          Paciente:
            item.paciente.nome,

          Descricao:
            item.descricao,

          Parcela:
            item.numero,

          Status:
            formatarEnum(
              item.status,
            ),

          Valor:
            item.valor,

          "Valor pago":
            item.valorPago,

          Saldo:
            item.saldo,
        }),
      ),
    [
      14,
      30,
      38,
      12,
      18,
      18,
      18,
      18,
    ],
    nomeClinica
  );

  adicionarPlanilha(

    pastaTrabalho,
    "Contas a pagar",
    relatorio
      .financeiro
      .contasPagarAbertas
      .map(
        (
          item,
        ) => ({
          Vencimento:
            formatarData(
              item.vencimento,
            ),

          Descricao:
            item.descricao,

          Categoria:
            item.categoria
              ?.nome ||
            "N\u00e3o informada",

          Fornecedor:
            item.fornecedor
              ?.nomeFantasia ||
            item.fornecedor
              ?.razaoSocial ||
            "N\u00e3o informado",

          Parcela:
            item.numero,

          Status:
            formatarEnum(
              item.status,
            ),

          Valor:
            item.valor,

          "Valor pago":
            item.valorPago,

          Saldo:
            item.saldo,
        }),
      ),
    [
      14,
      38,
      28,
      30,
      12,
      18,
      18,
      18,
      18,
    ],
    nomeClinica
  );

  adicionarPlanilha(

    pastaTrabalho,
    "Pacientes",
    relatorio
      .pacientes
      .itens
      .map(
        (
          item,
        ) => ({
          Cadastro:
            formatarData(
              item.createdAt,
            ),

          Paciente:
            item.nome,

          CPF:
            item.cpf,

          Telefone:
            item.telefone,

          WhatsApp:
            item.whatsapp,

          Email:
            item.email,

          Cidade:
            item.cidade,

          Status:
            formatarEnum(
              item.statusPaciente,
            ),

          Classificacao:
            formatarEnum(
              item.classificacaoPaciente,
            ),

          Origem:
            item.origemPaciente
              ?.nome ||
            "N\u00e3o informada",

          Responsavel:
            item
              .responsavelAtendimento
              ?.nome ||
            "N\u00e3o definido",

          NPS:
            item.nps,
        }),
      ),
    [
      14,
      30,
      18,
      18,
      18,
      30,
      22,
      18,
      18,
      24,
      26,
      10,
    ],
    nomeClinica
  );

  adicionarPlanilha(

    pastaTrabalho,
    "Agenda",
    relatorio
      .agenda
      .itens
      .map(
        (
          item,
        ) => ({
          Inicio:
            formatarDataHora(
              item.inicio,
            ),

          Fim:
            formatarDataHora(
              item.fim,
            ),

          Paciente:
            item.paciente.nome,

          Procedimento:
            item.procedimento ||
            item.titulo,

          Profissional:
            item.profissional
              ?.nome ||
            "N\u00e3o definido",

          Tipo:
            formatarEnum(
              item.tipo,
            ),

          Status:
            formatarEnum(
              item.status,
            ),

          Origem:
            formatarEnum(
              item.origem,
            ),

          Sala:
            item.sala,

          "Motivo de cancelamento":
            item.motivoCancelamento,
        }),
      ),
    [
      20,
      20,
      30,
      34,
      26,
      18,
      18,
      20,
      16,
      38,
    ],
    nomeClinica
  );

  adicionarPlanilha(

    pastaTrabalho,
    "Orcamentos",
    relatorio
      .orcamentos
      .itens
      .map(
        (
          item,
        ) => ({
          Data:
            formatarData(
              item.data,
            ),

          Validade:
            formatarData(
              item.validade,
            ),

          Paciente:
            item.paciente.nome,

          Titulo:
            item.titulo ||
            "Or\u00e7amento",

          Status:
            formatarEnum(
              item.status,
            ),

          "Forma de pagamento":
            item.formaPagamento,

          Parcelas:
            item.parcelas,

          Valor:
            item.valor,
        }),
      ),
    [
      14,
      14,
      30,
      34,
      18,
      24,
      12,
      18,
    ],
    nomeClinica
  );

  adicionarPlanilha(

    pastaTrabalho,
    "Procedimentos",
    relatorio
      .procedimentos
      .ranking
      .map(
        (
          item,
        ) => ({
          Procedimento:
            item.nome,

          Categoria:
            item.categoria,

          Atendimentos:
            item.atendimentos,

          "Quantidade orcada":
            item.quantidadeOrcada,

          "Valor orcado":
            item.valorOrcado,

          "Valor padrao":
            item.valorPadrao,

          "Custo estimado":
            item.custoEstimado,

          "Margem estimada":
            item.margemEstimada,
        }),
      ),
    [
      36,
      26,
      16,
      20,
      18,
      18,
      18,
      18,
    ],
    nomeClinica
  );

  adicionarPlanilha(

    pastaTrabalho,
    "Estoque",
    relatorio
      .estoque
      .produtos
      .map(
        (
          item,
        ) => ({
          Produto:
            item.nome,

          Codigo:
            item.codigoInterno,

          Categoria:
            item.categoria,

          Marca:
            item.marca,

          Fornecedor:
            item.fornecedor,

          Unidade:
            item.unidadeMedida,

          Lote:
            item.lote,

          Validade:
            formatarData(
              item.dataValidade,
            ),

          "Estoque atual":
            item.estoqueAtual,

          "Estoque minimo":
            item.estoqueMinimo,

          "Custo unitario":
            item.custoUnitario,

          "Valor do estoque":
            item.valorEstoque,

          Situacao:
            item.abaixoMinimo
              ? "Abaixo do m\u00ednimo"
              : "Regular",
        }),
      ),
    [
      34,
      18,
      26,
      24,
      28,
      14,
      16,
      14,
      18,
      18,
      18,
      20,
      20,
    ],
    nomeClinica
  );

  const arquivo =
    await pastaTrabalho
      .xlsx
      .writeBuffer();

  const bytes =
    new Uint8Array(
      arquivo,
    );

  const blob =
    new Blob(
      [
        bytes,
      ],
      {
        type:
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      },
    );

  const enderecoArquivo =
    URL.createObjectURL(
      blob,
    );

  const link =
    document.createElement(
      "a",
    );

  link.href =
    enderecoArquivo;

  link.download =
    `${criarNomeBase(
      relatorio,
    )}.xlsx`;

  link.style.display =
    "none";

  document.body.appendChild(
    link,
  );

  link.click();

  link.remove();

  window.setTimeout(
    () => {
      URL.revokeObjectURL(
        enderecoArquivo,
      );
    },
    1000,
  );
}