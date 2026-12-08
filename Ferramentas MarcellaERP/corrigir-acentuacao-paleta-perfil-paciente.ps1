$ErrorActionPreference = "Stop"

$Projeto = Split-Path -Parent $PSScriptRoot
$Frontend = Join-Path $Projeto "frontend"

$ArquivoPagina = Join-Path `
    $Frontend `
    "src\pages\PacienteDetalhes\index.tsx"

$ArquivoCss = Join-Path `
    $Frontend `
    "src\pages\PacienteDetalhes\paciente-detalhes.css"

$DataBackup = Get-Date -Format "yyyy-MM-dd_HH-mm-ss"

$PastaBackup = Join-Path `
    $Projeto `
    "backups\correcao-perfil-paciente\$DataBackup"

$Utf8SemBom = New-Object System.Text.UTF8Encoding($false)
$Windows1252 = [System.Text.Encoding]::GetEncoding(1252)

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

function Obter-PontuacaoMojibake {
    param(
        [string]$Texto
    )

    $Marcadores = @(
        [char]0x00C3,
        [char]0x00C2,
        [char]0x00E2,
        [char]0x00F0,
        [char]0xFFFD
    )

    $Pontuacao = 0

    foreach ($Marcador in $Marcadores) {
        $Pontuacao += (
            [regex]::Matches(
                $Texto,
                [regex]::Escape(
                    [string]$Marcador
                )
            )
        ).Count
    }

    return $Pontuacao
}

function Corrigir-LinhaMojibake {
    param(
        [string]$Linha
    )

    $Atual = $Linha

    for ($Tentativa = 0; $Tentativa -lt 3; $Tentativa++) {
        $PontuacaoAntes = Obter-PontuacaoMojibake `
            -Texto $Atual

        if ($PontuacaoAntes -eq 0) {
            break
        }

        $Bytes = $Windows1252.GetBytes(
            $Atual
        )

        $Candidata = [System.Text.Encoding]::UTF8.GetString(
            $Bytes
        )

        $PontuacaoDepois = Obter-PontuacaoMojibake `
            -Texto $Candidata

        if ($PontuacaoDepois -lt $PontuacaoAntes) {
            $Atual = $Candidata
        }
        else {
            break
        }
    }

    return $Atual
}

