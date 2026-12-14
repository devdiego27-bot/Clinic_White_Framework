export type TipoAgendamento =
  | "AVALIACAO"
  | "PROCEDIMENTO"
  | "RETORNO"
  | "CONSULTA"
  | "MANUTENCAO"
  | "OUTRO";

export type StatusAgendamento =
  | "AGENDADO"
  | "CONFIRMADO"
  | "EM_ATENDIMENTO"
  | "ATENDIDO"
  | "FALTOU"
  | "CANCELADO";

export type OrigemAgendamento =
  | "MANUAL"
  | "WHATSAPP"
  | "TELEFONE"
  | "INSTAGRAM"
  | "SITE"
  | "GOOGLE_CALENDAR"
  | "OUTRO";

export interface PacienteAgenda {
  id: string;
  slug?: string | null;
  codigoPublico?: string | null;
  nome: string | null;
  cpf?: string | null;
  telefone?: string | null;
  whatsapp?: string | null;
  email?: string | null;
  responsavelAtendimentoId?: string | null;
}

export interface ProfissionalAgenda {
  id: string;
  nome: string;
  email: string;
  perfil: string;
  profissao?: string | null;
  areasPermitidas?: string[] | null;
  areaSistema?: string | null;
  ativo?: boolean;
}

export interface Agendamento {
  id: string;
  areaSistema?: string | null;

  pacienteId: string;
  paciente: PacienteAgenda;

  profissionalId: string | null;
  profissional: ProfissionalAgenda | null;

  titulo: string;
  procedimento: string | null;
  procedimentoId?: string | null;
  procedimentoCadastro?: {
    id: string;
    nome: string;
    valorPadrao: number;
    duracaoMinutos: number;
    areaSistema: string;
  } | null;

  tipo: TipoAgendamento;
  status: StatusAgendamento;
  origem: OrigemAgendamento;

  inicio: string;
  fim: string;

  sala: string | null;
  observacoes: string | null;

  cor: string;

  confirmadoEm: string | null;
  atendidoEm: string | null;
  canceladoEm: string | null;

  motivoCancelamento: string | null;

  lembreteEnviadoEm: string | null;
  confirmacaoEnviadaEm: string | null;

  googleCalendarEventId: string | null;

  createdAt: string;
  updatedAt: string;
}

export interface BloqueioAgenda {
  id: string;
  areaSistema?: string | null;

  profissionalId: string | null;
  profissional: ProfissionalAgenda | null;

  titulo: string;

  inicio: string;
  fim: string;

  diaInteiro: boolean;

  motivo: string | null;
  cor: string;

  createdAt: string;
  updatedAt: string;
}

export interface AgendaResposta {
  periodo: {
    inicio: string;
    fim: string;
  };

  agendamentos: Agendamento[];
  bloqueios: BloqueioAgenda[];
}