// Tipos do módulo Laboratório de Prótese (backend: /api/laboratorio-protese).

export type TipoTrabalhoProtese =
  | "COROA"
  | "PONTE_FIXA"
  | "PROTESE_TOTAL"
  | "PROTESE_PARCIAL_REMOVIVEL"
  | "PROTESE_SOBRE_IMPLANTE"
  | "FACETA_LENTE"
  | "APARELHO"
  | "OUTRO";

export type StatusPedidoProtese =
  | "AGUARDANDO_ENVIO"
  | "ENVIADO"
  | "EM_PRODUCAO"
  | "RECEBIDO"
  | "INSTALADO"
  | "REFEITO"
  | "CANCELADO";

export interface PessoaResumoProtese {
  id: string;
  nome: string | null;
}

export interface PedidoProtese {
  id: string;
  pacienteId: string;
  paciente: PessoaResumoProtese;
  tipo: TipoTrabalhoProtese;
  descricao: string | null;
  dentes: string | null;
  laboratorio: string;
  profissionalId: string | null;
  profissional: PessoaResumoProtese | null;
  status: StatusPedidoProtese;
  dataEnvio: string | null;
  prazoEntrega: string | null;
  dataRecebimento: string | null;
  dataInstalacao: string | null;
  custoLaboratorio: number | null;
  observacoes: string | null;
  // Conta a pagar gerada automaticamente pelo custo do laboratório.
  contaPagar: {
    id: string;
    valor: number;
    status: string;
    vencimento: string | null;
    preservadaAposBaixa: boolean;
  } | null;
  atrasado: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface HistoricoStatusPedidoProtese {
  id: string;
  pedidoId: string;
  statusAnterior: StatusPedidoProtese | null;
  statusNovo: StatusPedidoProtese;
  observacoes: string | null;
  usuarioId: string | null;
  usuario: PessoaResumoProtese | null;
  createdAt: string;
}

export interface PedidoProteseDetalhado extends PedidoProtese {
  historico: HistoricoStatusPedidoProtese[];
}

export interface ContadoresPedidosProtese {
  total: number;
  atrasados: number;
  porStatus: Record<StatusPedidoProtese, number>;
}

export interface FiltrosPedidosProtese {
  pacienteId?: string;
  status?: StatusPedidoProtese;
  tipo?: TipoTrabalhoProtese;
  laboratorio?: string;
  busca?: string;
  profissionalId?: string;
  periodoInicio?: string;
  periodoFim?: string;
  atrasados?: "1";
}

export interface CriarPedidoProteseDados {
  pacienteId: string;
  tipo: TipoTrabalhoProtese;
  descricao?: string | null;
  dentes?: string | null;
  laboratorio: string;
  profissionalId?: string | null;
  status?: "AGUARDANDO_ENVIO" | "ENVIADO";
  dataEnvio?: string | null;
  prazoEntrega?: string | null;
  custoLaboratorio?: number | null;
  observacoes?: string | null;
}

export type AtualizarPedidoProteseDados = Partial<{
  tipo: TipoTrabalhoProtese;
  descricao: string | null;
  dentes: string | null;
  laboratorio: string;
  profissionalId: string | null;
  status: StatusPedidoProtese;
  dataEnvio: string | null;
  prazoEntrega: string | null;
  dataRecebimento: string | null;
  custoLaboratorio: number | null;
  observacoes: string | null;
  observacaoStatus: string | null;
}>;
