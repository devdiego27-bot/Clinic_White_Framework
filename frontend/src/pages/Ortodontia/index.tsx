// Página do módulo Acompanhamento Ortodôntico: lista de tratamentos,
// novo tratamento, detalhe com manutenções, trocas de alinhador
// (só para ALINHADORES) e agendamento de retorno ligado à agenda.
//
// Não duplica prontuário/odontograma: o detalhe linka a ficha do paciente.

import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import axios from "axios";

import {
  FiAlertTriangle,
  FiArrowLeft,
  FiCalendar,
  FiCheck,
  FiCheckCircle,
  FiChevronRight,
  FiClock,
  FiPause,
  FiPlay,
  FiPlus,
  FiRefreshCw,
  FiSearch,
  FiTrash2,
  FiUser,
  FiX,
} from "react-icons/fi";

import {
  Link,
  useSearchParams,
} from "react-router-dom";

import {
  useAuth,
} from "../../contexts/AuthContext";

import {
  obterProfissionalPadraoId,
} from "../../utils/profissional-padrao";

import { lerContextoFluxo } from "../../utils/contexto-fluxo";
import { contagemLegivel } from "../../utils/rotulos-clinica";
import api from "../../services/api";

import {
  agendarRetorno,
  atualizarManutencao,
  atualizarTratamento,
  criarManutencao,
  criarTratamento,
  criarTrocaAlinhador,
  excluirManutencao,
  excluirTratamento,
  excluirTrocaAlinhador,
  listarTratamentos,
  obterTratamento,
} from "../../services/ortodontia";

import type {
  ProfissionalAgenda,
} from "../../types/agenda";

import type {
  Paciente,
} from "../../types/paciente";

import type {
  ManutencaoOrtodontia,
  StatusManutencaoOrtodontia,
  StatusTratamentoOrtodontico,
  TipoTratamentoOrtodontico,
  TratamentoOrtodontico,
  TratamentoOrtodonticoDetalhado,
} from "../../types/ortodontia";

import { formatarDataPura } from "../../utils/busca-e-datas";

import { confirmarInterno } from "../../utils/dialogo-interno";
import AvisoSemProfissionais from "../../components/AvisoSemProfissionais";
import "./ortodontia.css";

interface AvisoTela {
  tipo: "sucesso" | "erro" | "info";
  texto: string;
}

const ROTULOS_TIPO: Record<TipoTratamentoOrtodontico, string> = {
  APARELHO_FIXO: "Aparelho fixo",
  ALINHADORES: "Alinhadores",
};

const ROTULOS_STATUS: Record<StatusTratamentoOrtodontico, string> = {
  ATIVO: "Ativo",
  PAUSADO: "Pausado",
  FINALIZADO: "Finalizado",
};

const ROTULOS_STATUS_MANUTENCAO: Record<StatusManutencaoOrtodontia, string> = {
  AGENDADA: "Agendada",
  REALIZADA: "Realizada",
  FALTOU: "Faltou",
};

function formatarData(valor: string | null | undefined) {
  if (!valor) return "—";
  // Data pura: parte literal AAAA-MM-DD (meio-dia ou meia-noite UTC),
  // sem converter fuso e sem -1 dia.
  return formatarDataPura(valor);
}

function formatarDataHora(valor: string | null | undefined) {
  if (!valor) return "—";

  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(new Date(valor));
}

function hojeISO() {
  const data = new Date();

  const ano = data.getFullYear();
  const mes = String(data.getMonth() + 1).padStart(2, "0");
  const dia = String(data.getDate()).padStart(2, "0");

  return `${ano}-${mes}-${dia}`;
}

function extrairMensagemErro(error: unknown, mensagemPadrao: string) {
  if (axios.isAxiosError(error)) {
    const erroBackend = (
      error.response?.data as { erro?: unknown } | undefined
    )?.erro;

    if (typeof erroBackend === "string" && erroBackend.trim()) {
      return erroBackend;
    }

    return mensagemPadrao;
  }

  if (error instanceof Error) {
    return error.message || mensagemPadrao;
  }

  return mensagemPadrao;
}

