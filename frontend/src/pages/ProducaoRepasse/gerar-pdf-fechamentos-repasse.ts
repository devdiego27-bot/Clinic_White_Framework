import {
  jsPDF,
} from "jspdf";

import autoTable from "jspdf-autotable";

/*
 * PDF_FECHAMENTOS_REPASSE_4J_G
 * ACABAMENTO_FINAL_PDF_REPASSES_4J_H
 *
 * Demonstrativo financeiro destinado ao profissional.
 *
 * O documento recebe todos os fechamentos encontrados para
 * um profissional em um período e gera um PDF consolidado.
 *
 * Fechamentos CANCELADOS permanecem na tabela de histórico,
 * porém não compõem os totais financeiros consolidados.
 */

export type StatusFechamentoRepassePdf =
  | "AGUARDANDO_PAGAMENTO"
  | "LIQUIDADO"
  | "CANCELADO";

export interface ContaPagarFechamentoRepassePdf {
  id?:
    string;

  status:
    string;

  valorTotal:
    number;

  valorPagoAtivo:
    number;
}

export interface FechamentoRepassePdf {
  id:
    string;

  numero:
    number;

  profissionalId?:
    string;

  profissionalNome:
    string;

  periodoInicio:
    string;

  periodoFim:
    string;

  quantidadeProducoes:
    number;

  valorRepasseBruto:
    number;

  valorCustosProfissionais:
    number;

  valorLiquidoPeriodo:
    number;

  saldoAnterior:
    number;

  saldoFechamento:
    number;

  valorPagar:
    number;

  saldoTransportado:
    number;

  status:
    StatusFechamentoRepassePdf;

  fechadoEm:
    string;

  contaPagar:
    ContaPagarFechamentoRepassePdf |
    null;
}

interface GerarPdfFechamentosRepasseParametros {
  profissionalNome:
    string;

  dataInicio:
    string;

  dataFim:
    string;

  fechamentos:
    FechamentoRepassePdf[];

  nomeClinica?:
    string;
}

interface ResumoPdf {
  quantidadeFechamentos:
    number;

  quantidadeProducoes:
    number;

  valorRepasseBruto:
    number;

  valorCustosProfissionais:
    number;

  valorLiquido:
    number;

  saldoInicial:
    number;

  valorPagar:
    number;

  valorPagoAtivo:
    number;

  saldoTransportadoFinal:
    number;

  quantidadeCancelados:
    number;
}

const COR_DOURADO:
  [
    number,
    number,
    number,
  ] = [
    166,
    125,
    59,
  ];

const COR_DOURADO_CLARO:
  [
    number,
    number,
    number,
  ] = [
    248,
    243,
    234,
  ];

const COR_TEXTO:
  [
    number,
    number,
    number,
  ] = [
    48,
    43,
    37,
  ];

const COR_TEXTO_SECUNDARIO:
  [
    number,
    number,
    number,
  ] = [
    117,
    108,
    97,
  ];

const COR_LINHA:
  [
    number,
    number,
    number,
  ] = [
    226,
    216,
    202,
  ];

function numero(
  valor:
    unknown,
) {
  const convertido =
    Number(
      valor ??
      0,
    );

  return Number.isFinite(
    convertido,
  )
    ? convertido
    : 0;
}

function moeda(
  valor:
    number,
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
    numero(
      valor,
    ),
  );
}

function formatarData(
  valor:
    string |
    null |
    undefined,
) {
  if (!valor) {
    return "-";
  }

  const somenteData =
    valor.slice(
      0,
      10,
    );

  const partes =
    somenteData.split(
      "-",
    );

  if (
    partes.length !==
    3
  ) {
    return "-";
  }

  return (
    partes[2] +
    "/" +
    partes[1] +
    "/" +
    partes[0]
  );
}

function formatarDataHora(
  valor:
    string |
    null |
    undefined,
) {
  if (!valor) {
    return "-";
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
    return "-";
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
    data,
  );
}

function statusFechamento(
  status:
    StatusFechamentoRepassePdf,
) {
  if (
    status ===
    "LIQUIDADO"
  ) {
    return "Liquidado";
  }

  if (
    status ===
    "AGUARDANDO_PAGAMENTO"
  ) {
    return "Aguardando pagamento";
  }

  return "Cancelado";
}

