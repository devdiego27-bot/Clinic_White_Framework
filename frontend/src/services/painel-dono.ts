// Cliente do Painel do Diego (super-admin do framework).
// O painel NÃO usa a API da clínica (/api) nem o token de clínica: ele
// fala direto com /painel-dono, com JWT próprio (issuer/audience
// "clinic-framework-painel") guardado numa chave própria no localStorage.
//
// Base: VITE_API_URL (quando configurada, usa a origem dela) ou
// "/painel-dono" em produção ou "http://localhost:3333/painel-dono" em dev
// — mesmo padrão de services/api.ts.

import axios from "axios";

import type {
  ConfiguracaoClinicaAdministrativa,
  ModoClinica,
} from "../types/configuracao-clinica";

function resolverBaseUrlPainel(): string {
  const urlApiConfigurada = String(
    import.meta.env.VITE_API_URL || "",
  ).trim();

  if (urlApiConfigurada) {
    try {
      const url = new URL(urlApiConfigurada);

      return `${url.origin}/painel-dono`;
    } catch {
      // VITE_API_URL é um caminho relativo (ex.: "/api"): o painel fica
      // na mesma origem.
      return "/painel-dono";
    }
  }

  return import.meta.env.PROD
    ? "/painel-dono"
    : "http://localhost:3333/painel-dono";
}

const apiPainel = axios.create({
  baseURL: resolverBaseUrlPainel(),
  timeout: 120000,
  headers: {
    "Content-Type": "application/json",
  },
});

const CHAVE_TOKEN_PAINEL = "@Framework:painel-token";
const CHAVE_USUARIO_PAINEL = "@Framework:painel-usuario";

export function obterTokenPainel(): string | null {
  return localStorage.getItem(CHAVE_TOKEN_PAINEL);
}

export function obterUsuarioPainel(): UsuarioPainel | null {
  const bruto = localStorage.getItem(CHAVE_USUARIO_PAINEL);

  if (!bruto) return null;

  try {
    return JSON.parse(bruto) as UsuarioPainel;
  } catch {
    return null;
  }
}

export function estaAutenticadoPainel(): boolean {
  return Boolean(obterTokenPainel());
}

export function salvarSessaoPainel(
  token: string,
  usuario: UsuarioPainel,
): void {
  localStorage.setItem(CHAVE_TOKEN_PAINEL, token);
  localStorage.setItem(CHAVE_USUARIO_PAINEL, JSON.stringify(usuario));
}

export function limparSessaoPainel(): void {
  localStorage.removeItem(CHAVE_TOKEN_PAINEL);
  localStorage.removeItem(CHAVE_USUARIO_PAINEL);
}

apiPainel.interceptors.request.use((config) => {
  const token = obterTokenPainel();

  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }

  return config;
});

apiPainel.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      limparSessaoPainel();
      window.dispatchEvent(
        new CustomEvent("painel-dono:sessao-expirada"),
      );
    }

    return Promise.reject(error);
  },
);

// Extrai a mensagem de erro da API do painel (campo `erro`; em erros de
// validação o backend também devolve `detalhes` com campo + mensagem).
export function extrairErroPainel(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const dados = error.response?.data as
      | { erro?: string; detalhes?: { campo?: string; mensagem?: string }[] }
      | undefined;

    const detalhes = (dados?.detalhes || [])
      .map((detalhe) => detalhe.mensagem)
      .filter(Boolean);

    if (dados?.erro && detalhes.length > 0) {
      return `${dados.erro} ${detalhes.join(" ")}`;
    }

    if (dados?.erro) return dados.erro;

    if (error.response?.status === 401) {
      return "Sessão do painel expirada. Entre novamente.";
    }
  }

  return "Não foi possível falar com o painel. Tente novamente.";
}

// ---------------------------------------------------------------------------
// Normalização de host (domínio) — espelho de `normalizarHost` em
// backend/src/lib/registro.js. O painel aceita digitar com porta, esquema
// e barra (`marcella.localhost:8080`, `http://x.com.br/`) e envia só o
// hostname canônico; o backend normaliza de novo antes de gravar, então
// mesmo que este normalizador mude, o valor guardado continua certo.
// Devolve "" quando não dá para extrair um hostname.
// ---------------------------------------------------------------------------
export function normalizarHost(valor: string): string {
  const texto = String(valor ?? "").trim();

  if (!texto) return "";

  let candidato = texto;

  if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(candidato)) {
    candidato = `http://${candidato}`;
  }

  try {
    return new URL(candidato).hostname.toLowerCase().replace(/\.$/, "");
  } catch {
    return "";
  }
}

