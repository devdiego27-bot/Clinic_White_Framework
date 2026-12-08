import type {
  FormaPagamentoFinanceiro,
  StatusParcelaReceber,
} from "./financeiro";

export interface DashboardPaciente {
  id: string;
  nome: string | null;
  cpf?: string | null;
  telefone?: string | null;
  whatsapp?: string | null;
}

export interface ResumoDashboardFinanceiro {
  totalContratado: number;
  totalRecebido: number;
  totalPendente: number;
  totalAtrasado: number;

  contasNovas: number;
  contasAbertas: number;
  contasAtrasadas: number;

  parcelasAbertas: number;
  parcelasAtrasadas: number;

  pagamentosRealizados: number;
  ticketMedioRecebido: number;
}

export interface MesDashboardFinanceiro {
  chave: string;
  mes: string;
  contratado: number;
  recebido: number;
}

export interface ParcelaDashboardFinanceiro {
  id: string;
  contaId: string;

  paciente: DashboardPaciente;

  descricao: string;

  numero: number;
  quantidadeParcelas: number;

  vencimento: string;

  valor: number;
  valorPago: number;
  saldo: number;

  status: StatusParcelaReceber;
}

export interface PagamentoRecenteDashboard {
  id: string;
  contaId: string;
  parcelaId: string | null;

  paciente: DashboardPaciente;

  descricao: string;

  parcelaNumero: number | null;
  vencimento: string | null;

  dataPagamento: string;
  valor: number;

  formaPagamento:
    FormaPagamentoFinanceiro;

  numeroDocumento: string | null;
  observacoes: string | null;
}

export interface DashboardFinanceiro {
  periodo: {
    dataInicio: string;
    dataFim: string;
  };

  resumo:
    ResumoDashboardFinanceiro;

  graficoMensal:
    MesDashboardFinanceiro[];

  proximosVencimentos:
    ParcelaDashboardFinanceiro[];

  parcelasAtrasadas:
    ParcelaDashboardFinanceiro[];

  pagamentosRecentes:
    PagamentoRecenteDashboard[];
}