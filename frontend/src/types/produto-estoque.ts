export interface ProdutoEstoque {
  id: string;
  produtoId: string;
  saldoAtual: number;
  estoqueMinimo: number;
  custoMedio: number;
  ultimaMovimentacaoEm: string | null;
  areaSistema?: string;
  status?: "EM_ESTOQUE" | "ESTOQUE_BAIXO" | "SEM_ESTOQUE";
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface RespostaListaProdutoEstoque {
  itens: ProdutoEstoque[];

  paginacao: {
    pagina: number;
    limite: number;
    total: number;
    totalPaginas: number;
  };
}
