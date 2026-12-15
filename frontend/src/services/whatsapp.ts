// Cliente da API do módulo WhatsApp (backend: /api/whatsapp).

import api from "./api";

import type {
  ConfiguracaoWhatsApp,
  ConfirmacaoWhatsApp,
  EnvioMensagemWhatsAppResposta,
  MensagemWhatsAppHistorico,
  ModeloMensagemWhatsApp,
  ResumoConfirmacoes,
  StatusConexaoWhatsApp,
  StatusConfirmacaoWhatsApp,
  StatusMensagemWhatsApp,
  TipoMensagemWhatsApp,
} from "../types/whatsapp";

export async function obterStatusWhatsApp(): Promise<StatusConexaoWhatsApp> {
  const response = await api.get<StatusConexaoWhatsApp>("/whatsapp/status");

  return response.data;
}

// Conexão do WhatsApp Business (Cloud API da Meta) — uma por clínica.
// O token nunca volta do backend; só "temToken: true/false".
export async function obterConfiguracaoWhatsApp(): Promise<ConfiguracaoWhatsApp | null> {
  const response = await api.get<{ configuracao: ConfiguracaoWhatsApp | null }>(
    "/whatsapp/conexao",
  );

  return response.data.configuracao;
}

export async function salvarConfiguracaoWhatsApp(dados: {
  phoneNumberId: string;
  token: string;
  nomeExibicao?: string;
  appSecret?: string;
  verifyToken?: string;
}): Promise<{ configuracao: ConfiguracaoWhatsApp; aviso: string }> {
  const response = await api.post<{ configuracao: ConfiguracaoWhatsApp; aviso: string }>(
    "/whatsapp/conexao",
    dados,
  );

  return response.data;
}

export async function testarConexaoWhatsApp(dados: {
  phoneNumberId?: string;
  token?: string;
}): Promise<{
  ok: boolean;
  configuracao: ConfiguracaoWhatsApp | null;
  numero: { phoneNumberId: string; displayName: string | null } | null;
  mensagem: string;
}> {
  const response = await api.post<{
    ok: boolean;
    configuracao: ConfiguracaoWhatsApp | null;
    numero: { phoneNumberId: string; displayName: string | null } | null;
    mensagem: string;
  }>("/whatsapp/conexao/testar", dados);

  return response.data;
}

export async function desconectarWhatsApp(): Promise<{ desconectado: boolean; mensagem: string }> {
  const response = await api.delete<{ desconectado: boolean; mensagem: string }>(
    "/whatsapp/conexao",
  );

  return response.data;
}

export interface RespostaConfirmacoesWhatsApp {
  confirmacoes: ConfirmacaoWhatsApp[];
  resumo: ResumoConfirmacoes;
  periodo: { inicio: string; fim: string; rotulo: string };
}

export async function listarConfirmacoesWhatsApp(
  filtros: {
    inicio?: string;
    fim?: string;
    statusConfirmacao?: StatusConfirmacaoWhatsApp;
  } = {},
): Promise<RespostaConfirmacoesWhatsApp> {
  const response = await api.get<RespostaConfirmacoesWhatsApp>(
    "/whatsapp/confirmacoes",
    { params: filtros },
  );

  return response.data;
}

// Resumo hoje/amanhã da fonte única, para Central e Agenda exibirem
// os mesmos números do WhatsApp sem recontar no navegador.
export async function obterResumoConfirmacoes(): Promise<ResumoConfirmacoes> {
  const inicio = new Date();
  inicio.setHours(0, 0, 0, 0);
  const fim = new Date(inicio);
  fim.setDate(fim.getDate() + 2);
  const resposta = await listarConfirmacoesWhatsApp({
    inicio: inicio.toISOString(),
    fim: fim.toISOString(),
  });
  return resposta.resumo;
}

export async function listarModelosWhatsApp(): Promise<
  ModeloMensagemWhatsApp[]
> {
  const response = await api.get<{ modelos: ModeloMensagemWhatsApp[] }>(
    "/whatsapp/modelos",
  );

  return response.data.modelos;
}

export async function criarModeloWhatsApp(dados: {
  nome: string;
  tipo: TipoMensagemWhatsApp;
  conteudo: string;
  ativo?: boolean;
  areaSistema?: string;
  templateMetaNome?: string | null;
  templateMetaIdioma?: string;
}): Promise<ModeloMensagemWhatsApp> {
  const response = await api.post<ModeloMensagemWhatsApp>(
    "/whatsapp/modelos",
    dados,
  );

  return response.data;
}

export async function atualizarModeloWhatsApp(
  id: string,
  dados: Partial<{
    nome: string;
    tipo: TipoMensagemWhatsApp;
    conteudo: string;
    ativo: boolean;
    areaSistema: string;
    templateMetaNome: string | null;
    templateMetaIdioma: string;
  }>,
): Promise<ModeloMensagemWhatsApp> {
  const response = await api.patch<ModeloMensagemWhatsApp>(
    `/whatsapp/modelos/${id}`,
    dados,
  );

  return response.data;
}

export async function excluirModeloWhatsApp(id: string): Promise<void> {
  await api.delete(`/whatsapp/modelos/${id}`);
}

export async function listarHistoricoWhatsApp(filtros: {
  pacienteId?: string;
  status?: StatusMensagemWhatsApp;
  tipo?: TipoMensagemWhatsApp;
  limite?: number;
} = {}): Promise<MensagemWhatsAppHistorico[]> {
  const response = await api.get<{ mensagens: MensagemWhatsAppHistorico[] }>(
    "/whatsapp/historico",
    { params: filtros },
  );

  return response.data.mensagens;
}

export async function listarHistoricoPacienteWhatsApp(
  pacienteId: string,
): Promise<{
  paciente: {
    id: string;
    nome: string | null;
    telefone: string | null;
    whatsapp: string | null;
  };
  mensagens: MensagemWhatsAppHistorico[];
}> {
  const response = await api.get<{
    paciente: {
      id: string;
      nome: string | null;
      telefone: string | null;
      whatsapp: string | null;
    };
    mensagens: MensagemWhatsAppHistorico[];
  }>(`/whatsapp/historico/paciente/${pacienteId}`);

  return response.data;
}

export async function enviarMensagemWhatsApp(dados: {
  agendamentoId: string;
  tipo: TipoMensagemWhatsApp;
  modeloId?: string | null;
}): Promise<EnvioMensagemWhatsAppResposta> {
  const response = await api.post<EnvioMensagemWhatsAppResposta>(
    "/whatsapp/enviar",
    dados,
  );

  return response.data;
}

export async function marcarMensagemEnviada(
  id: string,
): Promise<MensagemWhatsAppHistorico> {
  const response = await api.patch<{ mensagem: MensagemWhatsAppHistorico }>(
    `/whatsapp/historico/${id}/enviado`,
    {},
  );

  return response.data.mensagem;
}

export async function marcarMensagemFalhou(
  id: string,
  motivo?: string,
): Promise<MensagemWhatsAppHistorico> {
  const response = await api.patch<{ mensagem: MensagemWhatsAppHistorico }>(
    `/whatsapp/historico/${id}/falhou`,
    { motivo },
  );

  return response.data.mensagem;
}

export async function cancelarMensagemWhatsApp(
  id: string,
): Promise<MensagemWhatsAppHistorico> {
  const response = await api.patch<{ mensagem: MensagemWhatsAppHistorico }>(
    `/whatsapp/historico/${id}/cancelar`,
    {},
  );

  return response.data.mensagem;
}
