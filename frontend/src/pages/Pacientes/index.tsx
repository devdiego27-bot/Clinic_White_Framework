import { criarControladorAvisos } from "../../utils/avisos";
import {
  type FormEvent,
  useEffect,
  useRef,
  useState,
} from "react";

import axios from "axios";

import {
  Link,
} from "react-router-dom";

import api from "../../services/api";

import {
  obterAreaAtivaArmazenada,
} from "../../services/auth-storage";

import type {
  AreaSistemaPaciente,
  ClassificacaoPaciente,
  OpcoesPacienteCadastro,
  Paciente,
  PacienteFormData,
  StatusPaciente,
} from "../../types/paciente";

import ProximoPasso from "../../components/FluxoModulos/ProximoPasso";
import { urlAgendaPaciente } from "../../utils/contexto-fluxo";
import { confirmarInterno } from "../../utils/dialogo-interno";
import { rotuloOpcaoArea } from "../../utils/area-sistema";
import {
  erroDataNascimento,
  normalizarTextoBusca,
} from "../../utils/busca-e-datas";
import {
  confirmarDescartarAlteracoes,
  formularioAlterado,
  useAlteracoesNaoSalvas,
} from "../../utils/use-alteracoes-nao-salvas";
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
  PADRAO: "Padrão",
  BRONZE: "Bronze",
  PRATA: "Prata",
  OURO: "Ouro",
  VIP: "VIP",
};

