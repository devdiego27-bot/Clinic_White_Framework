export type TipoCategoriaFinanceira =
  | "RECEITA"
  | "DESPESA";

export type NaturezaCategoriaFinanceira =
  | "FIXA"
  | "VARIAVEL"
  | "ESTOQUE"
  | "IMPOSTO"
  | "FOLHA"
  | "INVESTIMENTO"
  | "OUTRA";

export type StatusContaPagar =
  | "PENDENTE"
  | "PARCIAL"
  | "PAGA"
  | "ATRASADA"
  | "CANCELADA";

export type StatusParcelaPagar =
  | "PENDENTE"
  | "PARCIAL"
  | "PAGA"
  | "ATRASADA"
  | "CANCELADA";

/*
 * CONTRATO_CONTA_REPASSE_PROFISSIONAL_4K_B
 *
 * REPASSE_PROFISSIONAL e uma origem gerada pelo sistema
 * durante o fechamento de repasses.
 */
export type OrigemContaPagar =
  | "COMPRA"
  | "MANUAL"
  | "RECORRENTE"
  | "ESTOQUE"
  | "MANUTENCAO"
  | "IMPOSTO"
  | "FOLHA"
  | "OUTRA"
  | "REPASSE_PROFISSIONAL";

export type PeriodicidadeFinanceira =
  | "NAO_RECORRENTE"
  | "SEMANAL"
  | "QUINZENAL"
  | "MENSAL"
  | "BIMESTRAL"
  | "TRIMESTRAL"
  | "SEMESTRAL"
  | "ANUAL";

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

export interface CategoriaFinanceiraResumo {
  id: string;
  nome: string;
  tipo: TipoCategoriaFinanceira;
  natureza: NaturezaCategoriaFinanceira;
  categoriaPaiId: string | null;
  ativa: boolean;
}

export interface CategoriaFinanceira {
  id: string;
  nome: string;
  descricao: string | null;
  tipo: TipoCategoriaFinanceira;
  natureza: NaturezaCategoriaFinanceira;
  categoriaPaiId: string | null;
  ativa: boolean;
  createdAt: string;
  updatedAt: string;

  categoriaPai?: CategoriaFinanceiraResumo | null;
  subcategorias?: CategoriaFinanceiraResumo[];

  _count?: {
    subcategorias?: number;
    contasPagar?: number;
  };

  quantidadeSubcategorias?: number;
  quantidadeContasPagar?: number;
  totalSubcategorias?: number;
  totalContasPagar?: number;
}

export interface FornecedorFinanceiro {
  id: string;
  nomeFantasia: string;
  razaoSocial: string | null;
  cpfCnpj: string | null;
  telefone: string | null;
  whatsapp: string | null;
  email: string | null;
  cidade?: string | null;
  estado?: string | null;
  ativo: boolean;
}

export interface PagamentoPagar {
  id: string;
  contaPagarId: string;
  parcelaId: string | null;
  dataPagamento: string;
  valor: number;
  desconto: number;
  juros: number;
  multa: number;
  formaPagamento: FormaPagamentoFinanceiro;
  numeroDocumento: string | null;
  comprovanteUrl: string | null;
  observacoes: string | null;
  estornado: boolean;
  dataEstorno: string | null;
  motivoEstorno: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ParcelaPagar {
  id: string;
  contaPagarId: string;
  numero: number;
  vencimento: string;
  valor: number;
  valorPago: number;
  status: StatusParcelaPagar;
  dataQuitacao: string | null;
  observacoes: string | null;
  pagamentos: PagamentoPagar[];
  createdAt: string;
  updatedAt: string;
}

export interface ContaPagar {
  id: string;
  areaSistema: "ODONTOLOGIA" | "HARMONIZACAO";
  pedidoCompra?: { id: string; numero: string; status: string } | null;
  recebimentoCompra?: { id: string; recebidoEm: string; estornadoEm: string | null } | null;
  categoriaId: string | null;
  fornecedorId: string | null;
  descricao: string;
  dataCompetencia: string;
  dataEmissao: string | null;
  valorTotal: number;
  numeroParcelas: number;
  status: StatusContaPagar;
  origem: OrigemContaPagar;
  periodicidade: PeriodicidadeFinanceira;
  grupoRecorrenciaId: string | null;
  numeroDocumento: string | null;
  observacoes: string | null;
  categoria: CategoriaFinanceira | null;
  fornecedor: FornecedorFinanceiro | null;
  parcelas: ParcelaPagar[];
  pagamentos: PagamentoPagar[];
  createdAt: string;
  updatedAt: string;
}

export interface ResumoContasPagar {
  quantidade: number;
  valorTotal: number;
  valorPago: number;
  saldoAberto: number;
  valorAtrasado: number;

