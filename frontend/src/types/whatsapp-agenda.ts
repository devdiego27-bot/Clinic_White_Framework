export type TipoMensagemWhatsAppAgenda =
  | "CONFIRMACAO"
  | "LEMBRETE"
  | "REAGENDAMENTO"
  | "CANCELAMENTO";

export interface MensagemWhatsAppAgenda {
  agendamentoId: string;

  tipo: TipoMensagemWhatsAppAgenda;

  paciente: {
    id: string;
    nome: string | null;
  };

  telefone: string;
  mensagem: string;
  url: string;

  enviadoEm: string | null;

  podeMarcarEnviado: boolean;
}

export interface RegistroMensagemWhatsAppAgenda {
  mensagem: string;

  tipo:
    | "CONFIRMACAO"
    | "LEMBRETE";

  agendamento: {
    id: string;
    confirmacaoEnviadaEm: string | null;
    lembreteEnviadoEm: string | null;
    updatedAt: string;
  };
}