// Tipos (espelham o REGISTRO — backend/prisma-registro/schema.prisma).
// Nenhum segredo (databaseUrl) vem na API e nenhum é tipado aqui.
// ---------------------------------------------------------------------------

export type StatusTenant =
  | "PROVISIONANDO"
  | "ATIVO"
  | "SUSPENSO"
  | "DESATIVADO";

export type TipoDominio = "SUBDOMINIO" | "PERSONALIZADO";

export interface DominioPainel {
  id: string;
  tenantId: string;
  host: string;
  tipo: TipoDominio;
  principal: boolean;
}

export interface TemaPainel {
  id: string;
  tenantId: string;
  corPrimaria: string;
  corFundo: string;
  corTexto: string;
  fonteTitulo: string;
  fonteTexto: string;
  logoUrl: string | null;
  nomeExibicao: string | null;
}

export interface TenantModuloPainel {
  id: string;
  tenantId: string;
  modulo: string;
  habilitado: boolean;
}

export type ModeloAcesso = "ASSINATURA" | "VITALICIO";

// Estado de acesso efetivo, calculado pelo backend (regra única em
// backend/src/lib/acesso-tenant.js). O painel só exibe — não recalcula.
export type EstadoAcesso =
  | "VITALICIO"
  | "ASSINATURA_ATIVA"
  | "ASSINATURA_EXPIRADA"
  | "ASSINATURA_INATIVA"
  | "SUSPENSO"
  | "DESATIVADO"
  | "PROVISIONANDO";

export function rotuloEstadoAcesso(
  estado: EstadoAcesso | null | undefined,
  assinaturaFim?: string | null,
): string {
  if (!estado) return "—";

  if (estado === "ASSINATURA_ATIVA" && assinaturaFim) {
    const data = new Date(assinaturaFim);

    if (!Number.isNaN(data.getTime())) {
      return `Assinatura ativa até ${data.toLocaleDateString("pt-BR")}`;
    }
  }

  return (
    {
      VITALICIO: "Vitalício",
      ASSINATURA_ATIVA: "Assinatura ativa",
      ASSINATURA_EXPIRADA: "Assinatura expirada",
      ASSINATURA_INATIVA: "Assinatura sem período válido",
      SUSPENSO: "Suspenso",
      DESATIVADO: "Desativado",
      PROVISIONANDO: "Provisionando",
    }[estado] || estado
  );
}

export interface TenantPainel {
  id: string;
  slug: string;
  nome: string;
  nomeSistema: string;
  status: StatusTenant;
  modeloAcesso: ModeloAcesso;
  assinaturaInicio: string | null;
  assinaturaFim: string | null;
  estadoAcesso: EstadoAcesso;
  createdAt: string;
  updatedAt: string;
  dominios: DominioPainel[];
  tema: TemaPainel | null;
  modulos: TenantModuloPainel[];
}

export interface UsuarioPainel {
  id: string;
  nome: string;
  email: string;
}

export interface ProvisionamentoLog {
  id: string;
  tenantId: string | null;
  etapa: string;
  status: string;
  detalhe: string | null;
  createdAt: string;
}

// Atualização da base da clínica (migrations pendentes no banco dela).
export interface EstadoBasePainel {
  emDia: boolean;
  totalDisponiveis: number;
  aplicadas: { nome: string; aplicadaEm: string }[];
  pendentes: string[];
  falhadas: string[];
}

export interface ResultadoAtualizacaoBasePainel {
  resultado: "atualizado" | "ja-em-dia";
  aplicadasAgora: string[];
  estado: EstadoBasePainel;
  backupSeguranca: string | null;
  mensagem: string;
}

export interface ResultadoAtualizacaoTodasPainel {
  tenantId: string;
  nome: string;
  slug: string;
  resultado: "atualizado" | "ja-em-dia" | "falhou";
  aplicadasAgora: string[];
  pendentesRestantes: number | null;
  detalhe: string;
  backupSeguranca: string | null;
}

