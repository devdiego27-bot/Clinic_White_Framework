$ErrorActionPreference = "Stop"

$Projeto = Split-Path -Parent $PSScriptRoot
$Frontend = Join-Path $Projeto "frontend"

$ArquivoPagina = Join-Path `
    $Frontend `
    "src\pages\Relatorios\index.tsx"

$ArquivoCss = Join-Path `
    $Frontend `
    "src\pages\Relatorios\relatorios.css"

$ArquivoExportacao = Join-Path `
    $Frontend `
    "src\utils\exportar-relatorios-gerenciais.ts"

$ArquivoPackage = Join-Path `
    $Frontend `
    "package.json"

$ArquivoPackageLock = Join-Path `
    $Frontend `
    "package-lock.json"

$DataBackup = Get-Date -Format "yyyy-MM-dd_HH-mm-ss"

$PastaBackup = Join-Path `
    $Projeto `
    "backups\exportacao-relatorios\$DataBackup"

$Utf8SemBom = New-Object System.Text.UTF8Encoding($false)

function Mostrar-Etapa {
    param(
        [string]$Mensagem
    )

    Write-Host ""
    Write-Host "============================================================" -ForegroundColor DarkGray
    Write-Host $Mensagem -ForegroundColor Cyan
    Write-Host "============================================================" -ForegroundColor DarkGray
    Write-Host ""
}

function Confirmar-Arquivo {
    param(
        [string]$Caminho
    )

    if (-not (Test-Path -LiteralPath $Caminho)) {
        throw "Arquivo nao encontrado: $Caminho"
    }
}

