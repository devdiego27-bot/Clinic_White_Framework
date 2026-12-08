$ErrorActionPreference = "Stop"

$Projeto = Split-Path -Parent $PSScriptRoot

$Frontend = Join-Path `
    $Projeto `
    "frontend"

$ArquivoDashboard = Join-Path `
    $Frontend `
    "src\pages\DashboardPacientes\index.tsx"

$DataBackup = Get-Date -Format "yyyy-MM-dd_HH-mm-ss"

$PastaBackup = Join-Path `
    $Projeto `
    "backups\correcao-build-dashboard-pacientes\$DataBackup"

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

Mostrar-Etapa -Mensagem "1. VERIFICANDO O ARQUIVO"

if (-not (Test-Path -LiteralPath $ArquivoDashboard)) {
    throw "Arquivo nao encontrado: $ArquivoDashboard"
}

Write-Host "Arquivo localizado:" -ForegroundColor Green
Write-Host $ArquivoDashboard -ForegroundColor White

Mostrar-Etapa -Mensagem "2. CRIANDO BACKUP"

New-Item `
    -ItemType Directory `
    -Path $PastaBackup `
    -Force |
    Out-Null

Copy-Item `
    -LiteralPath $ArquivoDashboard `
    -Destination (Join-Path $PastaBackup "DashboardPacientes-index.tsx") `
    -Force

Write-Host "Backup criado em:" -ForegroundColor Green
Write-Host $PastaBackup -ForegroundColor White

Mostrar-Etapa -Mensagem "3. CORRIGINDO OS TIPOS DO REDUCE"

$Conteudo = [System.IO.File]::ReadAllText(
    $ArquivoDashboard
)

$PadraoReduce = [regex]::new(
    '(?ms)\.reduce\(\s*\(\s*total,\s*valor,\s*\)\s*=>\s*total\s*\+\s*valor,\s*0,\s*\)'
)

$QuantidadeReduce = $PadraoReduce.Matches(
    $Conteudo
).Count

if ($QuantidadeReduce -ne 1) {
    throw "Era esperada uma ocorrencia do reduce sem tipos, mas foram encontradas $QuantidadeReduce."
}

$Conteudo = $PadraoReduce.Replace(
    $Conteudo,
    @'
.reduce(
                        (
                          total: number,
                          valor: number,
                        ) =>
                          total +
                          valor,
                        0,
                      )
'@,
    1
)

Write-Host "Parametros total e valor tipados como number." -ForegroundColor Green

Mostrar-Etapa -Mensagem "4. CORRIGINDO AS CATEGORIAS DO GRAFICO"

$InicioFuncao = $Conteudo.IndexOf(
    "function criarOpcoesBarras"
)

if ($InicioFuncao -lt 0) {
    throw "A funcao criarOpcoesBarras nao foi encontrada."
}

$FimFuncao = $Conteudo.IndexOf(
    "if (",
    $InicioFuncao
)

if ($FimFuncao -lt 0) {
    throw "Nao foi possivel identificar o final da funcao criarOpcoesBarras."
}

$TrechoAntes = $Conteudo.Substring(
    0,
    $InicioFuncao
)

$TrechoFuncao = $Conteudo.Substring(
    $InicioFuncao,
    $FimFuncao - $InicioFuncao
)

$TrechoDepois = $Conteudo.Substring(
    $FimFuncao
)

$QuantidadeCategories = (
    [regex]::Matches(
        $TrechoFuncao,
        '(?m)^\s*categories,\s*$'
    )
).Count

if ($QuantidadeCategories -ne 1) {
    throw "Era esperada uma linha categories dentro da funcao, mas foram encontradas $QuantidadeCategories."
}

$TrechoFuncao = [regex]::Replace(
    $TrechoFuncao,
    '(?m)^(\s*)categories,\s*$',
    '${1}categories: categorias,',
    1
)

$Conteudo = (
    $TrechoAntes +
    $TrechoFuncao +
    $TrechoDepois
)

[System.IO.File]::WriteAllText(
    $ArquivoDashboard,
    $Conteudo,
    $Utf8SemBom
)

Write-Host "categories foi corrigido para categories: categorias." -ForegroundColor Green

Push-Location $Frontend

try {
    Executar-Comando `
        -Titulo "5. EXECUTANDO O BUILD DO FRONTEND" `
        -Executavel "npm.cmd" `
        -Argumentos @(
            "run",
            "build"
        )
}
finally {
    Pop-Location
}

Mostrar-Etapa -Mensagem "CORRECAO CONCLUIDA"

Write-Host "Os quatro erros de TypeScript foram corrigidos." -ForegroundColor Green
Write-Host ""
Write-Host "Backup:" -ForegroundColor Cyan
Write-Host $PastaBackup
Write-Host ""
Write-Host "Abra o sistema em:" -ForegroundColor Yellow
Write-Host "http://localhost:5173/dashboard-pacientes"
Write-Host ""
Write-Host "Atualize a pagina com Ctrl + F5." -ForegroundColor Yellow