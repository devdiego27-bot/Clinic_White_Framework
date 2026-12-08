$ErrorActionPreference = "Stop"

$Projeto = Split-Path -Parent $PSScriptRoot

$Frontend = Join-Path $Projeto "frontend"

$ArquivoTipos = Join-Path `
    $Frontend `
    "src\types\paciente.ts"

$ArquivoPagina = Join-Path `
    $Frontend `
    "src\pages\Pacientes\index.tsx"

$ArquivoCss = Join-Path `
    $Frontend `
    "src\pages\Pacientes\pacientes.css"

$DataBackup = Get-Date -Format "yyyy-MM-dd_HH-mm-ss"

$PastaBackup = Join-Path `
    $Projeto `
    "backups\formulario-estrategico-pacientes\$DataBackup"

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

Confirmar-Arquivo -Caminho $ArquivoTipos
Confirmar-Arquivo -Caminho $ArquivoPagina
Confirmar-Arquivo -Caminho $ArquivoCss

Write-Host "Arquivos localizados corretamente." -ForegroundColor Green

Mostrar-Etapa -Mensagem "2. CRIANDO BACKUP"

New-Item `
    -ItemType Directory `
    -Path $PastaBackup `
    -Force |
    Out-Null

Copy-Item `
    -LiteralPath $ArquivoTipos `
    -Destination (Join-Path $PastaBackup "paciente.ts") `
    -Force

Copy-Item `
    -LiteralPath $ArquivoPagina `
    -Destination (Join-Path $PastaBackup "Pacientes-index.tsx") `
    -Force

Copy-Item `
    -LiteralPath $ArquivoCss `
    -Destination (Join-Path $PastaBackup "pacientes.css") `
    -Force

Write-Host "Backup criado em:" -ForegroundColor Green
Write-Host $PastaBackup -ForegroundColor White

Mostrar-Etapa -Mensagem "3. ATUALIZANDO OS TIPOS TYPESCRIPT"

$ConteudoTipos = @'
export type StatusPaciente =
  | "ATIVO"
  | "INATIVO"
  | "PERDIDO";

export type ClassificacaoPaciente =
  | "PADRAO"
  | "BRONZE"
  | "PRATA"
  | "OURO"
  | "VIP";

export type PreferenciaContatoPaciente =
  | "WHATSAPP"
  | "TELEFONE"
  | "EMAIL"
  | "INSTAGRAM"
  | "NAO_CONTATAR";

export interface OrigemPacienteResumo {
  id: string;
  nome: string;
  codigo: string | null;
  grupo: string;
  canal: string | null;
}

export interface ResponsavelAtendimentoResumo {
  id: string;
  nome: string;
  email: string;
  perfil:
    | "ADMIN"
    | "RECEPCAO"
    | "PROFISSIONAL"
    | "FINANCEIRO";
}

export interface OpcoesPacienteCadastro {
  origens: OrigemPacienteResumo[];
  profissionais: ResponsavelAtendimentoResumo[];
}

export interface Paciente {
  id: string;

  nome: string | null;
  cpf: string | null;
  rg: string | null;
  dataNascimento: string | null;

  sexo: string | null;
  telefone: string | null;
  whatsapp: string | null;
  email: string | null;
  instagram: string | null;
  profissao: string | null;
  estadoCivil: string | null;

  cep: string | null;
  rua: string | null;
  numero: string | null;
  bairro: string | null;
  cidade: string | null;
  estado: string | null;
  complemento: string | null;

  statusPaciente: StatusPaciente;
  classificacaoPaciente: ClassificacaoPaciente;

  dataUltimoContato: string | null;
  dataPrevistaRetorno: string | null;

  autorizaContato: boolean;
  preferenciaContato: PreferenciaContatoPaciente;

  origemPacienteId: string | null;
  origemPaciente: OrigemPacienteResumo | null;

  indicadorNome: string | null;
  campanhaOrigem: string | null;
  observacaoOrigem: string | null;

  responsavelAtendimentoId: string | null;
  responsavelAtendimento:
    | ResponsavelAtendimentoResumo
    | null;

  nps: number | null;

  motivoInatividade: string | null;
  motivoPerda: string | null;

  observacoes: string | null;

  createdAt: string;
  updatedAt: string;
}

export interface PacienteFormData {
  nome: string;
  cpf: string;
  rg: string;
  dataNascimento: string;

  sexo: string;
  telefone: string;
  whatsapp: string;
  email: string;
  instagram: string;
  profissao: string;
  estadoCivil: string;

  cep: string;
  rua: string;
  numero: string;
  bairro: string;
  cidade: string;
  estado: string;
  complemento: string;

  statusPaciente: StatusPaciente;
  classificacaoPaciente: ClassificacaoPaciente;

  dataUltimoContato: string;
  dataPrevistaRetorno: string;

  autorizaContato: boolean;
  preferenciaContato: PreferenciaContatoPaciente;

  origemPacienteId: string;
  indicadorNome: string;
  campanhaOrigem: string;
  observacaoOrigem: string;

  responsavelAtendimentoId: string;

  nps: string;

  motivoInatividade: string;
  motivoPerda: string;

  observacoes: string;
}
'@

Salvar-Arquivo `
    -Caminho $ArquivoTipos `
    -Conteudo $ConteudoTipos

Write-Host "Tipos atualizados." -ForegroundColor Green

Mostrar-Etapa -Mensagem "4. ATUALIZANDO A PAGINA DE PACIENTES"

$ConteudoPagina = @'
import {
  type FormEvent,
  useEffect,
  useState,
} from "react";

import axios from "axios";

import {
  Link,
} from "react-router-dom";

