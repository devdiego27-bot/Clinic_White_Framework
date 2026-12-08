$ErrorActionPreference = "Stop"

$Projeto = Split-Path -Parent $PSScriptRoot
$Backend = Join-Path $Projeto "backend"
$Frontend = Join-Path $Projeto "frontend"

$ArquivoSchema = Join-Path `
    $Backend `
    "prisma\schema.prisma"

$ArquivoAppBackend = Join-Path `
    $Backend `
    "src\app.js"

$ArquivoAppFrontend = Join-Path `
    $Frontend `
    "src\App.tsx"

$ArquivoSidebar = Join-Path `
    $Frontend `
    "src\components\Sidebar.tsx"

$ArquivoPermissoes = Join-Path `
    $Frontend `
    "src\utils\permissoes.ts"

$PastaRelatorios = Join-Path `
    $Projeto `
    "diagnosticos"

$DataArquivo = Get-Date -Format "yyyyMMdd-HHmmss"

$ArquivoRelatorio = Join-Path `
    $PastaRelatorios `
    "base-relatorios-gerenciais-$DataArquivo.txt"

$ArquivoTemporario = Join-Path `
    $Backend `
    ".diagnosticar-relatorios-gerenciais.mjs"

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

Mostrar-Etapa -Mensagem "1. VERIFICANDO A ESTRUTURA DO PROJETO"

Confirmar-Arquivo -Caminho $ArquivoSchema
Confirmar-Arquivo -Caminho $ArquivoAppBackend
Confirmar-Arquivo -Caminho $ArquivoAppFrontend
Confirmar-Arquivo -Caminho $ArquivoSidebar
Confirmar-Arquivo -Caminho $ArquivoPermissoes