export interface CriarTenantPayload {
  slug: string;
  nome: string;
  nomeSistema: string;
  host: string;
  tipoDominio: TipoDominio;
  adminNome: string;
  adminEmail: string;
  senhaTemporaria: string;
  modulosOpcionais: string[];
}

export interface AtualizarTemaPayload {
  corPrimaria?: string;
  corFundo?: string;
  corTexto?: string;
  fonteTitulo?: string;
  fonteTexto?: string;
  logoUrl?: string | null;
  nomeExibicao?: string | null;
}

export interface AdicionarDominioPayload {
  host: string;
  tipo: TipoDominio;
  principal: boolean;
}

// Modelo da clínica (ConfiguracaoClinica do banco da clínica). O tipo
// espelha ../types/configuracao-clinica — só o painel do dono grava.
export type ConfiguracaoTenantPainel = ConfiguracaoClinicaAdministrativa;

export interface AtualizarModeloClinicaPayload {
  modoClinica: ModoClinica;
  nomeSistema?: string;
  nomeClinica?: string | null;
  endereco?: string | null;
  telefone?: string | null;
  cnpj?: string | null;
  cidade?: string | null;
  estado?: string | null;
}

export interface AtualizarAcessoPayload {
  modeloAcesso: ModeloAcesso;
  assinaturaInicio?: string | null;
  assinaturaFim?: string | null;
}

// ---------------------------------------------------------------------------
// Catálogo de módulos (espelha backend/src/lib/catalogo-modulos.js).
// Os rótulos são só apresentação; os slugs são a fonte de verdade.
// ---------------------------------------------------------------------------

export const MODULOS_BASE: readonly string[] = [
  "dashboard",
  "pacientes",
  "agenda",
  "confirmacoes",
  "prontuario",
  "orcamentos",
  "financeiro",
  "usuarios",
  "auditoria",
  "configuracao-clinica",
  "procedimentos",
];

export const MODULOS_OPCIONAIS: readonly string[] = [
  "producao-repasse",
  "relatorios-gerenciais",
  "marketing",
  "dashboard-pacientes",
  "dashboard-financeiro",
  "estoque",
  "lotes-estoque",
  "movimentacoes-estoque",
  "pedidos-compra",
  "produtos",
  "categorias-produtos",
  "marcas-produtos",
  "unidades-medida",
  "formas-pagamento",
  "convenios",
  "salas-atendimento",
  "equipamentos",
  "origens-pacientes",
  "tipos-documentos",
  "modelos-documentos",
  "aparencia",
  "whatsapp",
  "ortodontia",
  "laboratorio-protese",
];

export const ROTULOS_MODULOS: Record<string, string> = {
  dashboard: "Dashboard",
  pacientes: "Pacientes",
  agenda: "Agenda",
  confirmacoes: "Confirmações via WhatsApp",
  prontuario: "Prontuário",
  orcamentos: "Orçamentos",
  financeiro: "Financeiro",
  usuarios: "Usuários e permissões",
  auditoria: "Auditoria",
  "configuracao-clinica": "Configuração da clínica",
  procedimentos: "Procedimentos",
  "producao-repasse": "Produção e repasses",
  "relatorios-gerenciais": "Relatórios gerenciais",
  marketing: "Marketing",
  "dashboard-pacientes": "Dashboard de pacientes",
  "dashboard-financeiro": "Dashboard financeiro",
  estoque: "Estoque",
  "lotes-estoque": "Lotes de estoque",
  "movimentacoes-estoque": "Movimentações de estoque",
  "pedidos-compra": "Pedidos de compra",
  produtos: "Produtos",
  "categorias-produtos": "Categorias de produtos",
  "marcas-produtos": "Marcas de produtos",
  "unidades-medida": "Unidades de medida",
  "formas-pagamento": "Formas de pagamento",
  convenios: "Convênios",
  "salas-atendimento": "Salas de atendimento",
  equipamentos: "Equipamentos",
  "origens-pacientes": "Origens de pacientes",
  "tipos-documentos": "Tipos de documentos",
  "modelos-documentos": "Modelos de documentos",
  aparencia: "Aparência",
  whatsapp: "WhatsApp",
  ortodontia: "Ortodontia",
  "laboratorio-protese": "Laboratório de Prótese",
};

