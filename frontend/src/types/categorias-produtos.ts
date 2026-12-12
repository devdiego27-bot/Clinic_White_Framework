export interface CategoriaProduto {
  id: string;
  nome: string;
  codigo: string | null;
  grupo: string;
  controlaLote: boolean;
  controlaValidade: boolean;
  permiteEstoqueNegativo: boolean;
  areaSistema?: string | null;
  descricao: string | null;
  ativo: boolean;
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface RespostaListaCategoriasProdutos {
  itens: CategoriaProduto[];

  paginacao: {
    pagina: number;
    limite: number;
    total: number;
    totalPaginas: number;
  };
}