function Salvar-Arquivo {
    param(
        [string]$Caminho,
        [string]$Conteudo
    )

    $Pasta = Split-Path -Parent $Caminho

    if (-not (Test-Path -LiteralPath $Pasta)) {
        New-Item `
            -ItemType Directory `
            -Path $Pasta `
            -Force |
            Out-Null
    }

    [System.IO.File]::WriteAllText(
        $Caminho,
        $Conteudo,
        $Utf8SemBom
    )
}

function Executar-Comando {
    param(
        [string]$Titulo,
        [string]$Executavel,
        [string[]]$Argumentos
    )

    Mostrar-Etapa -Mensagem $Titulo

    & $Executavel @Argumentos

    if ($LASTEXITCODE -ne 0) {
        throw "O comando '$Executavel $($Argumentos -join ' ')' terminou com codigo $LASTEXITCODE."
    }
}

Mostrar-Etapa -Mensagem "1. VERIFICANDO A ESTRUTURA"

Confirmar-Arquivo -Caminho $ArquivoPagina
Confirmar-Arquivo -Caminho $ArquivoCss
Confirmar-Arquivo -Caminho $ArquivoPackage

Write-Host "Pagina de Relatorios encontrada." -ForegroundColor Green
Write-Host "Arquivo de estilos encontrado." -ForegroundColor Green
Write-Host "package.json encontrado." -ForegroundColor Green

Mostrar-Etapa -Mensagem "2. CRIANDO BACKUP"

New-Item `
    -ItemType Directory `
    -Path $PastaBackup `
    -Force |
    Out-Null

Copy-Item `
    -LiteralPath $ArquivoPagina `
    -Destination (Join-Path $PastaBackup "Relatorios-index.tsx") `
    -Force

Copy-Item `
    -LiteralPath $ArquivoCss `
    -Destination (Join-Path $PastaBackup "relatorios.css") `
    -Force

Copy-Item `
    -LiteralPath $ArquivoPackage `
    -Destination (Join-Path $PastaBackup "package.json") `
    -Force

if (Test-Path -LiteralPath $ArquivoPackageLock) {
    Copy-Item `
        -LiteralPath $ArquivoPackageLock `
        -Destination (Join-Path $PastaBackup "package-lock.json") `
        -Force
}

if (Test-Path -LiteralPath $ArquivoExportacao) {
    Copy-Item `
        -LiteralPath $ArquivoExportacao `
        -Destination (Join-Path $PastaBackup "exportar-relatorios-gerenciais.ts") `
        -Force
}

Write-Host "Backup criado em:" -ForegroundColor Green
Write-Host $PastaBackup -ForegroundColor White

Push-Location $Frontend

try {
    Executar-Comando `
        -Titulo "3. INSTALANDO AS BIBLIOTECAS DE EXPORTACAO" `
        -Executavel "npm.cmd" `
        -Argumentos @(
            "install",
            "xlsx",
            "jspdf-autotable"
        )
}
finally {
    Pop-Location
}

Mostrar-Etapa -Mensagem "4. CRIANDO O MOTOR DE EXPORTACAO"

$ConteudoExportacao = @'
import type {
  jsPDF,
} from "jspdf";

import type {
  WorkBook,
  WorkSheet,
} from "xlsx";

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

function adicionarCabecalhoPdf(
  documento:
    DocumentoPdf,
  relatorio:
    RelatoriosGerenciais,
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
    "MC",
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
    "Marcella ERP",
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
      "Marcella ERP \u2022 Relat\u00f3rio gerencial confidencial",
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

  adicionarRodapesPdf(
    documento,
  );

  documento.save(
    `${criarNomeBase(
      relatorio,
    )}.pdf`,
  );
}

function adicionarPlanilha(
  XLSX:
    typeof import(
      "xlsx"
    ),
  pastaTrabalho:
    WorkBook,
  nome:
    string,
  linhas:
    LinhaPlanilha[],
  larguras:
    number[],
) {
  let planilha:
    WorkSheet;

  if (
    linhas.length >
    0
  ) {
    planilha =
      XLSX.utils
        .json_to_sheet(
          linhas,
        );
  } else {
    planilha =
      XLSX.utils
        .aoa_to_sheet([
          [
            "Nenhum registro encontrado.",
          ],
        ]);
  }

  planilha["!cols"] =
    larguras.map(
      (
        largura,
      ) => ({
        wch:
          largura,
      }),
    );

  if (
    planilha["!ref"]
  ) {
    planilha[
      "!autofilter"
    ] = {
      ref:
        planilha[
          "!ref"
        ],
    };
  }

  XLSX.utils
    .book_append_sheet(
      pastaTrabalho,
      planilha,
      nome.slice(
        0,
        31,
      ),
    );
}

export async function exportarRelatorioExcel(
  relatorio:
    RelatoriosGerenciais,
) {
  const XLSX =
    await import(
      "xlsx"
    );

  const pastaTrabalho =
    XLSX.utils
      .book_new();

  adicionarPlanilha(
    XLSX,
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
  );

  adicionarPlanilha(
    XLSX,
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
  );

  adicionarPlanilha(
    XLSX,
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
  );

  adicionarPlanilha(
    XLSX,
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
  );

  adicionarPlanilha(
    XLSX,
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
  );

  adicionarPlanilha(
    XLSX,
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
  );

  adicionarPlanilha(
    XLSX,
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
  );

  adicionarPlanilha(
    XLSX,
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
  );

  adicionarPlanilha(
    XLSX,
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
  );

  adicionarPlanilha(
    XLSX,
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
  );

  adicionarPlanilha(
    XLSX,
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
  );

  XLSX.writeFile(
    pastaTrabalho,
    `${criarNomeBase(
      relatorio,
    )}.xlsx`,
    {
      compression:
        true,
    },
  );
}
'@

Salvar-Arquivo `
    -Caminho $ArquivoExportacao `
    -Conteudo $ConteudoExportacao

Write-Host "Motor de exportacao criado:" -ForegroundColor Green
Write-Host $ArquivoExportacao -ForegroundColor White

Mostrar-Etapa -Mensagem "5. ADICIONANDO OS BOTOES DE EXPORTACAO"

$ConteudoPagina = [System.IO.File]::ReadAllText(
    $ArquivoPagina
)

if (
    -not $ConteudoPagina.Contains(
        "FiDownload,"
    )
) {
    $MarcadorIcone =
        "  FiDollarSign,"

    if (
        -not $ConteudoPagina.Contains(
            $MarcadorIcone
        )
    ) {
        throw "Nao foi localizado o import FiDollarSign."
    }

    $ConteudoPagina = $ConteudoPagina.Replace(
        $MarcadorIcone,
        $MarcadorIcone +
            "`r`n" +
            "  FiDownload,"
    )
}

if (
    -not $ConteudoPagina.Contains(
        "setExportando"
    )
) {
    $MarcadorEstado = @'
  const [
    erro,
    setErro,
  ] =
    useState("");
'@

    if (
        -not $ConteudoPagina.Contains(
            $MarcadorEstado
        )
    ) {
        throw "Nao foi localizado o estado de erro."
    }

    $NovoEstado = @'

  const [
    exportando,
    setExportando,
  ] =
    useState<
      "pdf" |
      "excel" |
      null
    >(null);
'@

    $ConteudoPagina = $ConteudoPagina.Replace(
        $MarcadorEstado,
        $MarcadorEstado +
            $NovoEstado
    )
}

if (
    -not $ConteudoPagina.Contains(
        "async function exportarPdf"
    )
) {
    $MarcadorOpcoes = @'
  const opcoesEvolucao =
'@

    if (
        -not $ConteudoPagina.Contains(
            $MarcadorOpcoes
        )
    ) {
        throw "Nao foi localizado o inicio das opcoes dos graficos."
    }

    $FuncoesExportacao = @'
  async function exportarPdf() {
    if (
      !relatorio ||
      exportando
    ) {
      return;
    }

    try {
      setExportando(
        "pdf",
      );

      setErro("");

      const modulo =
        await import(
          "../../utils/exportar-relatorios-gerenciais"
        );

      await modulo
        .exportarRelatorioPdf(
          relatorio,
        );
    } catch (error) {
      console.error(
        error,
      );

      setErro(
        "N\u00e3o foi poss\u00edvel gerar o arquivo PDF.",
      );
    } finally {
      setExportando(
        null,
      );
    }
  }

  async function exportarExcel() {
    if (
      !relatorio ||
      exportando
    ) {
      return;
    }

    try {
      setExportando(
        "excel",
      );

      setErro("");

      const modulo =
        await import(
          "../../utils/exportar-relatorios-gerenciais"
        );

      await modulo
        .exportarRelatorioExcel(
          relatorio,
        );
    } catch (error) {
      console.error(
        error,
      );

      setErro(
        "N\u00e3o foi poss\u00edvel gerar o arquivo Excel.",
      );
    } finally {
      setExportando(
        null,
      );
    }
  }

'@

    $ConteudoPagina = $ConteudoPagina.Replace(
        $MarcadorOpcoes,
        $FuncoesExportacao +
            $MarcadorOpcoes
    )
}

if (
    -not $ConteudoPagina.Contains(
        "management-reports-export-actions"
    )
) {
    $BlocoAtual = @'
        <div className="management-reports-generated">
          <FiCheckCircle />

          <div>
            <strong>
              Dados atualizados
            </strong>

            <span>
              {formatarDataHora(
                relatorio.geradoEm,
              )}
            </span>
          </div>
        </div>
'@

    if (
        -not $ConteudoPagina.Contains(
            $BlocoAtual
        )
    ) {
        throw "Nao foi localizado o bloco de dados atualizados."
    }

    $NovoBloco = @'
        <div className="management-reports-header-actions">
          <div className="management-reports-generated">
            <FiCheckCircle />

            <div>
              <strong>
                Dados atualizados
              </strong>

              <span>
                {formatarDataHora(
                  relatorio.geradoEm,
                )}
              </span>
            </div>
          </div>

          <div className="management-reports-export-actions">
            <button
              type="button"
              className="management-report-export-button pdf"
              onClick={() =>
                void exportarPdf()
              }
              disabled={
                exportando !==
                null
              }
            >
              <FiFileText />

              {exportando ===
              "pdf"
                ? "Gerando PDF..."
                : "Exportar PDF"}
            </button>

            <button
              type="button"
              className="management-report-export-button excel"
              onClick={() =>
                void exportarExcel()
              }
              disabled={
                exportando !==
                null
              }
            >
              <FiDownload />

              {exportando ===
              "excel"
                ? "Gerando Excel..."
                : "Exportar Excel"}
            </button>
          </div>
        </div>
'@

    $ConteudoPagina = $ConteudoPagina.Replace(
        $BlocoAtual,
        $NovoBloco
    )
}

Salvar-Arquivo `
    -Caminho $ArquivoPagina `
    -Conteudo $ConteudoPagina

Write-Host "Botoes adicionados ao cabecalho." -ForegroundColor Green

Mostrar-Etapa -Mensagem "6. ATUALIZANDO O DESIGN"

$ConteudoCss = [System.IO.File]::ReadAllText(
    $ArquivoCss
)

if (
    -not $ConteudoCss.Contains(
        ".management-reports-export-actions"
    )
) {
    $MarcadorMedia =
        "@media (max-width: 1350px) {"

    if (
        -not $ConteudoCss.Contains(
            $MarcadorMedia
        )
    ) {
        throw "Nao foi localizado o primeiro bloco responsivo."
    }

    $NovosEstilos = @'
.management-reports-header-actions {
  display: flex;
  align-items: stretch;
  justify-content: flex-end;
  gap: 10px;
  flex-wrap: wrap;
}

.management-reports-export-actions {
  display: flex;
  align-items: stretch;
  gap: 8px;
}

.management-report-export-button {
  display: inline-flex;
  min-height: 46px;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 0 15px;
  border-radius: 13px;
  font-size: 9px;
  font-weight: 850;
  letter-spacing: 0.02em;
  cursor: pointer;
  transition:
    transform 0.18s ease,
    box-shadow 0.18s ease,
    opacity 0.18s ease;
  white-space: nowrap;
}

.management-report-export-button svg {
  font-size: 16px;
}

.management-report-export-button.pdf {
  border: 1px solid rgba(198, 169, 107, 0.45);
  background:
    linear-gradient(
      135deg,
      #c6a96b,
      #b39454
    );
  color: #ffffff;
  box-shadow: 0 9px 20px rgba(198, 169, 107, 0.18);
}

.management-report-export-button.excel {
  border: 1px solid rgba(111, 122, 114, 0.34);
  background: #ffffff;
  color: #66716a;
  box-shadow: 0 9px 20px rgba(111, 122, 114, 0.08);
}

.management-report-export-button:hover:not(:disabled) {
  transform: translateY(-1px);
}

.management-report-export-button:disabled {
  cursor: wait;
  opacity: 0.62;
}

'@

    $ConteudoCss = $ConteudoCss.Replace(
        $MarcadorMedia,
        $NovosEstilos +
            $MarcadorMedia
    )

    $ConteudoCss += @'

@media (max-width: 900px) {
  .management-reports-header-actions {
    width: 100%;
    justify-content: flex-start;
  }

  .management-reports-export-actions {
    flex: 1;
  }

  .management-report-export-button {
    flex: 1;
  }
}

@media (max-width: 600px) {
  .management-reports-header-actions,
  .management-reports-export-actions {
    flex-direction: column;
  }

  .management-report-export-button {
    width: 100%;
  }
}
'@
}

Salvar-Arquivo `
    -Caminho $ArquivoCss `
    -Conteudo $ConteudoCss

Write-Host "Design dos botoes criado." -ForegroundColor Green

Push-Location $Frontend

try {
    Executar-Comando `
        -Titulo "7. VERIFICANDO AS DEPENDENCIAS" `
        -Executavel "npm.cmd" `
        -Argumentos @(
            "list",
            "xlsx",
            "jspdf-autotable",
            "--depth=0"
        )

    Executar-Comando `
        -Titulo "8. EXECUTANDO O BUILD DO FRONTEND" `
        -Executavel "npm.cmd" `
        -Argumentos @(
            "run",
            "build"
        )
}
finally {
    Pop-Location
}

Mostrar-Etapa -Mensagem "EXPORTACAO IMPLEMENTADA COM SUCESSO"

Write-Host "Recursos adicionados:" -ForegroundColor Green
Write-Host "  - Botao Exportar PDF"
Write-Host "  - Botao Exportar Excel"
Write-Host "  - PDF com tabelas paginadas"
Write-Host "  - PDF com cabecalho e rodape"
Write-Host "  - Excel com multiplas planilhas"
Write-Host "  - Resumo gerencial"
Write-Host "  - Evolucao mensal"
Write-Host "  - Recebimentos e pagamentos"
Write-Host "  - Contas em aberto"
Write-Host "  - Pacientes"
Write-Host "  - Agenda"
Write-Host "  - Orcamentos"
Write-Host "  - Procedimentos"
Write-Host "  - Estoque"
Write-Host ""
Write-Host "Backup:" -ForegroundColor Cyan
Write-Host $PastaBackup
Write-Host ""
Write-Host "Endereco para teste:" -ForegroundColor Cyan
Write-Host "http://localhost:5173/relatorios"
Write-Host ""
Write-Host "Atualize a pagina com Ctrl + F5." -ForegroundColor Yellow