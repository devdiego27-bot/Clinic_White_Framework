import type {
  FormaPagamentoFinanceiro,
} from "./financeiro";

export type StatusFechamentoFinanceiroProcedimento =
  | "ABERTO"
  | "FECHADO"
  | "CANCELADO";

export type TipoCustoProfissional =
  | "PROTETICO"
  | "LABORATORIO"
  | "MATERIAL_ESPECIAL"
  | "EXAME_TERCEIRIZADO"
  | "OUTRO";

export type StatusCustoProfissional =
  | "PREVISTO"
  | "CONFIRMADO"
  | "PAGO"
  | "CANCELADO";

export interface ParcelaFechamentoProcedimento {
  id: string;
  numero: number;
  vencimento: string;
  valor: number | string;
  valorPago: number | string;
  status: string;
}

export interface ContaFechamentoProcedimento {
  id: string;
  valorTotal: number | string;
  numeroParcelas: number;
  status: string;
  parcelas: ParcelaFechamentoProcedimento[];
}

export interface CustoProfissionalProcedimento {
  id: string;
  tipo: TipoCustoProfissional;
  descricao: string;
  fornecedorNome?: string | null;
  valor: number | string;
  status: StatusCustoProfissional;
  vencimento?: string | null;
  pagoEm?: string | null;
}

export interface ProducaoFechamentoProcedimento {
  id: string;
  profissionalId: string;
  profissionalNome: string;
  valorTabela: number | string;
  valorCobrado: number | string;
  valorRepasse: number | string;
  valorCustosProfissionais: number | string;
  valorRepasseLiquido: number | string;
  statusRepasse: string;
}

export interface ItemFechamentoFinanceiroProcedimento {
  id: string;
  planoId: string;

  procedimentoId?: string | null;
  procedimentoNome: string;

  profissionalResponsavelId?: string | null;
  profissionalResponsavelNome?: string | null;
  profissionalEfetivoId?: string | null;

  denteNumero?: string | null;
  faceDentaria?: string | null;

  quantidade: number | string;
  valorUnitario: number | string;
  desconto: number | string;
  acrescimo: number | string;
  valorTotal: number | string;
  // Herança do desconto/acréscimo geral do plano (varredura 15).
  descontoGeralPlano?: number;
  acrescimoGeralPlano?: number;
  fatiaDescontoGeralPlano?: number;
  fatiaAcrescimoGeralPlano?: number;
  descontoHerdadoFechamento?: number;
  acrescimoHerdadoFechamento?: number;
  valorFinalHerdadoFechamento?: number;

  status: string;

  statusFechamentoFinanceiro:
    StatusFechamentoFinanceiroProcedimento;

  fechadoFinanceiroEm?: string | null;
  fechadoFinanceiroPorNome?: string | null;

  formaPagamentoFechamento?:
    FormaPagamentoFinanceiro | null;

  numeroParcelasFechamento?: number | null;
  primeiroVencimentoEm?: string | null;

  observacoesFechamentoFinanceiro?: string | null;

  contaReceber?: ContaFechamentoProcedimento | null;

  custosProfissionais:
    CustoProfissionalProcedimento[];

  producao?:
    ProducaoFechamentoProcedimento | null;

  plano: {
    id: string;
    titulo?: string | null;
    status: string;
    profissionalResponsavelId?: string | null;
  };
}

export interface ProfissionalAtivoFechamento {
  id: string;
  nome: string;
  profissao?: string | null;
}

export interface RespostaListaFechamentosProcedimentos {
  itens:
    ItemFechamentoFinanceiroProcedimento[];

  profissionaisAtivos?:
    ProfissionalAtivoFechamento[];
}

export interface CustoFechamentoPayload {
  tipo: TipoCustoProfissional;
  descricao?: string;
  fornecedorNome?: string;
  valor: number;
  observacoes?: string;
}

export interface FecharProcedimentoPayload {
  profissionalId?: string | null;

  desconto: number;
  acrescimo: number;

  justificativaDesconto?: string | null;
  justificativaAcrescimo?: string | null;

  formaPagamento?: string | null;

  confirmarCobrancaDistinta?: boolean;

  /* RECEBIDO_AGORA_NO_FECHAMENTO */
  recebidoAgora?: boolean;

  numeroParcelas?: number;

  primeiroVencimento?: string | null;

  observacoes?: string | null;

  custosProfissionais:
    CustoFechamentoPayload[];
}

export interface RespostaFechamentoProcedimento {
  contaReutilizada?: boolean;
  origemContaReutilizada?: string | null;
  avisoCobrancaUnica?: string | null;
  item:
    ItemFechamentoFinanceiroProcedimento;

  resumo: {
    subtotal: number;
    desconto: number;
    acrescimo: number;
    valorFinal: number;
    recebidoAgora?: boolean;
    valorRecebido?: number;
    totalCustosProfissionais: number;
    repasseBruto?: number | null;
    repasseLiquido?: number | null;
  };
}
