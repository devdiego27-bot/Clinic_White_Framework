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
    "backups\perfil-estrategico-paciente\$DataBackup"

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
        throw "Arquivo não encontrado: $Caminho"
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

function Executar-Comando {
    param(
        [string]$Titulo,
        [string]$Executavel,
        [string[]]$Argumentos
    )

    Mostrar-Etapa -Mensagem $Titulo

    & $Executavel @Argumentos

    if ($LASTEXITCODE -ne 0) {
        throw "O comando '$Executavel $($Argumentos -join ' ')' terminou com código $LASTEXITCODE."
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

Mostrar-Etapa -Mensagem "3. ATUALIZANDO O PERFIL DO PACIENTE"

$ConteudoPagina = @'
import {
  useEffect,
  useState,
} from "react";

import {
  Link,
  useParams,
} from "react-router-dom";

import api from "../../services/api";

import type {
  Anamnese,
} from "../../types/anamnese";

import type {
  EvolucaoClinica,
} from "../../types/evolucao";

import type {
  Paciente,
} from "../../types/paciente";

import FotosPaciente from "./FotosPaciente";
import OrcamentosPaciente from "./OrcamentosPaciente";
import DocumentosPaciente from "./DocumentosPaciente";
import FinanceiroPaciente from "./FinanceiroPaciente";
import AnamnesePaciente from "./AnamnesePaciente";
import ProntuarioPaciente from "./ProntuarioPaciente";

import "./paciente-detalhes.css";
import "./prontuario.css";

type Aba =
  | "dados"
  | "anamnese"
  | "prontuario"
  | "fotos"
  | "orcamentos"
  | "documentos"
  | "financeiro";

const nomesStatus: Record<
  Paciente["statusPaciente"],
  string
> = {
  ATIVO: "Ativo",
  INATIVO: "Inativo",
  PERDIDO: "Perdido",
};

const nomesClassificacao: Record<
  Paciente["classificacaoPaciente"],
  string
> = {
  PADRAO: "Padrão",
  BRONZE: "Bronze",
  PRATA: "Prata",
  OURO: "Ouro",
  VIP: "VIP",
};

const nomesPreferenciaContato: Record<
  Paciente["preferenciaContato"],
  string
> = {
  WHATSAPP: "WhatsApp",
  TELEFONE: "Telefone",
  EMAIL: "E-mail",
  INSTAGRAM: "Instagram",
  NAO_CONTATAR: "Não contatar",
};

function PacienteDetalhes() {
  const { id } = useParams<{
    id: string;
  }>();

  const [
    paciente,
    setPaciente,
  ] =
    useState<Paciente | null>(
      null,
    );

  const [
    anamneses,
    setAnamneses,
  ] =
    useState<Anamnese[]>([]);

  const [
    evolucoes,
    setEvolucoes,
  ] =
    useState<EvolucaoClinica[]>([]);

  const [
    abaAtiva,
    setAbaAtiva,
  ] =
    useState<Aba>("dados");

  const [
    carregando,
    setCarregando,
  ] =
    useState(true);

  const [
    erro,
    setErro,
  ] =
    useState("");

  async function carregarDados(
    mostrarCarregamento = true,
  ) {
    if (!id) {
      return;
    }

    try {
      if (mostrarCarregamento) {
        setCarregando(true);
      }

      setErro("");

      const [
        pacienteResponse,
        anamnesesResponse,
        evolucoesResponse,
      ] =
        await Promise.all([
          api.get<Paciente>(
            `/pacientes/${id}`,
          ),

          api.get<Anamnese[]>(
            `/pacientes/${id}/anamneses`,
          ),

          api.get<EvolucaoClinica[]>(
            `/pacientes/${id}/evolucoes`,
          ),
        ]);

      setPaciente(
        pacienteResponse.data,
      );

      setAnamneses(
        anamnesesResponse.data,
      );

      setEvolucoes(
        evolucoesResponse.data,
      );
    } catch (error) {
      console.error(error);

      setErro(
        "Não foi possível carregar os dados do paciente.",
      );
    } finally {
      if (mostrarCarregamento) {
        setCarregando(false);
      }
    }
  }

  useEffect(() => {
    void carregarDados();
  }, [id]);

  function formatarData(
    data:
      | string
      | null
      | undefined,
  ) {
    if (!data) {
      return "Não informada";
    }

    return new Intl.DateTimeFormat(
      "pt-BR",
      {
        timeZone: "UTC",
      },
    ).format(
      new Date(data),
    );
  }

  function formatarTexto(
    texto:
      | string
      | null
      | undefined,
  ) {
    const valor =
      String(
        texto || "",
      ).trim();

    return valor ||
      "Não informado";
  }

  function formatarEndereco() {
    if (!paciente) {
      return "Não informado";
    }

    const ruaNumero = [
      paciente.rua,
      paciente.numero,
    ]
      .filter(Boolean)
      .join(", ");

    return ruaNumero ||
      "Não informado";
  }

  function formatarCidadeEstado() {
    if (!paciente) {
      return "Não informado";
    }

    return [
      paciente.cidade,
      paciente.estado,
    ]
      .filter(Boolean)
      .join(" - ") ||
      "Não informado";
  }

  function formatarNps() {
    if (
      paciente?.nps === null ||
      paciente?.nps === undefined
    ) {
      return "Não avaliado";
    }

    return `${paciente.nps}/10`;
  }

  if (carregando) {
    return (
      <main className="patient-profile-page">
        <div className="profile-loading">
          Carregando paciente...
        </div>
      </main>
    );
  }

  if (!paciente) {
    return (
      <main className="patient-profile-page">
        <div className="profile-loading">
          Paciente não encontrado.
        </div>
      </main>
    );
  }

  return (
    <main className="patient-profile-page">
      <div className="profile-topbar">
        <Link
          to="/pacientes"
          className="back-link"
        >
          ← Voltar para pacientes
        </Link>
      </div>

      <header className="patient-profile-header">
        <div className="patient-avatar">
          {(paciente.nome || "P")
            .charAt(0)
            .toUpperCase()}
        </div>

        <div className="patient-profile-title">
          <span>
            Perfil do paciente
          </span>

          <h1>
            {paciente.nome ||
              "Nome não informado"}
          </h1>

          <p>
            {paciente.whatsapp ||
              paciente.telefone ||
              "Telefone não informado"}

            {" • "}

            {paciente.email ||
              "E-mail não informado"}
          </p>

          <div className="profile-header-badges">
            <span
              className={`profile-crm-badge profile-status-${paciente.statusPaciente.toLowerCase()}`}
            >
              {
                nomesStatus[
                  paciente.statusPaciente
                ]
              }
            </span>

            <span
              className={`profile-crm-badge profile-classification-${paciente.classificacaoPaciente.toLowerCase()}`}
            >
              {
                nomesClassificacao[
                  paciente.classificacaoPaciente
                ]
              }
            </span>

            {paciente.origemPaciente && (
              <span className="profile-crm-badge profile-origin-badge">
                Origem:{" "}
                {
                  paciente
                    .origemPaciente
                    .nome
                }
              </span>
            )}
          </div>
        </div>

        <div className="profile-summary-group">
          <div className="profile-summary">
            <strong>
              {anamneses.length}
            </strong>

            <span>
              Anamneses cadastradas
            </span>
          </div>

          <div className="profile-summary">
            <strong>
              {evolucoes.length}
            </strong>

            <span>
              Evoluções clínicas
            </span>
          </div>
        </div>
      </header>

      {erro && (
        <div className="profile-alert error">
          {erro}
        </div>
      )}

      <nav className="patient-tabs">
        <button
          type="button"
          className={
            abaAtiva === "dados"
              ? "active"
              : ""
          }
          onClick={() =>
            setAbaAtiva("dados")
          }
        >
          Dados
        </button>

        <button
          type="button"
          className={
            abaAtiva === "anamnese"
              ? "active"
              : ""
          }
          onClick={() =>
            setAbaAtiva("anamnese")
          }
        >
          Anamnese
        </button>

        <button
          type="button"
          className={
            abaAtiva === "prontuario"
              ? "active"
              : ""
          }
          onClick={() =>
            setAbaAtiva("prontuario")
          }
        >
          Prontuário
        </button>

        <button
          type="button"
          className={
            abaAtiva === "fotos"
              ? "active"
              : ""
          }
          onClick={() =>
            setAbaAtiva("fotos")
          }
        >
          Fotos
        </button>

        <button
          type="button"
          className={
            abaAtiva === "orcamentos"
              ? "active"
              : ""
          }
          onClick={() =>
            setAbaAtiva("orcamentos")
          }
        >
          Orçamentos
        </button>

        <button
          type="button"
          className={
            abaAtiva === "financeiro"
              ? "active"
              : ""
          }
          onClick={() =>
            setAbaAtiva("financeiro")
          }
        >
          Financeiro
        </button>

        <button
          type="button"
          className={
            abaAtiva === "documentos"
              ? "active"
              : ""
          }
          onClick={() =>
            setAbaAtiva("documentos")
          }
        >
          Documentos
        </button>
      </nav>

      {abaAtiva === "dados" && (
        <section className="profile-card patient-complete-profile">
          <div className="patient-profile-section-heading">
            <div>
              <span>
                Cadastro completo
              </span>

              <h2>
                Dados do paciente
              </h2>

              <p>
                Informações pessoais, relacionamento,
                origem, contato e endereço.
              </p>
            </div>

            <Link
              to="/pacientes"
              className="profile-edit-link"
            >
              Editar cadastro
            </Link>
          </div>

          <section className="patient-information-section">
            <div className="patient-information-title">
              <span>01</span>

              <div>
                <h3>
                  Identificação
                </h3>

                <p>
                  Dados pessoais e cadastrais.
                </p>
              </div>
            </div>

            <div className="patient-data-grid patient-data-grid-complete">
              <div>
                <span>Nome</span>

                <strong>
                  {formatarTexto(
                    paciente.nome,
                  )}
                </strong>
              </div>

              <div>
                <span>CPF</span>

                <strong>
                  {formatarTexto(
                    paciente.cpf,
                  )}
                </strong>
              </div>

              <div>
                <span>RG</span>

                <strong>
                  {formatarTexto(
                    paciente.rg,
                  )}
                </strong>
              </div>

              <div>
                <span>
                  Data de nascimento
                </span>

                <strong>
                  {formatarData(
                    paciente.dataNascimento,
                  )}
                </strong>
              </div>

              <div>
                <span>Sexo</span>

                <strong>
                  {formatarTexto(
                    paciente.sexo,
                  )}
                </strong>
              </div>

              <div>
                <span>Estado civil</span>

                <strong>
                  {formatarTexto(
                    paciente.estadoCivil,
                  )}
                </strong>
              </div>

              <div>
                <span>Profissão</span>

                <strong>
                  {formatarTexto(
                    paciente.profissao,
                  )}
                </strong>
              </div>

              <div>
                <span>
                  Cadastrado em
                </span>

                <strong>
                  {formatarData(
                    paciente.createdAt,
                  )}
                </strong>
              </div>
            </div>
          </section>

          <section className="patient-information-section patient-information-highlight">
            <div className="patient-information-title">
              <span>02</span>

              <div>
                <h3>
                  Relacionamento e CRM
                </h3>

                <p>
                  Informações utilizadas no
                  Dashboard de Pacientes.
                </p>
              </div>
            </div>

            <div className="patient-data-grid patient-data-grid-complete">
              <div>
                <span>
                  Status do paciente
                </span>

                <strong>
                  <span
                    className={`profile-data-badge profile-status-${paciente.statusPaciente.toLowerCase()}`}
                  >
                    {
                      nomesStatus[
                        paciente.statusPaciente
                      ]
                    }
                  </span>
                </strong>
              </div>

              <div>
                <span>
                  Classificação
                </span>

                <strong>
                  <span
                    className={`profile-data-badge profile-classification-${paciente.classificacaoPaciente.toLowerCase()}`}
                  >
                    {
                      nomesClassificacao[
                        paciente.classificacaoPaciente
                      ]
                    }
                  </span>
                </strong>
              </div>

              <div>
                <span>
                  Responsável pelo atendimento
                </span>

                <strong>
                  {formatarTexto(
                    paciente
                      .responsavelAtendimento
                      ?.nome,
                  )}
                </strong>
              </div>

              <div>
                <span>
                  Último contato
                </span>

                <strong>
                  {formatarData(
                    paciente.dataUltimoContato,
                  )}
                </strong>
              </div>

              <div>
                <span>
                  Retorno previsto
                </span>

                <strong>
                  {formatarData(
                    paciente.dataPrevistaRetorno,
                  )}
                </strong>
              </div>

              <div>
                <span>
                  NPS
                </span>

                <strong>
                  {formatarNps()}
                </strong>
              </div>

              {paciente.statusPaciente ===
                "INATIVO" && (
                <div className="patient-data-wide">
                  <span>
                    Motivo da inatividade
                  </span>

                  <strong>
                    {formatarTexto(
                      paciente.motivoInatividade,
                    )}
                  </strong>
                </div>
              )}

              {paciente.statusPaciente ===
                "PERDIDO" && (
                <div className="patient-data-wide">
                  <span>
                    Motivo da perda
                  </span>

                  <strong>
                    {formatarTexto(
                      paciente.motivoPerda,
                    )}
                  </strong>
                </div>
              )}
            </div>
          </section>

          <section className="patient-information-section">
            <div className="patient-information-title">
              <span>03</span>

              <div>
                <h3>
                  Origem e aquisição
                </h3>

                <p>
                  Canal pelo qual o paciente
                  conheceu a clínica.
                </p>
              </div>
            </div>

            <div className="patient-data-grid patient-data-grid-complete">
              <div>
                <span>
                  Origem do paciente
                </span>

                <strong>
                  {formatarTexto(
                    paciente
                      .origemPaciente
                      ?.nome,
                  )}
                </strong>
              </div>

              <div>
                <span>
                  Grupo da origem
                </span>

                <strong>
                  {formatarTexto(
                    paciente
                      .origemPaciente
                      ?.grupo,
                  )}
                </strong>
              </div>

              <div>
                <span>
                  Canal
                </span>

                <strong>
                  {formatarTexto(
                    paciente
                      .origemPaciente
                      ?.canal,
                  )}
                </strong>
              </div>

              <div>
                <span>
                  Quem indicou
                </span>

                <strong>
                  {formatarTexto(
                    paciente.indicadorNome,
                  )}
                </strong>
              </div>

              <div>
                <span>
                  Campanha
                </span>

                <strong>
                  {formatarTexto(
                    paciente.campanhaOrigem,
                  )}
                </strong>
              </div>

              <div className="patient-data-wide">
                <span>
                  Observação da origem
                </span>

                <strong>
                  {formatarTexto(
                    paciente.observacaoOrigem,
                  )}
                </strong>
              </div>
            </div>
          </section>

          <section className="patient-information-section">
            <div className="patient-information-title">
              <span>04</span>

              <div>
                <h3>
                  Contato e comunicação
                </h3>

                <p>
                  Telefones e permissões de contato.
                </p>
              </div>
            </div>

            <div className="patient-data-grid patient-data-grid-complete">
              <div>
                <span>Telefone</span>

                <strong>
                  {formatarTexto(
                    paciente.telefone,
                  )}
                </strong>
              </div>

              <div>
                <span>WhatsApp</span>

                <strong>
                  {formatarTexto(
                    paciente.whatsapp,
                  )}
                </strong>
              </div>

              <div>
                <span>E-mail</span>

                <strong>
                  {formatarTexto(
                    paciente.email,
                  )}
                </strong>
              </div>

              <div>
                <span>Instagram</span>

                <strong>
                  {formatarTexto(
                    paciente.instagram,
                  )}
                </strong>
              </div>

              <div>
                <span>
                  Autoriza contato
                </span>

                <strong>
                  {paciente.autorizaContato
                    ? "Sim"
                    : "Não"}
                </strong>
              </div>

              <div>
                <span>
                  Preferência de contato
                </span>

                <strong>
                  {
                    nomesPreferenciaContato[
                      paciente.preferenciaContato
                    ]
                  }
                </strong>
              </div>
            </div>
          </section>

          <section className="patient-information-section">
            <div className="patient-information-title">
              <span>05</span>

              <div>
                <h3>
                  Endereço
                </h3>

                <p>
                  Localização e dados residenciais.
                </p>
              </div>
            </div>

            <div className="patient-data-grid patient-data-grid-complete">
              <div>
                <span>CEP</span>

                <strong>
                  {formatarTexto(
                    paciente.cep,
                  )}
                </strong>
              </div>

              <div>
                <span>
                  Rua e número
                </span>

                <strong>
                  {formatarEndereco()}
                </strong>
              </div>

              <div>
                <span>Bairro</span>

                <strong>
                  {formatarTexto(
                    paciente.bairro,
                  )}
                </strong>
              </div>

              <div>
                <span>
                  Cidade e estado
                </span>

                <strong>
                  {formatarCidadeEstado()}
                </strong>
              </div>

              <div className="patient-data-wide">
                <span>Complemento</span>

                <strong>
                  {formatarTexto(
                    paciente.complemento,
                  )}
                </strong>
              </div>
            </div>
          </section>

          <section className="patient-information-section">
            <div className="patient-information-title">
              <span>06</span>

              <div>
                <h3>
                  Observações
                </h3>

                <p>
                  Informações gerais do cadastro.
                </p>
              </div>
            </div>

            <div className="patient-observation-card">
              {formatarTexto(
                paciente.observacoes,
              )}
            </div>
          </section>
        </section>
      )}

      {abaAtiva === "anamnese" && (
        <AnamnesePaciente
          paciente={paciente}
          onAnamnesesAtualizadas={
            setAnamneses
          }
        />
      )}

      {abaAtiva === "prontuario" && (
        <ProntuarioPaciente
          paciente={paciente}
          onEvolucoesAtualizadas={
            setEvolucoes
          }
        />
      )}

      {abaAtiva === "fotos" && (
        <FotosPaciente
          pacienteId={paciente.id}
        />
      )}

      {abaAtiva === "orcamentos" && (
        <OrcamentosPaciente
          paciente={paciente}
        />
      )}

      {abaAtiva === "financeiro" && (
        <FinanceiroPaciente
          pacienteId={paciente.id}
        />
      )}

      {abaAtiva === "documentos" && (
        <DocumentosPaciente
          paciente={paciente}
        />
      )}
    </main>
  );
}

export default PacienteDetalhes;
'@

Salvar-Utf8SemBom `
    -Caminho $ArquivoPagina `
    -Conteudo $ConteudoPagina

Write-Host "Página do perfil atualizada." -ForegroundColor Green

Mostrar-Etapa -Mensagem "4. PADRONIZANDO AS CORES E O DESIGN"

$CssAtual = [System.IO.File]::ReadAllText(
    $ArquivoCss
)

$CssNovo = @'
/* INTEGRACAO_DADOS_ESTRATEGICOS_PERFIL_INICIO */

.profile-header-badges {
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
  margin-top: 13px;
}

.profile-crm-badge,
.profile-data-badge {
  display: inline-flex;
  min-height: 27px;
  align-items: center;
  justify-content: center;
  padding: 0 10px;
  border: 1px solid rgba(198, 169, 107, 0.28);
  border-radius: 999px;
  background: #f6f1e7;
  color: #76591f;
  font-size: 9px;
  font-weight: 850;
  letter-spacing: 0.05em;
  text-transform: uppercase;
}

.profile-status-ativo {
  border-color: rgba(176, 139, 68, 0.34);
  background: #f4ead5;
  color: #73551f;
}

.profile-status-inativo {
  border-color: #d8d2c7;
  background: #efede8;
  color: #625d55;
}

.profile-status-perdido {
  border-color: rgba(55, 51, 45, 0.22);
  background: #e8e5df;
  color: #34312c;
}

.profile-classification-padrao {
  border-color: #dfd9ce;
  background: #f5f3ef;
  color: #6b655c;
}

.profile-classification-bronze {
  border-color: rgba(139, 91, 47, 0.28);
  background: #f1e6db;
  color: #79502d;
}

.profile-classification-prata {
  border-color: #d5d3ce;
  background: #eeedea;
  color: #5e5e5b;
}

.profile-classification-ouro {
  border-color: rgba(198, 169, 107, 0.44);
  background: #f7edd8;
  color: #856421;
}

.profile-classification-vip {
  border-color: #302d28;
  background: #25231f;
  color: #d9bd83;
}

.profile-origin-badge {
  border-color: rgba(198, 169, 107, 0.25);
  background: rgba(255, 255, 255, 0.72);
  color: #76613a;
}

.patient-complete-profile {
  padding: 28px;
}

.patient-profile-section-heading {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 20px;
  margin-bottom: 25px;
}

.patient-profile-section-heading > div > span {
  display: block;
  margin-bottom: 5px;
  color: #a27a35;
  font-size: 9px;
  font-weight: 850;
  letter-spacing: 0.14em;
  text-transform: uppercase;
}

.patient-profile-section-heading h2 {
  margin: 0;
  color: #24221e;
  font-size: 24px;
}

.patient-profile-section-heading p {
  margin: 7px 0 0;
  color: #837c72;
  font-size: 12px;
}

.profile-edit-link {
  display: inline-flex;
  min-height: 40px;
  align-items: center;
  justify-content: center;
  padding: 0 17px;
  border: 1px solid rgba(198, 169, 107, 0.32);
  border-radius: 11px;
  background:
    linear-gradient(
      135deg,
      #c6a96b,
      #a57c37
    );
  box-shadow: 0 8px 20px rgba(143, 106, 49, 0.17);
  color: #ffffff;
  font-size: 11px;
  font-weight: 800;
  text-decoration: none;
  transition:
    transform 0.2s ease,
    box-shadow 0.2s ease;
}

.profile-edit-link:hover {
  box-shadow: 0 11px 25px rgba(143, 106, 49, 0.23);
  transform: translateY(-1px);
}

.patient-information-section {
  margin-top: 18px;
  padding: 22px;
  border: 1px solid #e8e1d5;
  border-radius: 18px;
  background:
    linear-gradient(
      135deg,
      #ffffff,
      #fcfbf8
    );
}

.patient-information-highlight {
  border-color: rgba(198, 169, 107, 0.34);
  background:
    linear-gradient(
      135deg,
      rgba(198, 169, 107, 0.09),
      rgba(255, 255, 255, 0.98)
    );
}

.patient-information-title {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 18px;
}

.patient-information-title > span {
  display: flex;
  width: 36px;
  height: 36px;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  border-radius: 11px;
  background: #25231f;
  color: #d9bd83;
  font-size: 10px;
  font-weight: 850;
}

.patient-information-title h3 {
  margin: 0;
  color: #282621;
  font-size: 15px;
}

.patient-information-title p {
  margin: 4px 0 0;
  color: #8c857b;
  font-size: 10px;
}

.patient-data-grid-complete {
  grid-template-columns:
    repeat(
      4,
      minmax(0, 1fr)
    );
}

.patient-data-grid-complete > div {
  min-height: 78px;
  border-color: #e7e0d5;
  background: #faf9f6;
}

.patient-data-grid-complete > div:hover {
  border-color: rgba(198, 169, 107, 0.38);
  background: #ffffff;
}

.patient-data-grid-complete > div > span:first-child {
  color: #8c8170;
}

.patient-data-grid-complete > div > strong {
  color: #26231f;
  line-height: 1.45;
  overflow-wrap: anywhere;
}

.patient-data-wide {
  grid-column: span 2;
}

.patient-observation-card {
  min-height: 82px;
  padding: 17px;
  border: 1px solid #e7e0d5;
  border-radius: 13px;
  background: #faf9f6;
  color: #3c3832;
  font-size: 12px;
  font-weight: 650;
  line-height: 1.7;
  white-space: pre-wrap;
}

@media (max-width: 1100px) {
  .patient-data-grid-complete {
    grid-template-columns:
      repeat(
        2,
        minmax(0, 1fr)
      );
  }
}

@media (max-width: 700px) {
  .patient-complete-profile {
    padding: 18px;
  }

  .patient-profile-section-heading {
    align-items: stretch;
    flex-direction: column;
  }

  .profile-edit-link {
    width: 100%;
  }

  .patient-information-section {
    padding: 17px;
  }

  .patient-data-grid-complete {
    grid-template-columns: 1fr;
  }

  .patient-data-wide {
    grid-column: span 1;
  }

  .profile-header-badges {
    justify-content: flex-start;
  }
}

/* INTEGRACAO_DADOS_ESTRATEGICOS_PERFIL_FIM */
'@

$PadraoCss =
    '(?ms)/\* INTEGRACAO_DADOS_ESTRATEGICOS_PERFIL_INICIO \*/.*?/\* INTEGRACAO_DADOS_ESTRATEGICOS_PERFIL_FIM \*/'

if (
    [regex]::IsMatch(
        $CssAtual,
        $PadraoCss
    )
) {
    $CssAtualizado = [regex]::Replace(
        $CssAtual,
        $PadraoCss,
        $CssNovo,
        1
    )
}
else {
    $CssAtualizado = (
        $CssAtual.TrimEnd() +
        "`r`n`r`n" +
        $CssNovo +
        "`r`n"
    )
}

Salvar-Utf8SemBom `
    -Caminho $ArquivoCss `
    -Conteudo $CssAtualizado

Write-Host "Cores e estilos atualizados." -ForegroundColor Green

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

Mostrar-Etapa -Mensagem "PERFIL DO PACIENTE ATUALIZADO"

Write-Host "Implementação concluída com sucesso." -ForegroundColor Green
Write-Host ""
Write-Host "Agora serão exibidos:" -ForegroundColor Cyan
Write-Host "  - Status do paciente"
Write-Host "  - Classificação"
Write-Host "  - Responsável pelo atendimento"
Write-Host "  - Último contato"
Write-Host "  - Retorno previsto"
Write-Host "  - NPS"
Write-Host "  - Origem, grupo e canal"
Write-Host "  - Quem indicou"
Write-Host "  - Campanha"
Write-Host "  - Preferência e autorização de contato"
Write-Host "  - Motivos de inatividade ou perda"
Write-Host "  - Endereço completo"
Write-Host "  - Observações"
Write-Host ""
Write-Host "Paleta utilizada:" -ForegroundColor Cyan
Write-Host "  - Branco"
Write-Host "  - Off-white"
Write-Host "  - Dourado"
Write-Host "  - Bege"
Write-Host "  - Preto"
Write-Host ""
Write-Host "Backup:" -ForegroundColor Cyan
Write-Host $PastaBackup
Write-Host ""
Write-Host "Atualize a página com Ctrl + F5." -ForegroundColor Yellow