import api from "../../services/api";

import type {
  ClassificacaoPaciente,
  OpcoesPacienteCadastro,
  Paciente,
  PacienteFormData,
  StatusPaciente,
} from "../../types/paciente";

import "./pacientes.css";

const nomesStatus: Record<
  StatusPaciente,
  string
> = {
  ATIVO: "Ativo",
  INATIVO: "Inativo",
  PERDIDO: "Perdido",
};

const nomesClassificacao: Record<
  ClassificacaoPaciente,
  string
> = {
  PADRAO: "Padrao",
  BRONZE: "Bronze",
  PRATA: "Prata",
  OURO: "Ouro",
  VIP: "VIP",
};

function criarFormularioInicial(): PacienteFormData {
  return {
    nome: "",
    cpf: "",
    rg: "",
    dataNascimento: "",

    sexo: "",
    telefone: "",
    whatsapp: "",
    email: "",
    instagram: "",
    profissao: "",
    estadoCivil: "",

    cep: "",
    rua: "",
    numero: "",
    bairro: "",
    cidade: "",
    estado: "",
    complemento: "",

    statusPaciente: "ATIVO",
    classificacaoPaciente: "PADRAO",

    dataUltimoContato: "",
    dataPrevistaRetorno: "",

    autorizaContato: true,
    preferenciaContato: "WHATSAPP",

    origemPacienteId: "",
    indicadorNome: "",
    campanhaOrigem: "",
    observacaoOrigem: "",

    responsavelAtendimentoId: "",

    nps: "",

    motivoInatividade: "",
    motivoPerda: "",

    observacoes: "",
  };
}

const opcoesIniciais: OpcoesPacienteCadastro = {
  origens: [],
  profissionais: [],
};