  porStatus: {
    pendentes: number;
    parciais: number;
    pagas: number;
    atrasadas: number;
    canceladas: number;
  };
}

export interface PaginacaoContasPagar {
  pagina: number;
  limite: number;
  total: number;
  totalPaginas: number;
}

export interface RespostaContasPagar {
  contas: ContaPagar[];
  resumo: ResumoContasPagar;
  paginacao: PaginacaoContasPagar;
}

export interface ResumoCategoriasFinanceiras {
  total: number;
  ativas: number;
  inativas: number;
  despesas: number;
  receitas: number;
  principais?: number;
  subcategorias?: number;
}

export interface RespostaCategoriasFinanceiras {
  categorias: CategoriaFinanceira[];
  resumo: ResumoCategoriasFinanceiras;
}

export interface RespostaCategoriaFinanceira {
  mensagem: string;
  categoria: CategoriaFinanceira;
}

export interface DadosCategoriaFinanceira {
  nome: string;
  descricao?: string | null;
  tipo: TipoCategoriaFinanceira;
  natureza: NaturezaCategoriaFinanceira;
  categoriaPaiId?: string | null;
  ativa?: boolean;
}

export interface FiltrosCategoriasFinanceiras {
  busca?: string;
  tipo?: TipoCategoriaFinanceira;
  natureza?: NaturezaCategoriaFinanceira;
  ativa?: boolean;
  categoriaPaiId?: string;
}

export interface RespostaFornecedores {
  fornecedores: FornecedorFinanceiro[];

  resumo: {
    total: number;
    ativos: number;
    inativos: number;
    vinculadosContasPagar: number;
  };
}

export interface FiltrosContasPagar {
  pagina?: number;
  limite?: number;
  busca?: string;
  status?: StatusContaPagar;
  categoriaId?: string;
  fornecedorId?: string;
  competenciaInicio?: string;
  competenciaFim?: string;
  vencimentoInicio?: string;
  vencimentoFim?: string;
  origem?: OrigemContaPagar;
  periodicidade?: PeriodicidadeFinanceira;
}

export interface DadosCriacaoContaPagar {
  descricao: string;
  categoriaId: string;
  fornecedorId?: string;
  dataCompetencia: string;
  dataEmissao?: string;
  valorTotal: number;
  numeroParcelas: number;
  primeiroVencimento: string;
  origem: OrigemContaPagar;
  periodicidade: PeriodicidadeFinanceira;
  quantidadeRecorrencias?: number;
  numeroDocumento?: string;
  observacoes?: string;
}

export interface RespostaCriacaoContaPagar {
  mensagem: string;
  contas: ContaPagar[];

  resumoCriacao: {
    quantidade: number;
    valorPorConta: number;
    valorTotalGerado: number;
    numeroParcelas: number;
    periodicidade: PeriodicidadeFinanceira;
    grupoRecorrenciaId: string | null;
  };
}

export interface DadosRegistroPagamentoPagar {
  valor: number;
  formaPagamento: FormaPagamentoFinanceiro;
  dataPagamento: string;
  numeroDocumento?: string;
  comprovanteUrl?: string;
  observacoes?: string;
}

export interface RespostaRegistroPagamentoPagar {
  mensagem: string;
  pagamento: PagamentoPagar;
  conta: ContaPagar;
}

export interface DadosEstornoPagamentoPagar {
  motivoEstorno: string;
}

export interface RespostaEstornoPagamentoPagar {
  mensagem: string;
  pagamento: PagamentoPagar;
  conta: ContaPagar;
}
export interface FluxoCaixaResumo {
  entradas: number;
  saidas: number;
  saldo: number;
}

export interface FluxoCaixaMes {
  mes: string;
  entradas: number;
  saidas: number;
  saldo: number;
}

export interface FluxoCaixaPorFormaPagamento {
  formaPagamento: FormaPagamentoFinanceiro;
  total: number;
}

export interface FluxoCaixa {
  periodo: {
    dataInicio: string;
    dataFim: string;
  };
  realizado: FluxoCaixaResumo;
  previsto: FluxoCaixaResumo;
  porMes: FluxoCaixaMes[];
  entradasPorFormaPagamento: FluxoCaixaPorFormaPagamento[];
  saidasPorFormaPagamento: FluxoCaixaPorFormaPagamento[];
}

export interface DreDespesaPorCategoria {
  categoriaId: string | null;
  categoria: string;
  tipo: TipoCategoriaFinanceira | null;
  natureza: NaturezaCategoriaFinanceira | null;
  total: number;
}

export interface DreGerencial {
  periodo: {
    dataInicio: string;
    dataFim: string;
  };
  regime: string;
  receitas: {
    total: number;
  };
  despesas: {
    total: number;
    porCategoria: DreDespesaPorCategoria[];
  };
  resultado: number;
  previsto: {
    receitas: number;
    despesas: number;
    resultado: number;
  };
}

export interface PeriodoFinanceiroParametros {
  dataInicio?: string;
  dataFim?: string;
}