function statusConta(
  status:
    string,
) {
  const nomes:
    Record<
      string,
      string
    > = {
      PENDENTE:
        "Pendente",

      PARCIAL:
        "Parcial",

      PAGA:
        "Paga",

      ATRASADA:
        "Atrasada",

      CANCELADA:
        "Cancelada",
    };

  return (
    nomes[
      status
    ] ||
    status
  );
}

function nomeArquivoSeguro(
  valor:
    string,
) {
  return valor
    .normalize(
      "NFD",
    )
    .replace(
      /[\u0300-\u036f]/g,
      "",
    )
    .replace(
      /[^a-zA-Z0-9]+/g,
      "-",
    )
    .replace(
      /^-+|-+$/g,
      "",
    );
}

function ordenarFechamentos(
  fechamentos:
    FechamentoRepassePdf[],
) {
  return [
    ...fechamentos,
  ].sort(
    (
      a,
      b,
    ) => {
      if (
        a.numero !==
        b.numero
      ) {
        return (
          a.numero -
          b.numero
        );
      }

      return (
        new Date(
          a.fechadoEm,
        ).getTime() -
        new Date(
          b.fechadoEm,
        ).getTime()
      );
    },
  );
}

function calcularResumo(
  fechamentos:
    FechamentoRepassePdf[],
):
  ResumoPdf {
  const ordenados =
    ordenarFechamentos(
      fechamentos,
    );

  const validos =
    ordenados.filter(
      (
        fechamento,
      ) =>
        fechamento.status !==
        "CANCELADO",
    );

  const primeiro =
    validos[0] ??
    null;

  const ultimo =
    validos[
      validos.length -
      1
    ] ??
    null;

  return {
    quantidadeFechamentos:
      fechamentos.length,

    quantidadeProducoes:
      validos.reduce(
        (
          total,
          fechamento,
        ) =>
          total +
          numero(
            fechamento
              .quantidadeProducoes,
          ),
        0,
      ),

    valorRepasseBruto:
      validos.reduce(
        (
          total,
          fechamento,
        ) =>
          total +
          numero(
            fechamento
              .valorRepasseBruto,
          ),
        0,
      ),

    valorCustosProfissionais:
      validos.reduce(
        (
          total,
          fechamento,
        ) =>
          total +
          numero(
            fechamento
              .valorCustosProfissionais,
          ),
        0,
      ),

    valorLiquido:
      validos.reduce(
        (
          total,
          fechamento,
        ) =>
          total +
          numero(
            fechamento
              .valorLiquidoPeriodo,
          ),
        0,
      ),

    saldoInicial:
      primeiro
        ? numero(
            primeiro.saldoAnterior,
          )
        : 0,

    valorPagar:
      validos.reduce(
        (
          total,
          fechamento,
        ) =>
          total +
          numero(
            fechamento.valorPagar,
          ),
        0,
      ),

    valorPagoAtivo:
      validos.reduce(
        (
          total,
          fechamento,
        ) =>
          total +
          numero(
            fechamento
              .contaPagar
              ?.valorPagoAtivo,
          ),
        0,
      ),

    saldoTransportadoFinal:
      ultimo
        ? numero(
            ultimo
              .saldoTransportado,
          )
        : 0,

    quantidadeCancelados:
      ordenados.filter(
        (
          fechamento,
        ) =>
          fechamento.status ===
          "CANCELADO",
      ).length,
  };
}

