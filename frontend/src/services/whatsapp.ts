// Cliente da API do módulo WhatsApp (backend: /api/whatsapp).

import api from "./api";

import type {
  ConfiguracaoWhatsApp,
  ConfirmacaoWhatsApp,
  EnvioMensagemWhatsAppResposta,
  LinkClinicaWhatsApp,
  MensagemWhatsAppHistorico,
  ModeloMensagemWhatsApp,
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

// Link wa.me + QR da própria clínica (número de atendimento).
// Só exibe o link/QR — não é login por QR nem conexão de sessão.
export async function obterLinkClinicaWhatsApp(): Promise<LinkClinicaWhatsApp> {
  const response = await api.get<{ linkClinica: LinkClinicaWhatsApp }>(
    "/whatsapp/link-clinica",
  );

  return response.data.linkClinica;
}

export async function salvarLinkClinicaWhatsApp(dados: {
  numero: string;
  mensagemInicial?: string;
}): Promise<{ linkClinica: LinkClinicaWhatsApp; mensagem: string }> {
  const response = await api.put<{
    linkClinica: LinkClinicaWhatsApp;
    mensagem: string;
  }>("/whatsapp/link-clinica", dados);

  return response.data;
}

export async function listarConfirmacoesWhatsApp(
  filtros: {
    inicio?: string;
    fim?: string;
    statusConfirmacao?: StatusConfirmacaoWhatsApp;
  } = {},
): Promise<ConfirmacaoWhatsApp[]> {
  const response = await api.get<{ confirmacoes: ConfirmacaoWhatsApp[] }>(
    "/whatsapp/confirmacoes",
    { params: filtros },
  );

  return response.data.confirmacoes;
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
