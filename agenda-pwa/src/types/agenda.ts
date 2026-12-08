import type {
  AreaSistema,
} from "./auth";

export type StatusAgendamento =
  | "AGENDADO"
  | "CONFIRMADO"
  | "EM_ATENDIMENTO"
  | "ATENDIDO"
  | "FALTOU"
  | "CANCELADO";

export interface PacienteAgenda {
  id: string;
  nome: string | null;
  telefone?: string | null;
  whatsapp?: string | null;
  email?: string | null;
}

export interface ProfissionalAgenda {
  id: string;
  nome: string;
  email: string;
  perfil: string;
}

export interface Agendamento {
  id: string;

  pacienteId: string;

  paciente:
    PacienteAgenda;

  profissionalId:
    string | null;

  profissional:
    ProfissionalAgenda | null;

  titulo: string;

  procedimento:
    string | null;

  tipo: string;

  status:
    StatusAgendamento;

  origem: string;

  inicio: string;
  fim: string;

  sala: string | null;

  observacoes:
    string | null;

  cor: string;
}

export interface BloqueioAgenda {
  id: string;

  profissionalId:
    string | null;

  profissional:
    ProfissionalAgenda | null;

  titulo: string;

  inicio: string;
  fim: string;

  diaInteiro: boolean;

  motivo: string | null;

  cor: string;
}

export interface AgendaResposta {
  periodo: {
    inicio: string;
    fim: string;
  };

  agendamentos:
    Agendamento[];

  bloqueios:
    BloqueioAgenda[];
}

export interface AgendamentoApp
  extends Agendamento {
  area: AreaSistema;
}

export interface BloqueioApp
  extends BloqueioAgenda {
  area: AreaSistema;
}