function desenharCabecalho(
  pdf:
    jsPDF,

  profissionalNome:
    string,

  dataInicio:
    string,

  dataFim:
    string,

  nomeClinica:
    string = "Sistema da clínica",
) {
  const largura =
    pdf.internal.pageSize.getWidth();

  pdf.setFillColor(
    249,
    247,
    243,
  );

  pdf.rect(
    0,
    0,
    largura,
    43,
    "F",
  );

  pdf.setFillColor(
    ...COR_DOURADO,
  );

  pdf.rect(
    0,
    0,
    4,
    43,
    "F",
  );

  pdf.setTextColor(
    ...COR_DOURADO,
  );

  pdf.setFont(
    "helvetica",
    "bold",
  );

  pdf.setFontSize(
    9,
  );

  pdf.text(
    nomeClinica.toUpperCase(),
    13,
    12,
  );

  pdf.setTextColor(
    ...COR_TEXTO,
  );

  pdf.setFontSize(
    18,
  );

  pdf.text(
    "Demonstrativo de Fechamentos de Repasse",
    13,
    22,
  );

  pdf.setFont(
    "helvetica",
    "normal",
  );

  pdf.setFontSize(
    9,
  );

  pdf.setTextColor(
    ...COR_TEXTO_SECUNDARIO,
  );

  pdf.text(
    "Profissional: " +
      profissionalNome,
    13,
    30,
  );

  pdf.text(
    "Período do demonstrativo: " +
      formatarData(
        dataInicio,
      ) +
      " a " +
      formatarData(
        dataFim,
      ),
    13,
    36,
  );

  pdf.setFontSize(
    7.5,
  );

  pdf.text(
    "Emitido em: " +
      new Intl.DateTimeFormat(
        "pt-BR",
        {
          dateStyle:
            "short",

          timeStyle:
            "short",
        },
      ).format(
        new Date(),
      ),
    largura -
      13,
    12,
    {
      align:
        "right",
    },
  );
}

function desenharCard(
  pdf:
    jsPDF,

  x:
    number,

  y:
    number,

  largura:
    number,

  titulo:
    string,

  valor:
    string,

  destaque =
    false,
) {
  pdf.setFillColor(
    ...(
      destaque
        ? COR_DOURADO_CLARO
        : [
            255,
            255,
            255,
          ] as
            [
              number,
              number,
              number,
            ]
    ),
  );

  pdf.setDrawColor(
    ...(
      destaque
        ? COR_DOURADO
        : COR_LINHA
    ),
  );

  pdf.roundedRect(
    x,
    y,
    largura,
    16,
    2,
    2,
    "FD",
  );

  pdf.setFont(
    "helvetica",
    "bold",
  );

  pdf.setFontSize(
    5.8,
  );

  pdf.setTextColor(
    ...COR_TEXTO_SECUNDARIO,
  );

  pdf.text(
    titulo.toUpperCase(),
    x +
      4,
    y +
      5,
  );

  pdf.setFontSize(
    10,
  );

  pdf.setTextColor(
    ...COR_TEXTO,
  );

  pdf.text(
    valor,
    x +
      4,
    y +
      11.5,
  );
}

function desenharResumo(
  pdf:
    jsPDF,

  resumo:
    ResumoPdf,
) {
  const margem =
    13;

  const larguraPagina =
    pdf.internal.pageSize.getWidth();

  const espaco =
    4;

  const larguraUtil =
    larguraPagina -
    margem *
      2;

  const larguraCard =
    (
      larguraUtil -
      espaco *
        3
    ) /
    4;

  const y1 =
    49;

  const y2 =
    69;

  desenharCard(
    pdf,
    margem,
    y1,
    larguraCard,
    "Fechamentos",
    String(
      resumo
        .quantidadeFechamentos,
    ),
  );

  desenharCard(
    pdf,
    margem +
      (
        larguraCard +
        espaco
      ),
    y1,
    larguraCard,
    "Produções",
    String(
      resumo
        .quantidadeProducoes,
    ),
  );

  desenharCard(
    pdf,
    margem +
      (
        larguraCard +
        espaco
      ) *
        2,
    y1,
    larguraCard,
    "Repasse bruto",
    moeda(
      resumo
        .valorRepasseBruto,
    ),
  );

  desenharCard(
    pdf,
    margem +
      (
        larguraCard +
        espaco
      ) *
        3,
    y1,
    larguraCard,
    "Custos profissionais",
    moeda(
      resumo
        .valorCustosProfissionais,
    ),
  );

  desenharCard(
    pdf,
    margem,
    y2,
    larguraCard,
    "Líquido dos fechamentos",
    moeda(
      resumo
        .valorLiquido,
    ),
  );

  desenharCard(
    pdf,
    margem +
      (
        larguraCard +
        espaco
      ),
    y2,
    larguraCard,
    "Saldo inicial",
    moeda(
      resumo
        .saldoInicial,
    ),
  );

  desenharCard(
    pdf,
    margem +
      (
        larguraCard +
        espaco
      ) *
        2,
    y2,
    larguraCard,
    "Total gerado a pagar",
    moeda(
      resumo
        .valorPagar,
    ),
  );

  desenharCard(
    pdf,
    margem +
      (
        larguraCard +
        espaco
      ) *
        3,
    y2,
    larguraCard,
    "Valor pago",
    moeda(
      resumo
        .valorPagoAtivo,
    ),
    true,
  );

  pdf.setFillColor(
    251,
    248,
    242,
  );

  pdf.setDrawColor(
    ...COR_DOURADO,
  );

  pdf.roundedRect(
    margem,
    89,
    larguraUtil,
    11,
    2,
    2,
    "FD",
  );

  pdf.setFont(
    "helvetica",
    "bold",
  );

  pdf.setFontSize(
    7,
  );

  pdf.setTextColor(
    ...COR_TEXTO_SECUNDARIO,
  );

  pdf.text(
    "SALDO TRANSPORTADO AO FINAL DO PERÍODO",
    margem +
      4,
    95.5,
  );

  pdf.setFontSize(
    10,
  );

  pdf.setTextColor(
    ...COR_TEXTO,
  );

  pdf.text(
    moeda(
      resumo
        .saldoTransportadoFinal,
    ),
    larguraPagina -
      margem -
      4,
    95.5,
    {
      align:
        "right",
    },
  );
}