function PaginaOrtodontia() {
  const { usuario, areaAtiva } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const atalhoConsumidoRef = useRef(false);
  const profissionalPadraoAplicadoRef = useRef(false);

  const [tratamentos, setTratamentos] = useState<TratamentoOrtodontico[]>([]);
  // Contadores do topo são globais (sem filtro): derivar da lista
  // filtrada fazia "finalizados" não subir ao finalizar com filtro
  // de ativos, por exemplo.
  const [contadores, setContadores] = useState({ ativos: 0, pausados: 0, finalizados: 0 });
  const sequenciaListaRef = useRef(0);
  const sequenciaDetalheRef = useRef(0);
  const [carregando, setCarregando] = useState(true);
  const [processando, setProcessando] = useState("");
  const [aviso, setAviso] = useState<AvisoTela | null>(null);

  const [busca, setBusca] = useState("");
  const [filtroStatus, setFiltroStatus] = useState<
    StatusTratamentoOrtodontico | "TODOS"
  >("TODOS");
  const [filtroTipo, setFiltroTipo] = useState<
    TipoTratamentoOrtodontico | "TODOS"
  >("TODOS");

  const [formularioAberto, setFormularioAberto] = useState(false);
  const [detalhe, setDetalhe] = useState<TratamentoOrtodonticoDetalhado | null>(
    null,
  );
  const [carregandoDetalhe, setCarregandoDetalhe] = useState(false);

  // Busca de paciente (mesmo padrão da listagem de pacientes:
  // GET /pacientes?pesquisa=).
  const [buscaPaciente, setBuscaPaciente] = useState("");
  const [pacientesEncontrados, setPacientesEncontrados] = useState<Paciente[]>(
    [],
  );
  const [buscandoPacientes, setBuscandoPacientes] = useState(false);
  const [pacienteSelecionado, setPacienteSelecionado] =
    useState<Paciente | null>(null);

  const [profissionais, setProfissionais] = useState<ProfissionalAgenda[]>([]);

  const [novoTipo, setNovoTipo] = useState<TipoTratamentoOrtodontico>(
    "APARELHO_FIXO",
  );
  const [novaDataInicio, setNovaDataInicio] = useState(hojeISO());
  const [novoProfissionalId, setNovoProfissionalId] = useState("");
  const [novaPrevisaoAlta, setNovaPrevisaoAlta] = useState("");
  const [novasObservacoes, setNovasObservacoes] = useState("");

  // Nova manutenção.
  const [novaManutencaoData, setNovaManutencaoData] = useState(hojeISO());
  const [novaManutencaoProcedimento, setNovaManutencaoProcedimento] =
    useState("");
  const [novaManutencaoProfissionalId, setNovaManutencaoProfissionalId] =
    useState("");
  const [novaManutencaoObservacoes, setNovaManutencaoObservacoes] =
    useState("");
  const [novaManutencaoStatus, setNovaManutencaoStatus] =
    useState<StatusManutencaoOrtodontia>("AGENDADA");

  // Nova troca de alinhador.
  const [novaTrocaNumero, setNovaTrocaNumero] = useState("");
  const [novaTrocaData, setNovaTrocaData] = useState(hojeISO());
  const [novaTrocaObservacoes, setNovaTrocaObservacoes] = useState("");

  // Agendar retorno.
  const [retornoDataHora, setRetornoDataHora] = useState("");
  const [retornoDuracao, setRetornoDuracao] = useState("30");
  const [retornoProfissionalId, setRetornoProfissionalId] = useState("");
  const [retornoObservacoes, setRetornoObservacoes] = useState("");

  // Pausar pede o motivo.
  const [motivoPausa, setMotivoPausa] = useState("");
  const [pausando, setPausando] = useState(false);

  const carregarLista = useCallback(async () => {
    const sequencia = ++sequenciaListaRef.current;
    setCarregando(true);

    try {
      const [lista, todos] = await Promise.all([
        listarTratamentos({
          busca: busca.trim() || undefined,
          status: filtroStatus === "TODOS" ? undefined : filtroStatus,
          tipo: filtroTipo === "TODOS" ? undefined : filtroTipo,
        }),
        listarTratamentos({}),
      ]);
      // Resposta antiga (busca anterior) não sobrescreve a atual.
      if (sequencia !== sequenciaListaRef.current) return;
      setTratamentos(lista);
      setContadores({
        ativos: todos.filter((item) => item.status === "ATIVO").length,
        pausados: todos.filter((item) => item.status === "PAUSADO").length,
        finalizados: todos.filter((item) => item.status === "FINALIZADO").length,
      });
    } catch (error) {
      console.error(error);

      setAviso({
        tipo: "erro",
        texto: extrairMensagemErro(
          error,
          "Não foi possível carregar os tratamentos ortodônticos.",
        ),
      });
    } finally {
      if (sequencia === sequenciaListaRef.current) setCarregando(false);
    }
  }, [busca, filtroStatus, filtroTipo]);

  const carregarProfissionais = useCallback(async () => {
    try {
      const response = await api.get<ProfissionalAgenda[]>(
        "/agenda/profissionais",
      );

      // Só profissionais da área (Ortodontia = Odontologia) quando a
      // API informar áreas; demo/OUTRO não viram padrão pelo utilitário.
      setProfissionais(
        (Array.isArray(response.data) ? response.data : []).filter(
          (profissional) =>
            profissional.ativo !== false &&
            (!profissional.areasPermitidas?.length ||
              profissional.areasPermitidas.includes("ODONTOLOGIA") ||
              profissional.areasPermitidas.includes("AMBAS")),
        ),
      );
    } catch (error) {
      console.error(error);
    }
  }, []);

  useEffect(() => {
    void carregarLista();
  }, [carregarLista]);

  useEffect(() => {
    void carregarProfissionais();
  }, [carregarProfissionais]);

  // Profissional padrão = usuário logado (editável). Aplicado uma
  // vez, quando a lista de profissionais chega; se a pessoa trocar
  // para "Sem profissional definido", a escolha é respeitada.
  const profissionalPadraoId = obterProfissionalPadraoId(
    profissionais,
    usuario?.id,
    areaAtiva || "ODONTOLOGIA",
  );

  useEffect(() => {
    if (profissionalPadraoAplicadoRef.current || !profissionalPadraoId) {
      return;
    }

    profissionalPadraoAplicadoRef.current = true;
    setNovoProfissionalId((atual) => atual || profissionalPadraoId);
    setNovaManutencaoProfissionalId(
      (atual) => atual || profissionalPadraoId,
    );
    setRetornoProfissionalId((atual) => atual || profissionalPadraoId);
  }, [profissionalPadraoId]);

  // Atalho da ficha do paciente:
  // /ortodontia?novo=1&ctx=<ref> (IDs fora da URL; link antigo com
  // pacienteId na query ainda é aceito)
  // Abre o novo tratamento com o paciente selecionado de verdade
  // (buscado pelo id) e limpa os parâmetros da URL, para atualizar
  // a página não reabrir o formulário.
  useEffect(() => {
    if (searchParams.get("novo") !== "1") {
      atalhoConsumidoRef.current = false;
      return;
    }

    if (atalhoConsumidoRef.current) {
      return;
    }

    atalhoConsumidoRef.current = true;

    // Contexto do atalho: link novo traz só ?ctx= (IDs fora da
    // URL); link antigo com pacienteId na query segue aceito.
    const contextoAtalho = lerContextoFluxo(searchParams);
    const pacienteId =
      searchParams.get("pacienteId")?.trim() ||
      contextoAtalho.pacienteId ||
      "";
    const pacienteNome =
      searchParams.get("pacienteNome")?.trim() ||
      contextoAtalho.pacienteNome ||
      "";

    const restantes = new URLSearchParams(searchParams);
    restantes.delete("novo");
    restantes.delete("pacienteId");
    restantes.delete("pacienteNome");
    restantes.delete("ctx");
    setSearchParams(restantes, { replace: true });

    setDetalhe(null);
    setFormularioAberto(true);

    if (pacienteId) {
      void (async () => {
        try {
          const resposta = await api.get<Paciente>(
            `/pacientes/${encodeURIComponent(pacienteId)}`,
          );

          setPacienteSelecionado(resposta.data);
          setBuscaPaciente("");
          setPacientesEncontrados([]);
        } catch (error) {
          console.error(error);

          if (pacienteNome) {
            setBuscaPaciente(pacienteNome);
          }

          setAviso({
            tipo: "info",
            texto:
              "Não foi possível carregar o paciente do atalho automaticamente. Busque e selecione o paciente para continuar.",
          });
        }
      })();
    } else if (pacienteNome) {
      setBuscaPaciente(pacienteNome);
    }
  }, [searchParams, setSearchParams]);

  // Busca de pacientes com debounce, só quando há termo digitado.
  useEffect(() => {
    const termo = buscaPaciente.trim();

    if (!termo || pacienteSelecionado) {
      setPacientesEncontrados([]);
      return;
    }

    const timer = window.setTimeout(() => {
      void (async () => {
        setBuscandoPacientes(true);

        try {
          const response = await api.get<Paciente[]>("/pacientes", {
            params: { pesquisa: termo },
          });

          setPacientesEncontrados(response.data);
        } catch (error) {
          console.error(error);
          setPacientesEncontrados([]);
        } finally {
          setBuscandoPacientes(false);
        }
      })();
    }, 300);

    return () => window.clearTimeout(timer);
  }, [buscaPaciente, pacienteSelecionado]);

  async function recarregarDetalhe(id: string) {
    const sequencia = ++sequenciaDetalheRef.current;
    const atualizado = await obterTratamento(id);
    if (sequencia !== sequenciaDetalheRef.current) return atualizado;

    // Histórico não zera após salvar: se a recarga vier sem
    // manutenções/trocas mas a tela tinha registros, mantém os da
    // tela até uma recarga consistente (resposta parcial/antiga).
    setDetalhe((atual) => {
      if (!atual || atual.id !== atualizado.id) return atualizado;
      return {
        ...atualizado,
        manutencoes:
          atualizado.manutencoes.length > 0 ? atualizado.manutencoes : atual.manutencoes,
        trocasAlinhador:
          atualizado.trocasAlinhador.length > 0
            ? atualizado.trocasAlinhador
            : atual.trocasAlinhador,
        proximoRetorno: atualizado.proximoRetorno ?? atual.proximoRetorno,
        totalManutencoes: Math.max(atualizado.totalManutencoes, atual.totalManutencoes),
        totalTrocasAlinhador: Math.max(
          atualizado.totalTrocasAlinhador,
          atual.totalTrocasAlinhador,
        ),
      };
    });

    return atualizado;
  }

  async function abrirDetalhe(tratamento: TratamentoOrtodontico) {
    setCarregandoDetalhe(true);
    setAviso(null);

    try {
      const completo = await obterTratamento(tratamento.id);

      setDetalhe(completo);
    } catch (error) {
      console.error(error);

      setAviso({
        tipo: "erro",
        texto: extrairMensagemErro(
          error,
          "Não foi possível abrir o tratamento.",
        ),
      });
    } finally {
      setCarregandoDetalhe(false);
    }
  }

  function voltarParaLista() {
    setDetalhe(null);
    setPausando(false);
    setMotivoPausa("");
    void carregarLista();
  }

  function limparFormularioNovo() {
    setPacienteSelecionado(null);
    setBuscaPaciente("");
    setPacientesEncontrados([]);
    setNovoTipo("APARELHO_FIXO");
    setNovaDataInicio(hojeISO());
    setNovoProfissionalId(profissionalPadraoId);
    setNovaPrevisaoAlta("");
    setNovasObservacoes("");
  }

  async function salvarNovoTratamento() {
    if (!pacienteSelecionado) {
      setAviso({
        tipo: "erro",
        texto: "Selecione um paciente para criar o tratamento.",
      });
      return;
    }

    if (!novaDataInicio) {
      setAviso({
        tipo: "erro",
        texto: "Informe a data de início do tratamento.",
      });
      return;
    }

    const chave = "criar-tratamento";

    try {
      setProcessando(chave);
      setAviso(null);

      const criado = await criarTratamento({
        pacienteId: pacienteSelecionado.id,
        tipo: novoTipo,
        dataInicio: novaDataInicio,
        profissionalId: novoProfissionalId || null,
        previsaoAlta: novaPrevisaoAlta || null,
        observacoes: novasObservacoes.trim() || null,
      });

      limparFormularioNovo();
      setFormularioAberto(false);
      await carregarLista();

      setAviso({
        tipo: "sucesso",
        texto: `Tratamento de ${criado.paciente?.nome || "paciente"} criado com sucesso.`,
      });
    } catch (error) {
      console.error(error);

      setAviso({
        tipo: "erro",
        texto: extrairMensagemErro(
          error,
          "Não foi possível criar o tratamento.",
        ),
      });
    } finally {
      setProcessando("");
    }
  }

  async function mudarStatusTratamento(
    status: StatusTratamentoOrtodontico,
    dadosExtras: { motivoPausa?: string | null } = {},
  ) {
    if (!detalhe) return;

    const chave = `status-${status}`;

    try {
      setProcessando(chave);
      setAviso(null);

      const atualizado = await atualizarTratamento(detalhe.id, {
        status,
        motivoPausa: dadosExtras.motivoPausa ?? undefined,
      });

      setDetalhe(await recarregarDetalhe(atualizado.id));
      setPausando(false);
      setMotivoPausa("");
      await carregarLista();

      setAviso({
        tipo: "sucesso",
        texto:
          status === "FINALIZADO"
            ? "Tratamento finalizado."
            : status === "PAUSADO"
              ? "Tratamento pausado."
              : "Tratamento reativado.",
      });
    } catch (error) {
      console.error(error);

      setAviso({
        tipo: "erro",
        texto: extrairMensagemErro(
          error,
          "Não foi possível atualizar o tratamento.",
        ),
      });
    } finally {
      setProcessando("");
    }
  }

  async function finalizarTratamento() {
    if (!detalhe) return;

    const confirmado = await confirmarInterno({
      titulo: "Finalizar este tratamento?",
      texto: `Finalizar o tratamento de ${detalhe.paciente?.nome || "paciente"}? O tratamento ficará com status Finalizado.`,
      confirmar: "Finalizar tratamento",
    });

    if (!confirmado) {
      return;
    }

    await mudarStatusTratamento("FINALIZADO");
  }

  async function excluirTratamentoAtual() {
    if (!detalhe) return;

    const confirmado = await confirmarInterno({
      titulo: "Excluir este tratamento?",
      texto: `Excluir o tratamento de ${detalhe.paciente?.nome || "paciente"}? As manutenções e trocas de alinhador também serão excluídas.`,
      confirmar: "Excluir tratamento",
      perigo: true,
    });

    if (!confirmado) {
      return;
    }

    const chave = "excluir-tratamento";

    try {
      setProcessando(chave);
      setAviso(null);

      await excluirTratamento(detalhe.id);

      setDetalhe(null);
      await carregarLista();

      setAviso({ tipo: "sucesso", texto: "Tratamento excluído." });
    } catch (error) {
      console.error(error);

      setAviso({
        tipo: "erro",
        texto: extrairMensagemErro(
          error,
          "Não foi possível excluir o tratamento.",
        ),
      });
    } finally {
      setProcessando("");
    }
  }

  async function salvarNovaManutencao() {
    if (!detalhe) return;

    if (!novaManutencaoData || !novaManutencaoProcedimento.trim()) {
      setAviso({
        tipo: "erro",
        texto: "Informe a data e o procedimento da manutenção.",
      });
      return;
    }

    const chave = "criar-manutencao";

    try {
      setProcessando(chave);
      setAviso(null);

      await criarManutencao(detalhe.id, {
        data: novaManutencaoData,
        procedimento: novaManutencaoProcedimento.trim(),
        profissionalId: novaManutencaoProfissionalId || null,
        // Manutenção do dia (ou passada) pode já nascer realizada.
        status: novaManutencaoStatus,
        observacoes: novaManutencaoObservacoes.trim() || null,
      });

      setNovaManutencaoData(hojeISO());
      setNovaManutencaoProcedimento("");
      setNovaManutencaoProfissionalId(profissionalPadraoId);
      setNovaManutencaoObservacoes("");
      setNovaManutencaoStatus("AGENDADA");
      await recarregarDetalhe(detalhe.id);
      await carregarLista();

      setAviso({ tipo: "sucesso", texto: "Manutenção registrada." });
    } catch (error) {
      console.error(error);

      setAviso({
        tipo: "erro",
        texto: extrairMensagemErro(
          error,
          "Não foi possível registrar a manutenção.",
        ),
      });
    } finally {
      setProcessando("");
    }
  }

  async function mudarStatusManutencao(
    manutencao: ManutencaoOrtodontia,
    status: StatusManutencaoOrtodontia,
  ) {
    if (!detalhe) return;

    const chave = `manutencao-status-${manutencao.id}`;

    try {
      setProcessando(chave);
      setAviso(null);

      await atualizarManutencao(detalhe.id, manutencao.id, { status });
      await recarregarDetalhe(detalhe.id);
      await carregarLista();
    } catch (error) {
      console.error(error);

      setAviso({
        tipo: "erro",
        texto: extrairMensagemErro(
          error,
          "Não foi possível atualizar a manutenção.",
        ),
      });
    } finally {
      setProcessando("");
    }
  }

  async function excluirManutencaoAtual(manutencao: ManutencaoOrtodontia) {
    if (!detalhe) return;

    const confirmado = await confirmarInterno({
      titulo: "Excluir esta manutenção?",
      texto: `Excluir a manutenção de ${formatarData(manutencao.data)} (${manutencao.procedimento})?`,
      confirmar: "Excluir manutenção",
      perigo: true,
    });

    if (!confirmado) {
      return;
    }

    const chave = `manutencao-excluir-${manutencao.id}`;

    try {
      setProcessando(chave);
      setAviso(null);

      await excluirManutencao(detalhe.id, manutencao.id);
      await recarregarDetalhe(detalhe.id);
      await carregarLista();
    } catch (error) {
      console.error(error);

      setAviso({
        tipo: "erro",
        texto: extrairMensagemErro(
          error,
          "Não foi possível excluir a manutenção.",
        ),
      });
    } finally {
      setProcessando("");
    }
  }

  async function salvarNovaTroca() {
    if (!detalhe) return;

    const numero = Number.parseInt(novaTrocaNumero, 10);

    if (!Number.isInteger(numero) || numero < 1) {
      setAviso({
        tipo: "erro",
        texto: "Informe o número do alinhador (1 ou maior).",
      });
      return;
    }

    if (!novaTrocaData) {
      setAviso({
        tipo: "erro",
        texto: "Informe a data da troca do alinhador.",
      });
      return;
    }

    const chave = "criar-troca";

    try {
      setProcessando(chave);
      setAviso(null);

      await criarTrocaAlinhador(detalhe.id, {
        numero,
        dataTroca: novaTrocaData,
        observacoes: novaTrocaObservacoes.trim() || null,
      });

      setNovaTrocaNumero("");
      setNovaTrocaData(hojeISO());
      setNovaTrocaObservacoes("");
      await recarregarDetalhe(detalhe.id);
      await carregarLista();

      setAviso({ tipo: "sucesso", texto: "Troca de alinhador registrada." });
    } catch (error) {
      console.error(error);

      setAviso({
        tipo: "erro",
        texto: extrairMensagemErro(
          error,
          "Não foi possível registrar a troca de alinhador.",
        ),
      });
    } finally {
      setProcessando("");
    }
  }

  async function excluirTrocaAtual(trocaId: string, numero: number) {
    if (!detalhe) return;

    const confirmado = await confirmarInterno({
      titulo: "Excluir esta troca de alinhador?",
      texto: `Excluir a troca do alinhador nº ${numero}?`,
      confirmar: "Excluir troca",
      perigo: true,
    });

    if (!confirmado) {
      return;
    }

    const chave = `troca-excluir-${trocaId}`;

    try {
      setProcessando(chave);
      setAviso(null);

      await excluirTrocaAlinhador(detalhe.id, trocaId);
      await recarregarDetalhe(detalhe.id);
      await carregarLista();
    } catch (error) {
      console.error(error);

      setAviso({
        tipo: "erro",
        texto: extrairMensagemErro(
          error,
          "Não foi possível excluir a troca de alinhador.",
        ),
      });
    } finally {
      setProcessando("");
    }
  }

  async function salvarRetorno() {
    if (!detalhe) return;

    if (!retornoDataHora) {
      setAviso({
        tipo: "erro",
        texto: "Informe a data e a hora do retorno.",
      });
      return;
    }

    const duracao = Number.parseInt(retornoDuracao, 10);

    if (!Number.isInteger(duracao) || duracao <= 0) {
      setAviso({
        tipo: "erro",
        texto: "Informe uma duração válida em minutos.",
      });
      return;
    }

    const chave = "agendar-retorno";

    try {
      setProcessando(chave);
      setAviso(null);

      const resultadoRetorno = await agendarRetorno(detalhe.id, {
        data: new Date(retornoDataHora).toISOString(),
        duracaoMinutos: duracao,
        profissionalId: retornoProfissionalId || null,
        observacoes: retornoObservacoes.trim() || null,
      });

      // Cabeçalho e histórico atualizam já com a resposta, sem
      // depender da recarga (que podia voltar antiga e mostrar
      // "Nenhum retorno agendado").
      setDetalhe((atual) =>
        atual && atual.id === detalhe.id
          ? {
              ...atual,
              proximoRetorno:
                resultadoRetorno.proximoRetorno || resultadoRetorno.manutencao.data,
              manutencoes: [
                resultadoRetorno.manutencao,
                ...atual.manutencoes.filter(
                  (manutencao) => manutencao.id !== resultadoRetorno.manutencao.id,
                ),
              ],
              totalManutencoes: atual.totalManutencoes + 1,
            }
          : atual,
      );
      setTratamentos((atuais) =>
        atuais.map((tratamento) =>
          tratamento.id === detalhe.id
            ? {
                ...tratamento,
                proximoRetorno:
                  resultadoRetorno.proximoRetorno || resultadoRetorno.manutencao.data,
                totalManutencoes: tratamento.totalManutencoes + 1,
              }
            : tratamento,
        ),
      );

      setRetornoDataHora("");
      setRetornoDuracao("30");
      setRetornoProfissionalId(profissionalPadraoId);
      setRetornoObservacoes("");
      await recarregarDetalhe(detalhe.id);
      await carregarLista();

      setAviso({
        tipo: "sucesso",
        texto: "Retorno agendado na agenda e manutenção criada.",
      });
    } catch (error) {
      console.error(error);

      setAviso({
        tipo: "erro",
        texto: extrairMensagemErro(
          error,
          "Não foi possível agendar o retorno.",
        ),
      });
    } finally {
      setProcessando("");
    }
  }

  const estatisticas = contadores;

  const proximaTrocaNumero = detalhe
    ? (detalhe.trocasAlinhador[0]?.numero ?? 0) + 1
    : 1;

  return (
    <main className="ortodontia-page">
      <header className="ortodontia-header">
        <div>
          <span className="ortodontia-eyebrow">ODONTOLOGIA</span>
          <h1>Acompanhamento Ortodôntico</h1>
          <p>
            Manutenções mensais do aparelho ou dos alinhadores, trocas de
            alinhador, previsão de alta e lembretes de retorno ligados à
            agenda.
          </p>
        </div>

        <button
          type="button"
          className="ortodontia-refresh-button"
          disabled={carregando}
          onClick={() => void carregarLista()}
        >
          <FiRefreshCw className={carregando ? "is-spinning" : ""} />
          Atualizar
        </button>
      </header>

      {aviso && (
        <div className={`ortodontia-alert ${aviso.tipo}`}>
          {aviso.tipo === "sucesso" ? (
            <FiCheckCircle />
          ) : aviso.tipo === "info" ? (
            <FiClock />
          ) : (
            <FiAlertTriangle />
          )}
          <span>{aviso.texto}</span>
        </div>
      )}

      {detalhe ? (
        <section>
          <button
            type="button"
            className="ortodontia-back-button"
            onClick={voltarParaLista}
          >
            <FiArrowLeft />
            Voltar para a lista
          </button>

          {carregandoDetalhe ? (
            <div className="ortodontia-loading">
              <FiRefreshCw />
              <span>Carregando tratamento...</span>
            </div>
          ) : (
            <>
              <article className="ortodontia-detail-card">
                <div className="ortodontia-detail-main">
                  <div className="ortodontia-detail-patient">
                    <span className="ortodontia-patient-avatar">
                      {(detalhe.paciente?.nome || "P")
                        .charAt(0)
                        .toUpperCase()}
                    </span>
                    <div>
                      <Link to={`/pacientes/${detalhe.pacienteId}`}>
                        {detalhe.paciente?.nome || "Paciente sem nome"}
                      </Link>
                      <span>
                        {`${ROTULOS_TIPO[detalhe.tipo]} • desde ${formatarData(detalhe.dataInicio)}`}
                      </span>
                    </div>
                    <span
                      className={`ortodontia-status-badge status-${detalhe.status.toLowerCase()}`}
                    >
                      {ROTULOS_STATUS[detalhe.status]}
                    </span>
                  </div>

                  <dl className="ortodontia-detail-grid">
                    <div>
                      <dt>Profissional</dt>
                      <dd>{detalhe.profissional?.nome || "—"}</dd>
                    </div>
                    <div>
                      <dt>Previsão de alta</dt>
                      <dd>{formatarData(detalhe.previsaoAlta)}</dd>
                    </div>
                    <div>
                      <dt>Manutenções</dt>
                      <dd>
                        {contagemLegivel(detalhe.totalManutencoes, "manutenção registrada", "manutenções registradas")}
                      </dd>
                    </div>
                    {detalhe.tipo === "ALINHADORES" && (
                      <div>
                        <dt>Trocas de alinhador</dt>
                        <dd>{detalhe.totalTrocasAlinhador}</dd>
                      </div>
                    )}
                    {detalhe.status === "PAUSADO" && detalhe.motivoPausa && (
                      <div>
                        <dt>Motivo da pausa</dt>
                        <dd>{detalhe.motivoPausa}</dd>
                      </div>
                    )}
                    {detalhe.status === "FINALIZADO" &&
                      detalhe.finalizadoEm && (
                        <div>
                          <dt>Finalizado em</dt>
                          <dd>{formatarData(detalhe.finalizadoEm)}</dd>
                        </div>
                      )}
                    {detalhe.observacoes && (
                      <div className="ortodontia-detail-observacoes">
                        <dt>Observações</dt>
                        <dd>{detalhe.observacoes}</dd>
                      </div>
                    )}
                  </dl>

                  <Link
                    to={`/pacientes/${detalhe.pacienteId}`}
                    className="ortodontia-patient-link"
                  >
                    <FiUser />
                    Ver ficha do paciente (prontuário e odontograma)
                  </Link>
                </div>

                <aside
                  className={`ortodontia-next-return ${
                    detalhe.proximoRetorno ? "has-return" : ""
                  }`}
                >
                  <span>
                    <FiCalendar />
                    Próximo retorno
                  </span>
                  <strong>
                    {detalhe.proximoRetorno
                      ? formatarDataHora(detalhe.proximoRetorno)
                      : "Nenhum retorno agendado"}
                  </strong>
                  <small>
                    {detalhe.proximoRetorno
                      ? "Retorno ligado à agenda da clínica."
                      : "Use o formulário “Agendar retorno” abaixo para criar o próximo retorno."}
                  </small>
                </aside>
              </article>

              <div className="ortodontia-detail-actions">
                {detalhe.status === "ATIVO" && (
                  <button
                    type="button"
                    className="ortodontia-pause-button"
                    disabled={Boolean(processando)}
                    onClick={() => setPausando(true)}
                  >
                    <FiPause />
                    Pausar tratamento
                  </button>
                )}

                {detalhe.status === "PAUSADO" && (
                  <button
                    type="button"
                    className="ortodontia-resume-button"
                    disabled={Boolean(processando)}
                    onClick={() => void mudarStatusTratamento("ATIVO")}
                  >
                    <FiPlay />
                    Reativar tratamento
                  </button>
                )}

                {detalhe.status !== "FINALIZADO" && (
                  <button
                    type="button"
                    className="ortodontia-finish-button"
                    disabled={Boolean(processando)}
                    onClick={() => void finalizarTratamento()}
                  >
                    <FiCheck />
                    Finalizar tratamento
                  </button>
                )}

                <button
                  type="button"
                  className="ortodontia-delete-button"
                  disabled={Boolean(processando)}
                  onClick={() => void excluirTratamentoAtual()}
                >
                  <FiTrash2 />
                  Excluir tratamento
                </button>
              </div>

              {pausando && detalhe.status === "ATIVO" && (
                <div className="ortodontia-pause-box">
                  <label>
                    Motivo da pausa
                    <input
                      value={motivoPausa}
                      onChange={(event) =>
                        setMotivoPausa(event.target.value)
                      }
                      placeholder="Ex.: paciente viajando, aguardando pagamento"
                    />
                  </label>
                  <div className="ortodontia-form-actions">
                    <button
                      type="button"
                      className="ortodontia-cancel-button"
                      onClick={() => {
                        setPausando(false);
                        setMotivoPausa("");
                      }}
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      className="ortodontia-pause-button"
                      disabled={
                        processando === "status-PAUSADO" ||
                        !motivoPausa.trim()
                      }
                      onClick={() =>
                        void mudarStatusTratamento("PAUSADO", {
                          motivoPausa: motivoPausa.trim(),
                        })
                      }
                    >
                      <FiPause />
                      Confirmar pausa
                    </button>
                  </div>
                </div>
              )}

              <section className="ortodontia-section">
                <h2>Agendar retorno</h2>
                <p className="ortodontia-section-hint">
                  Cria o agendamento na agenda e já registra a manutenção
                  correspondente neste tratamento.
                </p>
                <div className="ortodontia-form-grid">
                  <label>
                    Data e hora
                    <input
                      type="datetime-local"
                      value={retornoDataHora}
                      onChange={(event) =>
                        setRetornoDataHora(event.target.value)
                      }
                    />
                  </label>
                  <label>
                    Duração (minutos)
                    <input
                      type="number"
                      min={5}
                      step={5}
                      value={retornoDuracao}
                      onChange={(event) =>
                        setRetornoDuracao(event.target.value)
                      }
                    />
                  </label>
                  <label>
                    Profissional
                    <select
                      value={retornoProfissionalId}
                      onChange={(event) =>
                        setRetornoProfissionalId(event.target.value)
                      }
                    >
                      <option value="">Sem profissional definido</option>
                      {profissionais.map((profissional) => (
                        <option
                          key={profissional.id}
                          value={profissional.id}
                        >
                          {profissional.nome}
                        </option>
                      ))}
                    </select>
                    {profissionais.length === 0 && (
                      <AvisoSemProfissionais areaRotulo="Odontologia" />
                    )}
                  </label>
                  <label className="ortodontia-field-wide">
                    Observações
                    <input
                      value={retornoObservacoes}
                      onChange={(event) =>
                        setRetornoObservacoes(event.target.value)
                      }
                      placeholder="Ex.: manutenção mensal do aparelho"
                    />
                  </label>
                </div>
                <div className="ortodontia-form-actions">
                  <button
                    type="button"
                    className="ortodontia-primary-button"
                    disabled={
                      processando === "agendar-retorno" ||
                      !retornoDataHora
                    }
                    onClick={() => void salvarRetorno()}
                  >
                    <FiCalendar />
                    Agendar retorno
                  </button>
                </div>
              </section>

              <section className="ortodontia-section">
                <h2>Manutenções</h2>
                {detalhe.manutencoes.length > 0 ? (
                  <div className="ortodontia-table-wrap">
                    <table className="ortodontia-table">
                      <thead>
                        <tr>
                          <th>Data</th>
                          <th>Procedimento</th>
                          <th>Profissional</th>
                          <th>Status</th>
                          <th>Observações</th>
                          <th>Ações</th>
                        </tr>
                      </thead>
                      <tbody>
                        {detalhe.manutencoes.map((manutencao) => (
                          <tr key={manutencao.id}>
                            <td>{formatarData(manutencao.data)}</td>
                            <td>{manutencao.procedimento}</td>
                            <td>
                              {manutencao.profissional?.nome || "—"}
                            </td>
                            <td>
                              <span
                                className={`ortodontia-status-badge status-${manutencao.status.toLowerCase()}`}
                              >
                                {
                                  ROTULOS_STATUS_MANUTENCAO[
                                    manutencao.status
                                  ]
                                }
                              </span>
                            </td>
                            <td>{manutencao.observacoes || "—"}</td>
                            <td>
                              <div className="ortodontia-row-actions">
                                {manutencao.status !== "REALIZADA" && (
                                  <button
                                    type="button"
                                    title="Marcar como realizada"
                                    disabled={Boolean(processando)}
                                    onClick={() =>
                                      void mudarStatusManutencao(
                                        manutencao,
                                        "REALIZADA",
                                      )
                                    }
                                  >
                                    <FiCheck />
                                  </button>
                                )}
                                {manutencao.status !== "FALTOU" && (
                                  <button
                                    type="button"
                                    title="Marcar como faltou"
                                    disabled={Boolean(processando)}
                                    onClick={() =>
                                      void mudarStatusManutencao(
                                        manutencao,
                                        "FALTOU",
                                      )
                                    }
                                  >
                                    <FiX />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  title="Excluir manutenção"
                                  disabled={Boolean(processando)}
                                  onClick={() =>
                                    void excluirManutencaoAtual(manutencao)
                                  }
                                >
                                  <FiTrash2 />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="ortodontia-empty-note">
                    Nenhuma manutenção registrada neste tratamento.
                  </p>
                )}

                <h3>Nova manutenção</h3>
                <div className="ortodontia-form-grid">
                  <label>
                    Data
                    <input
                      type="date"
                      value={novaManutencaoData}
                      onChange={(event) =>
                        setNovaManutencaoData(event.target.value)
                      }
                    />
                  </label>
                  <label>
                    Procedimento
                    <input
                      value={novaManutencaoProcedimento}
                      onChange={(event) =>
                        setNovaManutencaoProcedimento(event.target.value)
                      }
                      placeholder="Ex.: manutenção mensal do aparelho"
                    />
                  </label>
                  <label>
                    Profissional
                    <select
                      value={novaManutencaoProfissionalId}
                      onChange={(event) =>
                        setNovaManutencaoProfissionalId(event.target.value)
                      }
                    >
                      <option value="">Sem profissional definido</option>
                      {profissionais.map((profissional) => (
                        <option
                          key={profissional.id}
                          value={profissional.id}
                        >
                          {profissional.nome}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Status
                    <select
                      value={novaManutencaoStatus}
                      onChange={(event) =>
                        setNovaManutencaoStatus(
                          event.target.value as StatusManutencaoOrtodontia,
                        )
                      }
                    >
                      <option value="AGENDADA">Agendada</option>
                      <option value="REALIZADA">Realizada</option>
                      <option value="FALTOU">Faltou</option>
                    </select>
                  </label>
                  <label>
                    Observações
                    <input
                      value={novaManutencaoObservacoes}
                      onChange={(event) =>
                        setNovaManutencaoObservacoes(event.target.value)
                      }
                      placeholder="Opcional"
                    />
                  </label>
                </div>
                <div className="ortodontia-form-actions">
                  <button
                    type="button"
                    className="ortodontia-primary-button"
                    disabled={
                      processando === "criar-manutencao" ||
                      !novaManutencaoData ||
                      !novaManutencaoProcedimento.trim()
                    }
                    onClick={() => void salvarNovaManutencao()}
                  >
                    <FiPlus />
                    Registrar manutenção
                  </button>
                </div>
              </section>

              {detalhe.tipo === "ALINHADORES" && (
                <section className="ortodontia-section">
                  <h2>Trocas de alinhador</h2>
                  {detalhe.trocasAlinhador.length > 0 ? (
                    <div className="ortodontia-table-wrap">
                      <table className="ortodontia-table">
                        <thead>
                          <tr>
                            <th>Nº</th>
                            <th>Data da troca</th>
                            <th>Observações</th>
                            <th>Ações</th>
                          </tr>
                        </thead>
                        <tbody>
                          {detalhe.trocasAlinhador.map((troca) => (
                            <tr key={troca.id}>
                              <td>{troca.numero}</td>
                              <td>{formatarData(troca.dataTroca)}</td>
                              <td>{troca.observacoes || "—"}</td>
                              <td>
                                <div className="ortodontia-row-actions">
                                  <button
                                    type="button"
                                    title="Excluir troca"
                                    disabled={Boolean(processando)}
                                    onClick={() =>
                                      void excluirTrocaAtual(
                                        troca.id,
                                        troca.numero,
                                      )
                                    }
                                  >
                                    <FiTrash2 />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <p className="ortodontia-empty-note">
                      Nenhuma troca de alinhador registrada.
                    </p>
                  )}

                  <h3>Nova troca de alinhador</h3>
                  <div className="ortodontia-form-grid">
                    <label>
                      Número do alinhador
                      <input
                        type="number"
                        min={1}
                        step={1}
                        value={novaTrocaNumero}
                        onChange={(event) =>
                          setNovaTrocaNumero(event.target.value)
                        }
                        placeholder={`Próximo: ${proximaTrocaNumero}`}
                      />
                    </label>
                    <label>
                      Data da troca
                      <input
                        type="date"
                        value={novaTrocaData}
                        onChange={(event) =>
                          setNovaTrocaData(event.target.value)
                        }
                      />
                    </label>
                    <label className="ortodontia-field-wide">
                      Observações
                      <input
                        value={novaTrocaObservacoes}
                        onChange={(event) =>
                          setNovaTrocaObservacoes(event.target.value)
                        }
                        placeholder="Opcional"
                      />
                    </label>
                  </div>
                  <div className="ortodontia-form-actions">
                    <button
                      type="button"
                      className="ortodontia-primary-button"
                      disabled={
                        processando === "criar-troca" ||
                        !novaTrocaNumero ||
                        !novaTrocaData
                      }
                      onClick={() => void salvarNovaTroca()}
                    >
                      <FiPlus />
                      Registrar troca
                    </button>
                  </div>
                </section>
              )}
            </>
          )}
        </section>
      ) : (
        <>
          <section className="ortodontia-summary-grid">
            <article className="ortodontia-summary-card">
              <span>Tratamentos ativos</span>
              <strong>{estatisticas.ativos}</strong>
            </article>
            <article className="ortodontia-summary-card">
              <span>Tratamentos pausados</span>
              <strong>{estatisticas.pausados}</strong>
            </article>
            <article className="ortodontia-summary-card">
              <span>Tratamentos finalizados</span>
              <strong>{estatisticas.finalizados}</strong>
            </article>
          </section>

          <div className="ortodontia-list-header">
            <div className="ortodontia-filters">
              <label className="ortodontia-search-field">
                <FiSearch />
                <input
                  value={busca}
                  onChange={(event) => setBusca(event.target.value)}
                  placeholder="Buscar por nome do paciente"
                />
              </label>

              <label className="ortodontia-filter">
                <span>Situação</span>
                <select
                  value={filtroStatus}
                  onChange={(event) =>
                    setFiltroStatus(
                      event.target
                        .value as StatusTratamentoOrtodontico | "TODOS",
                    )
                  }
                >
                  <option value="TODOS">Todas as situações</option>
                  {(
                    Object.keys(
                      ROTULOS_STATUS,
                    ) as StatusTratamentoOrtodontico[]
                  ).map((status) => (
                    <option key={status} value={status}>
                      {ROTULOS_STATUS[status]}
                    </option>
                  ))}
                </select>
              </label>

              <label className="ortodontia-filter">
                <span>Tipo</span>
                <select
                  value={filtroTipo}
                  onChange={(event) =>
                    setFiltroTipo(
                      event.target
                        .value as TipoTratamentoOrtodontico | "TODOS",
                    )
                  }
                >
                  <option value="TODOS">Todos os tipos</option>
                  {(
                    Object.keys(
                      ROTULOS_TIPO,
                    ) as TipoTratamentoOrtodontico[]
                  ).map((tipo) => (
                    <option key={tipo} value={tipo}>
                      {ROTULOS_TIPO[tipo]}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <button
              type="button"
              className="ortodontia-primary-button"
              onClick={() => setFormularioAberto((atual) => !atual)}
            >
              <FiPlus />
              Novo tratamento
            </button>
          </div>

          {formularioAberto && (
            <section className="ortodontia-section">
              <h2>Novo tratamento</h2>
              <div className="ortodontia-form-grid">
                <label className="ortodontia-field-wide">
                  Paciente
                  {pacienteSelecionado ? (
                    <span className="ortodontia-selected-patient">
                      <strong>{pacienteSelecionado.nome}</strong>
                      <button
                        type="button"
                        onClick={() => {
                          setPacienteSelecionado(null);
                          setBuscaPaciente("");
                        }}
                      >
                        <FiX />
                        Trocar
                      </button>
                    </span>
                  ) : (
                    <>
                      <input
                        value={buscaPaciente}
                        onChange={(event) =>
                          setBuscaPaciente(event.target.value)
                        }
                        placeholder="Digite o nome do paciente para buscar"
                      />
                      {buscandoPacientes && (
                        <small className="ortodontia-searching">
                          Buscando pacientes...
                        </small>
                      )}
                      {pacientesEncontrados.length > 0 && (
                        <ul className="ortodontia-patient-results">
                          {pacientesEncontrados.map((paciente) => (
                            <li key={paciente.id}>
                              <button
                                type="button"
                                onClick={() => {
                                  setPacienteSelecionado(paciente);
                                  setPacientesEncontrados([]);
                                }}
                              >
                                {paciente.nome || "Paciente sem nome"}
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </>
                  )}
                </label>

                <label>
                  Tipo
                  <select
                    value={novoTipo}
                    onChange={(event) =>
                      setNovoTipo(
                        event.target
                          .value as TipoTratamentoOrtodontico,
                      )
                    }
                  >
                    {(
                      Object.keys(
                        ROTULOS_TIPO,
                      ) as TipoTratamentoOrtodontico[]
                    ).map((tipo) => (
                      <option key={tipo} value={tipo}>
                        {ROTULOS_TIPO[tipo]}
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  Data de início
                  <input
                    type="date"
                    value={novaDataInicio}
                    onChange={(event) =>
                      setNovaDataInicio(event.target.value)
                    }
                  />
                </label>

                <label>
                  Profissional
                  <select
                    value={novoProfissionalId}
                    onChange={(event) =>
                      setNovoProfissionalId(event.target.value)
                    }
                  >
                    <option value="">Sem profissional definido</option>
                    {profissionais.map((profissional) => (
                      <option key={profissional.id} value={profissional.id}>
                        {profissional.nome}
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  Previsão de alta
                  <input
                    type="date"
                    value={novaPrevisaoAlta}
                    onChange={(event) =>
                      setNovaPrevisaoAlta(event.target.value)
                    }
                  />
                </label>

                <label className="ortodontia-field-wide">
                  Observações
                  <input
                    value={novasObservacoes}
                    onChange={(event) =>
                      setNovasObservacoes(event.target.value)
                    }
                    placeholder="Opcional"
                  />
                </label>
              </div>
              <div className="ortodontia-form-actions">
                <button
                  type="button"
                  className="ortodontia-cancel-button"
                  onClick={() => {
                    limparFormularioNovo();
                    setFormularioAberto(false);
                  }}
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  className="ortodontia-primary-button"
                  disabled={
                    processando === "criar-tratamento" ||
                    !pacienteSelecionado ||
                    !novaDataInicio
                  }
                  onClick={() => void salvarNovoTratamento()}
                >
                  <FiCheck />
                  Criar tratamento
                </button>
              </div>
            </section>
          )}

          {carregando ? (
            <div className="ortodontia-loading">
              <FiRefreshCw />
              <span>Carregando tratamentos...</span>
            </div>
          ) : tratamentos.length > 0 ? (
            <div className="ortodontia-list">
              {tratamentos.map((tratamento) => (
                <article
                  key={tratamento.id}
                  className="ortodontia-card"
                >
                  <button
                    type="button"
                    className="ortodontia-card-main"
                    onClick={() => void abrirDetalhe(tratamento)}
                  >
                    <span className="ortodontia-patient-avatar">
                      {(tratamento.paciente?.nome || "P")
                        .charAt(0)
                        .toUpperCase()}
                    </span>
                    <span className="ortodontia-card-info">
                      <strong>
                        {tratamento.paciente?.nome || "Paciente sem nome"}
                      </strong>
                      <span>
                        {`${ROTULOS_TIPO[tratamento.tipo]} • desde ${formatarData(tratamento.dataInicio)}`}
                        {tratamento.profissional?.nome
                          ? ` • ${tratamento.profissional.nome}`
                          : ""}
                      </span>
                      <span>
                        {contagemLegivel(tratamento.totalManutencoes, "manutenção", "manutenções")}
                        {tratamento.tipo === "ALINHADORES"
                          ? ` • ${contagemLegivel(tratamento.totalTrocasAlinhador, "troca", "trocas")} de alinhador`
                          : ""}
                        {tratamento.previsaoAlta
                          ? ` • alta prevista em ${formatarData(tratamento.previsaoAlta)}`
                          : ""}
                      </span>
                      <span className="ortodontia-next-return-line">
                        <FiCalendar />
                        Próximo retorno:{" "}
                        {tratamento.proximoRetorno
                          ? formatarDataHora(tratamento.proximoRetorno)
                          : "não agendado"}
                      </span>
                    </span>
                    <span
                      className={`ortodontia-status-badge status-${tratamento.status.toLowerCase()}`}
                    >
                      {ROTULOS_STATUS[tratamento.status]}
                    </span>
                    <FiChevronRight />
                  </button>
                </article>
              ))}
            </div>
          ) : (
            <div className="ortodontia-empty">
              <FiCalendar />
              <strong>Nenhum tratamento encontrado</strong>
              <p>
                Ajuste os filtros ou crie um novo tratamento ortodôntico.
              </p>
            </div>
          )}
        </>
      )}
    </main>
  );
}

export default PaginaOrtodontia;
