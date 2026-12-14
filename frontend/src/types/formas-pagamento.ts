export type TipoFormaPagamento =
  | "DINHEIRO"
  | "PIX"
  | "CARTAO_CREDITO"
  | "CARTAO_DEBITO"
  | "BOLETO"
  | "TRANSFERENCIA"
  | "CHEQUE"
  | "MISTO"
  | "OUTRO";

export interface FormaPagamento {
  id: string;
  nome: string;
  tipo: TipoFormaPagamento;

  taxaPercentual:
    | number
    | string
    | null;

  prazoRecebimentoDias:
    | number
    | null;

  observacoes:
    | string
    | null;

  ativo: boolean;

  areaSistema: string | null;

  deletedAt:
    | string
    | null;

  createdAt: string;
  updatedAt: string;
}

export interface FormaPagamentoFormData {
  nome: string;
  // "" = ainda não escolhido (forma nova não nasce PIX).
  tipo: TipoFormaPagamento | "";
  taxaPercentual: string;
  prazoRecebimentoDias: string;
  observacoes: string;
  ativo: boolean;
  areaSistema: string;
}

export interface ListarFormasPagamentoParametros {
  pagina?: number;
  limite?: number;
  busca?: string;

  tipo?:
    | TipoFormaPagamento
    | "";

  ativo?: boolean;
  todasAreas?: boolean;
}

export interface PaginacaoFormasPagamento {
  pagina: number;
  limite: number;
  total: number;
  totalPaginas: number;
}

export interface RespostaListaFormasPagamento {
  itens: FormaPagamento[];
  paginacao: PaginacaoFormasPagamento;
}

export interface RespostaFormaPagamento {
  mensagem?: string;
  item: FormaPagamento;
}

export interface RespostaExclusaoFormaPagamento {
  mensagem: string;
}