function textoConta(
  fechamento:
    FechamentoRepassePdf,
) {
  if (
    !fechamento.contaPagar
  ) {
    return "Sem conta";
  }

  return (
    statusConta(
      fechamento
        .contaPagar
        .status,
    ) +
    "\n" +
    moeda(
      fechamento
        .contaPagar
        .valorTotal,
    ) +
    " | Pago: " +
    moeda(
      fechamento
        .contaPagar
        .valorPagoAtivo,
    )
  );
}

export function gerarPdfFechamentosRepasse({
  profissionalNome,
  dataInicio,
  dataFim,
  fechamentos,
  nomeClinica = "Sistema da clínica",
}:
  GerarPdfFechamentosRepasseParametros) {
  if (
    !profissionalNome.trim()
  ) {
    throw new Error(
      "Profissional não informado para o PDF.",
    );
  }

  if (
    !dataInicio ||
    !dataFim
  ) {
    throw new Error(
      "Período não informado para o PDF.",
    );
  }

  if (
    fechamentos.length ===
    0
  ) {
    throw new Error(
      "Nenhum fechamento encontrado para o período selecionado.",
    );
  }

  const ordenados =
    ordenarFechamentos(
      fechamentos,
    );

  const resumo =
    calcularResumo(
      ordenados,
    );

  const pdf =
    new jsPDF({
      orientation:
        "landscape",

      unit:
        "mm",

      format:
        "a4",
    });

  desenharCabecalho(
    pdf,
    profissionalNome,
    dataInicio,
    dataFim,
    nomeClinica,
  );

  desenharResumo(
    pdf,
    resumo,
  );

  pdf.setFont(
    "helvetica",
    "normal",
  );

  pdf.setFontSize(
    6.5,
  );

  pdf.setTextColor(
    ...COR_TEXTO_SECUNDARIO,
  );

  const observacao =
    resumo
      .quantidadeCancelados >
    0
      ? (
          "Observação: " +
          resumo
            .quantidadeCancelados +
          " fechamento(s) cancelado(s) aparecem no histórico abaixo, mas não compõem os totais financeiros."
        )
      : "O demonstrativo considera todos os fechamentos do profissional dentro do período selecionado.";

  pdf.text(
    observacao,
    13,
    106,
  );

  autoTable(
    pdf,
    {
      startY:
        111,

      margin: {
        left:
          10,

        right:
          10,

        bottom:
          15,
      },

      theme:
        "grid",

      head: [
        [
          "#",
          "Fechado em",
          "Período",
          "Qtd.",
          "Bruto",
          "Custos",
          "Líquido",
          "Saldo anterior",
          "Valor a pagar",
          "Saldo transportado",
          "Status",
          "Conta a pagar",
        ],
      ],

      body:
        ordenados.map(
          (
            fechamento,
          ) => [
            "#" +
              fechamento
                .numero,

            formatarDataHora(
              fechamento
                .fechadoEm,
            ),

            formatarData(
              fechamento
                .periodoInicio,
            ) +
              " a " +
              formatarData(
                fechamento
                  .periodoFim,
              ),

            String(
              fechamento
                .quantidadeProducoes,
            ),

            moeda(
              fechamento
                .valorRepasseBruto,
            ),

            moeda(
              fechamento
                .valorCustosProfissionais,
            ),

            moeda(
              fechamento
                .valorLiquidoPeriodo,
            ),

            moeda(
              fechamento
                .saldoAnterior,
            ),

            moeda(
              fechamento
                .valorPagar,
            ),

            moeda(
              fechamento
                .saldoTransportado,
            ),

            statusFechamento(
              fechamento.status,
            ),

            textoConta(
              fechamento,
            ),
          ],
        ),

      styles: {
        font:
          "helvetica",

        fontSize:
          6.2,

        textColor:
          COR_TEXTO,

        lineColor:
          COR_LINHA,

        lineWidth:
          0.15,

        cellPadding:
          2.1,

        valign:
          "middle",

        overflow:
          "linebreak",
      },

      headStyles: {
        fillColor:
          [
            69,
            61,
            51,
          ],

        textColor:
          [
            255,
            255,
            255,
          ],

        fontStyle:
          "bold",

        fontSize:
          5.8,

        halign:
          "left",
      },

      alternateRowStyles: {
        fillColor:
          [
            250,
            248,
            244,
          ],
      },

      columnStyles: {
        0: {
          cellWidth:
            10,

          halign:
            "center",
        },

        1: {
          cellWidth:
            24,
        },

        2: {
          cellWidth:
            31,
        },

        3: {
          cellWidth:
            11,

          halign:
            "center",
        },

        4: {
          cellWidth:
            20,

          halign:
            "right",
        },

        5: {
          cellWidth:
            20,

          halign:
            "right",
        },

        6: {
          cellWidth:
            20,

          halign:
            "right",
        },

        7: {
          cellWidth:
            21,

          halign:
            "right",
        },

        8: {
          cellWidth:
            20,

          halign:
            "right",
        },

        9: {
          cellWidth:
            22,

          halign:
            "right",
        },

        10: {
          cellWidth:
            25,
        },

        11: {
          cellWidth:
            33,
        },
      },
    },
  );

  const totalPaginas =
    pdf.getNumberOfPages();

  for (
    let pagina =
      1;
    pagina <=
    totalPaginas;
    pagina +=
      1
  ) {
    pdf.setPage(
      pagina,
    );

    const largura =
      pdf.internal.pageSize.getWidth();

    const altura =
      pdf.internal.pageSize.getHeight();

    pdf.setDrawColor(
      ...COR_LINHA,
    );

    pdf.line(
      10,
      altura -
        10,
      largura -
        10,
      altura -
        10,
    );

    pdf.setFont(
      "helvetica",
      "normal",
    );

    pdf.setFontSize(
      6.2,
    );

    pdf.setTextColor(
      ...COR_TEXTO_SECUNDARIO,
    );

    pdf.text(
      `${nomeClinica} - Demonstrativo de Fechamentos de Repasse`,
      10,
      altura -
        5.5,
    );

    pdf.text(
      "Página " +
        pagina +
        " de " +
        totalPaginas,
      largura -
        10,
      altura -
        5.5,
      {
        align:
          "right",
      },
    );
  }

  const nomeArquivo =
    "Fechamentos-Repasse-" +
    nomeArquivoSeguro(
      profissionalNome,
    ) +
    "-" +
    dataInicio
      .split(
        "-",
      )
      .reverse()
      .join(
        "-",
      ) +
    "-a-" +
    dataFim
      .split(
        "-",
      )
      .reverse()
      .join(
        "-",
      ) +
    ".pdf";

  pdf.save(
    nomeArquivo,
  );

  return {
    nomeArquivo,

    quantidadeFechamentos:
      resumo
        .quantidadeFechamentos,

    quantidadeProducoes:
      resumo
        .quantidadeProducoes,

    valorPagar:
      resumo
        .valorPagar,

    valorPagoAtivo:
      resumo
        .valorPagoAtivo,

    saldoTransportadoFinal:
      resumo
        .saldoTransportadoFinal,
  };
}