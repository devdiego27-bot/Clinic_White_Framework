// Página do módulo WhatsApp: confirmações/lembretes, modelos de mensagem
// e histórico por paciente.
//
// Envio manual definitivo: o botão prepara a mensagem, registra como
// PENDENTE e abre o link wa.me. Nada é marcado como enviado sem a
// confirmação da recepção. (O backend da conexão oficial segue intacto
// e reversível; só a interface de conexão foi removida a pedido do dono.)

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";

import axios from "axios";

import {
  FaWhatsapp,
} from "react-icons/fa";

import {
  FiAlertTriangle,
  FiCalendar,
  FiCheck,
  FiCheckCircle,
  FiClock,
  FiCopy,
  FiEdit2,
  FiExternalLink,
  FiMessageCircle,
  FiPlus,
  FiRefreshCw,
  FiSearch,
  FiSend,
  FiTrash2,
  FiUser,
  FiUsers,
  FiX,
} from "react-icons/fi";

import {
  Link,
} from "react-router-dom";

import api from "../../services/api";

import {
  atualizarModeloWhatsApp,
  cancelarMensagemWhatsApp,
  criarModeloWhatsApp,
  enviarMensagemWhatsApp,
  excluirModeloWhatsApp,
  listarConfirmacoesWhatsApp,
  listarHistoricoWhatsApp,
  listarModelosWhatsApp,
  marcarMensagemEnviada,
  marcarMensagemFalhou,
} from "../../services/whatsapp";

import type {
  ConfirmacaoWhatsApp,
  MensagemWhatsAppHistorico,
  ModeloMensagemWhatsApp,
  ResumoConfirmacoes,
  StatusConfirmacaoWhatsApp,
  StatusMensagemWhatsApp,
  TipoMensagemWhatsApp,
} from "../../types/whatsapp";

import { resolverPreviaModelo } from "./previa-modelo";
import { useAuth } from "../../contexts/AuthContext";
import { identidadeClinicaExibicao } from "../../services/tenant-contexto";
import { textoCorrespondeBusca } from "../../utils/busca-e-datas";

import { confirmarInterno } from "../../utils/dialogo-interno";
import "./whatsapp.css";

type AbaWhatsApp = "confirmacoes" | "modelos" | "historico";

interface AvisoTela {
  tipo: "sucesso" | "erro" | "info";
  texto: string;
}

const TIPOS_MENSAGEM: TipoMensagemWhatsApp[] = [
  "CONFIRMACAO",
  "LEMBRETE",
  "REAGENDAMENTO",
  "CANCELAMENTO",
  "GERAL",
];

const ROTULOS_TIPO: Record<TipoMensagemWhatsApp, string> = {
  CONFIRMACAO: "Confirmação",
  LEMBRETE: "Lembrete",
  REAGENDAMENTO: "Reagendamento",
  CANCELAMENTO: "Cancelamento",
  GERAL: "Geral",
};

const ROTULOS_STATUS_MENSAGEM: Record<StatusMensagemWhatsApp, string> = {
  PENDENTE: "Pendente",
  ENVIADO: "Enviado",
  FALHOU: "Falhou",
  CANCELADO: "Cancelado",
};

const ROTULOS_STATUS_ENTREGA: Record<string, string> = {
  sent: "enviada à Meta",
  delivered: "entregue",
  read: "lida",
  failed: "falha na entrega",
  deleted: "excluída",
};

const ROTULOS_STATUS_CONFIRMACAO: Record<StatusConfirmacaoWhatsApp, string> = {
  pendente: "Pendente",
  confirmado: "Confirmado",
  enviado: "Enviado",
  falhou: "Falhou",
  cancelado: "Cancelado",
  encerrado: "Encerrado",
};

const VARIAVEIS_MODELO = [
  "{{nome}}",
  "{{primeiro_nome}}",
  "{{data}}",
  "{{hora}}",
  "{{procedimento}}",
  "{{profissional}}",
  "{{sala}}",
  "{{clinica}}",
  "{{endereco}}",
];

function formatarDataHora(valor: string | null | undefined) {
  if (!valor) return null;

  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(new Date(valor));
}

