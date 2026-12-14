// Página do módulo Laboratório de Prótese: lista de pedidos com
// contadores e alertas de atraso, novo pedido, detalhe com mudança de
// status (transições validadas no backend), edição e histórico.
//
// Não duplica prontuário/odontograma: o detalhe linka a ficha do paciente.

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import axios from "axios";

import {
  FiAlertTriangle,
  FiArrowLeft,
  FiCalendar,
  FiCheckCircle,
  FiChevronRight,
  FiClock,
  FiPlus,
  FiRefreshCw,
  FiSearch,
  FiTrash2,
  FiUser,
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
import api from "../../services/api";

import {
  atualizarPedidoProtese,
  criarPedidoProtese,
  excluirPedidoProtese,
  listarLaboratoriosProtese,
  listarPedidosProtese,
  obterPedidoProtese,
} from "../../services/laboratorio-protese";

import type {
  ProfissionalAgenda,
} from "../../types/agenda";

import type {
  Paciente,
} from "../../types/paciente";

import type {
  ContadoresPedidosProtese,
  PedidoProtese,
  PedidoProteseDetalhado,
  StatusPedidoProtese,
  TipoTrabalhoProtese,
} from "../../types/laboratorio-protese";

import { formatarDataPura } from "../../utils/busca-e-datas";
import { confirmarInterno } from "../../utils/dialogo-interno";
import AvisoSemProfissionais from "../../components/AvisoSemProfissionais";
import "./laboratorio-protese.css";

interface AvisoTela {
  tipo: "sucesso" | "erro" | "info";
  texto: string;
}

const ROTULOS_TIPO: Record<TipoTrabalhoProtese, string> = {
  COROA: "Coroa",
  PONTE_FIXA: "Ponte fixa",
  PROTESE_TOTAL: "Prótese total",
  PROTESE_PARCIAL_REMOVIVEL: "Prótese parcial removível",
  PROTESE_SOBRE_IMPLANTE: "Prótese sobre implante",
  FACETA_LENTE: "Faceta / lente",
  APARELHO: "Aparelho",
  OUTRO: "Outro",
};

const ROTULOS_STATUS: Record<StatusPedidoProtese, string> = {
  AGUARDANDO_ENVIO: "Aguardando envio",
  ENVIADO: "Enviado ao laboratório",
  EM_PRODUCAO: "Em produção",
  RECEBIDO: "Recebido",
  INSTALADO: "Instalado",
  REFEITO: "Refeito (retrabalho)",
  CANCELADO: "Cancelado",
};

// Espelho das transições do backend (laboratorio-protese.service.js):
// os botões de status do detalhe só oferecem o que a API aceita.
const TRANSICOES: Record<StatusPedidoProtese, StatusPedidoProtese[]> = {
  AGUARDANDO_ENVIO: ["ENVIADO", "CANCELADO"],
  ENVIADO: ["EM_PRODUCAO", "RECEBIDO", "CANCELADO"],
  EM_PRODUCAO: ["RECEBIDO", "CANCELADO"],
  RECEBIDO: ["INSTALADO", "REFEITO", "CANCELADO"],
  INSTALADO: ["REFEITO"],
  REFEITO: ["ENVIADO", "EM_PRODUCAO", "CANCELADO"],
  CANCELADO: [],
};

const ROTULOS_ACAO_STATUS: Record<StatusPedidoProtese, string> = {
  AGUARDANDO_ENVIO: "Voltar para aguardando envio",
  ENVIADO: "Marcar como enviado",
  EM_PRODUCAO: "Marcar em produção",
  RECEBIDO: "Marcar como recebido",
  INSTALADO: "Marcar como instalado",
  REFEITO: "Marcar para refazer",
  CANCELADO: "Cancelar pedido",
};

function formatarData(valor: string | null | undefined) {
  if (!valor) return "—";
  // Data pura literal, sem -1 dia por fuso.
  return formatarDataPura(valor);
}

function formatarDataHora(valor: string | null | undefined) {
  if (!valor) return "—";

  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(new Date(valor));
}

function formatarMoeda(valor: number | null | undefined) {
  if (valor === null || valor === undefined) return "—";

  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(valor);
}

function hojeISO() {
  const data = new Date();

  const ano = data.getFullYear();
  const mes = String(data.getMonth() + 1).padStart(2, "0");
  const dia = String(data.getDate()).padStart(2, "0");

  return `${ano}-${mes}-${dia}`;
}

function paraInputData(valor: string | null | undefined) {
  if (!valor) return "";

  return valor.slice(0, 10);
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

function normalizarTexto(valor: string) {
  return valor
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

// Tipo de trabalho sugerido a partir do nome do procedimento do
// atendimento (editável no formulário antes de salvar).
function inferirTipoTrabalho(
  procedimento: string,
): TipoTrabalhoProtese {
  const texto = normalizarTexto(procedimento);

  if (texto.includes("implante")) return "PROTESE_SOBRE_IMPLANTE";
  if (texto.includes("faceta") || texto.includes("lente")) {
    return "FACETA_LENTE";
  }
  if (texto.includes("ponte")) return "PONTE_FIXA";
  if (
    texto.includes("protese total") ||
    texto.includes("dentadura")
  ) {
    return "PROTESE_TOTAL";
  }
  if (
    texto.includes("parcial") ||
    texto.includes("removivel") ||
    texto.includes("ppr")
  ) {
    return "PROTESE_PARCIAL_REMOVIVEL";
  }
  if (texto.includes("coroa")) return "COROA";
  if (texto.includes("aparelho") || texto.includes("ortodont")) {
    return "APARELHO";
  }

  return "OUTRO";
}

// Aceita "900", "900.00", "900,00" e "1.234,56".
function interpretarValor(valor: string | null) {
  if (!valor) return null;

  const texto = valor.trim().replace(/^R\$\s*/, "");

  if (!texto) return null;

  const normalizado = texto.includes(",")
    ? texto.replace(/\./g, "").replace(",", ".")
    : texto;
  const numero = Number(normalizado);

  return Number.isFinite(numero) && numero > 0 ? numero : null;
}

function PaginaLaboratorioProtese() {
  const { usuario, areaAtiva } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const atalhoConsumidoRef = useRef(false);
  const profissionalPadraoAplicadoRef = useRef(false);
  const [pedidos, setPedidos] = useState<PedidoProtese[]>([]);
  const [contadores, setContadores] =
    useState<ContadoresPedidosProtese | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [processando, setProcessando] = useState("");
  const [aviso, setAviso] = useState<AvisoTela | null>(null);

  const [busca, setBusca] = useState("");
  const [filtroStatus, setFiltroStatus] = useState<
    StatusPedidoProtese | "TODOS"
  >("TODOS");
  const [filtroTipo, setFiltroTipo] = useState<TipoTrabalhoProtese | "TODOS">(
    "TODOS",
  );
  const [filtroLaboratorio, setFiltroLaboratorio] = useState("");
  const [filtroInicio, setFiltroInicio] = useState("");
  const [filtroFim, setFiltroFim] = useState("");
  const [somenteAtrasados, setSomenteAtrasados] = useState(false);

  const [formularioAberto, setFormularioAberto] = useState(false);
  const [detalhe, setDetalhe] = useState<PedidoProteseDetalhado | null>(null);
  const [carregandoDetalhe, setCarregandoDetalhe] = useState(false);
  const [editando, setEditando] = useState(false);

  // Busca de paciente (mesmo padrão da ortodontia: GET /pacientes?pesquisa=).
  const [buscaPaciente, setBuscaPaciente] = useState("");
  const [pacientesEncontrados, setPacientesEncontrados] = useState<Paciente[]>(
    [],
  );
  const [buscandoPacientes, setBuscandoPacientes] = useState(false);
  const [termoBuscaConcluido, setTermoBuscaConcluido] = useState("");
  const sequenciaListaRef = useRef(0);
  const sequenciaDetalheRef = useRef(0);
  const sequenciaBuscaPacienteRef = useRef(0);
  const [pacienteSelecionado, setPacienteSelecionado] =
    useState<Paciente | null>(null);

  const [profissionais, setProfissionais] = useState<ProfissionalAgenda[]>([]);
  const [laboratorios, setLaboratorios] = useState<string[]>([]);

  // Novo pedido.
  const [novoTipo, setNovoTipo] = useState<TipoTrabalhoProtese>("COROA");
  const [novaDescricao, setNovaDescricao] = useState("");
  const [novosDentes, setNovosDentes] = useState("");
  const [novoLaboratorio, setNovoLaboratorio] = useState("");
  const [novoProfissionalId, setNovoProfissionalId] = useState("");
  const [novoStatus, setNovoStatus] = useState<
    "AGUARDANDO_ENVIO" | "ENVIADO"
  >("AGUARDANDO_ENVIO");
  const [novaDataEnvio, setNovaDataEnvio] = useState(hojeISO());
  const [novoPrazo, setNovoPrazo] = useState("");
  const [novoCusto, setNovoCusto] = useState("");
  const [novasObservacoes, setNovasObservacoes] = useState("");

  // Edição do pedido aberto no detalhe.
  const [edicaoTipo, setEdicaoTipo] = useState<TipoTrabalhoProtese>("COROA");
  const [edicaoDescricao, setEdicaoDescricao] = useState("");
  const [edicaoDentes, setEdicaoDentes] = useState("");
  const [edicaoLaboratorio, setEdicaoLaboratorio] = useState("");
  const [edicaoProfissionalId, setEdicaoProfissionalId] = useState("");
  const [edicaoPrazo, setEdicaoPrazo] = useState("");
  const [edicaoCusto, setEdicaoCusto] = useState("");
  const [edicaoObservacoes, setEdicaoObservacoes] = useState("");

  // Mudança de status pede observação opcional para o histórico.
  const [statusPendente, setStatusPendente] =
    useState<StatusPedidoProtese | null>(null);
  const [observacaoStatus, setObservacaoStatus] = useState("");

  const carregarLista = useCallback(async () => {
    const sequencia = ++sequenciaListaRef.current;
    setCarregando(true);
    setAviso(null);

    try {
      const resultado = await listarPedidosProtese({
        busca: busca.trim() || undefined,
        status: filtroStatus === "TODOS" ? undefined : filtroStatus,
        tipo: filtroTipo === "TODOS" ? undefined : filtroTipo,
        laboratorio: filtroLaboratorio.trim() || undefined,
        periodoInicio: filtroInicio || undefined,
        periodoFim: filtroFim || undefined,
        atrasados: somenteAtrasados ? "1" : undefined,
      });

      if (sequencia !== sequenciaListaRef.current) return;
      setPedidos(
        [...resultado.pedidos].sort(
          (a, b) =>
            new Date(b.updatedAt || b.createdAt).getTime() -
            new Date(a.updatedAt || a.createdAt).getTime(),
        ),
      );
      setContadores(resultado.contadores);
    } catch (error) {
      if (sequencia !== sequenciaListaRef.current) return;
      console.error(error);
      setAviso({
        tipo: "erro",
        texto: extrairMensagemErro(
          error,
          "Não foi possível carregar os pedidos de prótese.",
        ),
      });
    } finally {
      if (sequencia === sequenciaListaRef.current) setCarregando(false);
    }
  }, [
    busca,
    filtroStatus,
    filtroTipo,
    filtroLaboratorio,
    filtroInicio,
    filtroFim,
    somenteAtrasados,
  ]);

  const carregarApoio = useCallback(async () => {
    try {
      const [profissionaisResponse, laboratoriosLista] = await Promise.all([
        api.get<ProfissionalAgenda[]>("/agenda/profissionais"),
        listarLaboratoriosProtese(),
      ]);

      setProfissionais(profissionaisResponse.data);
      setLaboratorios(laboratoriosLista);
    } catch (error) {
      console.error(error);
    }
  }, []);

  useEffect(() => {
    void carregarLista();
  }, [carregarLista]);

  useEffect(() => {
    void carregarApoio();
  }, [carregarApoio]);

  // Profissional padrão = usuário logado (editável). Aplicado uma
  // vez, quando a lista de profissionais chega; se a pessoa trocar
  // para "Sem profissional definido", a escolha é respeitada.
  const profissionalPadraoId = obterProfissionalPadraoId(
    profissionais,
    usuario?.id,
    areaAtiva,
    pacienteSelecionado?.responsavelAtendimentoId,
  );

  useEffect(() => {
    if (profissionalPadraoAplicadoRef.current || !profissionalPadraoId) {
      return;
    }

    profissionalPadraoAplicadoRef.current = true;
    setNovoProfissionalId((atual) => atual || profissionalPadraoId);
  }, [profissionalPadraoId]);

  useEffect(() => {
    if (pacienteSelecionado?.responsavelAtendimentoId && !novoProfissionalId) {
      const responsavel = obterProfissionalPadraoId(
        profissionais,
        null,
        areaAtiva,
        pacienteSelecionado.responsavelAtendimentoId,
      );
      if (responsavel) setNovoProfissionalId(responsavel);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pacienteSelecionado, profissionais]);

  // Atalho da ficha do paciente:
  // /laboratorio-protese?novo=1&ctx=<ref> (IDs fora da URL; link
  // antigo com pacienteId/procedimento/valor na query ainda aceito)
  // Abre o novo pedido pré-preenchido (paciente selecionado de
  // verdade, buscado pelo id; tipo e descrição a partir do
  // procedimento), tudo editável, e limpa os parâmetros da URL
  // para atualizar a página não reabrir o formulário.
  // Atenção: "valor" é o valor do procedimento cobrado do
  // paciente, NÃO o custo do laboratório — por isso vai para as
  // observações e não para o campo de custo (que gera conta a
  // pagar).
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
    const procedimento =
      searchParams.get("procedimento")?.trim() ||
      contextoAtalho.procedimentoNome ||
      "";
    const valor = interpretarValor(
      searchParams.get("valor") || contextoAtalho.valor || null,
    );

    const restantes = new URLSearchParams(searchParams);
    restantes.delete("novo");
    restantes.delete("pacienteId");
    restantes.delete("pacienteNome");
    restantes.delete("ctx");
    restantes.delete("procedimento");
    restantes.delete("valor");
    setSearchParams(restantes, { replace: true });

    setDetalhe(null);
    setEditando(false);
    setFormularioAberto(true);

    if (procedimento) {
      setNovoTipo(inferirTipoTrabalho(procedimento));
      setNovaDescricao(procedimento);
    }

    if (valor !== null) {
      setNovasObservacoes(
        `Valor do procedimento no atendimento: ${formatarMoeda(valor)}. Conferir o custo do laboratório antes de salvar.`,
      );
    }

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
      setBuscandoPacientes(false);
      setTermoBuscaConcluido("");
      return;
    }

    // "Buscando" desde a digitação: antes do debounce a lista vazia
    // fazia a tela dizer "nenhum paciente" para nome exato existente.
    setBuscandoPacientes(true);
    const sequencia = ++sequenciaBuscaPacienteRef.current;
    const timer = window.setTimeout(() => {
      void (async () => {
        try {
          const response = await api.get<Paciente[]>("/pacientes", {
            params: { pesquisa: termo },
          });
          if (sequencia !== sequenciaBuscaPacienteRef.current) return;
          const lista = Array.isArray(response.data)
            ? response.data
            : ((response.data as unknown as { pacientes?: Paciente[]; itens?: Paciente[] })?.pacientes ??
              (response.data as unknown as { itens?: Paciente[] })?.itens ??
              []);
          setPacientesEncontrados(lista);
        } catch (error) {
          if (sequencia !== sequenciaBuscaPacienteRef.current) return;
          console.error(error);
          setPacientesEncontrados([]);
        } finally {
          if (sequencia === sequenciaBuscaPacienteRef.current) {
            setBuscandoPacientes(false);
            setTermoBuscaConcluido(termo);
          }
        }
      })();
    }, 300);

    return () => window.clearTimeout(timer);
  }, [buscaPaciente, pacienteSelecionado]);

  const resumo = useMemo(
    () => ({
      total: contadores?.total ?? pedidos.length,
      atrasados: contadores?.atrasados ?? 0,
      // "No laboratório" = já saiu da clínica: enviado, em produção ou
      // em retrabalho. Aguardando envio ainda está na clínica.
      noLaboratorio:
        (contadores?.porStatus.ENVIADO ?? 0) +
        (contadores?.porStatus.EM_PRODUCAO ?? 0) +
        (contadores?.porStatus.REFEITO ?? 0),
      aguardandoEnvio: contadores?.porStatus.AGUARDANDO_ENVIO ?? 0,
      recebidos: contadores?.porStatus.RECEBIDO ?? 0,
      instalados: contadores?.porStatus.INSTALADO ?? 0,
    }),
    [contadores, pedidos.length],
  );

  async function abrirDetalhe(pedido: PedidoProtese) {
    setCarregandoDetalhe(true);
    setAviso(null);
    setEditando(false);
    setStatusPendente(null);

    try {
      const completo = await obterPedidoProtese(pedido.id);

      setDetalhe(completo);
    } catch (error) {
      console.error(error);

      setAviso({
        tipo: "erro",
        texto: extrairMensagemErro(
          error,
          "Não foi possível abrir o pedido de prótese.",
        ),
      });
    } finally {
      setCarregandoDetalhe(false);
    }
  }

  async function recarregarDetalhe(id: string) {
    const sequencia = ++sequenciaDetalheRef.current;
    const atualizado = await obterPedidoProtese(id);
    if (sequencia === sequenciaDetalheRef.current) setDetalhe(atualizado);
    return atualizado;
  }

  function voltarParaLista() {
    setDetalhe(null);
    setEditando(false);
    setStatusPendente(null);
    setObservacaoStatus("");
    void carregarLista();
    void carregarApoio();
  }

  function limparFormularioNovo() {
    setPacienteSelecionado(null);
    setBuscaPaciente("");
    setPacientesEncontrados([]);
    setNovoTipo("COROA");
    setNovaDescricao("");
    setNovosDentes("");
    setNovoLaboratorio("");
    setNovoProfissionalId(profissionalPadraoId);
    setNovoStatus("AGUARDANDO_ENVIO");
    setNovaDataEnvio(hojeISO());
    setNovoPrazo("");
    setNovoCusto("");
    setNovasObservacoes("");
  }

  function custoParaNumero(valor: string) {
    const texto = valor.trim().replace(/\./g, "").replace(",", ".");

    if (!texto) return null;

    const numero = Number(texto);

    return Number.isNaN(numero) ? null : numero;
  }

  async function salvarNovoPedido() {
    if (!pacienteSelecionado) {
      setAviso({ tipo: "erro", texto: "Selecione o paciente do pedido." });
      return;
    }

    if (!novoLaboratorio.trim()) {
      setAviso({ tipo: "erro", texto: "Informe o laboratório." });
      return;
    }

    setProcessando("criar");
    setAviso(null);

    try {
      await criarPedidoProtese({
        pacienteId: pacienteSelecionado.id,
        tipo: novoTipo,
        descricao: novaDescricao.trim() || null,
        dentes: novosDentes.trim() || null,
        laboratorio: novoLaboratorio.trim(),
        profissionalId: novoProfissionalId || null,
        status: novoStatus,
        dataEnvio: novoStatus === "ENVIADO" ? novaDataEnvio || null : null,
        prazoEntrega: novoPrazo || null,
        custoLaboratorio: custoParaNumero(novoCusto),
        observacoes: novasObservacoes.trim() || null,
      });

      limparFormularioNovo();
      setFormularioAberto(false);
      await carregarLista();
      await carregarApoio();
      // Depois do recarregamento, senão o aviso some no setAviso(null)
      // do início de carregarLista.
      setAviso({ tipo: "sucesso", texto: "Pedido de prótese criado." });
    } catch (error) {
      console.error(error);

      setAviso({
        tipo: "erro",
        texto: extrairMensagemErro(
          error,
          "Não foi possível criar o pedido de prótese.",
        ),
      });
    } finally {
      setProcessando("");
    }
  }

  function iniciarEdicao() {
    if (!detalhe) return;

    setEdicaoTipo(detalhe.tipo);
    setEdicaoDescricao(detalhe.descricao || "");
    setEdicaoDentes(detalhe.dentes || "");
    setEdicaoLaboratorio(detalhe.laboratorio);
    setEdicaoProfissionalId(detalhe.profissionalId || "");
    setEdicaoPrazo(paraInputData(detalhe.prazoEntrega));
    setEdicaoCusto(
      detalhe.custoLaboratorio === null
        ? ""
        : String(detalhe.custoLaboratorio).replace(".", ","),
    );
    setEdicaoObservacoes(detalhe.observacoes || "");
    setEditando(true);
  }

  async function salvarEdicao() {
    if (!detalhe) return;

    setProcessando("editar");
    setAviso(null);

    try {
      await atualizarPedidoProtese(detalhe.id, {
        tipo: edicaoTipo,
        descricao: edicaoDescricao.trim() || null,
        dentes: edicaoDentes.trim() || null,
        laboratorio: edicaoLaboratorio.trim(),
        profissionalId: edicaoProfissionalId || null,
        prazoEntrega: edicaoPrazo || null,
        custoLaboratorio: custoParaNumero(edicaoCusto),
        observacoes: edicaoObservacoes.trim() || null,
      });

      await recarregarDetalhe(detalhe.id);
      // Contadores (total/atrasados/por status) recalculam ao salvar.
      await carregarLista();
      setEditando(false);
      setAviso({ tipo: "sucesso", texto: "Pedido atualizado." });
    } catch (error) {
      console.error(error);

      setAviso({
        tipo: "erro",
        texto: extrairMensagemErro(
          error,
          "Não foi possível atualizar o pedido.",
        ),
      });
    } finally {
      setProcessando("");
    }
  }

  async function confirmarMudancaStatus() {
    if (!detalhe || !statusPendente) return;

    setProcessando(`status-${statusPendente}`);
    setAviso(null);

    try {
      const statusAnterior = detalhe.status;
      await atualizarPedidoProtese(detalhe.id, {
        status: statusPendente,
        observacaoStatus: observacaoStatus.trim() || null,
      });
      // Otimista: detalhe, lista e contadores mudam na hora (pedido
      // recebido não continua "aprovado/aguardando" na tela).
      setDetalhe((atual) => (atual ? { ...atual, status: statusPendente } : atual));
      setPedidos((atuais) =>
        atuais.map((pedido) =>
          pedido.id === detalhe.id ? { ...pedido, status: statusPendente } : pedido,
        ),
      );
      setContadores((atual) =>
        atual
          ? {
              ...atual,
              porStatus: {
                ...atual.porStatus,
                [statusAnterior]: Math.max(0, (atual.porStatus[statusAnterior] ?? 0) - 1),
                [statusPendente]: (atual.porStatus[statusPendente] ?? 0) + 1,
              },
            }
          : atual,
      );
      await recarregarDetalhe(detalhe.id);
      await carregarLista();
      setStatusPendente(null);
      setObservacaoStatus("");
      setAviso({
        tipo: "sucesso",
        texto: `Status atualizado para "${ROTULOS_STATUS[statusPendente]}".`,
      });
    } catch (error) {
      console.error(error);

      setAviso({
        tipo: "erro",
        texto: extrairMensagemErro(
          error,
          "Não foi possível mudar o status do pedido.",
        ),
      });
    } finally {
      setProcessando("");
    }
  }

  async function excluirPedidoAtual() {
    if (!detalhe) return;

    const confirmado = await confirmarInterno({
      titulo: "Excluir este pedido de prótese?",
      texto: "Excluir este pedido de prótese e todo o histórico dele?",
      confirmar: "Excluir pedido",
      perigo: true,
    });

    if (!confirmado) return;

    setProcessando("excluir");
    setAviso(null);

    try {
      await excluirPedidoProtese(detalhe.id);
      setDetalhe(null);
      setEditando(false);
      setStatusPendente(null);
      await carregarLista();
      await carregarApoio();
      setAviso({ tipo: "sucesso", texto: "Pedido de prótese excluído." });
    } catch (error) {
      console.error(error);

      setAviso({
        tipo: "erro",
        texto: extrairMensagemErro(
          error,
          "Não foi possível excluir o pedido.",
        ),
      });
    } finally {
      setProcessando("");
    }
  }

  const camposPedido = (
    valores: {
      tipo: TipoTrabalhoProtese;
      descricao: string;
      dentes: string;
      laboratorio: string;
      profissionalId: string;
      prazo: string;
      custo: string;
      observacoes: string;
    },
    setters: {
      tipo: (valor: TipoTrabalhoProtese) => void;
      descricao: (valor: string) => void;
      dentes: (valor: string) => void;
      laboratorio: (valor: string) => void;
      profissionalId: (valor: string) => void;
      prazo: (valor: string) => void;
      custo: (valor: string) => void;
      observacoes: (valor: string) => void;
    },
  ) => (
    <>
      <label>
        Tipo de trabalho
        <select
          value={valores.tipo}
          onChange={(event) =>
            setters.tipo(event.target.value as TipoTrabalhoProtese)
          }
        >
          {(Object.keys(ROTULOS_TIPO) as TipoTrabalhoProtese[]).map((tipo) => (
            <option key={tipo} value={tipo}>
              {ROTULOS_TIPO[tipo]}
            </option>
          ))}
        </select>
      </label>

      <label>
        Dentes envolvidos
        <input
          value={valores.dentes}
          onChange={(event) => setters.dentes(event.target.value)}
          placeholder="Ex.: 36, 37"
        />
      </label>

      <label className="protese-field-wide">
        Descrição do trabalho
        <input
          value={valores.descricao}
          onChange={(event) => setters.descricao(event.target.value)}
          placeholder="Ex.: coroa de zircônia, cor A2"
        />
      </label>

      <label>
        Laboratório
        <input
          value={valores.laboratorio}
          onChange={(event) => setters.laboratorio(event.target.value)}
          placeholder="Nome do laboratório"
          list="laboratorios-protese-sugestoes"
        />
      </label>

      <label>
        Profissional responsável
        <select
          value={valores.profissionalId}
          onChange={(event) => setters.profissionalId(event.target.value)}
        >
          <option value="">Sem profissional definido</option>
          {profissionais.map((profissional) => (
            <option key={profissional.id} value={profissional.id}>
              {profissional.nome}
            </option>
          ))}
        </select>
        {profissionais.length === 0 && (
          <AvisoSemProfissionais areaRotulo="Odontologia" />
        )}
      </label>

      <label>
        Prazo de entrega prometido
        <input
          type="date"
          value={valores.prazo}
          onChange={(event) => setters.prazo(event.target.value)}
        />
      </label>

      <label>
        Custo do laboratório (R$)
        <input
          value={valores.custo}
          onChange={(event) => setters.custo(event.target.value)}
          placeholder="Ex.: 450,00"
          inputMode="decimal"
        />
      </label>

      <label className="protese-field-wide">
        Observações
        <input
          value={valores.observacoes}
          onChange={(event) => setters.observacoes(event.target.value)}
          placeholder="Ex.: moldagem enviada, prova marcada"
        />
      </label>
    </>
  );

  return (
    <main className="protese-page">
      <header className="protese-header">
        <div>
          <span className="protese-eyebrow">ODONTOLOGIA</span>
          <h1>Laboratório de Prótese</h1>
          <p>
            Pedidos de trabalhos protéticos enviados ao laboratório, com
            prazos, custo, status e histórico por paciente.
          </p>
        </div>

        <button
          type="button"
          className="protese-refresh-button"
          disabled={carregando}
          onClick={() => void carregarLista()}
        >
          <FiRefreshCw className={carregando ? "is-spinning" : ""} />
          Atualizar
        </button>
      </header>

      {aviso && (
        <div className={`protese-alert ${aviso.tipo}`}>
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

      <datalist id="laboratorios-protese-sugestoes">
        {laboratorios.map((laboratorio) => (
          <option key={laboratorio} value={laboratorio} />
        ))}
      </datalist>

      {detalhe ? (
        <section>
          <button
            type="button"
            className="protese-back-button"
            onClick={voltarParaLista}
          >
            <FiArrowLeft />
            Voltar para a lista
          </button>

          {carregandoDetalhe ? (
            <div className="protese-loading">
              <FiRefreshCw />
              <span>Carregando pedido...</span>
            </div>
          ) : (
            <>
              <article
                className={`protese-detail-card ${detalhe.atrasado ? "atrasado" : ""}`}
              >
                <div className="protese-detail-main">
                  <div className="protese-detail-patient">
                    <span className="protese-patient-avatar">
                      {(detalhe.paciente?.nome || "P")
                        .charAt(0)
                        .toUpperCase()}
                    </span>
                    <div>
                      <Link to={`/pacientes/${detalhe.pacienteId}`}>
                        {detalhe.paciente?.nome || "Paciente sem nome"}
                      </Link>
                      <span>
                        {ROTULOS_TIPO[detalhe.tipo]}
                        {detalhe.dentes ? ` • dentes ${detalhe.dentes}` : ""}
                        {` • ${detalhe.laboratorio}`}
                      </span>
                    </div>
                    {detalhe.atrasado && (
                      <span className="protese-atrasado-badge">
                        <FiAlertTriangle /> Atrasado
                      </span>
                    )}
                    <span
                      className={`protese-status-badge status-${detalhe.status.toLowerCase()}`}
                    >
                      {ROTULOS_STATUS[detalhe.status]}
                    </span>
                  </div>

                  <dl className="protese-detail-grid">
                    <div>
                      <dt>Profissional</dt>
                      <dd>{detalhe.profissional?.nome || "—"}</dd>
                    </div>
                    <div>
                      <dt>Data de envio</dt>
                      <dd>{formatarData(detalhe.dataEnvio)}</dd>
                    </div>
                    <div>
                      <dt>Prazo prometido</dt>
                      <dd>{formatarData(detalhe.prazoEntrega)}</dd>
                    </div>
                    <div>
                      <dt>Recebido em</dt>
                      <dd>{formatarData(detalhe.dataRecebimento)}</dd>
                    </div>
                    <div>
                      <dt>Instalado em</dt>
                      <dd>{formatarData(detalhe.dataInstalacao)}</dd>
                    </div>
                    <div>
                      <dt>Custo do laboratório</dt>
                      <dd>{formatarMoeda(detalhe.custoLaboratorio)}</dd>
                    </div>
                    {detalhe.contaPagar && (
                      <div>
                        <dt>Conta a pagar</dt>
                        <dd>
                          {formatarMoeda(detalhe.contaPagar.valor)} —{" "}
                          {detalhe.contaPagar.status === "PAGA"
                            ? "paga"
                            : detalhe.contaPagar.status === "PARCIAL"
                              ? "parcialmente paga"
                              : "pendente"}
                          {detalhe.contaPagar.vencimento
                            ? `, vence em ${formatarData(detalhe.contaPagar.vencimento)}`
                            : ""}
                          {detalhe.contaPagar.preservadaAposBaixa
                            ? " (já tinha baixa e foi preservada sem alteração)"
                            : ""}
                        </dd>
                      </div>
                    )}
                    {detalhe.descricao && (
                      <div className="protese-detail-observacoes">
                        <dt>Descrição</dt>
                        <dd>{detalhe.descricao}</dd>
                      </div>
                    )}
                    {detalhe.observacoes && (
                      <div className="protese-detail-observacoes">
                        <dt>Observações</dt>
                        <dd>{detalhe.observacoes}</dd>
                      </div>
                    )}
                  </dl>

                  <Link
                    to={`/pacientes/${detalhe.pacienteId}`}
                    className="protese-patient-link"
                  >
                    <FiUser />
                    Ver ficha do paciente (prontuário e odontograma)
                  </Link>
                </div>

                <aside
                  className={`protese-prazo-destaque ${
                    detalhe.prazoEntrega ? "has-return" : ""
                  }`}
                >
                  <span>
                    <FiCalendar />
                    Prazo de entrega
                  </span>
                  <strong>
                    {detalhe.prazoEntrega
                      ? formatarData(detalhe.prazoEntrega)
                      : "Sem prazo definido"}
                  </strong>
                  <small>
                    {detalhe.atrasado
                      ? "Prazo vencido e o trabalho ainda não foi recebido. Vale cobrar o laboratório."
                      : "Prazo prometido pelo laboratório na hora do envio."}
                  </small>
                </aside>
              </article>

              <div className="protese-detail-actions">
                {TRANSICOES[detalhe.status].map((status) => (
                  <button
                    key={status}
                    type="button"
                    className={
                      status === "CANCELADO"
                        ? "protese-delete-button"
                        : status === "INSTALADO" || status === "RECEBIDO"
                          ? "protese-finish-button"
                          : "protese-pause-button"
                    }
                    disabled={Boolean(processando)}
                    onClick={() => setStatusPendente(status)}
                  >
                    {ROTULOS_ACAO_STATUS[status]}
                  </button>
                ))}

                {detalhe.status !== "CANCELADO" &&
                  detalhe.status !== "INSTALADO" && (
                    <button
                      type="button"
                      className="protese-resume-button"
                      disabled={Boolean(processando)}
                      onClick={iniciarEdicao}
                    >
                      Editar pedido
                    </button>
                  )}

                <button
                  type="button"
                  className="protese-delete-button"
                  disabled={Boolean(processando)}
                  onClick={() => void excluirPedidoAtual()}
                >
                  <FiTrash2 />
                  Excluir pedido
                </button>
              </div>

              {statusPendente && (
                <div className="protese-status-box">
                  <label>
                    Observação para o histórico (opcional)
                    <input
                      value={observacaoStatus}
                      onChange={(event) =>
                        setObservacaoStatus(event.target.value)
                      }
                      placeholder="Ex.: prova aprovada, laboratório confirmou o prazo"
                    />
                  </label>
                  <div className="protese-form-actions">
                    <button
                      type="button"
                      className="protese-cancel-button"
                      onClick={() => {
                        setStatusPendente(null);
                        setObservacaoStatus("");
                      }}
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      className="protese-finish-button"
                      disabled={processando === `status-${statusPendente}`}
                      onClick={() => void confirmarMudancaStatus()}
                    >
                      Confirmar: {ROTULOS_STATUS[statusPendente]}
                    </button>
                  </div>
                </div>
              )}

              {editando && (
                <section className="protese-section">
                  <h2>Editar pedido</h2>
                  <div className="protese-form-grid">
                    {camposPedido(
                      {
                        tipo: edicaoTipo,
                        descricao: edicaoDescricao,
                        dentes: edicaoDentes,
                        laboratorio: edicaoLaboratorio,
                        profissionalId: edicaoProfissionalId,
                        prazo: edicaoPrazo,
                        custo: edicaoCusto,
                        observacoes: edicaoObservacoes,
                      },
                      {
                        tipo: setEdicaoTipo,
                        descricao: setEdicaoDescricao,
                        dentes: setEdicaoDentes,
                        laboratorio: setEdicaoLaboratorio,
                        profissionalId: setEdicaoProfissionalId,
                        prazo: setEdicaoPrazo,
                        custo: setEdicaoCusto,
                        observacoes: setEdicaoObservacoes,
                      },
                    )}
                  </div>
                  <div className="protese-form-actions">
                    <button
                      type="button"
                      className="protese-cancel-button"
                      onClick={() => setEditando(false)}
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      className="protese-primary-button"
                      disabled={processando === "editar"}
                      onClick={() => void salvarEdicao()}
                    >
                      Salvar alterações
                    </button>
                  </div>
                </section>
              )}

              <section className="protese-section">
                <h2>Histórico de status</h2>
                {detalhe.historico.length === 0 ? (
                  <p className="protese-empty-note">
                    Nenhuma mudança de status registrada.
                  </p>
                ) : (
                  <div className="protese-table-wrap">
                    <table className="protese-table">
                      <thead>
                        <tr>
                          <th>Data</th>
                          <th>De</th>
                          <th>Para</th>
                          <th>Observação</th>
                          <th>Por</th>
                        </tr>
                      </thead>
                      <tbody>
                        {detalhe.historico.map((registro) => (
                          <tr key={registro.id}>
                            <td>{formatarDataHora(registro.createdAt)}</td>
                            <td>
                              {registro.statusAnterior
                                ? ROTULOS_STATUS[registro.statusAnterior]
                                : "Criação do pedido"}
                            </td>
                            <td>
                              <span
                                className={`protese-status-badge status-${registro.statusNovo.toLowerCase()}`}
                              >
                                {ROTULOS_STATUS[registro.statusNovo]}
                              </span>
                            </td>
                            <td>{registro.observacoes || "—"}</td>
                            <td>{registro.usuario?.nome || "—"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </>
          )}
        </section>
      ) : (
        <>
          <section className="protese-summary-grid">
            <article className="protese-summary-card">
              <span>Total de pedidos</span>
              <strong>{resumo.total}</strong>
            </article>
            <article className="protese-summary-card">
              <span>Aguardando envio</span>
              <strong>{resumo.aguardandoEnvio}</strong>
              <small>Pedidos criados que ainda estão na clínica, sem enviar ao laboratório.</small>
            </article>
            <article className="protese-summary-card">
              <span>No laboratório</span>
              <strong>{resumo.noLaboratorio}</strong>
              <small>Enviados, em produção ou em retrabalho.</small>
            </article>
            <article
              className={`protese-summary-card ${resumo.atrasados > 0 ? "atrasados" : ""}`}
            >
              <span>Atrasados</span>
              <strong>{resumo.atrasados}</strong>
            </article>
            <article className="protese-summary-card">
              <span>Recebidos</span>
              <strong>{resumo.recebidos}</strong>
            </article>
            <article className="protese-summary-card">
              <span>Instalados</span>
              <strong>{resumo.instalados}</strong>
            </article>
          </section>

          <div className="protese-list-header">
            <h2>Pedidos de prótese</h2>
            <button
              type="button"
              className="protese-primary-button"
              onClick={() => setFormularioAberto((aberto) => !aberto)}
            >
              <FiPlus />
              Novo pedido
            </button>
          </div>

          <div className="protese-filters">
            <label className="protese-search-field">
              <FiSearch />
              <input
                value={busca}
                onChange={(event) => setBusca(event.target.value)}
                placeholder="Buscar por paciente"
              />
            </label>

            <label className="protese-filter">
              Status
              <select
                value={filtroStatus}
                onChange={(event) =>
                  setFiltroStatus(
                    event.target.value as StatusPedidoProtese | "TODOS",
                  )
                }
              >
                <option value="TODOS">Todos</option>
                {(Object.keys(ROTULOS_STATUS) as StatusPedidoProtese[]).map(
                  (status) => (
                    <option key={status} value={status}>
                      {ROTULOS_STATUS[status]}
                    </option>
                  ),
                )}
              </select>
            </label>

            <label className="protese-filter">
              Tipo
              <select
                value={filtroTipo}
                onChange={(event) =>
                  setFiltroTipo(
                    event.target.value as TipoTrabalhoProtese | "TODOS",
                  )
                }
              >
                <option value="TODOS">Todos</option>
                {(Object.keys(ROTULOS_TIPO) as TipoTrabalhoProtese[]).map(
                  (tipo) => (
                    <option key={tipo} value={tipo}>
                      {ROTULOS_TIPO[tipo]}
                    </option>
                  ),
                )}
              </select>
            </label>

            <label className="protese-filter">
              Laboratório
              <input
                value={filtroLaboratorio}
                onChange={(event) => setFiltroLaboratorio(event.target.value)}
                placeholder="Nome do laboratório"
                list="laboratorios-protese-sugestoes"
              />
            </label>

            <label className="protese-filter">
              Prazo de
              <input
                type="date"
                value={filtroInicio}
                onChange={(event) => setFiltroInicio(event.target.value)}
              />
            </label>

            <label className="protese-filter">
              Prazo até
              <input
                type="date"
                value={filtroFim}
                onChange={(event) => setFiltroFim(event.target.value)}
              />
            </label>

            <label className="protese-filter">
              Atrasados
              <select
                value={somenteAtrasados ? "SIM" : "NAO"}
                onChange={(event) =>
                  setSomenteAtrasados(event.target.value === "SIM")
                }
              >
                <option value="NAO">Todos</option>
                <option value="SIM">Só atrasados</option>
              </select>
            </label>
          </div>

          {formularioAberto && (
            <section className="protese-section">
              <h2>Novo pedido de prótese</h2>
              <p className="protese-section-hint">
                O pedido nasce aguardando envio ou já enviado ao laboratório.
                O prazo prometido alimenta o alerta de atraso.
              </p>

              <div className="protese-form-grid">
                <label className="protese-field-wide">
                  Paciente
                  {pacienteSelecionado ? (
                    <span className="protese-selected-patient">
                      {pacienteSelecionado.nome}
                      <button
                        type="button"
                        onClick={() => {
                          setPacienteSelecionado(null);
                          setBuscaPaciente("");
                        }}
                      >
                        Trocar
                      </button>
                    </span>
                  ) : (
                    <input
                      value={buscaPaciente}
                      onChange={(event) =>
                        setBuscaPaciente(event.target.value)
                      }
                      placeholder="Digite o nome do paciente"
                    />
                  )}
                </label>

                {!pacienteSelecionado && buscaPaciente.trim() && (
                  <div className="protese-patient-results protese-field-wide">
                    {buscandoPacientes || termoBuscaConcluido !== buscaPaciente.trim() ? (
                      <span className="protese-searching">
                        Buscando pacientes...
                      </span>
                    ) : pacientesEncontrados.length === 0 ? (
                      <span className="protese-searching">
                        Nenhum paciente encontrado.
                      </span>
                    ) : (
                      pacientesEncontrados.map((paciente) => (
                        <button
                          key={paciente.id}
                          type="button"
                          onClick={() => setPacienteSelecionado(paciente)}
                        >
                          {paciente.nome}
                        </button>
                      ))
                    )}
                  </div>
                )}

                {camposPedido(
                  {
                    tipo: novoTipo,
                    descricao: novaDescricao,
                    dentes: novosDentes,
                    laboratorio: novoLaboratorio,
                    profissionalId: novoProfissionalId,
                    prazo: novoPrazo,
                    custo: novoCusto,
                    observacoes: novasObservacoes,
                  },
                  {
                    tipo: setNovoTipo,
                    descricao: setNovaDescricao,
                    dentes: setNovosDentes,
                    laboratorio: setNovoLaboratorio,
                    profissionalId: setNovoProfissionalId,
                    prazo: setNovoPrazo,
                    custo: setNovoCusto,
                    observacoes: setNovasObservacoes,
                  },
                )}

                <label>
                  Situação inicial
                  <select
                    value={novoStatus}
                    onChange={(event) =>
                      setNovoStatus(
                        event.target.value as "AGUARDANDO_ENVIO" | "ENVIADO",
                      )
                    }
                  >
                    <option value="AGUARDANDO_ENVIO">
                      Aguardando envio
                    </option>
                    <option value="ENVIADO">Já enviado ao laboratório</option>
                  </select>
                </label>

                {novoStatus === "ENVIADO" && (
                  <label>
                    Data de envio
                    <input
                      type="date"
                      value={novaDataEnvio}
                      onChange={(event) =>
                        setNovaDataEnvio(event.target.value)
                      }
                    />
                  </label>
                )}
              </div>

              <div className="protese-form-actions">
                <button
                  type="button"
                  className="protese-cancel-button"
                  onClick={() => {
                    limparFormularioNovo();
                    setFormularioAberto(false);
                  }}
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  className="protese-primary-button"
                  disabled={processando === "criar"}
                  onClick={() => void salvarNovoPedido()}
                >
                  Criar pedido
                </button>
              </div>
            </section>
          )}

          {carregando ? (
            <div className="protese-loading">
              <FiRefreshCw />
              <span>Carregando pedidos...</span>
            </div>
          ) : pedidos.length === 0 ? (
            <div className="protese-empty">
              <FiClock />
              <strong>Nenhum pedido de prótese encontrado</strong>
              <p>
                Crie o primeiro pedido ou ajuste os filtros para ver os
                trabalhos enviados ao laboratório.
              </p>
            </div>
          ) : (
            <div className="protese-list">
              {pedidos.map((pedido) => (
                <button
                  key={pedido.id}
                  type="button"
                  className={`protese-card ${pedido.atrasado ? "atrasado" : ""}`}
                  onClick={() => void abrirDetalhe(pedido)}
                >
                  <span className="protese-card-main">
                    <span className="protese-patient-avatar">
                      {(pedido.paciente?.nome || "P")
                        .charAt(0)
                        .toUpperCase()}
                    </span>
                    <span className="protese-card-info">
                      <strong>
                        {pedido.paciente?.nome || "Paciente sem nome"}
                      </strong>
                      <span>
                        {ROTULOS_TIPO[pedido.tipo]}
                        {pedido.dentes ? ` • dentes ${pedido.dentes}` : ""}
                        {` • ${pedido.laboratorio}`}
                        {pedido.profissional?.nome
                          ? ` • ${pedido.profissional.nome}`
                          : ""}
                      </span>
                      <span
                        className={`protese-prazo-line ${pedido.atrasado ? "atrasado" : ""}`}
                      >
                        <FiCalendar />
                        {pedido.prazoEntrega
                          ? `Prazo: ${formatarData(pedido.prazoEntrega)}${pedido.atrasado ? " (vencido)" : ""}`
                          : "Sem prazo definido"}
                        {pedido.custoLaboratorio !== null
                          ? ` • ${formatarMoeda(pedido.custoLaboratorio)}`
                          : ""}
                      </span>
                    </span>
                    {pedido.atrasado && (
                      <span className="protese-atrasado-badge">
                        <FiAlertTriangle /> Atrasado
                      </span>
                    )}
                    <span
                      className={`protese-status-badge status-${pedido.status.toLowerCase()}`}
                    >
                      {ROTULOS_STATUS[pedido.status]}
                    </span>
                    <FiChevronRight />
                  </span>
                </button>
              ))}
            </div>
          )}
        </>
      )}
    </main>
  );
}

export default PaginaLaboratorioProtese;