function Pacientes() {
  const [
    pacientes,
    setPacientes,
  ] =
    useState<Paciente[]>([]);

  const [
    opcoes,
    setOpcoes,
  ] =
    useState<OpcoesPacienteCadastro>(
      opcoesIniciais,
    );

  const [
    formulario,
    setFormulario,
  ] =
    useState<PacienteFormData>(
      criarFormularioInicial,
    );

  const [
    pacienteEmEdicao,
    setPacienteEmEdicao,
  ] =
    useState<string | null>(
      null,
    );

  const [
    pesquisa,
    setPesquisa,
  ] =
    useState("");

  const [
    filtroStatus,
    setFiltroStatus,
  ] =
    useState("");

  const [
    filtroClassificacao,
    setFiltroClassificacao,
  ] =
    useState("");

  const [
    filtroOrigem,
    setFiltroOrigem,
  ] =
    useState("");

  const [
    carregando,
    setCarregando,
  ] =
    useState(false);

  const [
    salvando,
    setSalvando,
  ] =
    useState(false);

  const [
    mensagem,
    setMensagem,
  ] =
    useState("");

  const [
    erro,
    setErro,
  ] =
    useState("");

  async function carregarOpcoes() {
    try {
      const response =
        await api.get<OpcoesPacienteCadastro>(
          "/pacientes/opcoes/cadastro",
        );

      setOpcoes(
        response.data,
      );
    } catch (error) {
      console.error(error);

      setErro(
        "Nao foi possivel carregar as opcoes do cadastro.",
      );
    }
  }

  async function carregarPacientes(
    termo = pesquisa,
    status = filtroStatus,
    classificacao =
      filtroClassificacao,
    origemPacienteId =
      filtroOrigem,
  ) {
    try {
      setCarregando(true);
      setErro("");

      const params: Record<
        string,
        string
      > = {};

      if (termo.trim()) {
        params.pesquisa =
          termo.trim();
      }

      if (status) {
        params.status =
          status;
      }

      if (classificacao) {
        params.classificacao =
          classificacao;
      }

      if (origemPacienteId) {
        params.origemPacienteId =
          origemPacienteId;
      }

      const response =
        await api.get<Paciente[]>(
          "/pacientes",
          {
            params,
          },
        );

      setPacientes(
        response.data,
      );
    } catch (error) {
      console.error(error);

      setErro(
        "Nao foi possivel carregar os pacientes.",
      );
    } finally {
      setCarregando(false);
    }
  }

  useEffect(() => {
    void Promise.all([
      carregarOpcoes(),
      carregarPacientes(
        "",
        "",
        "",
        "",
      ),
    ]);
  }, []);

  function alterarCampo<
    Campo extends keyof PacienteFormData,
  >(
    campo: Campo,
    valor: PacienteFormData[Campo],
  ) {
    setFormulario(
      (
        estadoAtual,
      ) => ({
        ...estadoAtual,
        [campo]: valor,
      }),
    );
  }

  function limparFormulario() {
    setFormulario(
      criarFormularioInicial(),
    );

    setPacienteEmEdicao(
      null,
    );

    setErro("");
    setMensagem("");
  }

  async function salvarPaciente(
    event: FormEvent,
  ) {
    event.preventDefault();

    try {
      setSalvando(true);
      setErro("");
      setMensagem("");

      if (
        pacienteEmEdicao
      ) {
        await api.put(
          `/pacientes/${pacienteEmEdicao}`,
          formulario,
        );

        setMensagem(
          "Paciente atualizado com sucesso.",
        );
      } else {
        await api.post(
          "/pacientes",
          formulario,
        );

        setMensagem(
          "Paciente cadastrado com sucesso.",
        );
      }

      setFormulario(
        criarFormularioInicial(),
      );

      setPacienteEmEdicao(
        null,
      );

      await carregarPacientes();
    } catch (error) {
      console.error(error);

      if (
        axios.isAxiosError(
          error,
        )
      ) {
        setErro(
          error.response?.data?.erro ||
            "Nao foi possivel salvar o paciente.",
        );
      } else {
        setErro(
          "Nao foi possivel salvar o paciente.",
        );
      }
    } finally {
      setSalvando(false);
    }
  }

  function editarPaciente(
    paciente: Paciente,
  ) {
    setPacienteEmEdicao(
      paciente.id,
    );

    setFormulario({
      nome:
        paciente.nome ??
        "",

      cpf:
        paciente.cpf ??
        "",

      rg:
        paciente.rg ??
        "",

      dataNascimento:
        paciente.dataNascimento
          ? paciente.dataNascimento.slice(
              0,
              10,
            )
          : "",

      sexo:
        paciente.sexo ??
        "",

      telefone:
        paciente.telefone ??
        "",

      whatsapp:
        paciente.whatsapp ??
        "",

      email:
        paciente.email ??
        "",

      instagram:
        paciente.instagram ??
        "",

      profissao:
        paciente.profissao ??
        "",

      estadoCivil:
        paciente.estadoCivil ??
        "",

      cep:
        paciente.cep ??
        "",

      rua:
        paciente.rua ??
        "",

      numero:
        paciente.numero ??
        "",

      bairro:
        paciente.bairro ??
        "",

      cidade:
        paciente.cidade ??
        "",

      estado:
        paciente.estado ??
        "",

      complemento:
        paciente.complemento ??
        "",

      statusPaciente:
        paciente.statusPaciente,

      classificacaoPaciente:
        paciente.classificacaoPaciente,

      dataUltimoContato:
        paciente.dataUltimoContato
          ? paciente.dataUltimoContato.slice(
              0,
              10,
            )
          : "",

      dataPrevistaRetorno:
        paciente.dataPrevistaRetorno
          ? paciente.dataPrevistaRetorno.slice(
              0,
              10,
            )
          : "",

      autorizaContato:
        paciente.autorizaContato,

      preferenciaContato:
        paciente.preferenciaContato,

      origemPacienteId:
        paciente.origemPacienteId ??
        "",

      indicadorNome:
        paciente.indicadorNome ??
        "",

      campanhaOrigem:
        paciente.campanhaOrigem ??
        "",

      observacaoOrigem:
        paciente.observacaoOrigem ??
        "",

      responsavelAtendimentoId:
        paciente.responsavelAtendimentoId ??
        "",

      nps:
        paciente.nps === null
          ? ""
          : String(
              paciente.nps,
            ),

      motivoInatividade:
        paciente.motivoInatividade ??
        "",

      motivoPerda:
        paciente.motivoPerda ??
        "",

      observacoes:
        paciente.observacoes ??
        "",
    });

    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  }

  async function excluirPaciente(
    paciente: Paciente,
  ) {
    const nomePaciente =
      paciente.nome ||
      "este paciente";

    const confirmou =
      window.confirm(
        `Tem certeza que deseja excluir ${nomePaciente}?`,
      );

    if (!confirmou) {
      return;
    }

    try {
      setErro("");
      setMensagem("");

      await api.delete(
        `/pacientes/${paciente.id}`,
      );

      setMensagem(
        "Paciente excluido com sucesso.",
      );

      if (
        pacienteEmEdicao ===
        paciente.id
      ) {
        limparFormulario();
      }

      await carregarPacientes();
    } catch (error) {
      console.error(error);

      setErro(
        "Nao foi possivel excluir o paciente.",
      );
    }
  }

  function pesquisarPacientes(
    event: FormEvent,
  ) {
    event.preventDefault();

    void carregarPacientes();
  }

  function limparFiltros() {
    setPesquisa("");
    setFiltroStatus("");
    setFiltroClassificacao("");
    setFiltroOrigem("");

    void carregarPacientes(
      "",
      "",
      "",
      "",
    );
  }

  function formatarData(
    data: string | null,
  ) {
    if (!data) {
      return "Nao informada";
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

  return (
    <main className="pacientes-page">
      <header className="page-header">
        <div>
          <span className="page-eyebrow">
            Gestao de relacionamento
          </span>

          <h1>Pacientes</h1>

          <p>
            Cadastro clinico, relacionamento,
            origem e fidelizacao dos pacientes.
          </p>
        </div>

        <div className="header-counter">
          <strong>
            {pacientes.length}
          </strong>

          <span>
            pacientes encontrados
          </span>
        </div>
      </header>

      {mensagem && (
        <div className="alert alert-success">
          {mensagem}
        </div>
      )}

      {erro && (
        <div className="alert alert-error">
          {erro}
        </div>
      )}

      <section className="patient-form-card">
        <div className="section-title">
          <div>
            <h2>
              {pacienteEmEdicao
                ? "Editar paciente"
                : "Novo paciente"}
            </h2>

            <p>
              Os campos podem ser preenchidos
              conforme as informacoes disponiveis.
            </p>
          </div>

          {pacienteEmEdicao && (
            <button
              type="button"
              className="button button-secondary"
              onClick={
                limparFormulario
              }
            >
              Cancelar edicao
            </button>
          )}
        </div>

        <form
          onSubmit={
            salvarPaciente
          }
        >
          <div className="patient-form-section">
            <div className="patient-form-section-title">
              <span>01</span>

              <div>
                <h3>
                  Dados pessoais
                </h3>

                <p>
                  Identificacao principal do paciente.
                </p>
              </div>
            </div>

            <div className="form-grid">
              <label className="field field-large">
                <span>Nome</span>

                <input
                  value={
                    formulario.nome
                  }
                  onChange={(
                    event,
                  ) =>
                    alterarCampo(
                      "nome",
                      event.target.value,
                    )
                  }
                  placeholder="Nome completo"
                />
              </label>

              <label className="field">
                <span>CPF</span>

                <input
                  value={
                    formulario.cpf
                  }
                  onChange={(
                    event,
                  ) =>
                    alterarCampo(
                      "cpf",
                      event.target.value,
                    )
                  }
                  placeholder="000.000.000-00"
                />
              </label>

              <label className="field">
                <span>RG</span>

                <input
                  value={
                    formulario.rg
                  }
                  onChange={(
                    event,
                  ) =>
                    alterarCampo(
                      "rg",
                      event.target.value,
                    )
                  }
                  placeholder="Numero do RG"
                />
              </label>

              <label className="field">
                <span>
                  Data de nascimento
                </span>

                <input
                  type="date"
                  value={
                    formulario.dataNascimento
                  }
                  onChange={(
                    event,
                  ) =>
                    alterarCampo(
                      "dataNascimento",
                      event.target.value,
                    )
                  }
                />
              </label>

              <label className="field">
                <span>Sexo</span>

                <select
                  value={
                    formulario.sexo
                  }
                  onChange={(
                    event,
                  ) =>
                    alterarCampo(
                      "sexo",
                      event.target.value,
                    )
                  }
                >
                  <option value="">
                    Nao informado
                  </option>

                  <option value="Feminino">
                    Feminino
                  </option>

                  <option value="Masculino">
                    Masculino
                  </option>

                  <option value="Outro">
                    Outro
                  </option>

                  <option value="Prefere nao informar">
                    Prefere nao informar
                  </option>
                </select>
              </label>

              <label className="field">
                <span>
                  Estado civil
                </span>

                <select
                  value={
                    formulario.estadoCivil
                  }
                  onChange={(
                    event,
                  ) =>
                    alterarCampo(
                      "estadoCivil",
                      event.target.value,
                    )
                  }
                >
                  <option value="">
                    Nao informado
                  </option>

                  <option value="Solteiro(a)">
                    Solteiro(a)
                  </option>

                  <option value="Casado(a)">
                    Casado(a)
                  </option>

                  <option value="Divorciado(a)">
                    Divorciado(a)
                  </option>

                  <option value="Viuvo(a)">
                    Viuvo(a)
                  </option>

                  <option value="Uniao estavel">
                    Uniao estavel
                  </option>
                </select>
              </label>

              <label className="field">
                <span>Profissao</span>

                <input
                  value={
                    formulario.profissao
                  }
                  onChange={(
                    event,
                  ) =>
                    alterarCampo(
                      "profissao",
                      event.target.value,
                    )
                  }
                  placeholder="Profissao"
                />
              </label>
            </div>
          </div>

          <div className="patient-form-section patient-form-section-highlight">
            <div className="patient-form-section-title">
              <span>02</span>

              <div>
                <h3>
                  Relacionamento e CRM
                </h3>

                <p>
                  Dados utilizados no Dashboard de Pacientes.
                </p>
              </div>
            </div>

            <div className="form-grid">
              <label className="field">
                <span>
                  Status do paciente
                </span>

                <select
                  value={
                    formulario.statusPaciente
                  }
                  onChange={(
                    event,
                  ) =>
                    alterarCampo(
                      "statusPaciente",
                      event.target
                        .value as StatusPaciente,
                    )
                  }
                >
                  <option value="ATIVO">
                    Ativo
                  </option>

                  <option value="INATIVO">
                    Inativo
                  </option>

                  <option value="PERDIDO">
                    Perdido
                  </option>
                </select>
              </label>

              <label className="field">
                <span>
                  Classificacao
                </span>

                <select
                  value={
                    formulario.classificacaoPaciente
                  }
                  onChange={(
                    event,
                  ) =>
                    alterarCampo(
                      "classificacaoPaciente",
                      event.target
                        .value as ClassificacaoPaciente,
                    )
                  }
                >
                  <option value="PADRAO">
                    Padrao
                  </option>

                  <option value="BRONZE">
                    Bronze
                  </option>

                  <option value="PRATA">
                    Prata
                  </option>

                  <option value="OURO">
                    Ouro
                  </option>

                  <option value="VIP">
                    VIP
                  </option>
                </select>
              </label>

              <label className="field">
                <span>
                  Responsavel pelo atendimento
                </span>

                <select
                  value={
                    formulario.responsavelAtendimentoId
                  }
                  onChange={(
                    event,
                  ) =>
                    alterarCampo(
                      "responsavelAtendimentoId",
                      event.target.value,
                    )
                  }
                >
                  <option value="">
                    Nao definido
                  </option>

                  {opcoes.profissionais.map(
                    (
                      profissional,
                    ) => (
                      <option
                        value={
                          profissional.id
                        }
                        key={
                          profissional.id
                        }
                      >
                        {profissional.nome}
                      </option>
                    ),
                  )}
                </select>
              </label>

              <label className="field">
                <span>
                  Ultimo contato
                </span>

                <input
                  type="date"
                  value={
                    formulario.dataUltimoContato
                  }
                  onChange={(
                    event,
                  ) =>
                    alterarCampo(
                      "dataUltimoContato",
                      event.target.value,
                    )
                  }
                />
              </label>

              <label className="field">
                <span>
                  Retorno previsto
                </span>

                <input
                  type="date"
                  value={
                    formulario.dataPrevistaRetorno
                  }
                  onChange={(
                    event,
                  ) =>
                    alterarCampo(
                      "dataPrevistaRetorno",
                      event.target.value,
                    )
                  }
                />
              </label>

              <label className="field">
                <span>
                  NPS de 0 a 10
                </span>

                <input
                  type="number"
                  min={0}
                  max={10}
                  step={1}
                  value={
                    formulario.nps
                  }
                  onChange={(
                    event,
                  ) =>
                    alterarCampo(
                      "nps",
                      event.target.value,
                    )
                  }
                  placeholder="Ex.: 10"
                />
              </label>

              {formulario.statusPaciente ===
                "INATIVO" && (
                <label className="field field-full">
                  <span>
                    Motivo da inatividade
                  </span>

                  <textarea
                    rows={3}
                    value={
                      formulario.motivoInatividade
                    }
                    onChange={(
                      event,
                    ) =>
                      alterarCampo(
                        "motivoInatividade",
                        event.target.value,
                      )
                    }
                    placeholder="Informe por que o paciente esta inativo"
                  />
                </label>
              )}

              {formulario.statusPaciente ===
                "PERDIDO" && (
                <label className="field field-full">
                  <span>
                    Motivo da perda
                  </span>

                  <textarea
                    rows={3}
                    value={
                      formulario.motivoPerda
                    }
                    onChange={(
                      event,
                    ) =>
                      alterarCampo(
                        "motivoPerda",
                        event.target.value,
                      )
                    }
                    placeholder="Informe o motivo da perda do paciente"
                  />
                </label>
              )}
            </div>
          </div>

          <div className="patient-form-section">
            <div className="patient-form-section-title">
              <span>03</span>

              <div>
                <h3>
                  Origem do paciente
                </h3>

                <p>
                  Canal, indicacao ou campanha de aquisicao.
                </p>
              </div>
            </div>

            <div className="form-grid">
              <label className="field">
                <span>
                  Origem
                </span>

                <select
                  value={
                    formulario.origemPacienteId
                  }
                  onChange={(
                    event,
                  ) =>
                    alterarCampo(
                      "origemPacienteId",
                      event.target.value,
                    )
                  }
                >
                  <option value="">
                    Nao informada
                  </option>

                  {opcoes.origens.map(
                    (
                      origem,
                    ) => (
                      <option
                        value={
                          origem.id
                        }
                        key={
                          origem.id
                        }
                      >
                        {origem.nome}
                      </option>
                    ),
                  )}
                </select>
              </label>

              <label className="field">
                <span>
                  Quem indicou
                </span>

                <input
                  value={
                    formulario.indicadorNome
                  }
                  onChange={(
                    event,
                  ) =>
                    alterarCampo(
                      "indicadorNome",
                      event.target.value,
                    )
                  }
                  placeholder="Nome de quem indicou"
                />
              </label>

              <label className="field">
                <span>
                  Campanha
                </span>

                <input
                  value={
                    formulario.campanhaOrigem
                  }
                  onChange={(
                    event,
                  ) =>
                    alterarCampo(
                      "campanhaOrigem",
                      event.target.value,
                    )
                  }
                  placeholder="Ex.: Semana do Botox"
                />
              </label>

              <label className="field field-full">
                <span>
                  Observacao da origem
                </span>

                <textarea
                  rows={3}
                  value={
                    formulario.observacaoOrigem
                  }
                  onChange={(
                    event,
                  ) =>
                    alterarCampo(
                      "observacaoOrigem",
                      event.target.value,
                    )
                  }
                  placeholder="Informacoes adicionais sobre a origem"
                />
              </label>
            </div>
          </div>

          <div className="patient-form-section">
            <div className="patient-form-section-title">
              <span>04</span>

              <div>
                <h3>
                  Contato
                </h3>

                <p>
                  Canais permitidos e preferencia do paciente.
                </p>
              </div>
            </div>

            <div className="form-grid">
              <label className="field">
                <span>Telefone</span>

                <input
                  value={
                    formulario.telefone
                  }
                  onChange={(
                    event,
                  ) =>
                    alterarCampo(
                      "telefone",
                      event.target.value,
                    )
                  }
                  placeholder="(00) 0000-0000"
                />
              </label>

              <label className="field">
                <span>WhatsApp</span>

                <input
                  value={
                    formulario.whatsapp
                  }
                  onChange={(
                    event,
                  ) =>
                    alterarCampo(
                      "whatsapp",
                      event.target.value,
                    )
                  }
                  placeholder="(00) 00000-0000"
                />
              </label>

              <label className="field field-large">
                <span>Email</span>

                <input
                  type="email"
                  value={
                    formulario.email
                  }
                  onChange={(
                    event,
                  ) =>
                    alterarCampo(
                      "email",
                      event.target.value,
                    )
                  }
                  placeholder="paciente@email.com"
                />
              </label>

              <label className="field">
                <span>Instagram</span>

                <input
                  value={
                    formulario.instagram
                  }
                  onChange={(
                    event,
                  ) =>
                    alterarCampo(
                      "instagram",
                      event.target.value,
                    )
                  }
                  placeholder="@usuario"
                />
              </label>

              <label className="field">
                <span>
                  Preferencia de contato
                </span>

                <select
                  value={
                    formulario.preferenciaContato
                  }
                  disabled={
                    !formulario.autorizaContato
                  }
                  onChange={(
                    event,
                  ) =>
                    alterarCampo(
                      "preferenciaContato",
                      event.target
                        .value as PacienteFormData["preferenciaContato"],
                    )
                  }
                >
                  <option value="WHATSAPP">
                    WhatsApp
                  </option>

                  <option value="TELEFONE">
                    Telefone
                  </option>

                  <option value="EMAIL">
                    Email
                  </option>

                  <option value="INSTAGRAM">
                    Instagram
                  </option>

                  <option value="NAO_CONTATAR">
                    Nao contatar
                  </option>
                </select>
              </label>

              <label className="patient-checkbox-card">
                <input
                  type="checkbox"
                  checked={
                    formulario.autorizaContato
                  }
                  onChange={(
                    event,
                  ) => {
                    const autorizado =
                      event.target.checked;

                    setFormulario(
                      (
                        estadoAtual,
                      ) => ({
                        ...estadoAtual,

                        autorizaContato:
                          autorizado,

                        preferenciaContato:
                          autorizado
                            ? estadoAtual
                                .preferenciaContato ===
                              "NAO_CONTATAR"
                              ? "WHATSAPP"
                              : estadoAtual
                                  .preferenciaContato
                            : "NAO_CONTATAR",
                      }),
                    );
                  }}
                />

                <div>
                  <strong>
                    Autoriza contato
                  </strong>

                  <span>
                    Permite mensagens e comunicacoes da clinica.
                  </span>
                </div>
              </label>
            </div>
          </div>

          <div className="patient-form-section">
            <div className="patient-form-section-title">
              <span>05</span>

              <div>
                <h3>
                  Endereco
                </h3>

                <p>
                  Localizacao utilizada nos indicadores por cidade.
                </p>
              </div>
            </div>

            <div className="form-grid">
              <label className="field">
                <span>CEP</span>

                <input
                  value={
                    formulario.cep
                  }
                  onChange={(
                    event,
                  ) =>
                    alterarCampo(
                      "cep",
                      event.target.value,
                    )
                  }
                  placeholder="00000-000"
                />
              </label>

              <label className="field field-large">
                <span>Rua</span>

                <input
                  value={
                    formulario.rua
                  }
                  onChange={(
                    event,
                  ) =>
                    alterarCampo(
                      "rua",
                      event.target.value,
                    )
                  }
                  placeholder="Rua ou avenida"
                />
              </label>

              <label className="field">
                <span>Numero</span>

                <input
                  value={
                    formulario.numero
                  }
                  onChange={(
                    event,
                  ) =>
                    alterarCampo(
                      "numero",
                      event.target.value,
                    )
                  }
                  placeholder="Numero"
                />
              </label>

              <label className="field">
                <span>Bairro</span>

                <input
                  value={
                    formulario.bairro
                  }
                  onChange={(
                    event,
                  ) =>
                    alterarCampo(
                      "bairro",
                      event.target.value,
                    )
                  }
                  placeholder="Bairro"
                />
              </label>

              <label className="field">
                <span>Cidade</span>

                <input
                  value={
                    formulario.cidade
                  }
                  onChange={(
                    event,
                  ) =>
                    alterarCampo(
                      "cidade",
                      event.target.value,
                    )
                  }
                  placeholder="Cidade"
                />
              </label>

              <label className="field">
                <span>Estado</span>

                <input
                  maxLength={2}
                  value={
                    formulario.estado
                  }
                  onChange={(
                    event,
                  ) =>
                    alterarCampo(
                      "estado",
                      event.target.value
                        .toUpperCase(),
                    )
                  }
                  placeholder="UF"
                />
              </label>

              <label className="field field-large">
                <span>Complemento</span>

                <input
                  value={
                    formulario.complemento
                  }
                  onChange={(
                    event,
                  ) =>
                    alterarCampo(
                      "complemento",
                      event.target.value,
                    )
                  }
                  placeholder="Apartamento, sala ou referencia"
                />
              </label>

              <label className="field field-full">
                <span>
                  Observacoes gerais
                </span>

                <textarea
                  rows={4}
                  value={
                    formulario.observacoes
                  }
                  onChange={(
                    event,
                  ) =>
                    alterarCampo(
                      "observacoes",
                      event.target.value,
                    )
                  }
                  placeholder="Informacoes adicionais sobre o paciente"
                />
              </label>
            </div>
          </div>

          <div className="form-actions">
            <button
              type="button"
              className="button button-secondary"
              onClick={
                limparFormulario
              }
            >
              Limpar
            </button>

            <button
              type="submit"
              className="button button-primary"
              disabled={
                salvando
              }
            >
              {salvando
                ? "Salvando..."
                : pacienteEmEdicao
                  ? "Atualizar paciente"
                  : "Cadastrar paciente"}
            </button>
          </div>
        </form>
      </section>

      <section className="patient-list-card">
        <div className="section-title">
          <div>
            <h2>
              Pacientes cadastrados
            </h2>

            <p>
              Pesquise e filtre os dados de relacionamento.
            </p>
          </div>
        </div>

        <form
          className="patient-filter-panel"
          onSubmit={
            pesquisarPacientes
          }
        >
          <label>
            <span>Pesquisa</span>

            <input
              value={
                pesquisa
              }
              onChange={(
                event,
              ) =>
                setPesquisa(
                  event.target.value,
                )
              }
              placeholder="Nome, CPF, telefone, email ou cidade"
            />
          </label>

          <label>
            <span>Status</span>

            <select
              value={
                filtroStatus
              }
              onChange={(
                event,
              ) =>
                setFiltroStatus(
                  event.target.value,
                )
              }
            >
              <option value="">
                Todos
              </option>

              <option value="ATIVO">
                Ativos
              </option>

              <option value="INATIVO">
                Inativos
              </option>

              <option value="PERDIDO">
                Perdidos
              </option>
            </select>
          </label>

          <label>
            <span>
              Classificacao
            </span>

            <select
              value={
                filtroClassificacao
              }
              onChange={(
                event,
              ) =>
                setFiltroClassificacao(
                  event.target.value,
                )
              }
            >
              <option value="">
                Todas
              </option>

              <option value="PADRAO">
                Padrao
              </option>

              <option value="BRONZE">
                Bronze
              </option>

              <option value="PRATA">
                Prata
              </option>

              <option value="OURO">
                Ouro
              </option>

              <option value="VIP">
                VIP
              </option>
            </select>
          </label>

          <label>
            <span>Origem</span>

            <select
              value={
                filtroOrigem
              }
              onChange={(
                event,
              ) =>
                setFiltroOrigem(
                  event.target.value,
                )
              }
            >
              <option value="">
                Todas
              </option>

              {opcoes.origens.map(
                (
                  origem,
                ) => (
                  <option
                    value={
                      origem.id
                    }
                    key={
                      origem.id
                    }
                  >
                    {origem.nome}
                  </option>
                ),
              )}
            </select>
          </label>

          <div className="patient-filter-actions">
            <button
              type="submit"
              className="button button-primary"
            >
              Aplicar filtros
            </button>

            <button
              type="button"
              className="button button-secondary"
              onClick={
                limparFiltros
              }
            >
              Limpar
            </button>
          </div>
        </form>

        {carregando ? (
          <div className="empty-state">
            Carregando pacientes...
          </div>
        ) : pacientes.length === 0 ? (
          <div className="empty-state">
            Nenhum paciente encontrado.
          </div>
        ) : (
          <div className="table-wrapper">
            <table className="strategic-patient-table">
              <thead>
                <tr>
                  <th>Paciente</th>
                  <th>Status</th>
                  <th>Classificacao</th>
                  <th>Origem</th>
                  <th>Contato</th>
                  <th>Retorno</th>
                  <th>Acoes</th>
                </tr>
              </thead>

              <tbody>
                {pacientes.map(
                  (
                    paciente,
                  ) => (
                    <tr
                      key={
                        paciente.id
                      }
                    >
                      <td>
                        <strong>
                          {paciente.nome ||
                            "Nome nao informado"}
                        </strong>

                        <small>
                          {paciente.cidade ||
                            paciente.email ||
                            "Sem localizacao informada"}
                        </small>
                      </td>

                      <td>
                        <span
                          className={`patient-status-badge patient-status-${paciente.statusPaciente.toLowerCase()}`}
                        >
                          {
                            nomesStatus[
                              paciente.statusPaciente
                            ]
                          }
                        </span>
                      </td>

                      <td>
                        <span
                          className={`patient-classification-badge patient-classification-${paciente.classificacaoPaciente.toLowerCase()}`}
                        >
                          {
                            nomesClassificacao[
                              paciente.classificacaoPaciente
                            ]
                          }
                        </span>
                      </td>

                      <td>
                        {paciente
                          .origemPaciente
                          ?.nome ||
                          "Nao informada"}
                      </td>

                      <td>
                        {paciente.whatsapp ||
                          paciente.telefone ||
                          paciente.email ||
                          "Nao informado"}
                      </td>

                      <td>
                        {formatarData(
                          paciente.dataPrevistaRetorno,
                        )}
                      </td>

                      <td>
                        <div className="table-actions">
                          <Link
                            to={`/pacientes/${paciente.id}`}
                            className="action-button view-button"
                          >
                            Abrir
                          </Link>

                          <button
                            type="button"
                            className="action-button edit-button"
                            onClick={() =>
                              editarPaciente(
                                paciente,
                              )
                            }
                          >
                            Editar
                          </button>

                          <button
                            type="button"
                            className="action-button delete-button"
                            onClick={() =>
                              excluirPaciente(
                                paciente,
                              )
                            }
                          >
                            Excluir
                          </button>
                        </div>
                      </td>
                    </tr>
                  ),
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}

export default Pacientes;
'@

Salvar-Arquivo `
    -Caminho $ArquivoPagina `
    -Conteudo $ConteudoPagina

Write-Host "Pagina de pacientes atualizada." -ForegroundColor Green

Mostrar-Etapa -Mensagem "5. ADICIONANDO OS NOVOS ESTILOS"

$CssAtual = [System.IO.File]::ReadAllText(
    $ArquivoCss
)

$MarcadorCss = "INTEGRACAO_FORMULARIO_ESTRATEGICO_PACIENTES"

if (-not $CssAtual.Contains($MarcadorCss)) {
    $CssAdicional = @'

/* INTEGRACAO_FORMULARIO_ESTRATEGICO_PACIENTES */

.patient-form-section {
  margin-top: 26px;
  padding: 25px;
  border: 1px solid #ece7dc;
  border-radius: 20px;
  background: #ffffff;
}

.patient-form-section-highlight {
  border-color: rgba(198, 169, 107, 0.38);
  background:
    linear-gradient(
      135deg,
      rgba(198, 169, 107, 0.09),
      rgba(255, 255, 255, 0.96)
    );
}

.patient-form-section-title {
  display: flex;
  align-items: center;
  gap: 13px;
  margin-bottom: 22px;
}

.patient-form-section-title > span {
  display: flex;
  width: 38px;
  height: 38px;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  border-radius: 12px;
  background: #25231f;
  color: #d9bd83;
  font-size: 11px;
  font-weight: 850;
}

.patient-form-section-title h3 {
  margin: 0;
  color: #292723;
  font-size: 17px;
}

.patient-form-section-title p {
  margin: 4px 0 0;
  color: #837d74;
  font-size: 12px;
}

.patient-checkbox-card {
  display: flex;
  min-height: 78px;
  align-items: center;
  gap: 13px;
  padding: 15px;
  border: 1px solid #e5dfd3;
  border-radius: 14px;
  background: #faf9f6;
  cursor: pointer;
}

.patient-checkbox-card input {
  width: 20px;
  height: 20px;
  flex-shrink: 0;
  accent-color: #a67d37;
}

.patient-checkbox-card strong {
  display: block;
  color: #34312c;
  font-size: 12px;
}

.patient-checkbox-card span {
  display: block;
  margin-top: 4px;
  color: #827c73;
  font-size: 10px;
  line-height: 1.5;
}

.patient-filter-panel {
  display: grid;
  grid-template-columns:
    minmax(220px, 1.5fr)
    repeat(3, minmax(150px, 1fr))
    auto;
  gap: 13px;
  align-items: end;
  margin-bottom: 24px;
  padding: 18px;
  border: 1px solid #ece7dc;
  border-radius: 17px;
  background: #faf9f6;
}

.patient-filter-panel label {
  min-width: 0;
}

.patient-filter-panel label > span {
  display: block;
  margin-bottom: 7px;
  color: #6f695f;
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

.patient-filter-panel input,
.patient-filter-panel select {
  width: 100%;
  height: 44px;
  padding: 0 12px;
  border: 1px solid #ded8cd;
  border-radius: 11px;
  outline: none;
  background: #ffffff;
  color: #34312c;
}

.patient-filter-panel input:focus,
.patient-filter-panel select:focus {
  border-color: #b6904d;
  box-shadow: 0 0 0 3px rgba(182, 144, 77, 0.11);
}

.patient-filter-actions {
  display: flex;
  gap: 8px;
}

.patient-filter-actions .button {
  white-space: nowrap;
}

.patient-status-badge,
.patient-classification-badge {
  display: inline-flex;
  min-height: 28px;
  align-items: center;
  justify-content: center;
  padding: 0 10px;
  border: 1px solid transparent;
  border-radius: 999px;
  font-size: 9px;
  font-weight: 850;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  white-space: nowrap;
}

.patient-status-ativo {
  border-color: rgba(43, 137, 83, 0.2);
  background: rgba(43, 137, 83, 0.1);
  color: #267343;
}

.patient-status-inativo {
  border-color: rgba(152, 120, 58, 0.2);
  background: rgba(177, 139, 68, 0.11);
  color: #82642f;
}

.patient-status-perdido {
  border-color: rgba(176, 68, 68, 0.2);
  background: rgba(176, 68, 68, 0.1);
  color: #963d3d;
}

.patient-classification-padrao {
  border-color: #dfdbd3;
  background: #f3f1ed;
  color: #666159;
}

.patient-classification-bronze {
  border-color: rgba(151, 98, 52, 0.25);
  background: rgba(151, 98, 52, 0.1);
  color: #85532c;
}

.patient-classification-prata {
  border-color: rgba(112, 120, 129, 0.24);
  background: rgba(112, 120, 129, 0.1);
  color: #59616a;
}

.patient-classification-ouro {
  border-color: rgba(181, 137, 44, 0.28);
  background: rgba(199, 154, 58, 0.12);
  color: #8d6a20;
}

.patient-classification-vip {
  border-color: rgba(86, 61, 126, 0.25);
  background: rgba(86, 61, 126, 0.1);
  color: #573d7b;
}

.strategic-patient-table td small {
  display: block;
  margin-top: 4px;
  color: #8a847c;
  font-size: 10px;
}

.field select:disabled {
  cursor: not-allowed;
  background: #efede8;
  color: #928c83;
}

@media (max-width: 1250px) {
  .patient-filter-panel {
    grid-template-columns:
      repeat(2, minmax(0, 1fr));
  }

  .patient-filter-actions {
    grid-column: 1 / -1;
  }
}

@media (max-width: 720px) {
  .patient-form-section {
    padding: 18px;
  }

  .patient-filter-panel {
    grid-template-columns: 1fr;
  }

  .patient-filter-actions {
    grid-column: auto;
    flex-direction: column;
  }

  .patient-filter-actions .button {
    width: 100%;
  }
}
'@

    $NovoCss = (
        $CssAtual.TrimEnd() +
        "`r`n" +
        $CssAdicional +
        "`r`n"
    )

    Salvar-Arquivo `
        -Caminho $ArquivoCss `
        -Conteudo $NovoCss

    Write-Host "Novos estilos adicionados." -ForegroundColor Green
}
else {
    Write-Host "Os estilos estrategicos ja estavam instalados." -ForegroundColor Yellow
}

Push-Location $Frontend

try {
    Executar-Comando `
        -Titulo "6. EXECUTANDO O BUILD DO FRONTEND" `
        -Executavel "npm.cmd" `
        -Argumentos @(
            "run",
            "build"
        )
}
finally {
    Pop-Location
}

Mostrar-Etapa -Mensagem "FORMULARIO ESTRATEGICO IMPLEMENTADO"

Write-Host "Implementacao concluida com sucesso." -ForegroundColor Green
Write-Host ""
Write-Host "Campos adicionados ao formulario:" -ForegroundColor Cyan
Write-Host "  - Status"
Write-Host "  - Classificacao"
Write-Host "  - Responsavel"
Write-Host "  - Ultimo contato"
Write-Host "  - Retorno previsto"
Write-Host "  - NPS"
Write-Host "  - Origem"
Write-Host "  - Indicacao"
Write-Host "  - Campanha"
Write-Host "  - Autorizacao de contato"
Write-Host "  - Preferencia de contato"
Write-Host "  - Motivos de inatividade e perda"
Write-Host ""
Write-Host "Backup:" -ForegroundColor Cyan
Write-Host $PastaBackup
Write-Host ""
Write-Host "Atualize a pagina do sistema em:" -ForegroundColor Yellow
Write-Host "http://localhost:5173/pacientes"