export function rotuloModulo(slug: string): string {
  return ROTULOS_MODULOS[slug] || slug;
}

// modulo -> módulos dos quais ele depende (precisam estar habilitados).
export const DEPENDENCIAS_MODULOS: Record<string, readonly string[]> = {
  orcamentos: ["pacientes", "procedimentos"],
  "producao-repasse": ["financeiro", "procedimentos"],
  "pedidos-compra": ["estoque", "produtos"],
  "lotes-estoque": ["estoque"],
  "movimentacoes-estoque": ["estoque"],
  marketing: ["pacientes"],
  "dashboard-pacientes": ["pacientes"],
  whatsapp: ["agenda", "pacientes"],
  ortodontia: ["pacientes"],
  "laboratorio-protese": ["pacientes"],
};

export function modulosHabilitados(tenant: TenantPainel): string[] {
  // Espelha a regra do backend (resolverModulosTenant, em
  // lib/registro.js): módulo do catálogo sem linha no REGISTRO entra
  // habilitado por padrão — é o caso de clínicas provisionadas antes de o
  // módulo existir. Sem isso, o painel mostraria o WhatsApp desligado para
  // clínicas antigas enquanto o sistema o deixaria ligado.
  const comLinha = new Set(
    tenant.modulos.map((modulo) => modulo.modulo),
  );

  const habilitados = new Set(
    tenant.modulos
      .filter((modulo) => modulo.habilitado)
      .map((modulo) => modulo.modulo),
  );

  for (const modulo of [...MODULOS_BASE, ...MODULOS_OPCIONAIS]) {
    if (!comLinha.has(modulo)) {
      habilitados.add(modulo);
    }
  }

  return [...MODULOS_BASE, ...MODULOS_OPCIONAIS].filter((modulo) =>
    habilitados.has(modulo),
  );
}

// ---------------------------------------------------------------------------
// Endpoints do painel (backend/src/routes/painel-dono.routes.js)
// ---------------------------------------------------------------------------

export async function loginPainel(
  email: string,
  senha: string,
): Promise<{ token: string; usuario: UsuarioPainel }> {
  const response = await apiPainel.post<{
    token: string;
    usuario: UsuarioPainel;
  }>("/login", { email, senha });

  salvarSessaoPainel(response.data.token, response.data.usuario);

  return response.data;
}

export async function listarTenants(): Promise<TenantPainel[]> {
  const response = await apiPainel.get<TenantPainel[]>("/tenants");

  return response.data;
}

export async function obterTenant(id: string): Promise<TenantPainel> {
  const response = await apiPainel.get<TenantPainel>(`/tenants/${id}`);

  return response.data;
}

export async function criarTenant(
  payload: CriarTenantPayload,
): Promise<TenantPainel> {
  const response = await apiPainel.post<TenantPainel>(
    "/tenants",
    payload,
  );

  return response.data;
}

export async function alterarStatusTenant(
  id: string,
  status: "ATIVO" | "SUSPENSO" | "DESATIVADO",
): Promise<TenantPainel> {
  const response = await apiPainel.patch<TenantPainel>(
    `/tenants/${id}/status`,
    { status },
  );

  return response.data;
}

export async function atualizarTemaTenant(
  id: string,
  payload: AtualizarTemaPayload,
): Promise<TemaPainel> {
  const response = await apiPainel.put<TemaPainel>(
    `/tenants/${id}/tema`,
    payload,
  );

  return response.data;
}

export async function atualizarModulosTenant(
  id: string,
  modulos: string[],
): Promise<TenantPainel> {
  const response = await apiPainel.put<TenantPainel>(
    `/tenants/${id}/modulos`,
    { modulos },
  );

  return response.data;
}

export async function obterConfiguracaoTenant(
  id: string,
): Promise<ConfiguracaoTenantPainel> {
  const response = await apiPainel.get<{
    configuracao: ConfiguracaoTenantPainel;
  }>(`/tenants/${id}/configuracao`);

  return response.data.configuracao;
}

export async function atualizarModeloClinica(
  id: string,
  payload: AtualizarModeloClinicaPayload,
): Promise<ConfiguracaoTenantPainel> {
  const response = await apiPainel.put<{
    configuracao: ConfiguracaoTenantPainel;
  }>(`/tenants/${id}/configuracao`, payload);

  return response.data.configuracao;
}

