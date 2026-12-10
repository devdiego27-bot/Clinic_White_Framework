// Página do módulo WhatsApp: confirmações/lembretes, modelos de mensagem,
// histórico por paciente e conexão com o WhatsApp Business (Cloud API).
//
// Envio automático quando a clínica conectou o número (aba Conexão);
// sem conexão, o envio é manual: o botão prepara a mensagem, registra
// como PENDENTE e abre o link wa.me. Nada é marcado como enviado sem
// envio real (API) ou confirmação da recepção (manual).

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";

import QRCode from "qrcode";

import axios from "axios";

import {
  FaQrcode,
  FaWhatsapp,
} from "react-icons/fa";

import {
  FiAlertTriangle,
  FiCalendar,
  FiCheck,
  FiCheckCircle,
  FiClock,
  FiCopy,
  FiDownload,
  FiEdit2,
  FiExternalLink,
  FiLink,
  FiMessageCircle,
  FiPlus,
  FiRefreshCw,
  FiSearch,
  FiSend,
  FiSettings,
  FiTrash2,
  FiUser,
  FiUsers,
  FiX,
} from "react-icons/fi";

import {
  Link,
} from "react-router-dom";

import api from "../../services/api";

import { useAuth } from "../../contexts/AuthContext";

import {
  atualizarModeloWhatsApp,
  cancelarMensagemWhatsApp,
  criarModeloWhatsApp,
  desconectarWhatsApp,
  enviarMensagemWhatsApp,
  excluirModeloWhatsApp,
  listarConfirmacoesWhatsApp,
  listarHistoricoWhatsApp,
  listarModelosWhatsApp,
  marcarMensagemEnviada,
  marcarMensagemFalhou,
  obterConfiguracaoWhatsApp,
  obterLinkClinicaWhatsApp,
  obterStatusWhatsApp,
  salvarConfiguracaoWhatsApp,
  salvarLinkClinicaWhatsApp,
  testarConexaoWhatsApp,
} from "../../services/whatsapp";

import type {
  ConfiguracaoWhatsApp,
  ConfirmacaoWhatsApp,
  LinkClinicaWhatsApp,
  MensagemWhatsAppHistorico,
  ModeloMensagemWhatsApp,
  StatusConexaoWhatsApp,
  StatusConfirmacaoWhatsApp,
  StatusMensagemWhatsApp,
  TipoMensagemWhatsApp,
} from "../../types/whatsapp";

import "./whatsapp.css";

type AbaWhatsApp =
  | "confirmacoes"
  | "modelos"
  | "historico"
  | "conexao"
  | "link";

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

