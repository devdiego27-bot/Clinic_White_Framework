$ErrorActionPreference = "Stop"

$Projeto = Split-Path -Parent $PSScriptRoot
$Frontend = Join-Path $Projeto "frontend"

$Arquivos = @(
    (Join-Path $Frontend "src\pages\Relatorios\index.tsx"),
    (Join-Path $Frontend "src\components\Sidebar.tsx")
)

$DataBackup = Get-Date -Format "yyyy-MM-dd_HH-mm-ss"

$PastaBackup = Join-Path `
    $Projeto `
    "backups\correcao-acentos-relatorios\$DataBackup"

$Windows1252 = [System.Text.Encoding]::GetEncoding(1252)

$Utf8Leitura = New-Object `
    System.Text.UTF8Encoding(
        $false,
        $true
    )

$Utf8SemBom = New-Object `
    System.Text.UTF8Encoding(
        $false
    )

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

function Corrigir-Linha {
    param(
        [string]$Linha
    )

    $Marcadores = @(
        [char]0x00C3,
        [char]0x00C2,
        [char]0x00E2
    )

    $PossuiMarcador = $false

    foreach ($Marcador in $Marcadores) {
        if (
            $Linha.IndexOf(
                $Marcador
            ) -ge 0
        ) {
            $PossuiMarcador = $true
            break
        }
    }

    if (-not $PossuiMarcador) {
        return $Linha
    }

    try {
        $Bytes = $Windows1252.GetBytes(
            $Linha
        )

        return $Utf8Leitura.GetString(
            $Bytes
        )
    }
    catch {
        return $Linha
    }
}

Mostrar-Etapa -Mensagem "1. VERIFICANDO OS ARQUIVOS"

foreach ($Arquivo in $Arquivos) {
    if (
        -not (
            Test-Path -LiteralPath $Arquivo
        )
    ) {
        throw "Arquivo nao encontrado: $Arquivo"
    }

    Write-Host "Encontrado:" -ForegroundColor Green
    Write-Host $Arquivo -ForegroundColor White
}

Mostrar-Etapa -Mensagem "2. CRIANDO BACKUP"

New-Item `
    -ItemType Directory `
    -Path $PastaBackup `
    -Force |
    Out-Null

foreach ($Arquivo in $Arquivos) {
    $NomeBackup = (
        Split-Path `
            -Leaf `
            $Arquivo
    )

    if (
        $Arquivo -like
        "*\Relatorios\index.tsx"
    ) {
        $NomeBackup =
            "Relatorios-index.tsx"
    }

    Copy-Item `
        -LiteralPath $Arquivo `
        -Destination (
            Join-Path `
                $PastaBackup `
                $NomeBackup
        ) `
        -Force
}

Write-Host "Backup criado em:" -ForegroundColor Green
Write-Host $PastaBackup -ForegroundColor White

Mostrar-Etapa -Mensagem "3. CORRIGINDO A CODIFICACAO"

$TotalLinhasCorrigidas = 0

foreach ($Arquivo in $Arquivos) {
    $ConteudoOriginal = [System.IO.File]::ReadAllText(
        $Arquivo
    )

    if (
        $ConteudoOriginal.Contains(
            "`r`n"
        )
    ) {
        $QuebraLinha = "`r`n"
    }
    else {
        $QuebraLinha = "`n"
    }

    $Linhas = $ConteudoOriginal -split "\r?\n"

    $LinhasCorrigidas = New-Object `
        System.Collections.Generic.List[string]

    $AlteracoesArquivo = 0

    foreach ($Linha in $Linhas) {
        $LinhaCorrigida = Corrigir-Linha `
            -Linha $Linha

        if (
            $LinhaCorrigida -cne
            $Linha
        ) {
            $AlteracoesArquivo++
            $TotalLinhasCorrigidas++
        }

        $LinhasCorrigidas.Add(
            $LinhaCorrigida
        )
    }

    $ConteudoCorrigido = $LinhasCorrigidas -join $QuebraLinha

    [System.IO.File]::WriteAllText(
        $Arquivo,
        $ConteudoCorrigido,
        $Utf8SemBom
    )

    Write-Host ""
    Write-Host (
        "Arquivo: {0}" -f
        $Arquivo
    ) -ForegroundColor White

    Write-Host (
        "Linhas corrigidas: {0}" -f
        $AlteracoesArquivo
    ) -ForegroundColor Green
}

Mostrar-Etapa -Mensagem "4. VERIFICANDO MARCADORES RESTANTES"

$MarcadoresRestantes = @()

foreach ($Arquivo in $Arquivos) {
    $Conteudo = [System.IO.File]::ReadAllText(
        $Arquivo
    )

    $PossuiMarcador =
        $Conteudo.IndexOf(
            [char]0x00C3
        ) -ge 0 -or
        $Conteudo.IndexOf(
            [char]0x00C2
        ) -ge 0 -or
        $Conteudo.IndexOf(
            [char]0x00E2
        ) -ge 0

    if ($PossuiMarcador) {
        $MarcadoresRestantes +=
            $Arquivo
    }
}

if (
    $MarcadoresRestantes.Count -gt 0
) {
    Write-Host "Ainda existem marcadores nos arquivos:" -ForegroundColor Yellow

    $MarcadoresRestantes |
        ForEach-Object {
            Write-Host $_ -ForegroundColor White
        }
}
else {
    Write-Host "Nenhum texto corrompido foi encontrado." -ForegroundColor Green
}

Write-Host ""
Write-Host (
    "Total de linhas corrigidas: {0}" -f
    $TotalLinhasCorrigidas
) -ForegroundColor Green

Mostrar-Etapa -Mensagem "5. EXECUTANDO O BUILD DO FRONTEND"

Push-Location $Frontend

try {
    & npm.cmd run build

    if ($LASTEXITCODE -ne 0) {
        throw "O build do frontend terminou com codigo $LASTEXITCODE."
    }
}
finally {
    Pop-Location
}

Mostrar-Etapa -Mensagem "ACENTOS CORRIGIDOS COM SUCESSO"

Write-Host "Os textos dos Relatorios Gerenciais foram corrigidos." -ForegroundColor Green
Write-Host ""
Write-Host "Backup:" -ForegroundColor Cyan
Write-Host $PastaBackup
Write-Host ""
Write-Host "Atualize a pagina com Ctrl + F5." -ForegroundColor Yellow
Write-Host ""
Write-Host "Endereco:" -ForegroundColor Cyan
Write-Host "http://localhost:5173/relatorios"