export async function atualizarAcessoTenant(
  id: string,
  payload: AtualizarAcessoPayload,
): Promise<TenantPainel> {
  const response = await apiPainel.put<TenantPainel>(
    `/tenants/${id}/acesso`,
    payload,
  );

  return response.data;
}

export async function adicionarDominio(
  id: string,
  payload: AdicionarDominioPayload,
): Promise<DominioPainel> {
  const response = await apiPainel.post<DominioPainel>(
    `/tenants/${id}/dominios`,
    payload,
  );

  return response.data;
}

export async function removerDominio(
  id: string,
  dominioId: string,
): Promise<void> {
  await apiPainel.delete(`/tenants/${id}/dominios/${dominioId}`);
}

export async function listarLogsTenant(
  id: string,
): Promise<ProvisionamentoLog[]> {
  const response = await apiPainel.get<ProvisionamentoLog[]>(
    `/tenants/${id}/logs`,
  );

  return response.data;
}

export async function obterEstadoBaseTenant(
  id: string,
): Promise<EstadoBasePainel> {
  const response = await apiPainel.get<{ estado: EstadoBasePainel }>(
    `/tenants/${id}/atualizacao-base`,
  );

  return response.data.estado;
}

export async function atualizarBaseTenant(
  id: string,
): Promise<ResultadoAtualizacaoBasePainel> {
  const response = await apiPainel.post<ResultadoAtualizacaoBasePainel>(
    `/tenants/${id}/atualizacao-base/atualizar`,
    {},
    // Backup de segurança + migrations: pode passar do timeout padrão.
    { timeout: 15 * 60 * 1000 },
  );

  return response.data;
}

export async function atualizarTodasBases(): Promise<
  ResultadoAtualizacaoTodasPainel[]
> {
  const response = await apiPainel.post<{
    resultados: ResultadoAtualizacaoTodasPainel[];
  }>(
    "/atualizacao-base/atualizar-todas",
    {},
    // Uma clínica por vez, com backup de segurança de cada uma.
    { timeout: 30 * 60 * 1000 },
  );

  return response.data.resultados;
}

// Backup da clínica no Google Drive (pasta individual por clínica).
export interface UltimoBackupPainel {
  backup: string;
  dataHora: string;
  tamanhoBytes: number;
  arquivosIncluidos: boolean;
}

export interface ResultadoRestauracaoPainel {
  mensagem: string;
  backup: string;
  dataHora: string;
  arquivosRestaurados: boolean;
  backupSeguranca: string;
}

export async function obterBackupTenant(
  id: string,
): Promise<UltimoBackupPainel | null> {
  const response = await apiPainel.get<{
    ultimoBackup: UltimoBackupPainel | null;
  }>(`/tenants/${id}/backup`);

  return response.data.ultimoBackup;
}

export async function restaurarBackupTenant(
  id: string,
  confirmacaoNome: string,
): Promise<ResultadoRestauracaoPainel> {
  const response = await apiPainel.post<ResultadoRestauracaoPainel>(
    `/tenants/${id}/backup/restaurar`,
    { confirmacaoNome },
    // Restauração baixa o backup, guarda o estado atual e recarrega o
    // banco: pode passar do timeout padrão do painel.
    { timeout: 15 * 60 * 1000 },
  );

  return response.data;
}

// Exclusão definitiva da clínica (banco + arquivos + registro), com
// backup de segurança automático no servidor antes de apagar.
export interface ResultadoExclusaoClinicaPainel {
  mensagem: string;
  nome: string;
  slug: string;
  backupSeguranca: string;
  removido: {
    banco: boolean;
    arquivos: boolean;
    registro: boolean;
  };
  auditoriaRegistrada: boolean;
}

export async function excluirTenant(
  id: string,
  confirmacaoNome: string,
): Promise<ResultadoExclusaoClinicaPainel> {
  const response = await apiPainel.post<ResultadoExclusaoClinicaPainel>(
    `/tenants/${id}/excluir`,
    { confirmacaoNome },
    // Backup de segurança + remoção do banco/arquivos: pode passar do
    // timeout padrão do painel.
    { timeout: 15 * 60 * 1000 },
  );

  return response.data;
}
