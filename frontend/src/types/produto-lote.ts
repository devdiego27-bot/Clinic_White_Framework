export interface ProdutoLote {
  id: string;
  produtoId: string;
  numeroLote: string;
  dataValidade: string | null;
  saldoAtual: number;
  custoUnitario: number;
  recebidoEm: string;
  ultimaMovimentacaoEm: string | null;
  ativo: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface RespostaListaProdutoLote {
  itens: ProdutoLote[];

  paginacao: {
    pagina: number;
    limite: number;
    total: number;
    totalPaginas: number;
  };
}
