$ErrorActionPreference = "Stop"

$Projeto = Split-Path -Parent $PSScriptRoot
$Frontend = Join-Path $Projeto "frontend"

$ArquivoSidebar = Join-Path `
    $Frontend `
    "src\components\Sidebar.tsx"

$DataBackup = Get-Date -Format "yyyy-MM-dd_HH-mm-ss"

$PastaBackup = Join-Path `
    $Projeto `
    "backups\ordem-menu-dashboard-pacientes\$DataBackup"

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

Mostrar-Etapa -Mensagem "1. VERIFICANDO O ARQUIVO DA SIDEBAR"

if (-not (Test-Path -LiteralPath $ArquivoSidebar)) {
    throw "Arquivo nao encontrado: $ArquivoSidebar"
}

Write-Host "Sidebar encontrada:" -ForegroundColor Green
Write-Host $ArquivoSidebar -ForegroundColor White

Mostrar-Etapa -Mensagem "2. CRIANDO BACKUP"

New-Item `
    -ItemType Directory `
    -Path $PastaBackup `
    -Force |
    Out-Null

Copy-Item `
    -LiteralPath $ArquivoSidebar `
    -Destination (Join-Path $PastaBackup "Sidebar.tsx") `
    -Force

Write-Host "Backup criado em:" -ForegroundColor Green
Write-Host $PastaBackup -ForegroundColor White

Mostrar-Etapa -Mensagem "3. LOCALIZANDO OS ITENS DO MENU"

$Conteudo = [System.IO.File]::ReadAllText(
    $ArquivoSidebar
)

if ($Conteudo.Contains("`r`n")) {
    $QuebraLinha = "`r`n"
}
else {
    $QuebraLinha = "`n"
}

$PosicaoPacientes = $Conteudo.IndexOf(
    'to="/pacientes"'
)

$PosicaoDashboardPacientes = $Conteudo.IndexOf(
    'to="/dashboard-pacientes"'
)

if ($PosicaoPacientes -lt 0) {
    throw "O item Pacientes nao foi encontrado na Sidebar."
}

if ($PosicaoDashboardPacientes -lt 0) {
    throw "O item Dashboard de Pacientes nao foi encontrado na Sidebar."
}

if ($PosicaoPacientes -lt $PosicaoDashboardPacientes) {
    Write-Host "A ordem ja esta correta." -ForegroundColor Yellow
    Write-Host "Pacientes aparece antes do Dashboard de Pacientes." -ForegroundColor Yellow
}
else {
    $Padrao = [regex]::new(
        '(?ms)' +
        '(?<dashboard>' +
            '\s*' +
            '\{usuarioPodeAcessar\(' +
            '\s*usuario\.perfil,' +
            '\s*"DASHBOARD_PACIENTES",' +
            '\s*\)' +
            '\s*&&' +
            '\s*\(' +
            '\s*<NavLink\b' +
            '.*?' +
            'to="/dashboard-pacientes"' +
            '.*?' +
            '</NavLink>' +
            '\s*\)' +
            '\s*\}' +
            '\s*' +
        ')' +
        '(?<pacientes>' +
            '\{usuarioPodeAcessar\(' +
            '\s*usuario\.perfil,' +
            '\s*"PACIENTES",' +
            '\s*\)' +
            '\s*&&' +
            '\s*\(' +
            '\s*<NavLink\b' +
            '.*?' +
            'to="/pacientes"' +
            '.*?' +
            '</NavLink>' +
            '\s*\)' +
            '\s*\}' +
        ')'
    )

    $Correspondencia = $Padrao.Match(
        $Conteudo
    )

    if (-not $Correspondencia.Success) {
        throw "Nao foi possivel identificar os dois blocos consecutivos do menu."
    }

    $BlocoDashboard = $Correspondencia.Groups[
        "dashboard"
    ].Value

    $BlocoPacientes = $Correspondencia.Groups[
        "pacientes"
    ].Value

    $PrefixoCorrespondencia = [regex]::Match(
        $BlocoDashboard,
        '^\s*'
    )

    $Prefixo = $PrefixoCorrespondencia.Value

    $DashboardLimpo = $BlocoDashboard.Substring(
        $Prefixo.Length
    ).TrimEnd()

    $PacientesLimpo = $BlocoPacientes.Trim()

    $NovoTrecho = (
        $Prefixo +
        $PacientesLimpo +
        $QuebraLinha +
        $QuebraLinha +
        $Prefixo +
        $DashboardLimpo
    )

    $ConteudoAtualizado = (
        $Conteudo.Substring(
            0,
            $Correspondencia.Index
        ) +
        $NovoTrecho +
        $Conteudo.Substring(
            $Correspondencia.Index +
            $Correspondencia.Length
        )
    )

    [System.IO.File]::WriteAllText(
        $ArquivoSidebar,
        $ConteudoAtualizado,
        $Utf8SemBom
    )

    Write-Host "Ordem do menu alterada." -ForegroundColor Green
}

Mostrar-Etapa -Mensagem "4. VALIDANDO A NOVA ORDEM"

$ConteudoValidacao = [System.IO.File]::ReadAllText(
    $ArquivoSidebar
)

$NovaPosicaoPacientes = $ConteudoValidacao.IndexOf(
    'to="/pacientes"'
)

$NovaPosicaoDashboard = $ConteudoValidacao.IndexOf(
    'to="/dashboard-pacientes"'
)

if (
    $NovaPosicaoPacientes -lt 0 -or
    $NovaPosicaoDashboard -lt 0
) {
    throw "Um dos itens do menu desapareceu durante a alteracao."
}

if (
    $NovaPosicaoPacientes -gt
    $NovaPosicaoDashboard
) {
    throw "A ordem do menu ainda esta incorreta."
}

Write-Host "Nova ordem confirmada:" -ForegroundColor Green
Write-Host "  1. Pacientes" -ForegroundColor White
Write-Host "  2. Dashboard de Pacientes" -ForegroundColor White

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

Mostrar-Etapa -Mensagem "MENU ATUALIZADO COM SUCESSO"

Write-Host "O Dashboard de Pacientes agora aparece abaixo de Pacientes." -ForegroundColor Green
Write-Host ""
Write-Host "Backup:" -ForegroundColor Cyan
Write-Host $PastaBackup
Write-Host ""
Write-Host "Atualize o sistema com Ctrl + F5." -ForegroundColor Yellow