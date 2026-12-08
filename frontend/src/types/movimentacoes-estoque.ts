export interface MovimentacaoEstoque {
  id: string;
  produtoId: string;
  tipoMovimentacao: string;
  quantidade: number;
  saldoAnterior: number;
  saldoPosterior: number;
  custoUnitario: number | null;
  custoTotal: number | null;
  numeroLote: string | null;
  dataValidade: string | null;
  origem: string;
  responsavel: string;
  observacao: string | null;
  movimentacaoOrigemId: string | null;
  estornadaEm: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface RespostaListaMovimentacaoEstoque {
  itens: MovimentacaoEstoque[];

  paginacao: {
    pagina: number;
    limite: number;
    total: number;
    totalPaginas: number;
  };
}