function criarFormularioInicial(): PacienteFormData {
  /*
   * O formulario de novo paciente ja nasce com a area ativa marcada:
   * e a mesma area que o header da API envia, entao o cadastro nasce
   * valido mesmo que o usuario nao toque nos checkboxes. Se nenhuma
   * area estiver armazenada, o backend usa o ambiente atual.
   */
  const areaAtiva =
    obterAreaAtivaArmazenada();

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

    /* PACIENTE_MULTIAREA_INTERFACE_V12 */
    areasAtendimento:
      areaAtiva
        ? [areaAtiva]
        : [],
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

  const [formularioBase, setFormularioBase] =
    useState<PacienteFormData>(criarFormularioInicial);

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
  // Sucesso × erro mutuamente exclusivos (varredura 12).
  const { mostrarSucesso: mostrarMensagem, mostrarErro } =
    criarControladorAvisos(setMensagem, setErro);

  // REDESIGN_PACIENTES_HOMOLOGACAO_V3
  const [
    formularioAberto,
    setFormularioAberto,
  ] =
    useState(false);

  // Erro dentro do drawer (ex.: nascimento futuro) recebe foco uma
  // vez, quando aparece — sem roubar o foco a cada tecla digitada.
  const erroFormularioRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (erro && formularioAberto) erroFormularioRef.current?.focus();
  }, [erro, formularioAberto]);
  // PACIENTES_LISTA_PREMIUM_V4
  const [cadastroRapido, setCadastroRapido] = useState(true);
  const [pacienteRecemCriado, setPacienteRecemCriado] = useState<{
    id: string;
    nome: string;
  } | null>(null);

  const [
    filtrosAvancadosAbertos,
    setFiltrosAvancadosAbertos,
  ] =
    useState(false);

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

      mostrarErro(
        "Não foi possível carregar as opções do cadastro.",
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
      mostrarErro("");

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

      mostrarErro(
        "Não foi possível carregar os pacientes.",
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

  function alternarAreaAtendimento(
    area:
      AreaSistemaPaciente,
  ) {
    setFormulario(
      (
        estadoAtual,
      ) => {
        const areasAtuais =
          estadoAtual
            .areasAtendimento ??
          [];

        const existe =
          areasAtuais.includes(
            area,
          );

        /*
         * Um paciente nunca pode
         * ficar sem area.
         */
        if (
          existe &&
          areasAtuais.length ===
            1
        ) {
          return estadoAtual;
        }

        return {
          ...estadoAtual,

          areasAtendimento:
            existe
              ? areasAtuais.filter(
                  (
                    item,
                  ) =>
                    item !==
                    area,
                )
              : [
                  ...areasAtuais,
                  area,
                ],
        };
      },
    );
  }

  function limparFormulario() {
    const inicial = criarFormularioInicial();
    setFormulario(inicial);
    setFormularioBase(inicial);

    setPacienteEmEdicao(
      null,
    );

    mostrarErro("");
    mostrarMensagem("");
  }

  function abrirNovoPaciente() {
    limparFormulario();
    setCadastroRapido(true);

    mostrarMensagem("");

    setFormularioAberto(
      true,
    );
  }

  const formularioSujo =
    formularioAberto &&
    !salvando &&
    formularioAlterado(formulario, formularioBase);
  useAlteracoesNaoSalvas(formularioSujo);

  async function fecharFormulario() {
    if (salvando) {
      return;
    }
    if (!(await confirmarDescartarAlteracoes("fechar o cadastro"))) {
      return;
    }
    setFormularioAberto(false);
    limparFormulario();
  }

  async function salvarPaciente(
    event: FormEvent,
  ) {
    event.preventDefault();

    if (!formulario.nome.trim()) {
      mostrarErro("Informe o nome completo do paciente.");
      return;
    }
    const erroNascimento = erroDataNascimento(formulario.dataNascimento);
    if (erroNascimento) {
      mostrarErro(erroNascimento);
      return;
    }

    // Possível duplicidade (varredura 10): mesmo nome (sem acento/
    // caixa) + mesmo telefone/WhatsApp já cadastrado avisa antes de
    // criar outro cadastro, com opção de continuar ou cancelar.
    if (!pacienteEmEdicao) {
      const digitos = (valor: string | null | undefined) =>
        String(valor ?? "").replace(/\D/g, "");
      const telefoneNovo = digitos(formulario.whatsapp || formulario.telefone);
      if (formulario.nome.trim() && telefoneNovo.length >= 8) {
        let candidatos: Paciente[] = pacientes;
        try {
          const busca = await api.get<Paciente[]>("/pacientes", {
            params: { pesquisa: formulario.nome.trim() },
          });
          if (Array.isArray(busca.data)) candidatos = busca.data;
        } catch {
          // Sem a busca, usa a lista já carregada na tela.
        }
        const duplicado = candidatos.find(
          (candidato) =>
            normalizarTextoBusca(candidato.nome) ===
              normalizarTextoBusca(formulario.nome) &&
            [candidato.whatsapp, candidato.telefone].some((telefone) => {
              const digitosCandidato = digitos(telefone);
              return (
                digitosCandidato.length >= 8 &&
                (digitosCandidato.endsWith(telefoneNovo.slice(-8)) ||
                  telefoneNovo.endsWith(digitosCandidato.slice(-8)))
              );
            }),
        );
        if (duplicado) {
          const continuar = await confirmarInterno({
            titulo: "Possível paciente duplicado",
            texto:
              `Já existe "${duplicado.nome}" com este telefone/WhatsApp. ` +
              "Criar outro cadastro com o mesmo nome e telefone pode duplicar o prontuário. Deseja cadastrar mesmo assim?",
            confirmar: "Cadastrar mesmo assim",
            cancelar: "Cancelar e conferir",
            perigo: true,
          });
          if (!continuar) return;
        }
      }
    }

    try {
      setSalvando(true);
      mostrarErro("");
      mostrarMensagem("");

      const dadosPaciente = {
        ...formulario,
        // Cadastro rápido: telefone copia para o WhatsApp.
        whatsapp: formulario.whatsapp.trim() || formulario.telefone.trim(),
      };

      if (
        pacienteEmEdicao
      ) {
        await api.put(
          `/pacientes/${pacienteEmEdicao}`,
          dadosPaciente,
        );

        mostrarMensagem(
          "Paciente atualizado com sucesso.",
        );
      } else {
        const resposta = await api.post<Paciente>(
          "/pacientes",
          dadosPaciente,
        );

        mostrarMensagem(
          "Paciente cadastrado com sucesso.",
        );
        if (resposta.data?.id) {
          setPacienteRecemCriado({
            id: resposta.data.id,
            nome: resposta.data.nome || formulario.nome,
          });
        }
      }

      const inicialAposSalvar = criarFormularioInicial();
      setFormulario(inicialAposSalvar);
      setFormularioBase(inicialAposSalvar);

      setPacienteEmEdicao(
        null,
      );

      setFormularioAberto(
        false,
      );

      await carregarPacientes();
    } catch (error) {
      console.error(error);

      if (
        axios.isAxiosError(
          error,
        )
      ) {
        mostrarErro(
          error.response?.data?.erro ||
            "Não foi possível salvar o paciente.",
        );
      } else {
        mostrarErro(
          "Não foi possível salvar o paciente.",
        );
      }
    } finally {
      setSalvando(false);
    }
  }

  function editarPaciente(
    paciente: Paciente,
  ) {
    setCadastroRapido(false);
    setPacienteEmEdicao(
      paciente.id,
    );

    const formularioEdicao: PacienteFormData = {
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

            areasAtendimento:
        (
          paciente
            .areasAtendimento ??
          []
        ).map(
          (
            item,
          ) =>
            item.areaSistema,
        ),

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
    };
    setFormulario(formularioEdicao);
    setFormularioBase(formularioEdicao);

    mostrarMensagem("");
    mostrarErro("");

    setFormularioAberto(
      true,
    );
  }

  async function excluirPaciente(
    paciente: Paciente,
  ) {
    const nomePaciente =
      paciente.nome ||
      "este paciente";

    const confirmou = await confirmarInterno({
      titulo: "Excluir este paciente?",
      texto: `Tem certeza que deseja excluir ${nomePaciente}?`,
      confirmar: "Excluir paciente",
      perigo: true,
    });

    if (!confirmou) {
      return;
    }

    try {
      mostrarErro("");
      mostrarMensagem("");

      await api.delete(
        `/pacientes/${paciente.id}`,
      );

      mostrarMensagem(
        "Paciente excluído com sucesso.",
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

      mostrarErro(
        "Não foi possível excluir o paciente.",
      );
    }
  }

  function pesquisarPacientes(
    event: FormEvent,
  ) {
    event.preventDefault();

    void carregarPacientes();
  }

  function aplicarStatusRapido(
    status: string,
  ) {
    setFiltroStatus(
      status,
    );

    void carregarPacientes(
      pesquisa,
      status,
      filtroClassificacao,
      filtroOrigem,
    );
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

  return (
    <main className="pacientes-page">
      <header className="page-header">
        <div>
          <span className="page-eyebrow">
            Gestão de relacionamento
          </span>

          <h1>Pacientes</h1>

          <p>
            Cadastro clínico, relacionamento,
            origem e fidelização dos pacientes.
          </p>
        </div>

        <button
          type="button"
          className="button button-primary patients-create-button"
          onClick={
            abrirNovoPaciente
          }
        >
          <span
            className="patients-create-plus"
            aria-hidden="true"
          >
            +
          </span>

          Novo paciente
        </button>
      </header>

      {mensagem && (
        <div role="status" className="alert alert-success">
          {mensagem}
        </div>
      )}

      {pacienteRecemCriado && (
        <ProximoPasso
          titulo="Próximo passo"
          descricao={`Paciente ${pacienteRecemCriado.nome} cadastrado. Agende a primeira consulta já com o paciente pré-selecionado.`}
          acoes={[
            {
              rotulo: "Agendar",
              principal: true,
              href: urlAgendaPaciente({
                pacienteId: pacienteRecemCriado.id,
                pacienteNome: pacienteRecemCriado.nome,
              }),
            },
            {
              rotulo: "Abrir ficha do paciente",
              href: `/pacientes/${pacienteRecemCriado.id}`,
            },
          ]}
        />
      )}

      {erro && !formularioAberto && (
        <div role="alert" className="alert alert-error">
          {erro}
        </div>
      )}

      {formularioAberto && (
        <div
          className="patient-form-backdrop"
          onMouseDown={
            fecharFormulario
          }
        >
          <aside
            className="patient-form-drawer"
            role="dialog"
            aria-modal="true"
            aria-label={
              pacienteEmEdicao
                ? "Editar paciente"
                : "Novo paciente"
            }
            onMouseDown={(
              event,
            ) =>
              event.stopPropagation()
            }
          >
            <section className="patient-form-card">
              {erro && (
                <div
                  role="alert"
                  className="alert alert-error"
                  tabIndex={-1}
                  ref={erroFormularioRef}
                >
                  {erro}
                </div>
              )}
              <button
                type="button"
                className="patient-form-close"
                onClick={
                  fecharFormulario
                }
                aria-label="Fechar cadastro"
              >
                ×
              </button>
        <div className="section-title">
          <div>
            <h2>
              {pacienteEmEdicao
                ? "Editar paciente"
                : "Novo paciente"}
            </h2>

            <p>
              Os campos podem ser preenchidos
              conforme as informações disponíveis.
            </p>
          </div>

          {pacienteEmEdicao && (
            <button
              type="button"
              className="button button-secondary"
              onClick={
                fecharFormulario
              }
            >
              Cancelar edição
            </button>
          )}
        </div>

        {!pacienteEmEdicao && (
          <div className="fluxo-pontos-vistas" role="tablist" aria-label="Modo de cadastro">
            <button
              type="button"
              role="tab"
              aria-selected={cadastroRapido}
              className={cadastroRapido ? "ativo" : ""}
              onClick={() => setCadastroRapido(true)}
            >
              Cadastro rápido
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={!cadastroRapido}
              className={!cadastroRapido ? "ativo" : ""}
              onClick={() => setCadastroRapido(false)}
            >
              Cadastro completo
            </button>
          </div>
        )}

        <form
          noValidate
          onSubmit={
            salvarPaciente
          }
          className={cadastroRapido && !pacienteEmEdicao ? "cadastro-rapido-ativo" : ""}
        >
          {cadastroRapido && !pacienteEmEdicao && (
            <div className="patient-form-section cadastro-rapido-campos">
              <p>
                Só o essencial agora: nome, telefone (copia para o
                WhatsApp), CPF e nascimento. O complemento pode ser
                preenchido depois na ficha ou no cadastro completo.
              </p>
              <div className="form-grid">
                <label className="field field-large">
                  <span>Nome *</span>
                  <input
                    required
                    value={formulario.nome}
                    onChange={(event) =>
                      alterarCampo("nome", event.target.value)
                    }
                    placeholder="Nome completo do paciente"
                  />
                </label>
                <label className="field">
                  <span>Telefone / WhatsApp</span>
                  <input
                    value={formulario.telefone}
                    onChange={(event) => {
                      alterarCampo("telefone", event.target.value);
                      alterarCampo("whatsapp", event.target.value);
                    }}
                    placeholder="(61) 99999-9999"
                  />
                </label>
                <label className="field">
                  <span>CPF</span>
                  <input
                    value={formulario.cpf}
                    onChange={(event) =>
                      alterarCampo("cpf", event.target.value)
                    }
                    placeholder="000.000.000-00"
                  />
                </label>
                <label className="field">
                  <span>Data de nascimento</span>
                  <input
                    type="date"
                    value={formulario.dataNascimento}
                    onChange={(event) =>
                      alterarCampo("dataNascimento", event.target.value)
                    }
                  />
                </label>
              </div>
            </div>
          )}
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
                  placeholder="Número do RG"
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
                    Prefere não informar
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
                    Viúvo(a)
                  </option>

                  <option value="Uniao estavel">
                    União estável
                  </option>
                </select>
              </label>

              <label className="field">
                <span>Profissão</span>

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
                  placeholder="Profissão"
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

            <div className="patient-area-editor-v12">
              <div className="patient-area-editor-v12-copy">
                <span className="patient-area-editor-v12-eyebrow">
                  Ambientes
                </span>

                <strong>
                  Áreas de atendimento
                </strong>

                <p>
                  Defina em quais ambientes este paciente deve aparecer.
                </p>
              </div>

              <div className="patient-area-editor-v12-options">
                  <label
                    className={
                      (
                        formulario
                          .areasAtendimento ??
                        []
                      ).includes(
                        "ODONTOLOGIA",
                      )
                        ? "active"
                        : ""
                    }
                  >
                    <input
                      type="checkbox"
                      checked={
                        (
                          formulario
                            .areasAtendimento ??
                          []
                        ).includes(
                          "ODONTOLOGIA",
                        )
                      }
                      onChange={() =>
                        alternarAreaAtendimento(
                          "ODONTOLOGIA",
                        )
                      }
                    />

                    <span>
                      Odontologia
                    </span>
                  </label>

                  <label
                    className={
                      (
                        formulario
                          .areasAtendimento ??
                        []
                      ).includes(
                        "HARMONIZACAO",
                      )
                        ? "active"
                        : ""
                    }
                  >
                    <input
                      type="checkbox"
                      checked={
                        (
                          formulario
                            .areasAtendimento ??
                          []
                        ).includes(
                          "HARMONIZACAO",
                        )
                      }
                      onChange={() =>
                        alternarAreaAtendimento(
                          "HARMONIZACAO",
                        )
                      }
                    />

                    <span>
                      Harmonização
                    </span>
                  </label>
                </div>

              <small className="patient-area-editor-v12-help">
                Selecione Odontologia, Harmonização ou as duas áreas. Se nenhuma for selecionada, será utilizado o ambiente atual.
              </small>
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
                    placeholder="Informe por que o paciente está inativo"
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
                        {rotuloOpcaoArea(origem.nome, origem.areaSistema)}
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
                  placeholder={obterAreaAtivaArmazenada() === "ODONTOLOGIA" ? "Ex.: Semana do clareamento" : obterAreaAtivaArmazenada() === "HARMONIZACAO" ? "Ex.: Semana do Botox" : "Ex.: Nome da campanha"}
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
                  placeholder="Informações adicionais sobre a origem"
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
                <span>Número</span>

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
                  placeholder="Número"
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
                  placeholder="Apartamento, sala ou referência"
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
                  placeholder="Informações adicionais sobre o paciente"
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

                </aside>
        </div>
      )}

      <section className="patients-summary-grid">
        <article className="patients-summary-card">
          <span className="patients-summary-symbol">
            P
          </span>

          <div>
            <small>
              Resultados
            </small>

            <strong>
              {pacientes.length}
            </strong>

            <p>
              pacientes encontrados
            </p>
          </div>
        </article>

        <article className="patients-summary-card">
          <span className="patients-summary-symbol patients-summary-green">
            ✓
          </span>

          <div>
            <small>
              Ativos
            </small>

            <strong>
              {
                pacientes.filter(
                  (paciente) =>
                    paciente.statusPaciente ===
                    "ATIVO",
                ).length
              }
            </strong>

            <p>
              nos resultados atuais
            </p>
          </div>
        </article>

        <article className="patients-summary-card">
          <span className="patients-summary-symbol">
            ★
          </span>

          <div>
            <small>
              VIP
            </small>

            <strong>
              {
                pacientes.filter(
                  (paciente) =>
                    paciente.classificacaoPaciente ===
                    "VIP",
                ).length
              }
            </strong>

            <p>
              classificação VIP
            </p>
          </div>
        </article>

        <article className="patients-summary-card">
          <span className="patients-summary-symbol">
            ↻
          </span>

          <div>
            <small>
              Retornos
            </small>

            <strong>
              {
                pacientes.filter(
                  (paciente) =>
                    Boolean(
                      paciente.dataPrevistaRetorno,
                    ),
                ).length
              }
            </strong>

            <p>
              com data prevista
            </p>
          </div>
        </article>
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

        <div className="patients-list-toolbar">
          <div
            className="patients-status-tabs"
            aria-label="Status do paciente"
          >
            {[
              ["", "Todos"],
              ["ATIVO", "Ativos"],
              ["INATIVO", "Inativos"],
              ["PERDIDO", "Perdidos"],
            ].map(
              ([
                valor,
                rotulo,
              ]) => (
                <button
                  type="button"
                  key={
                    valor ||
                    "TODOS"
                  }
                  className={
                    filtroStatus ===
                    valor
                      ? "active"
                      : ""
                  }
                  onClick={() =>
                    aplicarStatusRapido(
                      valor,
                    )
                  }
                >
                  {rotulo}
                </button>
              ),
            )}
          </div>

          <button
            type="button"
            className={`patients-filter-toggle ${
              filtrosAvancadosAbertos ||
              filtroClassificacao ||
              filtroOrigem
                ? "active"
                : ""
            }`}
            onClick={() =>
              setFiltrosAvancadosAbertos(
                (
                  estado,
                ) =>
                  !estado,
              )
            }
          >
            <span>
              Filtros
            </span>

            {(filtroClassificacao ||
              filtroOrigem) && (
              <i
                aria-hidden="true"
              />
            )}
          </button>
        </div>

        <form
          className={`patient-filter-panel ${
            filtrosAvancadosAbertos
              ? "advanced-open"
              : ""
          }`}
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
              placeholder="Nome, CPF, telefone, e-mail ou cidade"
            />
          </label>

          <label>
            <span>Situação</span>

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
                    {rotuloOpcaoArea(origem.nome, origem.areaSistema)}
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
                  <th>Classificação</th>
                  <th>Origem</th>
                  <th>Contato</th>
                  <th>Retorno</th>
                  <th>Ações</th>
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
                  <div className="patients-person-cell">
                    <span
                      className="patients-person-avatar"
                      aria-hidden="true"
                    >
                      {(paciente.nome || "P")
                        .trim()
                        .charAt(0)
                        .toUpperCase()}
                    </span>

                    <div className="patients-person-copy">
                        <strong>
                          {paciente.nome ||
                            "Nome não informado"}
                        </strong>

                        <small>
                          {paciente.cidade ||
                            paciente.email ||
                            "Sem localização informada"}
                        </small>
                      
                    </div>
                  </div>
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
                          "Não informada"}
                      </td>

                      <td>
                        {paciente.whatsapp ||
                          paciente.telefone ||
                          paciente.email ||
                          "Não informado"}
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
                            className="action-button"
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