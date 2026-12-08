$ErrorActionPreference = "Stop"

$Projeto = Split-Path -Parent $PSScriptRoot
$Frontend = Join-Path $Projeto "frontend"

$ArquivoApp = Join-Path `
    $Frontend `
    "src\App.tsx"

$ArquivoDashboard = Join-Path `
    $Frontend `
    "src\pages\DashboardPacientes\index.tsx"

$DataBackup = Get-Date -Format "yyyy-MM-dd_HH-mm-ss"

$PastaBackup = Join-Path `
    $Projeto `
    "backups\correcao-rota-dashboard-pacientes\$DataBackup"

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

function Salvar-Utf8SemBom {
    param(
        [string]$Caminho,
        [string]$Conteudo
    )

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

Mostrar-Etapa -Mensagem "1. VERIFICANDO OS ARQUIVOS"

if (-not (Test-Path -LiteralPath $ArquivoApp)) {
    throw "Arquivo nao encontrado: $ArquivoApp"
}

if (-not (Test-Path -LiteralPath $ArquivoDashboard)) {
    throw "Pagina do dashboard nao encontrada: $ArquivoDashboard"
}

Write-Host "App.tsx encontrado." -ForegroundColor Green
Write-Host "DashboardPacientes encontrado." -ForegroundColor Green

Mostrar-Etapa -Mensagem "2. CRIANDO BACKUP"

New-Item `
    -ItemType Directory `
    -Path $PastaBackup `
    -Force |
    Out-Null

Copy-Item `
    -LiteralPath $ArquivoApp `
    -Destination (Join-Path $PastaBackup "App.tsx") `
    -Force

Write-Host "Backup criado em:" -ForegroundColor Green
Write-Host $PastaBackup -ForegroundColor White

Mostrar-Etapa -Mensagem "3. GARANTINDO O IMPORT LAZY"

$Conteudo = [System.IO.File]::ReadAllText(
    $ArquivoApp
)

$ImportReact = [regex]::Match(
    $Conteudo,
    '(?ms)import\s*\{.*?\}\s*from\s*"react";'
)

if (-not $ImportReact.Success) {
    throw "Nao foi encontrado o import principal do React."
}

if (
    $ImportReact.Value -notmatch '\blazy\b'
) {
    $NovoImportReact = [regex]::Replace(
        $ImportReact.Value,
        'import\s*\{\s*',
        "import {`r`n  lazy,`r`n",
        1
    )

    $Conteudo = (
        $Conteudo.Substring(
            0,
            $ImportReact.Index
        ) +
        $NovoImportReact +
        $Conteudo.Substring(
            $ImportReact.Index +
            $ImportReact.Length
        )
    )

    Write-Host "Import lazy adicionado." -ForegroundColor Green
}
else {
    Write-Host "Import lazy ja estava presente." -ForegroundColor Yellow
}

Mostrar-Etapa -Mensagem "4. GARANTINDO O CARREGAMENTO DO DASHBOARD"

if (
    -not $Conteudo.Contains(
        'import(' +
        "`r`n" +
        '        "./pages/DashboardPacientes"'
    ) -and
    -not $Conteudo.Contains(
        'import("./pages/DashboardPacientes")'
    ) -and
    -not $Conteudo.Contains(
        '"./pages/DashboardPacientes"'
    )
) {
    $MarcadorFuncao = "function RedirecionamentoInicial()"

    $PosicaoFuncao = $Conteudo.IndexOf(
        $MarcadorFuncao
    )

    if ($PosicaoFuncao -lt 0) {
        throw "Nao foi encontrada a funcao RedirecionamentoInicial."
    }

    $BlocoDashboard = @'
const DashboardPacientes =
  lazy(
    () =>
      import(
        "./pages/DashboardPacientes"
      ),
  );

'@

    $Conteudo = (
        $Conteudo.Substring(
            0,
            $PosicaoFuncao
        ) +
        $BlocoDashboard +
        $Conteudo.Substring(
            $PosicaoFuncao
        )
    )

    Write-Host "Carregamento do DashboardPacientes adicionado." -ForegroundColor Green
}
else {
    Write-Host "Carregamento do DashboardPacientes ja estava presente." -ForegroundColor Yellow
}

Mostrar-Etapa -Mensagem "5. REMOVENDO ROTAS INSERIDAS EM LOCAL INCORRETO"

$QuantidadeRemovida = 0

while (
    $Conteudo.Contains(
        'path="/dashboard-pacientes"'
    )
) {
    $PosicaoPath = $Conteudo.IndexOf(
        'path="/dashboard-pacientes"'
    )

    $InicioRota = $Conteudo.LastIndexOf(
        "<Route",
        $PosicaoPath
    )

    if ($InicioRota -lt 0) {
        throw "Nao foi possivel identificar o inicio da rota antiga."
    }

    $FimSuspense = $Conteudo.IndexOf(
        "</Suspense>",
        $PosicaoPath
    )

    if ($FimSuspense -lt 0) {
        throw "Nao foi possivel identificar o final do Suspense da rota antiga."
    }

    $FimRota = $Conteudo.IndexOf(
        "/>",
        $FimSuspense
    )

    if ($FimRota -lt 0) {
        throw "Nao foi possivel identificar o final da rota antiga."
    }

    $FimRota += 2

    $Conteudo = (
        $Conteudo.Substring(
            0,
            $InicioRota
        ) +
        $Conteudo.Substring(
            $FimRota
        )
    )

    $QuantidadeRemovida++
}

Write-Host (
    "Rotas antigas removidas: {0}" -f
    $QuantidadeRemovida
) -ForegroundColor Green

Mostrar-Etapa -Mensagem "6. REGISTRANDO A ROTA NO LAYOUT PROTEGIDO"

$PadraoRotaInicial = [regex]::new(
    '(?ms)<Route\s+path="/"\s+element=\{\s*<RedirecionamentoInicial\s*/>\s*\}\s*/>'
)

$CorrespondenciaRotaInicial = $PadraoRotaInicial.Match(
    $Conteudo
)

if (-not $CorrespondenciaRotaInicial.Success) {
    throw "Nao foi localizada a rota inicial dentro do AppLayout."
}

$NovaRota = @'

            <Route
              path="/dashboard-pacientes"
              element={
                <Suspense
                  fallback={
                    <div>
                      Carregando dashboard...
                    </div>
                  }
                >
                  <DashboardPacientes />
                </Suspense>
              }
            />
'@

$PosicaoInsercao = (
    $CorrespondenciaRotaInicial.Index +
    $CorrespondenciaRotaInicial.Length
)

$Conteudo = (
    $Conteudo.Substring(
        0,
        $PosicaoInsercao
    ) +
    $NovaRota +
    $Conteudo.Substring(
        $PosicaoInsercao
    )
)

Salvar-Utf8SemBom `
    -Caminho $ArquivoApp `
    -Conteudo $Conteudo

Write-Host "Rota registrada diretamente no AppLayout." -ForegroundColor Green

Mostrar-Etapa -Mensagem "7. VALIDANDO A ROTA GRAVADA"

$ConteudoValidacao = [System.IO.File]::ReadAllText(
    $ArquivoApp
)

$QuantidadeRotas = (
    [regex]::Matches(
        $ConteudoValidacao,
        'path="/dashboard-pacientes"'
    )
).Count

if ($QuantidadeRotas -ne 1) {
    throw "Era esperada exatamente 1 rota, mas foram encontradas $QuantidadeRotas."
}

$LinhaRota = Select-String `
    -LiteralPath $ArquivoApp `
    -Pattern 'path="/dashboard-pacientes"'

Write-Host "Quantidade de rotas encontrada: 1" -ForegroundColor Green
Write-Host (
    "Linha da rota no App.tsx: {0}" -f
    $LinhaRota.LineNumber
) -ForegroundColor White

Push-Location $Frontend

try {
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

Mostrar-Etapa -Mensagem "ROTA CORRIGIDA COM SUCESSO"

Write-Host "A rota agora esta registrada diretamente no layout protegido." -ForegroundColor Green
Write-Host ""
Write-Host "Endereco:" -ForegroundColor Cyan
Write-Host "http://localhost:5173/dashboard-pacientes"
Write-Host ""
Write-Host "Backup:" -ForegroundColor Cyan
Write-Host $PastaBackup
Write-Host ""
Write-Host "Reinicie o servidor do frontend antes de testar." -ForegroundColor Yellow