function formatarDataCompleta(valor: string) {
  const texto = new Intl.DateTimeFormat("pt-BR", {
    weekday: "long",
    day: "2-digit",
    month: "long",
  }).format(new Date(valor));

  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

function formatarHorario(valor: string) {
  return new Intl.DateTimeFormat("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(valor));
}

function obterInicioHoje() {
  const data = new Date();

  data.setHours(0, 0, 0, 0);

  return data;
}

// Mesmo período da Central de Confirmações (varredura 13): hoje e
// amanhã — antes eram 7 dias e os contadores divergiam.
function obterFimPeriodo(dias = 2) {
  const data = obterInicioHoje();

  data.setDate(data.getDate() + dias);

  return data;
}

function normalizarPesquisa(valor: string | null | undefined) {
  return String(valor || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function extrairMensagemErro(error: unknown, mensagemPadrao: string) {
  if (axios.isAxiosError(error)) {
    return error.response?.data?.erro || mensagemPadrao;
  }

  if (error instanceof Error) {
    return error.message || mensagemPadrao;
  }

  return mensagemPadrao;
}

async function copiarTexto(texto: string) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(texto);

    return;
  }

  const textarea = document.createElement("textarea");

  textarea.value = texto;
  textarea.style.position = "fixed";
  textarea.style.left = "-9999px";
  textarea.style.top = "0";

  document.body.appendChild(textarea);
  textarea.focus();
  textarea.select();

  const copiado = document.execCommand("copy");

  document.body.removeChild(textarea);

  if (!copiado) {
    throw new Error("Não foi possível copiar a mensagem.");
  }
}

function PaginaWhatsApp() {
  const { contextoTenant, areaAtiva } = useAuth();
  // Prévia com nome/endereço reais cadastrados da clínica (sem
  // endereço, a linha some — igual ao envio; varredura 8).
  const identidadeClinica = identidadeClinicaExibicao(contextoTenant);
  const nomeClinica = identidadeClinica.nome;
  const enderecoClinica = identidadeClinica.enderecoCompleto;
  const [aba, setAba] = useState<AbaWhatsApp>("confirmacoes");
  const [confirmacoes, setConfirmacoes] = useState<ConfirmacaoWhatsApp[]>([]);
  const [resumoConfirmacoes, setResumoConfirmacoes] =
    useState<ResumoConfirmacoes | null>(null);
  const [modelos, setModelos] = useState<ModeloMensagemWhatsApp[]>([]);
  const [historico, setHistorico] = useState<MensagemWhatsAppHistorico[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [processando, setProcessando] = useState("");
  const [aviso, setAviso] = useState<AvisoTela | null>(null);

  const [filtroStatusConfirmacao, setFiltroStatusConfirmacao] =
    useState<StatusConfirmacaoWhatsApp | "TODOS">("TODOS");
  const [pesquisa, setPesquisa] = useState("");
  const [filtroStatusHistorico, setFiltroStatusHistorico] =
    useState<StatusMensagemWhatsApp | "TODOS">("TODOS");

  const [modalEnvio, setModalEnvio] = useState<ConfirmacaoWhatsApp | null>(
    null,
  );
  const [tipoEnvio, setTipoEnvio] =
    useState<TipoMensagemWhatsApp>("CONFIRMACAO");
  const [modeloEnvioId, setModeloEnvioId] = useState("");

  const [editorModelo, setEditorModelo] = useState<{
    id: string | null;
    nome: string;
    tipo: TipoMensagemWhatsApp;
    conteudo: string;
    ativo: boolean;
    areaSistema: string;
  } | null>(null);

  const carregarTudo = useCallback(async () => {
    setCarregando(true);
    setAviso(null);

    try {
      const [listaConfirmacoes, listaModelos, listaHistorico] =
        await Promise.all([
          listarConfirmacoesWhatsApp({
            inicio: obterInicioHoje().toISOString(),
            fim: obterFimPeriodo().toISOString(),
          }),
          listarModelosWhatsApp(),
          listarHistoricoWhatsApp({ limite: 100 }),
        ]);

      setConfirmacoes(listaConfirmacoes.confirmacoes);
      setResumoConfirmacoes(listaConfirmacoes.resumo);
      setModelos(listaModelos);
      setHistorico(listaHistorico);
    } catch (error) {
      console.error(error);

      setAviso({
        tipo: "erro",
        texto: extrairMensagemErro(
          error,
          "Não foi possível carregar o módulo WhatsApp.",
        ),
      });
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    void carregarTudo();
  }, [carregarTudo]);

  async function recarregarListas() {
    try {
      const [listaConfirmacoes, listaHistorico] = await Promise.all([
        listarConfirmacoesWhatsApp({
          inicio: obterInicioHoje().toISOString(),
          fim: obterFimPeriodo().toISOString(),
        }),
        listarHistoricoWhatsApp({ limite: 100 }),
      ]);

      setConfirmacoes(listaConfirmacoes.confirmacoes);
      setResumoConfirmacoes(listaConfirmacoes.resumo);
      setHistorico(listaHistorico);
    } catch (error) {
      console.error(error);
    }
  }

  // Contadores da fonte única do backend (varredura 13), mesmos da
  // Central e da Agenda — nada de recontar aqui com outro critério.
  const estatisticas = {
    aguardando: resumoConfirmacoes?.aguardando ?? 0,
    semMensagem: resumoConfirmacoes?.semMensagem ?? 0,
    confirmados: resumoConfirmacoes?.confirmados ?? 0,
    enviados: resumoConfirmacoes?.enviadosAguardandoResposta ?? 0,
    falharam: resumoConfirmacoes?.falhou ?? 0,
    // Fila é do histórico inteiro (mensagens pendentes de envio),
    // não só de hoje/amanhã — rotulado no cartão.
    naFila: historico.filter((item) => item.status === "PENDENTE").length,
  };

  const confirmacoesFiltradas = useMemo(() => {
    const termo = normalizarPesquisa(pesquisa);

    return confirmacoes.filter((item) => {
      if (
        filtroStatusConfirmacao !== "TODOS" &&
        item.statusConfirmacao !== filtroStatusConfirmacao
      ) {
        return false;
      }

      if (!termo) return true;

      return textoCorrespondeBusca(
        [
          item.paciente?.nome,
          item.procedimento,
          item.titulo,
          item.paciente?.whatsapp,
          item.paciente?.telefone,
        ].join(" "),
        pesquisa,
      );
    });
  }, [confirmacoes, filtroStatusConfirmacao, pesquisa]);

  const historicoFiltrado = useMemo(() => {
    const termo = normalizarPesquisa(pesquisa);

    return historico.filter((item) => {
      if (
        filtroStatusHistorico !== "TODOS" &&
        item.status !== filtroStatusHistorico
      ) {
        return false;
      }

      if (!termo) return true;

      return textoCorrespondeBusca(
        [
          item.paciente?.nome,
          item.telefone,
          item.conteudo,
          item.modelo?.nome,
        ].join(" "),
        pesquisa,
      );
    });
  }, [historico, filtroStatusHistorico, pesquisa]);

  const modelosParaEnvio = useMemo(
    () =>
      modelos.filter(
        (modelo) =>
          modelo.ativo &&
          modelo.tipo === tipoEnvio &&
          (!modelo.areaSistema ||
            modelo.areaSistema === "AMBAS" ||
            modelo.areaSistema === areaAtiva),
      ),
    [modelos, tipoEnvio, areaAtiva],
  );

  function abrirModalEnvio(confirmacao: ConfirmacaoWhatsApp) {
    setTipoEnvio("CONFIRMACAO");
    setModeloEnvioId("");
    setModalEnvio(confirmacao);
  }

  async function confirmarEnvio() {
    if (!modalEnvio) return;

    const chave = `enviar-${modalEnvio.id}`;

    try {
      setProcessando(chave);
      setAviso(null);

      const resultado = await enviarMensagemWhatsApp({
        agendamentoId: modalEnvio.id,
        tipo: tipoEnvio,
        modeloId: modeloEnvioId || null,
      });

      setModalEnvio(null);

      await recarregarListas();

      if (resultado.url) {
        window.open(resultado.url, "_blank");
      }

      setAviso({
        tipo: "info",
        texto:
          "Mensagem registrada como pendente e conversa aberta no WhatsApp. Envie a mensagem lá e depois confirme aqui com o botão “Já enviei”.",
      });
    } catch (error) {
      console.error(error);

      // Se o backend devolver o link wa.me mesmo no erro, abre a
      // conversa para a recepção enviar manualmente.
      if (
        axios.isAxiosError(error) &&
        typeof error.response?.data?.url === "string" &&
        error.response.data.url
      ) {
        const urlFallback = error.response.data.url as string;

        setModalEnvio(null);
        window.open(urlFallback, "_blank");
        await recarregarListas();

        setAviso({
          tipo: "info",
          texto: `${extrairMensagemErro(error, "Não foi possível preparar o envio.")} A conversa foi aberta no WhatsApp para enviar manualmente — depois confirme aqui com o botão “Já enviei”.`,
        });

        return;
      }

      setAviso({
        tipo: "erro",
        texto: extrairMensagemErro(
          error,
          "Não foi possível preparar o envio.",
        ),
      });
    } finally {
      setProcessando("");
    }
  }

  async function marcarComoConfirmado(confirmacao: ConfirmacaoWhatsApp) {
    const chave = `confirmar-${confirmacao.id}`;

    try {
      setProcessando(chave);
      setAviso(null);

      await api.patch(`/agendamentos/${confirmacao.id}/status`, {
        status: "CONFIRMADO",
      });

      await recarregarListas();

      setAviso({
        tipo: "sucesso",
        texto: `${confirmacao.paciente?.nome || "Paciente"} foi marcado como confirmado.`,
      });
    } catch (error) {
      console.error(error);

      setAviso({
        tipo: "erro",
        texto: extrairMensagemErro(
          error,
          "Não foi possível confirmar o agendamento.",
        ),
      });
    } finally {
      setProcessando("");
    }
  }

  async function confirmarMensagemEnviada(
    mensagem: MensagemWhatsAppHistorico,
  ) {
    const chave = `enviado-${mensagem.id}`;

    try {
      setProcessando(chave);
      setAviso(null);

      await marcarMensagemEnviada(mensagem.id);
      await recarregarListas();

      setAviso({
        tipo: "sucesso",
        texto: "Envio confirmado e registrado no histórico.",
      });
    } catch (error) {
      console.error(error);

      setAviso({
        tipo: "erro",
        texto: extrairMensagemErro(
          error,
          "Não foi possível confirmar o envio.",
        ),
      });
    } finally {
      setProcessando("");
    }
  }

  async function registrarFalha(mensagem: MensagemWhatsAppHistorico) {
    const chave = `falhou-${mensagem.id}`;

    try {
      setProcessando(chave);
      setAviso(null);

      await marcarMensagemFalhou(mensagem.id);
      await recarregarListas();

      setAviso({
        tipo: "info",
        texto: "Mensagem marcada como falha no envio. Tente novamente depois.",
      });
    } catch (error) {
      console.error(error);

      setAviso({
        tipo: "erro",
        texto: extrairMensagemErro(
          error,
          "Não foi possível registrar a falha.",
        ),
      });
    } finally {
      setProcessando("");
    }
  }

  async function cancelarMensagem(mensagem: MensagemWhatsAppHistorico) {
    const chave = `cancelar-${mensagem.id}`;

    try {
      setProcessando(chave);
      setAviso(null);

      await cancelarMensagemWhatsApp(mensagem.id);
      await recarregarListas();
    } catch (error) {
      console.error(error);

      setAviso({
        tipo: "erro",
        texto: extrairMensagemErro(
          error,
          "Não foi possível cancelar a mensagem.",
        ),
      });
    } finally {
      setProcessando("");
    }
  }

  async function copiarMensagemHistorico(
    mensagem: MensagemWhatsAppHistorico,
  ) {
    const chave = `copiar-${mensagem.id}`;

    try {
      setProcessando(chave);

      await copiarTexto(mensagem.conteudo);

      setAviso({ tipo: "sucesso", texto: "Mensagem copiada." });
    } catch (error) {
      console.error(error);

      setAviso({
        tipo: "erro",
        texto: extrairMensagemErro(
          error,
          "Não foi possível copiar a mensagem.",
        ),
      });
    } finally {
      setProcessando("");
    }
  }

  function abrirEditorModelo(modelo?: ModeloMensagemWhatsApp) {
    setEditorModelo(
      modelo
        ? {
            id: modelo.id,
            nome: modelo.nome,
            tipo: modelo.tipo,
            conteudo: modelo.conteudo,
            ativo: modelo.ativo,
            areaSistema: modelo.areaSistema || "AMBAS",
          }
        : {
            id: null,
            nome: "",
            tipo: "GERAL",
            conteudo: "",
            ativo: true,
            areaSistema: "",
          },
    );
  }

  async function salvarModelo() {
    if (!editorModelo) return;

    const chave = "salvar-modelo";

    try {
      setProcessando(chave);
      setAviso(null);

      if (!editorModelo.areaSistema) {
      setAviso({
        tipo: "erro",
        texto: "Selecione a área do modelo (somente esta área ou Ambas).",
      });
      return;
    }
    const dadosModelo = {
        nome: editorModelo.nome,
        tipo: editorModelo.tipo,
        conteudo: editorModelo.conteudo,
        ativo: editorModelo.ativo,
        areaSistema: editorModelo.areaSistema,
      };

      if (editorModelo.id) {
        await atualizarModeloWhatsApp(editorModelo.id, dadosModelo);
      } else {
        await criarModeloWhatsApp(dadosModelo);
      }

      setEditorModelo(null);
      setModelos(await listarModelosWhatsApp());

      setAviso({ tipo: "sucesso", texto: "Modelo salvo com sucesso." });
    } catch (error) {
      console.error(error);

      setAviso({
        tipo: "erro",
        texto: extrairMensagemErro(error, "Não foi possível salvar o modelo."),
      });
    } finally {
      setProcessando("");
    }
  }

  async function alternarModeloAtivo(modelo: ModeloMensagemWhatsApp) {
    const chave = `modelo-ativo-${modelo.id}`;

    try {
      setProcessando(chave);

      await atualizarModeloWhatsApp(modelo.id, { ativo: !modelo.ativo });
      setModelos(await listarModelosWhatsApp());
    } catch (error) {
      console.error(error);

      setAviso({
        tipo: "erro",
        texto: extrairMensagemErro(
          error,
          "Não foi possível alterar o modelo.",
        ),
      });
    } finally {
      setProcessando("");
    }
  }

  async function excluirModelo(modelo: ModeloMensagemWhatsApp) {
    const confirmado = await confirmarInterno({
      titulo: "Excluir este modelo?",
      texto: `Excluir o modelo “${modelo.nome}”? O histórico de mensagens que o usaram é mantido.`,
      confirmar: "Excluir modelo",
      perigo: true,
    });

    if (!confirmado) {
      return;
    }

    const chave = `modelo-excluir-${modelo.id}`;

    try {
      setProcessando(chave);

      await excluirModeloWhatsApp(modelo.id);
      setModelos(await listarModelosWhatsApp());

      setAviso({ tipo: "sucesso", texto: "Modelo excluído." });
    } catch (error) {
      console.error(error);

      setAviso({
        tipo: "erro",
        texto: extrairMensagemErro(
          error,
          "Não foi possível excluir o modelo.",
        ),
      });
    } finally {
      setProcessando("");
    }
  }

  function renderizarConfirmacao(confirmacao: ConfirmacaoWhatsApp) {
    const processandoEnvio = processando === `enviar-${confirmacao.id}`;
    const processandoConfirmar = processando === `confirmar-${confirmacao.id}`;

    return (
      <article
        key={confirmacao.id}
        className={`whatsapp-confirmation-card status-${confirmacao.statusConfirmacao}`}
      >
        <div className="whatsapp-confirmation-time">
          <strong>{formatarHorario(confirmacao.inicio)}</strong>
          <span>{formatarDataCompleta(confirmacao.inicio)}</span>
          <div
            className="whatsapp-confirmation-color"
            style={{ backgroundColor: confirmacao.cor }}
          />
        </div>

        <div className="whatsapp-confirmation-main">
          <div className="whatsapp-confirmation-patient">
            <span className="whatsapp-patient-avatar">
              {(confirmacao.paciente?.nome || "P").charAt(0).toUpperCase()}
            </span>

            <div>
              <Link to={`/pacientes/${confirmacao.pacienteId}`}>
                {confirmacao.paciente?.nome || "Paciente sem nome"}
              </Link>

              <span>
                {confirmacao.paciente?.whatsapp ||
                  confirmacao.paciente?.telefone ||
                  "Sem telefone cadastrado"}
              </span>
            </div>

            <span
              className={`whatsapp-status-badge status-${confirmacao.statusConfirmacao}`}
            >
              {ROTULOS_STATUS_CONFIRMACAO[confirmacao.statusConfirmacao]}
            </span>
          </div>

          <div className="whatsapp-confirmation-procedure">
            <strong>
              {confirmacao.procedimento || confirmacao.titulo}
            </strong>

            <span>
              {confirmacao.sala || "Sala não informada"}
              {confirmacao.profissional?.nome
                ? ` • ${confirmacao.profissional.nome}`
                : ""}
            </span>
          </div>

          <div className="whatsapp-confirmation-history">
            <span>
              <FiClock />
              {confirmacao.confirmacaoEnviadaEm
                ? `Confirmação registrada em ${formatarDataHora(confirmacao.confirmacaoEnviadaEm)}`
                : "Confirmação ainda não enviada"}
            </span>

            <span>
              <FiMessageCircle />
              {confirmacao.lembreteEnviadoEm
                ? `Lembrete registrado em ${formatarDataHora(confirmacao.lembreteEnviadoEm)}`
                : "Lembrete ainda não enviado"}
            </span>
          </div>
        </div>

        <div className="whatsapp-confirmation-actions">
          <button
            type="button"
            className="whatsapp-send-button"
            disabled={Boolean(processando)}
            onClick={() => abrirModalEnvio(confirmacao)}
          >
            {processandoEnvio ? (
              <FiRefreshCw className="is-spinning" />
            ) : (
              <FaWhatsapp />
            )}
            Enviar mensagem
            <FiExternalLink />
          </button>

          {confirmacao.status === "AGENDADO" && (
            <button
              type="button"
              className="whatsapp-confirm-button"
              disabled={Boolean(processando)}
              onClick={() => void marcarComoConfirmado(confirmacao)}
            >
              {processandoConfirmar ? (
                <FiRefreshCw className="is-spinning" />
              ) : (
                <FiCheck />
              )}
              Marcar confirmado
            </button>
          )}

          <Link
            to={`/pacientes/${confirmacao.pacienteId}`}
            className="whatsapp-patient-button"
          >
            <FiUser />
            Abrir paciente
          </Link>
        </div>
      </article>
    );
  }

  function renderizarMensagemHistorico(
    mensagem: MensagemWhatsAppHistorico,
  ) {
    const pendente = mensagem.status === "PENDENTE";

    return (
      <article key={mensagem.id} className="whatsapp-history-card">
        <div className="whatsapp-history-header">
          <div>
            <Link to={`/pacientes/${mensagem.pacienteId}`}>
              {mensagem.paciente?.nome || "Paciente sem nome"}
            </Link>

            <span>{mensagem.telefone}</span>
          </div>

          <span
            className={`whatsapp-status-badge status-${mensagem.status.toLowerCase()}`}
          >
            {ROTULOS_STATUS_MENSAGEM[mensagem.status]}
          </span>
        </div>

        <p className="whatsapp-history-text">{mensagem.conteudo}</p>

        <div className="whatsapp-history-meta">
          <span>
            <FiSend />
            {ROTULOS_TIPO[mensagem.tipo]}
            {mensagem.modelo ? ` • ${mensagem.modelo.nome}` : ""}
          </span>

          <span>
            <FiClock />
            {formatarDataHora(mensagem.createdAt)}
            {mensagem.enviadoEm
              ? ` • enviado em ${formatarDataHora(mensagem.enviadoEm)}`
              : ""}
          </span>

          {mensagem.modoEnvio === "api" && (
            <span>
              <FaWhatsapp />
              Envio automático
              {mensagem.statusEntrega
                ? ` • ${ROTULOS_STATUS_ENTREGA[mensagem.statusEntrega] || mensagem.statusEntrega}`
                : ""}
            </span>
          )}

          {mensagem.modoEnvio !== "api" && (
            <span>
              <FiExternalLink />
              Envio manual
            </span>
          )}

          {mensagem.agendamento && (
            <span>
              <FiCalendar />
              Consulta em {formatarDataHora(mensagem.agendamento.inicio)}
            </span>
          )}
        </div>

        {mensagem.motivoFalha && (
          <p className="whatsapp-history-failure">
            <FiAlertTriangle />
            {mensagem.motivoFalha}
          </p>
        )}

        <div className="whatsapp-history-actions">
          <button
            type="button"
            className="whatsapp-copy-button"
            disabled={Boolean(processando)}
            onClick={() => void copiarMensagemHistorico(mensagem)}
          >
            <FiCopy />
            Copiar
          </button>

          {pendente && (
            <>
              <button
                type="button"
                className="whatsapp-confirm-button"
                disabled={Boolean(processando)}
                onClick={() => void confirmarMensagemEnviada(mensagem)}
              >
                <FiCheck />
                Já enviei
              </button>

              <button
                type="button"
                className="whatsapp-failed-button"
                disabled={Boolean(processando)}
                onClick={() => void registrarFalha(mensagem)}
              >
                <FiX />
                Falhou
              </button>

              <button
                type="button"
                className="whatsapp-cancel-button"
                disabled={Boolean(processando)}
                onClick={() => void cancelarMensagem(mensagem)}
              >
                Cancelar
              </button>
            </>
          )}
        </div>
      </article>
    );
  }

  return (
    <main className="whatsapp-page">
      <header className="whatsapp-header">
        <div>
          <span className="whatsapp-eyebrow">COMUNICAÇÃO</span>

          <h1>WhatsApp</h1>

          <p>
            Confirmações e lembretes de consultas, modelos de mensagem e
            histórico por paciente — tudo em um só lugar.
          </p>
        </div>

        <button
          type="button"
          className="whatsapp-refresh-button"
          disabled={carregando}
          onClick={() => void carregarTudo()}
        >
          <FiRefreshCw className={carregando ? "is-spinning" : ""} />
          Atualizar
        </button>
      </header>

      {aviso && (
        <div className={`whatsapp-alert ${aviso.tipo}`}>
          {aviso.tipo === "sucesso" ? (
            <FiCheckCircle />
          ) : aviso.tipo === "info" ? (
            <FiMessageCircle />
          ) : (
            <FiAlertTriangle />
          )}

          <span>{aviso.texto}</span>
        </div>
      )}

      <section className="whatsapp-summary-grid">
        <article className="whatsapp-summary-card waiting">
          <div>
            <FiUsers />
          </div>
          <span>Aguardando confirmação (hoje e amanhã)</span>
          <strong>{estatisticas.aguardando}</strong>
          <small>{estatisticas.semMensagem} sem mensagem enviada</small>
        </article>

        <article className="whatsapp-summary-card confirmed">
          <div>
            <FiCheckCircle />
          </div>
          <span>Confirmados (hoje e amanhã)</span>
          <strong>{estatisticas.confirmados}</strong>
        </article>

        <article className="whatsapp-summary-card sent">
          <div>
            <FiSend />
          </div>
          <span>Enviadas, aguardando resposta (hoje e amanhã)</span>
          <strong>{estatisticas.enviados}</strong>
        </article>

        <article className="whatsapp-summary-card failed">
          <div>
            <FiAlertTriangle />
          </div>
          <span>Falharam (hoje e amanhã)</span>
          <strong>{estatisticas.falharam}</strong>
        </article>

        <article className="whatsapp-summary-card queue">
          <div>
            <FiClock />
          </div>
          <span>Na fila do histórico (pendentes de envio)</span>
          <strong>{estatisticas.naFila}</strong>
        </article>
      </section>

      <nav className="whatsapp-tabs">
        <button
          type="button"
          className={aba === "confirmacoes" ? "active" : ""}
          onClick={() => setAba("confirmacoes")}
        >
          <FiCalendar />
          Confirmações
        </button>

        <button
          type="button"
          className={aba === "modelos" ? "active" : ""}
          onClick={() => setAba("modelos")}
        >
          <FiMessageCircle />
          Modelos de mensagem
        </button>

        <button
          type="button"
          className={aba === "historico" ? "active" : ""}
          onClick={() => setAba("historico")}
        >
          <FiClock />
          Histórico
        </button>

      </nav>

      {carregando ? (
        <div className="whatsapp-loading">
          <FiRefreshCw />
          <span>Carregando WhatsApp...</span>
        </div>
      ) : (
        <>
          {aba === "confirmacoes" && (
            <section>
              <div className="whatsapp-filters">
                <label className="whatsapp-search-field">
                  <FiSearch />
                  <input
                    value={pesquisa}
                    onChange={(event) => setPesquisa(event.target.value)}
                    placeholder="Buscar paciente, procedimento ou telefone"
                  />
                </label>

                <label className="whatsapp-status-filter">
                  <span>Situação</span>
                  <select
                    value={filtroStatusConfirmacao}
                    onChange={(event) =>
                      setFiltroStatusConfirmacao(
                        event.target
                          .value as StatusConfirmacaoWhatsApp | "TODOS",
                      )
                    }
                  >
                    <option value="TODOS">Todas as situações</option>
                    {(
                      Object.keys(
                        ROTULOS_STATUS_CONFIRMACAO,
                      ) as StatusConfirmacaoWhatsApp[]
                    ).map((status) => (
                      <option key={status} value={status}>
                        {ROTULOS_STATUS_CONFIRMACAO[status]}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <p className="whatsapp-section-hint">
                Consultas dos próximos 7 dias. O envio abre a conversa
                pronta no WhatsApp — a mensagem só é registrada como
                enviada depois da confirmação da recepção.
              </p>

              {confirmacoesFiltradas.length > 0 ? (
                <div className="whatsapp-confirmations-list">
                  {confirmacoesFiltradas.map(renderizarConfirmacao)}
                </div>
              ) : (
                <div className="whatsapp-empty">
                  <FiCheckCircle />
                  <strong>Nenhuma confirmação encontrada</strong>
                  <p>
                    Não existem consultas correspondentes aos filtros
                    selecionados nos próximos 7 dias.
                  </p>
                </div>
              )}
            </section>
          )}

          {aba === "modelos" && (
            <section>
              <div className="whatsapp-models-header">
                <p>
                  Use variáveis como {"{{nome}}"}, {"{{data}}"},{" "}
                  {"{{hora}}"} e {"{{procedimento}}"} — elas são preenchidas
                  com os dados da consulta na hora do envio.
                </p>

                <button
                  type="button"
                  className="whatsapp-new-model-button"
                  onClick={() => abrirEditorModelo()}
                >
                  <FiPlus />
                  Novo modelo
                </button>
              </div>

              <div className="whatsapp-models-list">
                {modelos.map((modelo) => (
                  <article key={modelo.id} className="whatsapp-model-card">
                    <div className="whatsapp-model-header">
                      <div>
                        <strong>{modelo.nome}</strong>
                        <small>
                          {modelo.areaSistema === "ODONTOLOGIA"
                            ? "Somente Odontologia"
                            : modelo.areaSistema === "HARMONIZACAO"
                              ? "Somente Harmonização"
                              : "Ambas as áreas"}
                        </small>

                        <span>
                          {ROTULOS_TIPO[modelo.tipo]}
                          {modelo.sistema ? " • Padrão do sistema" : ""}
                          {!modelo.ativo ? " • Desativado" : ""}
                        </span>
                      </div>

                      <div className="whatsapp-model-actions">
                        <button
                          type="button"
                          title="Editar modelo"
                          disabled={Boolean(processando)}
                          onClick={() => abrirEditorModelo(modelo)}
                        >
                          <FiEdit2 />
                        </button>

                        <button
                          type="button"
                          title={
                            modelo.ativo
                              ? "Desativar modelo"
                              : "Ativar modelo"
                          }
                          disabled={Boolean(processando)}
                          onClick={() => void alternarModeloAtivo(modelo)}
                        >
                          {modelo.ativo ? <FiX /> : <FiCheck />}
                        </button>

                        {(
                          <button
                            type="button"
                            title="Excluir modelo"
                            disabled={Boolean(processando)}
                            onClick={() => void excluirModelo(modelo)}
                          >
                            <FiTrash2 />
                          </button>
                        )}
                      </div>
                    </div>

                    <p className="whatsapp-model-text-label">
                      Prévia (com dados de exemplo):
                    </p>
                    <p className="whatsapp-model-text">
                      {resolverPreviaModelo(modelo.conteudo, { clinica: nomeClinica, endereco: enderecoClinica })}
                    </p>
                  </article>
                ))}
              </div>

              {editorModelo && (
                <div className="whatsapp-modal-overlay">
                  <div className="whatsapp-modal">
                    <header>
                      <h2>
                        {editorModelo.id ? "Editar modelo" : "Novo modelo"}
                      </h2>

                      <button
                        type="button"
                        onClick={() => setEditorModelo(null)}
                        aria-label="Fechar"
                      >
                        <FiX />
                      </button>
                    </header>

                    <label>
                      Nome
                      <input
                        value={editorModelo.nome}
                        onChange={(event) =>
                          setEditorModelo({
                            ...editorModelo,
                            nome: event.target.value,
                          })
                        }
                        placeholder="Ex.: Confirmação de consulta"
                      />
                    </label>

                    <label>
                      Tipo
                      <select
                        value={editorModelo.tipo}
                        onChange={(event) =>
                          setEditorModelo({
                            ...editorModelo,
                            tipo: event.target
                              .value as TipoMensagemWhatsApp,
                          })
                        }
                      >
                        {TIPOS_MENSAGEM.map((tipo) => (
                          <option key={tipo} value={tipo}>
                            {ROTULOS_TIPO[tipo]}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label>
                      Área
                      <select
                        value={editorModelo.areaSistema}
                        onChange={(event) =>
                          setEditorModelo({
                            ...editorModelo,
                            areaSistema: event.target.value,
                          })
                        }
                      >
                        <option value="">
                          Selecione a área (somente esta área ou Ambas)
                        </option>
                        {areaAtiva && (
                          <option value={areaAtiva}>
                            {areaAtiva === "ODONTOLOGIA"
                              ? "Somente Odontologia"
                              : "Somente Harmonização"}
                          </option>
                        )}
                        <option value="AMBAS">
                          Ambas (compartilhado)
                        </option>
                      </select>
                    </label>

                    <label>
                      Texto da mensagem
                      <textarea
                        rows={8}
                        value={editorModelo.conteudo}
                        onChange={(event) =>
                          setEditorModelo({
                            ...editorModelo,
                            conteudo: event.target.value,
                          })
                        }
                        placeholder="Olá, {{primeiro_nome}}! ..."
                      />
                    </label>

                    <p className="whatsapp-variables-hint">
                      Variáveis disponíveis: {VARIAVEIS_MODELO.join(" ")}
                    </p>

                    <div className="whatsapp-model-preview">
                      <span>
                        Prévia — assim o paciente recebe (dados de
                        exemplo):
                      </span>
                      <p>
                        {editorModelo.conteudo.trim()
                          ? resolverPreviaModelo(editorModelo.conteudo, {
                              clinica: nomeClinica,
                              endereco: enderecoClinica,
                            })
                          : "Escreva o texto acima para ver a prévia."}
                      </p>
                    </div>

                    <div className="whatsapp-modal-actions">
                      <button
                        type="button"
                        className="whatsapp-cancel-button"
                        onClick={() => setEditorModelo(null)}
                      >
                        Cancelar
                      </button>

                      <button
                        type="button"
                        className="whatsapp-confirm-button"
                        disabled={
                          processando === "salvar-modelo" ||
                          !editorModelo.nome.trim() ||
                          !editorModelo.conteudo.trim()
                        }
                        onClick={() => void salvarModelo()}
                      >
                        {processando === "salvar-modelo" ? (
                          <FiRefreshCw className="is-spinning" />
                        ) : (
                          <FiCheck />
                        )}
                        Salvar modelo
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </section>
          )}

          {aba === "historico" && (
            <section>
              <div className="whatsapp-filters">
                <label className="whatsapp-search-field">
                  <FiSearch />
                  <input
                    value={pesquisa}
                    onChange={(event) => setPesquisa(event.target.value)}
                    placeholder="Buscar paciente, telefone ou texto"
                  />
                </label>

                <label className="whatsapp-status-filter">
                  <span>Situação</span>
                  <select
                    value={filtroStatusHistorico}
                    onChange={(event) =>
                      setFiltroStatusHistorico(
                        event.target
                          .value as StatusMensagemWhatsApp | "TODOS",
                      )
                    }
                  >
                    <option value="TODOS">Todas as situações</option>
                    {(
                      Object.keys(
                        ROTULOS_STATUS_MENSAGEM,
                      ) as StatusMensagemWhatsApp[]
                    ).map((status) => (
                      <option key={status} value={status}>
                        {ROTULOS_STATUS_MENSAGEM[status]}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {historicoFiltrado.length > 0 ? (
                <div className="whatsapp-history-list">
                  {historicoFiltrado.map(renderizarMensagemHistorico)}
                </div>
              ) : (
                <div className="whatsapp-empty">
                  <FiMessageCircle />
                  <strong>Nenhuma mensagem no histórico</strong>
                  <p>
                    As mensagens enviadas pela aba Confirmações aparecem aqui,
                    com o status de cada envio.
                  </p>
                </div>
              )}
            </section>
          )}

        </>
      )}

      {modalEnvio && (
        <div className="whatsapp-modal-overlay">
          <div className="whatsapp-modal">
            <header>
              <h2>Enviar mensagem</h2>

              <button
                type="button"
                onClick={() => setModalEnvio(null)}
                aria-label="Fechar"
              >
                <FiX />
              </button>
            </header>

            <p className="whatsapp-modal-patient">
              <strong>
                {modalEnvio.paciente?.nome || "Paciente sem nome"}
              </strong>
              <span>
                {modalEnvio.paciente?.whatsapp ||
                  modalEnvio.paciente?.telefone ||
                  "Sem telefone cadastrado"}
              </span>
              <span>
                {formatarDataCompleta(modalEnvio.inicio)} às{" "}
                {formatarHorario(modalEnvio.inicio)} •{" "}
                {modalEnvio.procedimento || modalEnvio.titulo}
              </span>
            </p>

            <label>
              Tipo de mensagem
              <select
                value={tipoEnvio}
                onChange={(event) => {
                  setTipoEnvio(event.target.value as TipoMensagemWhatsApp);
                  setModeloEnvioId("");
                }}
              >
                {(["CONFIRMACAO", "LEMBRETE"] as TipoMensagemWhatsApp[]).map(
                  (tipo) => (
                    <option key={tipo} value={tipo}>
                      {ROTULOS_TIPO[tipo]}
                    </option>
                  ),
                )}
              </select>
            </label>

            <label>
              Modelo
              <select
                value={modeloEnvioId}
                onChange={(event) => setModeloEnvioId(event.target.value)}
              >
                <option value="">Mensagem padrão do sistema</option>
                {modelosParaEnvio.map((modelo) => (
                  <option key={modelo.id} value={modelo.id}>
                    {modelo.nome} — {modelo.areaSistema === "ODONTOLOGIA" ? "Odontologia" : modelo.areaSistema === "HARMONIZACAO" ? "Harmonização" : "Ambas as áreas"}
                  </option>
                ))}
              </select>
            </label>

            {(() => {
              const modeloSelecionado = modelosParaEnvio.find(
                (modelo) => modelo.id === modeloEnvioId,
              );
              return modeloSelecionado ? (
                <div className="whatsapp-model-preview">
                  <span>Prévia da mensagem para este paciente:</span>
                  <p>
                    {resolverPreviaModelo(modeloSelecionado.conteudo, {
                      nome: modalEnvio.paciente?.nome,
                      data: formatarDataCompleta(modalEnvio.inicio),
                      hora: formatarHorario(modalEnvio.inicio),
                      procedimento:
                        modalEnvio.procedimento || modalEnvio.titulo,
                      profissional: modalEnvio.profissional?.nome,
                      sala: modalEnvio.sala,
                      clinica: nomeClinica,
                      endereco: enderecoClinica,
                    })}
                  </p>
                </div>
              ) : null;
            })()}

            <p className="whatsapp-modal-note">
              O envio é manual: a conversa abre pronta no WhatsApp e a
              mensagem fica como pendente até você confirmar o envio aqui.
            </p>

            <div className="whatsapp-modal-actions">
              <button
                type="button"
                className="whatsapp-cancel-button"
                onClick={() => setModalEnvio(null)}
              >
                Cancelar
              </button>

              <button
                type="button"
                className="whatsapp-send-button"
                disabled={processando === `enviar-${modalEnvio.id}`}
                onClick={() => void confirmarEnvio()}
              >
                {processando === `enviar-${modalEnvio.id}` ? (
                  <FiRefreshCw className="is-spinning" />
                ) : (
                  <FaWhatsapp />
                )}
                Abrir WhatsApp
                <FiExternalLink />
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

export default PaginaWhatsApp;
