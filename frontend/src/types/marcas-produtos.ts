export interface MarcaProduto {
  id: string;
  nome: string;
  codigo: string | null;
  fabricante: string | null;
  paisOrigem: string | null;
  telefone: string | null;
  email: string | null;
  site: string | null;
  descricao: string | null;
  areaSistema?: string | null;
  ativo: boolean;
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface RespostaListaMarcasProdutos {
  itens: MarcaProduto[];

  paginacao: {
    pagina: number;
    limite: number;
    total: number;
    totalPaginas: number;
  };
}