function Corrigir-ArquivoMojibake {
    param(
        [string]$Caminho
    )

    $ConteudoOriginal = [System.IO.File]::ReadAllText(
        $Caminho
    )

    if ($ConteudoOriginal.Contains("`r`n")) {
        $QuebraLinha = "`r`n"
    }
    else {
        $QuebraLinha = "`n"
    }

    $Linhas = [regex]::Split(
        $ConteudoOriginal,
        "\r\n|\n|\r"
    )

    $LinhasCorrigidas = New-Object System.Collections.Generic.List[string]

    foreach ($Linha in $Linhas) {
        $LinhaCorrigida = Corrigir-LinhaMojibake `
            -Linha $Linha

        $LinhasCorrigidas.Add(
            $LinhaCorrigida
        )
    }

    $ConteudoCorrigido = [string]::Join(
        $QuebraLinha,
        $LinhasCorrigidas
    )

    Salvar-Utf8SemBom `
        -Caminho $Caminho `
        -Conteudo $ConteudoCorrigido

    $Restante = Obter-PontuacaoMojibake `
        -Texto $ConteudoCorrigido

    return $Restante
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

Confirmar-Arquivo -Caminho $ArquivoPagina
Confirmar-Arquivo -Caminho $ArquivoCss

Write-Host "Arquivos encontrados corretamente." -ForegroundColor Green

Mostrar-Etapa -Mensagem "2. CRIANDO BACKUP"

New-Item `
    -ItemType Directory `
    -Path $PastaBackup `
    -Force |
    Out-Null

Copy-Item `
    -LiteralPath $ArquivoPagina `
    -Destination (Join-Path $PastaBackup "PacienteDetalhes-index.tsx") `
    -Force

Copy-Item `
    -LiteralPath $ArquivoCss `
    -Destination (Join-Path $PastaBackup "paciente-detalhes.css") `
    -Force

Write-Host "Backup criado em:" -ForegroundColor Green
Write-Host $PastaBackup -ForegroundColor White

Mostrar-Etapa -Mensagem "3. CORRIGINDO A CODIFICACAO DOS TEXTOS"

$ProblemasRestantesPagina = Corrigir-ArquivoMojibake `
    -Caminho $ArquivoPagina

$ProblemasRestantesCss = Corrigir-ArquivoMojibake `
    -Caminho $ArquivoCss

if ($ProblemasRestantesPagina -eq 0) {
    Write-Host "Textos da pagina corrigidos." -ForegroundColor Green
}
else {
    Write-Host (
        "Ainda existem $ProblemasRestantesPagina marcadores suspeitos na pagina."
    ) -ForegroundColor Yellow
}

if ($ProblemasRestantesCss -eq 0) {
    Write-Host "Codificacao do CSS validada." -ForegroundColor Green
}
else {
    Write-Host (
        "Ainda existem $ProblemasRestantesCss marcadores suspeitos no CSS."
    ) -ForegroundColor Yellow
}

Mostrar-Etapa -Mensagem "4. APLICANDO A PALETA OFICIAL DO SISTEMA"

$CssAtual = [System.IO.File]::ReadAllText(
    $ArquivoCss
)

$InicioMarcador = "/* MARCELLA_PERFIL_PALETA_INICIO */"
$FimMarcador = "/* MARCELLA_PERFIL_PALETA_FIM */"

$CssPaleta = @'
/* MARCELLA_PERFIL_PALETA_INICIO */

.patient-profile-page {
  color: #59635d;
}

.patient-profile-title h1,
.patient-profile-section-heading h2,
.patient-information-title h3,
.patient-data-grid-complete > div > strong {
  color: #4f5953 !important;
}

.patient-profile-title p,
.patient-profile-section-heading p,
.patient-information-title p {
  color: #7d857f !important;
}

.patient-information-title > span {
  border: 1px solid rgba(111, 122, 114, 0.22) !important;
  background:
    linear-gradient(
      135deg,
      #6f7a72,
      #879188
    ) !important;
  box-shadow: 0 7px 16px rgba(111, 122, 114, 0.16);
  color: #ffffff !important;
}

.profile-crm-badge,
.profile-data-badge {
  border-color: rgba(198, 169, 107, 0.34) !important;
  background: #f7f3ea !important;
  color: #75613b !important;
}

.profile-status-ativo {
  border-color: rgba(111, 122, 114, 0.32) !important;
  background: rgba(111, 122, 114, 0.13) !important;
  color: #59645d !important;
}

.profile-status-inativo {
  border-color: rgba(185, 188, 179, 0.7) !important;
  background: #e6e0d3 !important;
  color: #686d68 !important;
}

.profile-status-perdido {
  border-color: rgba(185, 188, 179, 0.8) !important;
  background: #b9bcb3 !important;
  color: #ffffff !important;
}

.profile-classification-padrao {
  border-color: rgba(185, 188, 179, 0.6) !important;
  background: #f1eee7 !important;
  color: #6f766f !important;
}

.profile-classification-bronze {
  border-color: rgba(198, 169, 107, 0.34) !important;
  background: #eee2cf !important;
  color: #806b48 !important;
}

.profile-classification-prata {
  border-color: rgba(185, 188, 179, 0.9) !important;
  background: #e2e4df !important;
  color: #68716a !important;
}

.profile-classification-ouro {
  border-color: rgba(198, 169, 107, 0.52) !important;
  background: #f2e7cf !important;
  color: #856c38 !important;
}

.profile-classification-vip {
  border-color: #c6a96b !important;
  background:
    linear-gradient(
      135deg,
      #c6a96b,
      #b39454
    ) !important;
  box-shadow: 0 6px 15px rgba(198, 169, 107, 0.2);
  color: #ffffff !important;
}

.profile-origin-badge {
  border-color: rgba(111, 122, 114, 0.25) !important;
  background: rgba(230, 224, 211, 0.55) !important;
  color: #657068 !important;
}

.patient-information-section {
  border-color: rgba(198, 169, 107, 0.25) !important;
  background:
    linear-gradient(
      135deg,
      #ffffff,
      #fbfaf6
    ) !important;
}

.patient-information-highlight {
  border-color: rgba(198, 169, 107, 0.38) !important;
  background:
    linear-gradient(
      135deg,
      rgba(230, 224, 211, 0.45),
      #ffffff
    ) !important;
}

.patient-data-grid-complete > div,
.patient-observation-card {
  border-color: rgba(185, 188, 179, 0.46) !important;
  background: #faf9f5 !important;
}

.patient-data-grid-complete > div:hover {
  border-color: rgba(198, 169, 107, 0.5) !important;
  background: #ffffff !important;
}

.patient-data-grid-complete > div > span:first-child {
  color: #7b817b !important;
}

.profile-edit-link {
  border-color: rgba(198, 169, 107, 0.52) !important;
  background:
    linear-gradient(
      135deg,
      #c6a96b,
      #b39454
    ) !important;
  color: #ffffff !important;
}

.profile-summary strong {
  color: #a57f3d !important;
}

.patient-avatar {
  background:
    linear-gradient(
      135deg,
      #c6a96b,
      #a9874d
    ) !important;
}

.patient-tabs button.active {
  border-color: rgba(198, 169, 107, 0.5) !important;
  background:
    linear-gradient(
      135deg,
      #c6a96b,
      #ad894b
    ) !important;
  color: #ffffff !important;
}

/* MARCELLA_PERFIL_PALETA_FIM */
'@

$PadraoMarcador = (
    [regex]::Escape($InicioMarcador) +
    ".*?" +
    [regex]::Escape($FimMarcador)
)

if (
    [regex]::IsMatch(
        $CssAtual,
        $PadraoMarcador,
        [System.Text.RegularExpressions.RegexOptions]::Singleline
    )
) {
    $CssAtualizado = [regex]::Replace(
        $CssAtual,
        $PadraoMarcador,
        $CssPaleta,
        [System.Text.RegularExpressions.RegexOptions]::Singleline
    )
}
else {
    $CssAtualizado = (
        $CssAtual.TrimEnd() +
        "`r`n`r`n" +
        $CssPaleta +
        "`r`n"
    )
}

Salvar-Utf8SemBom `
    -Caminho $ArquivoCss `
    -Conteudo $CssAtualizado

Write-Host "Paleta oficial aplicada." -ForegroundColor Green
Write-Host "Os fundos pretos foram removidos." -ForegroundColor Green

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

Write-Host "Textos e cores corrigidos com sucesso." -ForegroundColor Green
Write-Host ""
Write-Host "Paleta utilizada:" -ForegroundColor Cyan
Write-Host "  - Verde acinzentado: #6f7a72"
Write-Host "  - Cinza claro: #b9bcb3"
Write-Host "  - Off-white: #e6e0d3"
Write-Host "  - Dourado: #c6a96b"
Write-Host "  - Branco: #ffffff"
Write-Host ""
Write-Host "Backup:" -ForegroundColor Cyan
Write-Host $PastaBackup
Write-Host ""
Write-Host "Atualize o navegador com Ctrl + F5." -ForegroundColor Yellow