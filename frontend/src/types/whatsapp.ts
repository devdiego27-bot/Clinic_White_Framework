// Tipos do módulo WhatsApp (backend: src/controllers/whatsapp.controller.js).

export type TipoMensagemWhatsApp =
  | "CONFIRMACAO"
  | "LEMBRETE"
  | "REAGENDAMENTO"
  | "CANCELAMENTO"
  | "GERAL";

export type StatusMensagemWhatsApp =
  | "PENDENTE"
  | "ENVIADO"
  | "FALHOU"
  | "CANCELADO";

export type StatusConfirmacaoWhatsApp =
  | "pendente"
  | "confirmado"
  | "enviado"
  | "falhou"
  | "cancelado"
  | "encerrado";

// Fonte única de contagem de confirmações (varredura 13): Central,
// WhatsApp e Agenda exibem este resumo do backend, sem recontar.
export interface ResumoConfirmacoes {
  total: number;
  totalAtivos: number;
  hoje: number;
  amanha: number;
  aguardando: number;
  semMensagem: number;
  pendente: number;
  enviado: number;
  enviadosAguardandoResposta: number;
  confirmado: number;
  confirmados: number;
  falhou: number;
  cancelado: number;
  encerrado: number;
  periodo: { inicio: string | null; fim: string | null; rotulo: string };
  definicoes: Record<string, string>;
}

export interface ConfiguracaoWhatsApp {
  conectado: boolean;
  status: "DESCONECTADO" | "CONECTADO" | "ERRO";
  phoneNumberId: string | null;
  nomeExibicao: string | null;
  temToken: boolean;
  temAppSecret: boolean;
  // Verify token do webhook: o dono copia para o painel da Meta.
  verifyToken: string | null;
  ultimoErro: string | null;
  ultimaVerificacao: string | null;
  updatedAt: string | null;
}

export interface StatusConexaoWhatsApp {
  conectado: boolean;
  modo: "manual" | "api";
  provedor: string | null;
  configuracao: ConfiguracaoWhatsApp | null;
  mensagem: string;
  proximosPassos: string[];
}

export interface ModeloMensagemWhatsApp {
  id: string;
  nome: string;
  tipo: TipoMensagemWhatsApp;
  conteudo: string;
  ativo: boolean;
  sistema: boolean;
  areaSistema: string | null;
  // Template da Meta (Cloud API): quando preenchido, o envio usa o
  // template aprovado em vez de texto livre (e funciona fora da janela
  // de 24h). Sem ele, o envio automático usa texto livre.
  templateMetaNome: string | null;
  templateMetaIdioma: string;
  createdAt: string;
  updatedAt: string;
}

export interface MensagemWhatsAppHistorico {
  id: string;
  pacienteId: string;
  paciente: {
    id: string;
    nome: string | null;
    telefone: string | null;
    whatsapp: string | null;
  } | null;
  agendamentoId: string | null;
  agendamento: {
    id: string;
    inicio: string;
    fim: string;
    procedimento: string | null;
    titulo: string;
    status: string;
  } | null;
  modeloId: string | null;
  modelo: { id: string; nome: string } | null;
  tipo: TipoMensagemWhatsApp;
  telefone: string;
  conteudo: string;
  status: StatusMensagemWhatsApp;
  motivoFalha: string | null;
  enviadoEm: string | null;
  // Envio pela Cloud API: id externo (wamid), modo e último status de
  // entrega do webhook (sent | delivered | read | failed).
  mensagemExternaId: string | null;
  modoEnvio: "manual" | "api";
  statusEntrega: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ConfirmacaoWhatsApp {
  id: string;
  pacienteId: string;
  paciente: {
    id: string;
    nome: string | null;
    telefone: string | null;
    whatsapp: string | null;
  } | null;
  profissionalId: string | null;
  profissional: { id: string; nome: string } | null;
  titulo: string;
  procedimento: string | null;
  status: string;
  inicio: string;
  fim: string;
  sala: string | null;
  cor: string;
  confirmacaoEnviadaEm: string | null;
  lembreteEnviadoEm: string | null;
  statusConfirmacao: StatusConfirmacaoWhatsApp;
  ultimaMensagem: {
    id: string;
    status: StatusMensagemWhatsApp;
    tipo: TipoMensagemWhatsApp;
    createdAt: string;
  } | null;
}

export interface EnvioMensagemWhatsAppResposta {
  mensagem: MensagemWhatsAppHistorico;
  // "api" = enviado automaticamente pela Cloud API (url é null);
  // "manual" = abrir o link wa.me e confirmar o envio.
  modo: "manual" | "api";
  url: string | null;
  telefone: string;
  aviso: string;
  messageId?: string;
}