function obterFimPeriodo(dias = 7) {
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
  const { usuario } = useAuth();
  const ehAdmin = usuario?.perfil === "ADMIN";

  const [aba, setAba] = useState<AbaWhatsApp>("confirmacoes");
  const [statusConexao, setStatusConexao] =
    useState<StatusConexaoWhatsApp | null>(null);
  const [configuracao, setConfiguracao] =
    useState<ConfiguracaoWhatsApp | null>(null);
  // Link wa.me + QR da própria clínica (número de atendimento): só
  // exibe o link/QR — não é login por QR nem conexão de sessão.
  const [linkClinica, setLinkClinica] =
    useState<LinkClinicaWhatsApp | null>(null);
  const [qrLinkClinica, setQrLinkClinica] = useState<string | null>(null);
  const [formLinkClinica, setFormLinkClinica] = useState({
    numero: "",
    mensagemInicial: "Olá! Vim pelo site da clínica.",
  });
  const [editandoLinkClinica, setEditandoLinkClinica] = useState(false);
  const [copiadoLinkClinica, setCopiadoLinkClinica] = useState(false);
  const [formConexao, setFormConexao] = useState({
    phoneNumberId: "",
    token: "",
    nomeExibicao: "",
    appSecret: "",
    verifyToken: "",
  });
  const [mostrarToken, setMostrarToken] = useState(false);
  const [confirmacoes, setConfirmacoes] = useState<ConfirmacaoWhatsApp[]>([]);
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
    templateMetaNome: string;
    templateMetaIdioma: string;
  } | null>(null);

  const carregarTudo = useCallback(async () => {
    setCarregando(true);
    setAviso(null);

    try {
      const [
        status,
        listaConfirmacoes,
        listaModelos,
        listaHistorico,
        configuracaoAtual,
        linkAtual,
      ] = await Promise.all([
        obterStatusWhatsApp(),
        listarConfirmacoesWhatsApp({
          inicio: obterInicioHoje().toISOString(),
          fim: obterFimPeriodo().toISOString(),
        }),
        listarModelosWhatsApp(),
        listarHistoricoWhatsApp({ limite: 100 }),
        obterConfiguracaoWhatsApp(),
        obterLinkClinicaWhatsApp(),
      ]);

      setStatusConexao(status);
      setConfirmacoes(listaConfirmacoes);
      setModelos(listaModelos);
      setHistorico(listaHistorico);
      setConfiguracao(configuracaoAtual);
      setLinkClinica(linkAtual);
      await gerarQrLinkClinica(linkAtual);

      if (configuracaoAtual) {
        setFormConexao((atual) => ({
          ...atual,
          phoneNumberId: configuracaoAtual.phoneNumberId || "",
          nomeExibicao: configuracaoAtual.nomeExibicao || "",
          verifyToken: configuracaoAtual.verifyToken || "",
        }));
      }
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

  async function recarregarStatusConexao() {
    try {
      const [status, configuracaoAtual] = await Promise.all([
        obterStatusWhatsApp(),
        obterConfiguracaoWhatsApp(),
      ]);

      setStatusConexao(status);
      setConfiguracao(configuracaoAtual);

      if (configuracaoAtual) {
        setFormConexao((atual) => ({
          ...atual,
          phoneNumberId: configuracaoAtual.phoneNumberId || "",
          nomeExibicao: configuracaoAtual.nomeExibicao || "",
          verifyToken: configuracaoAtual.verifyToken || "",
          token: "",
          appSecret: "",
        }));
      }
    } catch (error) {
      console.error(error);
    }
  }

  // QR do link wa.me da clínica, gerado no navegador (lib qrcode).
  // O QR só codifica o link — não é login nem conexão de sessão.
  async function gerarQrLinkClinica(link: LinkClinicaWhatsApp | null) {
    if (!link?.link) {
      setQrLinkClinica(null);
      return;
    }

    try {
      setQrLinkClinica(
        await QRCode.toDataURL(link.link, {
          width: 512,
          margin: 1,
          errorCorrectionLevel: "M",
        }),
      );
    } catch (error) {
      console.error(error);
      setQrLinkClinica(null);
    }
  }

  async function salvarLinkClinica(evento: React.FormEvent) {
    evento.preventDefault();
    setProcessando("link-clinica");
    setAviso(null);

    try {
      const { linkClinica: salvo, mensagem } =
        await salvarLinkClinicaWhatsApp({
          numero: formLinkClinica.numero,
          mensagemInicial: formLinkClinica.mensagemInicial,
        });

      setLinkClinica(salvo);
      await gerarQrLinkClinica(salvo);
      setEditandoLinkClinica(false);
      setAviso({ tipo: "sucesso", texto: mensagem });
    } catch (error) {
      setAviso({
        tipo: "erro",
        texto: extrairMensagemErro(
          error,
          "Não foi possível guardar o link do WhatsApp.",
        ),
      });
    } finally {
      setProcessando("");
    }
  }

  async function copiarLinkClinica() {
    if (!linkClinica?.link) return;

    try {
      await copiarTexto(linkClinica.link);
      setCopiadoLinkClinica(true);
      window.setTimeout(() => setCopiadoLinkClinica(false), 2000);
    } catch {
      setAviso({
        tipo: "erro",
        texto: "Não foi possível copiar o link.",
      });
    }
  }

  function baixarQrLinkClinica() {
    if (!qrLinkClinica) return;

    const a = document.createElement("a");
    a.href = qrLinkClinica;
    a.download = "qr-whatsapp-clinica.png";
    a.click();
  }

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

      setConfirmacoes(listaConfirmacoes);
      setHistorico(listaHistorico);
    } catch (error) {
      console.error(error);
    }
  }

  const estatisticas = useMemo(() => {
    const ativos = confirmacoes.filter(
      (item) => item.statusConfirmacao !== "cancelado",
    );

    return {
      pendentes: ativos.filter(
        (item) => item.statusConfirmacao === "pendente",
      ).length,
      confirmados: ativos.filter(
        (item) => item.statusConfirmacao === "confirmado",
      ).length,
      enviados: ativos.filter(
        (item) => item.statusConfirmacao === "enviado",
      ).length,
      falharam: confirmacoes.filter(
        (item) => item.statusConfirmacao === "falhou",
      ).length,
      naFila: historico.filter((item) => item.status === "PENDENTE").length,
    };
  }, [confirmacoes, historico]);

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

      return normalizarPesquisa(
        [
          item.paciente?.nome,
          item.procedimento,
          item.titulo,
          item.paciente?.whatsapp,
          item.paciente?.telefone,
        ].join(" "),
      ).includes(termo);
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

      return normalizarPesquisa(
        [
          item.paciente?.nome,
          item.telefone,
          item.conteudo,
          item.modelo?.nome,
        ].join(" "),
      ).includes(termo);
    });
  }, [historico, filtroStatusHistorico, pesquisa]);

  const modelosParaEnvio = useMemo(
    () =>
      modelos.filter(
        (modelo) => modelo.ativo && modelo.tipo === tipoEnvio,
      ),
    [modelos, tipoEnvio],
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

      if (resultado.modo === "api") {
        setAviso({
          tipo: "sucesso",
          texto:
            "Mensagem enviada automaticamente pelo WhatsApp Business.",
        });

        return;
      }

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

      // A API recusou (ex.: fora da janela de 24h sem template): o
      // backend devolve o link wa.me para enviar manualmente.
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
          texto: `${extrairMensagemErro(error, "O envio automático falhou.")} A conversa foi aberta no WhatsApp para enviar manualmente — depois confirme aqui com o botão “Já enviei”.`,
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
            templateMetaNome: modelo.templateMetaNome || "",
            templateMetaIdioma: modelo.templateMetaIdioma || "pt_BR",
          }
        : {
            id: null,
            nome: "",
            tipo: "GERAL",
            conteudo: "",
            ativo: true,
            templateMetaNome: "",
            templateMetaIdioma: "pt_BR",
          },
    );
  }

  async function salvarModelo() {
    if (!editorModelo) return;

    const chave = "salvar-modelo";

    try {
      setProcessando(chave);
      setAviso(null);

      const dadosModelo = {
        nome: editorModelo.nome,
        tipo: editorModelo.tipo,
        conteudo: editorModelo.conteudo,
        ativo: editorModelo.ativo,
        templateMetaNome: editorModelo.templateMetaNome.trim() || null,
        templateMetaIdioma:
          editorModelo.templateMetaIdioma.trim() || "pt_BR",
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

  async function salvarConexao() {
    const chave = "salvar-conexao";

    try {
      setProcessando(chave);
      setAviso(null);

      await salvarConfiguracaoWhatsApp({
        phoneNumberId: formConexao.phoneNumberId.trim(),
        token: formConexao.token.trim(),
        nomeExibicao: formConexao.nomeExibicao.trim() || undefined,
        appSecret: formConexao.appSecret.trim() || undefined,
        verifyToken: formConexao.verifyToken.trim() || undefined,
      });

      await recarregarStatusConexao();

      setAviso({
        tipo: "sucesso",
        texto:
          "Conexão guardada. Agora use “Testar conexão” para confirmar que a Meta aceita o número e o token.",
      });
    } catch (error) {
      console.error(error);

      setAviso({
        tipo: "erro",
        texto: extrairMensagemErro(
          error,
          "Não foi possível guardar a conexão.",
        ),
      });
    } finally {
      setProcessando("");
    }
  }

  async function testarConexao() {
    const chave = "testar-conexao";

    try {
      setProcessando(chave);
      setAviso(null);

      const resultado = await testarConexaoWhatsApp({
        phoneNumberId: formConexao.phoneNumberId.trim() || undefined,
        token: formConexao.token.trim() || undefined,
      });

      await recarregarStatusConexao();

      setAviso({
        tipo: "sucesso",
        texto:
          resultado.mensagem ||
          "Conexão com o WhatsApp Business confirmada.",
      });
    } catch (error) {
      console.error(error);

      await recarregarStatusConexao();

      setAviso({
        tipo: "erro",
        texto: extrairMensagemErro(
          error,
          "A Meta recusou a conexão. Confira o Phone Number ID e o token.",
        ),
      });
    } finally {
      setProcessando("");
    }
  }

  async function desconectar() {
    if (
      !window.confirm(
        "Desconectar o WhatsApp Business? As credenciais serão apagadas e o módulo volta ao envio manual.",
      )
    ) {
      return;
    }

    const chave = "desconectar";

    try {
      setProcessando(chave);
      setAviso(null);

      await desconectarWhatsApp();
      setConfiguracao(null);
      setFormConexao({
        phoneNumberId: "",
        token: "",
        nomeExibicao: "",
        appSecret: "",
        verifyToken: "",
      });

      await recarregarStatusConexao();

      setAviso({
        tipo: "info",
        texto: "WhatsApp Business desconectado. O módulo voltou ao envio manual.",
      });
    } catch (error) {
      console.error(error);

      setAviso({
        tipo: "erro",
        texto: extrairMensagemErro(
          error,
          "Não foi possível desconectar.",
        ),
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
    if (
      !window.confirm(
        `Excluir o modelo “${modelo.nome}”? O histórico de mensagens que o usaram é mantido.`,
      )
    ) {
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

      {statusConexao && statusConexao.conectado && (
        <div className="whatsapp-connection-banner conectado">
          <FaWhatsapp />

          <div>
            <strong>
              WhatsApp Business conectado — envio automático
              {statusConexao.configuracao?.nomeExibicao
                ? ` (${statusConexao.configuracao.nomeExibicao})`
                : ""}
            </strong>

            <p>{statusConexao.mensagem}</p>
          </div>

          <button
            type="button"
            className="whatsapp-banner-button"
            onClick={() => setAba("conexao")}
          >
            Ver conexão
          </button>
        </div>
      )}

      {statusConexao &&
        !statusConexao.conectado &&
        statusConexao.configuracao?.status === "ERRO" && (
          <div className="whatsapp-connection-banner erro">
            <FiAlertTriangle />

            <div>
              <strong>
                WhatsApp Business com erro na conexão — envio manual
              </strong>

              <p>
                {statusConexao.configuracao.ultimoErro ||
                  "A última verificação da conexão falhou."}
              </p>
            </div>

            <button
              type="button"
              className="whatsapp-banner-button"
              onClick={() => setAba("conexao")}
            >
              Ver conexão
            </button>
          </div>
        )}

      {statusConexao &&
        !statusConexao.conectado &&
        statusConexao.configuracao?.status !== "ERRO" && (
          <div className="whatsapp-connection-banner">
            <FaWhatsapp />

            <div>
              <strong>WhatsApp Business não conectado — envio manual</strong>

              <p>{statusConexao.mensagem}</p>

              <p>
                Para enviar de verdade, a clínica precisa conectar o
                WhatsApp Business. Enquanto isso, nenhuma mensagem é marcada
                como enviada automaticamente: ela fica como pendente até a
                recepção confirmar o envio.
              </p>
            </div>

            <button
              type="button"
              className="whatsapp-banner-button"
              onClick={() => setAba("conexao")}
            >
              Conectar
            </button>
          </div>
        )}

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
          <span>Aguardando confirmação</span>
          <strong>{estatisticas.pendentes}</strong>
        </article>

        <article className="whatsapp-summary-card confirmed">
          <div>
            <FiCheckCircle />
          </div>
          <span>Confirmados</span>
          <strong>{estatisticas.confirmados}</strong>
        </article>

        <article className="whatsapp-summary-card sent">
          <div>
            <FiSend />
          </div>
          <span>Mensagens enviadas</span>
          <strong>{estatisticas.enviados}</strong>
        </article>

        <article className="whatsapp-summary-card failed">
          <div>
            <FiAlertTriangle />
          </div>
          <span>Falharam</span>
          <strong>{estatisticas.falharam}</strong>
        </article>

        <article className="whatsapp-summary-card queue">
          <div>
            <FiClock />
          </div>
          <span>Na fila (pendentes)</span>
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

        <button
          type="button"
          className={aba === "conexao" ? "active" : ""}
          onClick={() => setAba("conexao")}
        >
          <FiLink />
          Conexão
          {statusConexao?.conectado ? (
            <span className="whatsapp-tab-dot conectado" />
          ) : (
            <span className="whatsapp-tab-dot" />
          )}
        </button>

        <button
          type="button"
          className={aba === "link" ? "active" : ""}
          onClick={() => setAba("link")}
        >
          <FaQrcode />
          Link da clínica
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
                  <span>Status</span>
                  <select
                    value={filtroStatusConfirmacao}
                    onChange={(event) =>
                      setFiltroStatusConfirmacao(
                        event.target
                          .value as StatusConfirmacaoWhatsApp | "TODOS",
                      )
                    }
                  >
                    <option value="TODOS">Todos os status</option>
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
                Consultas dos próximos 7 dias.{" "}
                {statusConexao?.conectado
                  ? "O envio é automático pelo WhatsApp Business conectado."
                  : "O envio abre a conversa pronta no WhatsApp — a mensagem só é registrada como enviada depois da confirmação da recepção."}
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

                        <span>
                          {ROTULOS_TIPO[modelo.tipo]}
                          {modelo.sistema ? " • Padrão do sistema" : ""}
                          {!modelo.ativo ? " • Desativado" : ""}
                          {modelo.templateMetaNome
                            ? ` • Template Meta: ${modelo.templateMetaNome} (${modelo.templateMetaIdioma || "pt_BR"})`
                            : ""}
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

                        {!modelo.sistema && (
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

                    <p className="whatsapp-model-text">{modelo.conteudo}</p>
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

                    <div className="whatsapp-template-fields">
                      <h3>Template da Meta (opcional)</h3>

                      <p>
                        Quando o WhatsApp Business está conectado, um modelo
                        com template envia pela API oficial mesmo fora da
                        janela de 24h. Sem template, o envio automático usa
                        texto livre — que a Meta só aceita dentro da janela
                        de 24h da última mensagem do paciente.
                      </p>

                      <label>
                        Nome do template na Meta
                        <input
                          value={editorModelo.templateMetaNome}
                          onChange={(event) =>
                            setEditorModelo({
                              ...editorModelo,
                              templateMetaNome: event.target.value,
                            })
                          }
                          placeholder="Ex.: confirmacao_consulta"
                        />
                      </label>

                      <label>
                        Idioma do template
                        <input
                          value={editorModelo.templateMetaIdioma}
                          onChange={(event) =>
                            setEditorModelo({
                              ...editorModelo,
                              templateMetaIdioma: event.target.value,
                            })
                          }
                          placeholder="pt_BR"
                        />
                      </label>

                      <p className="whatsapp-variables-hint">
                        Os parâmetros do template são os valores das
                        variáveis do texto acima, na ordem em que aparecem
                        ({"{{primeiro_nome}}"}, {"{{data}}"}, {"{{hora}}"}
                        ...). O template aprovado na Meta precisa ter os
                        placeholders {"{{1}}"}, {"{{2}}"}... nessa mesma
                        ordem e quantidade.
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
                  <span>Status</span>
                  <select
                    value={filtroStatusHistorico}
                    onChange={(event) =>
                      setFiltroStatusHistorico(
                        event.target
                          .value as StatusMensagemWhatsApp | "TODOS",
                      )
                    }
                  >
                    <option value="TODOS">Todos os status</option>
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

          {aba === "conexao" && (
            <section className="whatsapp-conexao">
              <h2>
                <FiSettings />
                Conexão do WhatsApp Business
              </h2>

              <p className="whatsapp-section-hint">
                Conecte o número do WhatsApp Business desta clínica pela API
                oficial da Meta (Cloud API). Com a conexão ativa, confirmações
                e lembretes são enviados automaticamente; sem ela, o módulo
                segue no envio manual pelo link do WhatsApp.
              </p>

              {configuracao && (
                <div
                  className={`whatsapp-conexao-status status-${configuracao.status.toLowerCase()}`}
                >
                  <strong>
                    {configuracao.status === "CONECTADO"
                      ? "Conectado"
                      : configuracao.status === "ERRO"
                        ? "Erro na conexão"
                        : "Desconectado"}
                  </strong>

                  {configuracao.phoneNumberId && (
                    <span>Phone Number ID: {configuracao.phoneNumberId}</span>
                  )}

                  {configuracao.nomeExibicao && (
                    <span>Nome de exibição: {configuracao.nomeExibicao}</span>
                  )}

                  {configuracao.ultimaVerificacao && (
                    <span>
                      Última verificação:{" "}
                      {formatarDataHora(configuracao.ultimaVerificacao)}
                    </span>
                  )}

                  {configuracao.ultimoErro && (
                    <span className="whatsapp-conexao-erro">
                      {configuracao.ultimoErro}
                    </span>
                  )}
                </div>
              )}

              {!ehAdmin ? (
                <div className="whatsapp-alert info">
                  <FiMessageCircle />
                  <span>
                    Somente o administrador da clínica pode conectar o
                    WhatsApp Business. Peça ao administrador para abrir esta
                    aba e preencher os dados da Meta.
                  </span>
                </div>
              ) : (
                <>
                  <div className="whatsapp-conexao-form">
                    <label>
                      Phone Number ID
                      <input
                        value={formConexao.phoneNumberId}
                        onChange={(event) =>
                          setFormConexao({
                            ...formConexao,
                            phoneNumberId: event.target.value,
                          })
                        }
                        placeholder="Ex.: 123456789012345"
                        inputMode="numeric"
                      />
                    </label>

                    <label>
                      Token de acesso permanente
                      <span className="whatsapp-conexao-field-row">
                        <input
                          type={mostrarToken ? "text" : "password"}
                          value={formConexao.token}
                          onChange={(event) =>
                            setFormConexao({
                              ...formConexao,
                              token: event.target.value,
                            })
                          }
                          placeholder={
                            configuracao?.temToken
                              ? "Token guardado — preencha só para trocar"
                              : "Cole o token permanente da Meta"
                          }
                          autoComplete="off"
                        />

                        <button
                          type="button"
                          className="whatsapp-show-token-button"
                          onClick={() => setMostrarToken(!mostrarToken)}
                        >
                          {mostrarToken ? "Ocultar" : "Mostrar"}
                        </button>
                      </span>
                    </label>

                    <label>
                      Nome de exibição (opcional)
                      <input
                        value={formConexao.nomeExibicao}
                        onChange={(event) =>
                          setFormConexao({
                            ...formConexao,
                            nomeExibicao: event.target.value,
                          })
                        }
                        placeholder="Preenchido automaticamente no teste"
                      />
                    </label>

                    <label>
                      App secret da Meta (opcional)
                      <input
                        type="password"
                        value={formConexao.appSecret}
                        onChange={(event) =>
                          setFormConexao({
                            ...formConexao,
                            appSecret: event.target.value,
                          })
                        }
                        placeholder="Necessário para verificar o webhook"
                        autoComplete="off"
                      />
                    </label>

                    <label>
                      Verify token do webhook (opcional)
                      <input
                        value={formConexao.verifyToken}
                        onChange={(event) =>
                          setFormConexao({
                            ...formConexao,
                            verifyToken: event.target.value,
                          })
                        }
                        placeholder="Gerado automaticamente se vazio"
                        autoComplete="off"
                      />
                    </label>
                  </div>

                  <div className="whatsapp-conexao-actions">
                    <button
                      type="button"
                      className="whatsapp-confirm-button"
                      disabled={
                        processando === "salvar-conexao" ||
                        !formConexao.phoneNumberId.trim() ||
                        (!formConexao.token.trim() && !configuracao?.temToken)
                      }
                      onClick={() => void salvarConexao()}
                    >
                      {processando === "salvar-conexao" ? (
                        <FiRefreshCw className="is-spinning" />
                      ) : (
                        <FiCheck />
                      )}
                      Salvar conexão
                    </button>

                    <button
                      type="button"
                      className="whatsapp-send-button"
                      disabled={
                        processando === "testar-conexao" ||
                        (!formConexao.phoneNumberId.trim() &&
                          !configuracao?.phoneNumberId)
                      }
                      onClick={() => void testarConexao()}
                    >
                      {processando === "testar-conexao" ? (
                        <FiRefreshCw className="is-spinning" />
                      ) : (
                        <FiLink />
                      )}
                      Testar conexão
                    </button>

                    {configuracao && (
                      <button
                        type="button"
                        className="whatsapp-failed-button"
                        disabled={processando === "desconectar"}
                        onClick={() => void desconectar()}
                      >
                        {processando === "desconectar" ? (
                          <FiRefreshCw className="is-spinning" />
                        ) : (
                          <FiX />
                        )}
                        Desconectar
                      </button>
                    )}
                  </div>

                  <div className="whatsapp-webhook-box">
                    <h3>Webhook (status de entrega e leitura)</h3>

                    <p>
                      Para a Meta avisar quando a mensagem for entregue e
                      lida, configure no painel da Meta (WhatsApp → Configuração
                      → Webhook) a URL abaixo e o verify token desta conexão.
                      Assine o campo <strong>messages</strong>.
                    </p>

                    <label>
                      URL do webhook
                      <span className="whatsapp-conexao-field-row">
                        <input
                          readOnly
                          value={`${window.location.origin}/webhooks/whatsapp`}
                          onFocus={(event) => event.target.select()}
                        />

                        <button
                          type="button"
                          className="whatsapp-show-token-button"
                          onClick={() =>
                            void copiarTexto(
                              `${window.location.origin}/webhooks/whatsapp`,
                            )
                          }
                        >
                          <FiCopy />
                          Copiar
                        </button>
                      </span>
                    </label>

                    <label>
                      Verify token
                      <span className="whatsapp-conexao-field-row">
                        <input
                          readOnly
                          value={configuracao?.verifyToken || "—"}
                          onFocus={(event) => event.target.select()}
                        />

                        <button
                          type="button"
                          className="whatsapp-show-token-button"
                          disabled={!configuracao?.verifyToken}
                          onClick={() =>
                            void copiarTexto(
                              configuracao?.verifyToken || "",
                            )
                          }
                        >
                          <FiCopy />
                          Copiar
                        </button>
                      </span>
                    </label>

                    <p className="whatsapp-variables-hint">
                      O token é guardado criptografado no banco da clínica e
                      nunca aparece aqui. O app secret serve para verificar a
                      assinatura dos callbacks da Meta; sem ele, o backend usa
                      o WHATSAPP_APP_SECRET do servidor.
                    </p>
                  </div>

                  <div className="whatsapp-webhook-box">
                    <h3>Regras da Meta para o envio</h3>

                    <p>
                      Fora da janela de 24h da última mensagem do paciente, a
                      Meta só aceita mensagem de modelo (template) aprovado.
                      Texto livre só funciona dentro da janela de 24h. Por
                      isso, vincule um template da Meta aos modelos de
                      confirmação e lembrete na aba Modelos de mensagem — os
                      parâmetros do template são os valores das variáveis do
                      texto, na ordem em que aparecem.
                    </p>

                    <p>
                      Templates precisam ser criados e aprovados na conta da
                      Meta antes do primeiro envio. O envio automático nunca
                      marca uma mensagem como enviada sem a Meta aceitar: se
                      ela recusar, a mensagem fica como FALHOU com o motivo,
                      e a recepção pode enviar manualmente pelo link do
                      WhatsApp.
                    </p>
                  </div>
                </>
              )}
            </section>
          )}

          {aba === "link" && (
            <section className="whatsapp-link-clinica">
              <header className="whatsapp-link-header">
                <h2>Link da clínica</h2>
                <p>
                  QR code e link do WhatsApp da clínica: o paciente
                  escaneia o código ou abre o link e a conversa abre no
                  app ou no WhatsApp Web. Isto não é login nem conexão
                  de sessão — o QR só aponta para o link wa.me do
                  número de atendimento.
                </p>
              </header>

              {!linkClinica?.link || editandoLinkClinica ? (
                ehAdmin ? (
                  <form
                    className="whatsapp-link-form"
                    onSubmit={(evento) => void salvarLinkClinica(evento)}
                  >
                    <label>
                      Número do WhatsApp da clínica
                      <input
                        value={formLinkClinica.numero}
                        onChange={(evento) =>
                          setFormLinkClinica((atual) => ({
                            ...atual,
                            numero: evento.target.value,
                          }))
                        }
                        placeholder="(61) 99999-8888"
                        inputMode="tel"
                        autoComplete="tel"
                      />
                    </label>

                    <label>
                      Mensagem inicial (opcional)
                      <textarea
                        value={formLinkClinica.mensagemInicial}
                        onChange={(evento) =>
                          setFormLinkClinica((atual) => ({
                            ...atual,
                            mensagemInicial: evento.target.value,
                          }))
                        }
                        placeholder="Olá! Vim pelo site da clínica."
                        maxLength={1000}
                        rows={2}
                      />
                      <span>
                        A mensagem já vem pré-preenchida para o paciente
                        quando ele abre o link.
                      </span>
                    </label>

                    <div className="whatsapp-conexao-actions">
                      <button
                        type="submit"
                        className="whatsapp-confirm-button"
                        disabled={processando === "link-clinica"}
                      >
                        {processando === "link-clinica" ? (
                          <FiRefreshCw className="is-spinning" />
                        ) : (
                          <FiCheck />
                        )}
                        Guardar link
                      </button>

                      {linkClinica?.link && (
                        <button
                          type="button"
                          className="whatsapp-cancel-button"
                          onClick={() => setEditandoLinkClinica(false)}
                        >
                          Cancelar
                        </button>
                      )}
                    </div>
                  </form>
                ) : (
                  <p className="whatsapp-conexao-aviso">
                    A clínica ainda não informou o número do WhatsApp.
                    Peça ao administrador para abrir esta aba e informar
                    o número.
                  </p>
                )
              ) : (
                <div className="whatsapp-link-conteudo">
                  <div className="whatsapp-link-qr">
                    {qrLinkClinica ? (
                      <img
                        src={qrLinkClinica}
                        alt="QR code do WhatsApp da clínica"
                      />
                    ) : (
                      <p>Gerando QR code…</p>
                    )}
                  </div>

                  <div className="whatsapp-link-dados">
                    <p>
                      <strong>Número: </strong>
                      {linkClinica.numeroFormatado}
                    </p>

                    <label>
                      Link
                      <div className="whatsapp-link-url">
                        <input
                          readOnly
                          value={linkClinica.link}
                          onFocus={(evento) => evento.target.select()}
                        />
                        <button
                          type="button"
                          className="whatsapp-confirm-button"
                          onClick={() => void copiarLinkClinica()}
                        >
                          <FiCopy />
                          {copiadoLinkClinica ? "Copiado!" : "Copiar link"}
                        </button>
                      </div>
                    </label>

                    {linkClinica.mensagemInicial && (
                      <p>
                        <strong>Mensagem inicial: </strong>
                        {linkClinica.mensagemInicial}
                      </p>
                    )}

                    <div className="whatsapp-conexao-actions">
                      <a
                        className="whatsapp-confirm-button"
                        href={linkClinica.link}
                        target="_blank"
                        rel="noreferrer"
                      >
                        <FiExternalLink />
                        Abrir conversa
                      </a>

                      <button
                        type="button"
                        className="whatsapp-confirm-button"
                        onClick={baixarQrLinkClinica}
                        disabled={!qrLinkClinica}
                      >
                        <FiDownload />
                        Baixar QR (PNG)
                      </button>

                      {ehAdmin && (
                        <button
                          type="button"
                          className="whatsapp-cancel-button"
                          onClick={() => {
                            setFormLinkClinica({
                              numero:
                                linkClinica.numeroFormatado ||
                                linkClinica.numero ||
                                "",
                              mensagemInicial:
                                linkClinica.mensagemInicial || "",
                            });
                            setEditandoLinkClinica(true);
                          }}
                        >
                          <FiEdit2 />
                          Alterar número
                        </button>
                      )}
                    </div>

                    <p className="whatsapp-link-dica">
                      Imprima o QR e coloque na recepção, no cartão ou
                      na bio do Instagram: quem escanear abre a conversa
                      com a clínica.
                    </p>
                  </div>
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
                    {modelo.nome}
                  </option>
                ))}
              </select>
            </label>

            <p className="whatsapp-modal-note">
              {statusConexao?.conectado
                ? "O envio é automático pelo WhatsApp Business: a mensagem sai pela API oficial da Meta e já fica registrada como enviada."
                : "O envio é manual: a conversa abre pronta no WhatsApp e a mensagem fica como pendente até você confirmar o envio aqui."}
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
                {statusConexao?.conectado
                  ? "Enviar automaticamente"
                  : "Abrir WhatsApp"}
                {!statusConexao?.conectado && <FiExternalLink />}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

export default PaginaWhatsApp;