New-Item `
    -ItemType Directory `
    -Path $PastaRelatorios `
    -Force |
    Out-Null

Write-Host "Projeto localizado corretamente:" -ForegroundColor Green
Write-Host $Projeto -ForegroundColor White

Mostrar-Etapa -Mensagem "2. VERIFICANDO O GIT"

Set-Location -LiteralPath $Projeto

$Branch = (
    & git branch --show-current
).Trim()

$UltimoCommit = (
    & git log -1 --oneline
).Trim()

$StatusGit = @(
    & git status --short
)

Write-Host "Branch: $Branch" -ForegroundColor Green
Write-Host "Ultimo commit: $UltimoCommit" -ForegroundColor Green

if ($StatusGit.Count -eq 0) {
    Write-Host "Repositorio sem alteracoes pendentes." -ForegroundColor Green
}
else {
    Write-Host "Alteracoes atuais:" -ForegroundColor Yellow
    $StatusGit |
        ForEach-Object {
            Write-Host $_ -ForegroundColor White
        }
}

Mostrar-Etapa -Mensagem "3. CRIANDO O DIAGNOSTICO TECNICO"

$ConteudoDiagnostico = @'
import fs from "node:fs";
import path from "node:path";

const [
  projeto,
  arquivoSaida,
] = process.argv.slice(2);

if (
  !projeto ||
  !arquivoSaida
) {
  throw new Error(
    "Projeto e arquivo de saida sao obrigatorios.",
  );
}

const backend =
  path.join(
    projeto,
    "backend",
  );

const frontend =
  path.join(
    projeto,
    "frontend",
  );

const caminhos = {
  schema:
    path.join(
      backend,
      "prisma",
      "schema.prisma",
    ),

  packageBackend:
    path.join(
      backend,
      "package.json",
    ),

  packageFrontend:
    path.join(
      frontend,
      "package.json",
    ),

  appBackend:
    path.join(
      backend,
      "src",
      "app.js",
    ),

  appFrontend:
    path.join(
      frontend,
      "src",
      "App.tsx",
    ),

  sidebar:
    path.join(
      frontend,
      "src",
      "components",
      "Sidebar.tsx",
    ),

  permissoes:
    path.join(
      frontend,
      "src",
      "utils",
      "permissoes.ts",
    ),
};

function lerArquivo(
  caminho,
) {
  if (
    !fs.existsSync(
      caminho,
    )
  ) {
    return "";
  }

  return fs.readFileSync(
    caminho,
    "utf8",
  );
}

function listarArquivos(
  pasta,
  filtro = null,
) {
  if (
    !fs.existsSync(
      pasta,
    )
  ) {
    return [];
  }

  return fs
    .readdirSync(
      pasta,
      {
        withFileTypes:
          true,
      },
    )
    .filter(
      (item) =>
        item.isFile(),
    )
    .map(
      (item) =>
        item.name,
    )
    .filter(
      (nome) =>
        !filtro ||
        filtro.test(
          nome,
        ),
    )
    .sort(
      (
        a,
        b,
      ) =>
        a.localeCompare(
          b,
          "pt-BR",
        ),
    );
}

function listarPastas(
  pasta,
  filtro = null,
) {
  if (
    !fs.existsSync(
      pasta,
    )
  ) {
    return [];
  }

  return fs
    .readdirSync(
      pasta,
      {
        withFileTypes:
          true,
      },
    )
    .filter(
      (item) =>
        item.isDirectory(),
    )
    .map(
      (item) =>
        item.name,
    )
    .filter(
      (nome) =>
        !filtro ||
        filtro.test(
          nome,
        ),
    )
    .sort(
      (
        a,
        b,
      ) =>
        a.localeCompare(
          b,
          "pt-BR",
        ),
    );
}

function extrairBlocosPrisma(
  schema,
) {
  const encontrados =
    [];

  const expressao =
    /(enum|model)\s+([A-Za-z0-9_]+)\s*\{([\s\S]*?)\n\}/g;

  for (
    const correspondencia of
    schema.matchAll(
      expressao,
    )
  ) {
    encontrados.push({
      tipo:
        correspondencia[1],

      nome:
        correspondencia[2],

      conteudo:
        correspondencia[3],
    });
  }

  return encontrados;
}

function adicionarTitulo(
  linhas,
  titulo,
) {
  linhas.push(
    "",
    "============================================================",
    titulo,
    "============================================================",
    "",
  );
}

function adicionarArquivoCompleto(
  linhas,
  titulo,
  caminho,
) {
  adicionarTitulo(
    linhas,
    titulo,
  );

  linhas.push(
    `CAMINHO: ${caminho}`,
    "",
  );

  const conteudo =
    lerArquivo(
      caminho,
    );

  linhas.push(
    conteudo ||
      "ARQUIVO VAZIO OU NAO ENCONTRADO.",
  );
}

const schema =
  lerArquivo(
    caminhos.schema,
  );

const blocosPrisma =
  extrairBlocosPrisma(
    schema,
  );

const termosRelatorios =
  /paciente|usuario|agendamento|agenda|procedimento|orcamento|receber|pagar|pagamento|parcela|finance|categoria|fornecedor|produto|estoque|movimentacao|origem|convenio/i;

const blocosRelacionados =
  blocosPrisma.filter(
    (bloco) =>
      termosRelatorios.test(
        bloco.nome,
      ) ||
      termosRelatorios.test(
        bloco.conteudo,
      ),
  );

const controllers =
  listarArquivos(
    path.join(
      backend,
      "src",
      "controllers",
    ),
    /paciente|dashboard|agenda|procedimento|orcamento|finance|receber|pagar|pagamento|fornecedor|produto|estoque|movimentacao|relatorio/i,
  );

const routes =
  listarArquivos(
    path.join(
      backend,
      "src",
      "routes",
    ),
    /paciente|dashboard|agenda|procedimento|orcamento|finance|receber|pagar|pagamento|fornecedor|produto|estoque|movimentacao|relatorio/i,
  );

const services =
  listarArquivos(
    path.join(
      backend,
      "src",
      "services",
    ),
    /paciente|dashboard|agenda|procedimento|orcamento|finance|receber|pagar|pagamento|fornecedor|produto|estoque|movimentacao|relatorio/i,
  );

const paginas =
  listarPastas(
    path.join(
      frontend,
      "src",
      "pages",
    ),
    /paciente|dashboard|agenda|procedimento|orcamento|finance|receber|pagar|pagamento|fornecedor|produto|estoque|movimentacao|relatorio/i,
  );

const tiposFrontend =
  listarArquivos(
    path.join(
      frontend,
      "src",
      "types",
    ),
    /paciente|dashboard|agenda|procedimento|orcamento|finance|receber|pagar|pagamento|fornecedor|produto|estoque|movimentacao|relatorio/i,
  );

const servicesFrontend =
  listarArquivos(
    path.join(
      frontend,
      "src",
      "services",
    ),
    /paciente|dashboard|agenda|procedimento|orcamento|finance|receber|pagar|pagamento|fornecedor|produto|estoque|movimentacao|relatorio/i,
  );

const packageBackend =
  JSON.parse(
    lerArquivo(
      caminhos.packageBackend,
    ),
  );

const packageFrontend =
  JSON.parse(
    lerArquivo(
      caminhos.packageFrontend,
    ),
  );

const dependenciasBackend = {
  ...packageBackend.dependencies,
  ...packageBackend.devDependencies,
};

const dependenciasFrontend = {
  ...packageFrontend.dependencies,
  ...packageFrontend.devDependencies,
};

const dependenciasExportacao =
  Object.entries({
    backend: {
      exceljs:
        dependenciasBackend.exceljs,

      xlsx:
        dependenciasBackend.xlsx,

      jspdf:
        dependenciasBackend.jspdf,

      pdfkit:
        dependenciasBackend.pdfkit,

      puppeteer:
        dependenciasBackend.puppeteer,

      "puppeteer-core":
        dependenciasBackend[
          "puppeteer-core"
        ],

      playwright:
        dependenciasBackend.playwright,
    },

    frontend: {
      exceljs:
        dependenciasFrontend.exceljs,

      xlsx:
        dependenciasFrontend.xlsx,

      jspdf:
        dependenciasFrontend.jspdf,

      "jspdf-autotable":
        dependenciasFrontend[
          "jspdf-autotable"
        ],

      html2canvas:
        dependenciasFrontend.html2canvas,

      file_saver:
        dependenciasFrontend[
          "file-saver"
        ],

      recharts:
        dependenciasFrontend.recharts,

      apexcharts:
        dependenciasFrontend.apexcharts,

      "react-apexcharts":
        dependenciasFrontend[
          "react-apexcharts"
        ],
    },
  });

const linhas =
  [];

linhas.push(
  "DIAGNOSTICO DA BASE DOS RELATORIOS GERENCIAIS",
  "",
  `Projeto: ${projeto}`,
  `Gerado em: ${new Date().toLocaleString("pt-BR")}`,
  "",
  "Este diagnostico e somente leitura.",
  "Nenhum arquivo funcional do sistema foi alterado.",
);

adicionarTitulo(
  linhas,
  "RESUMO",
);

linhas.push(
  `Models Prisma encontrados: ${
    blocosPrisma.filter(
      (bloco) =>
        bloco.tipo ===
        "model",
    ).length
  }`,

  `Enums Prisma encontrados: ${
    blocosPrisma.filter(
      (bloco) =>
        bloco.tipo ===
        "enum",
    ).length
  }`,

  `Blocos relacionados aos relatorios: ${blocosRelacionados.length}`,
  `Controllers relacionados: ${controllers.length}`,
  `Rotas relacionadas: ${routes.length}`,
  `Services relacionados: ${services.length}`,
  `Paginas relacionadas: ${paginas.length}`,
);

adicionarTitulo(
  linhas,
  "MODELS E ENUMS PRISMA RELACIONADOS",
);

for (
  const bloco of
  blocosRelacionados
) {
  linhas.push(
    `${bloco.tipo} ${bloco.nome} {${bloco.conteudo}\n}`,
    "",
  );
}

adicionarTitulo(
  linhas,
  "CONTROLLERS DO BACKEND",
);

linhas.push(
  ...(
    controllers.length
      ? controllers
      : [
          "Nenhum controller relacionado encontrado.",
        ]
  ),
);

adicionarTitulo(
  linhas,
  "ROTAS DO BACKEND",
);

linhas.push(
  ...(
    routes.length
      ? routes
      : [
          "Nenhuma rota relacionada encontrada.",
        ]
  ),
);

adicionarTitulo(
  linhas,
  "SERVICES DO BACKEND",
);

linhas.push(
  ...(
    services.length
      ? services
      : [
          "Nenhum service relacionado encontrado.",
        ]
  ),
);

adicionarTitulo(
  linhas,
  "PAGINAS DO FRONTEND",
);

linhas.push(
  ...(
    paginas.length
      ? paginas
      : [
          "Nenhuma pagina relacionada encontrada.",
        ]
  ),
);

adicionarTitulo(
  linhas,
  "TIPOS DO FRONTEND",
);

linhas.push(
  ...(
    tiposFrontend.length
      ? tiposFrontend
      : [
          "Nenhum tipo relacionado encontrado.",
        ]
  ),
);

adicionarTitulo(
  linhas,
  "SERVICES DO FRONTEND",
);

linhas.push(
  ...(
    servicesFrontend.length
      ? servicesFrontend
      : [
          "Nenhum service relacionado encontrado.",
        ]
  ),
);

adicionarTitulo(
  linhas,
  "DEPENDENCIAS PARA GRAFICOS E EXPORTACAO",
);

for (
  const [
    ambiente,
    dependencias,
  ] of
  dependenciasExportacao
) {
  linhas.push(
    ambiente.toUpperCase(),
  );

  for (
    const [
      nome,
      versao,
    ] of
    Object.entries(
      dependencias,
    )
  ) {
    linhas.push(
      `  ${nome}: ${
        versao ||
        "NAO INSTALADO"
      }`,
    );
  }

  linhas.push("");
}

adicionarArquivoCompleto(
  linhas,
  "BACKEND SRC APP.JS",
  caminhos.appBackend,
);

adicionarArquivoCompleto(
  linhas,
  "FRONTEND SRC APP.TSX",
  caminhos.appFrontend,
);

adicionarArquivoCompleto(
  linhas,
  "FRONTEND SIDEBAR",
  caminhos.sidebar,
);

adicionarArquivoCompleto(
  linhas,
  "FRONTEND PERMISSOES",
  caminhos.permissoes,
);

const nomesArquivosPrioritarios = [
  ...controllers,
  ...routes,
  ...services,
];

for (
  const nomeArquivo of
  nomesArquivosPrioritarios
) {
  let pasta;

  if (
    controllers.includes(
      nomeArquivo,
    )
  ) {
    pasta =
      path.join(
        backend,
        "src",
        "controllers",
      );
  } else if (
    routes.includes(
      nomeArquivo,
    )
  ) {
    pasta =
      path.join(
        backend,
        "src",
        "routes",
      );
  } else {
    pasta =
      path.join(
        backend,
        "src",
        "services",
      );
  }

  adicionarArquivoCompleto(
    linhas,
    `ARQUIVO BACKEND: ${nomeArquivo}`,
    path.join(
      pasta,
      nomeArquivo,
    ),
  );
}

fs.writeFileSync(
  arquivoSaida,
  linhas.join("\r\n"),
  {
    encoding:
      "utf8",
  },
);

console.log(
  linhas.join("\n"),
);
'@

[System.IO.File]::WriteAllText(
    $ArquivoTemporario,
    $ConteudoDiagnostico,
    $Utf8SemBom
)

Write-Host "Arquivo temporario criado." -ForegroundColor Green

Push-Location $Backend

try {
    Mostrar-Etapa -Mensagem "4. EXECUTANDO O DIAGNOSTICO"

    & node.exe `
        $ArquivoTemporario `
        $Projeto `
        $ArquivoRelatorio

    if ($LASTEXITCODE -ne 0) {
        throw "O diagnostico terminou com codigo $LASTEXITCODE."
    }

    Executar-Comando `
        -Titulo "5. VALIDANDO O SCHEMA PRISMA" `
        -Executavel "npx.cmd" `
        -Argumentos @(
            "prisma",
            "validate"
        )
}
finally {
    Pop-Location

    if (
        Test-Path -LiteralPath $ArquivoTemporario
    ) {
        Remove-Item `
            -LiteralPath $ArquivoTemporario `
            -Force
    }
}

Mostrar-Etapa -Mensagem "DIAGNOSTICO CONCLUIDO"

Write-Host "Relatorio criado em:" -ForegroundColor Green
Write-Host $ArquivoRelatorio -ForegroundColor White
Write-Host ""
Write-Host "Envie o arquivo gerado ou cole as secoes:" -ForegroundColor Cyan
Write-Host "  - RESUMO"
Write-Host "  - MODELS E ENUMS PRISMA RELACIONADOS"
Write-Host "  - DEPENDENCIAS PARA GRAFICOS E EXPORTACAO"
Write-Host "  - BACKEND SRC APP.JS"
Write-Host ""
Write-Host "Nenhum arquivo funcional do projeto foi alterado." -ForegroundColor Yellow