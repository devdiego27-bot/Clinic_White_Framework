export type StatusContaReceber =
  | "PENDENTE"
  | "PARCIAL"
  | "PAGA"
  | "ATRASADA"
  | "CANCELADA";

export type StatusParcelaReceber =
  | "PENDENTE"
  | "PARCIAL"
  | "PAGA"
  | "ATRASADA"
  | "CANCELADA";

export type FormaPagamentoFinanceiro =
  | "DINHEIRO"
  | "PIX"
  | "CARTAO_CREDITO"
  | "CARTAO_DEBITO"
  | "BOLETO"
  | "TRANSFERENCIA"
  | "CHEQUE"
  | "MISTO"
  | "OUTRO";

export interface PacienteFinanceiroResumo {
  id: string;
  nome: string | null;
  cpf?: string | null;
  telefone?: string | null;
  whatsapp?: string | null;
  email?: string | null;
}

export interface OrcamentoFinanceiro {
  id: string;
  titulo: string | null;
  data: string;
  validade?: string | null;
  status: string;

  desconto: number;
  acrescimo: number;

  formaPagamento: string | null;

  formaPagamentoNome?: string | null;
  parcelas: number;

  subtotal: number;
  total: number;
  valorParcela: number;
}

export interface OrcamentoContaReceber {
  id: string;
  titulo: string | null;
  data: string;
  status: string;
  // Forma combinada no orçamento (quando o backend devolve).
  formaPagamento?: string | null;
}

export interface PagamentoReceber {
  id: string;
  contaReceberId: string;
  parcelaId: string | null;

  dataPagamento: string;

  valor: number;

  formaPagamento:
    FormaPagamentoFinanceiro;

  formaPagamentoNome?: string | null;

  numeroDocumento: string | null;
  observacoes: string | null;

  estornado: boolean;

  dataEstorno: string | null;
  motivoEstorno: string | null;

  createdAt: string;
  updatedAt: string;
}

export interface ParcelaReceber {
  id: string;
  contaReceberId: string;

  numero: number;

  vencimento: string;

  valor: number;
  valorPago: number;
  saldo: number;

  status: StatusParcelaReceber;

  dataQuitacao: string | null;
  observacoes: string | null;

  pagamentos: PagamentoReceber[];

  createdAt: string;
  updatedAt: string;
}

export interface ContaReceber {
  id: string;
  pacienteId: string;

  paciente?: PacienteFinanceiroResumo;

  orcamentoId: string | null;
  orcamento: OrcamentoContaReceber | null;
  // Vínculo único da cobrança (defensivo: backend pode passar a
  // devolver origem/evolução/fechamento; a tela rotula sem duplicar).
  origem?: string | null;
  cobrancaUnica?: boolean;
  possivelDuplicada?: boolean;
  avisoCobranca?: string | null;
  evolucaoId?: string | null;
  fechamentoId?: string | null;
  planoTratamentoId?: string | null;

  descricao: string;

  // Forma combinada na conta (nome cadastrado), herdada pelo
  // pagamento/recibo quando o pagamento não gravou o nome.
  formaPagamento?: string | null;

  dataCompetencia: string;

  valorTotal: number;
  valorPago: number;
  saldo: number;

  numeroParcelas: number;

  status: StatusContaReceber;

  observacoes: string | null;

  parcelas: ParcelaReceber[];
  pagamentos: PagamentoReceber[];

  createdAt: string;
  updatedAt: string;
}

export interface ProximoVencimentoFinanceiro {
  id: string;
  contaId?: string;
  descricaoConta?: string | null;
  numero: number;
  vencimento: string;

  valor: number;
  valorPago: number;
  // Saldo restante REAL DA CONTA (total - recebido), varredura 12:
  // não é o resto da parcela exibida (esse vai em saldoParcela).
  saldo: number;
  saldoCentavos?: number;
  saldoParcela?: number;
}

export interface ResumoFinanceiroPaciente {
  paciente: {
    id: string;
    nome: string | null;
  };

  totalContratado: number;
  totalPago: number;
  totalPendente: number;
  totalAtrasado: number;

  quantidadeContas: number;
  contasAbertas: number;
  contasPagas: number;
  contasCanceladas: number;

  parcelasVencidas: number;

  proximoVencimento:
    ProximoVencimentoFinanceiro | null;
}