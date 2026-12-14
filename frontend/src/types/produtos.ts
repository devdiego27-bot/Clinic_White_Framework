export interface CategoriaProdutoRelacionada {
  id: string;
  nome: string;
  codigo: string | null;
  grupo: string;
  controlaLote: boolean;
  controlaValidade: boolean;
  permiteEstoqueNegativo: boolean;
  ativo: boolean;
  areaSistema?: string | null;
}

export interface MarcaProdutoRelacionada {
  id: string;
  nome: string;
  fabricante: string | null;
  ativo: boolean;
  areaSistema?: string | null;
}

export interface FornecedorProdutoRelacionado {
  id: string;
  nomeFantasia: string;
  razaoSocial: string | null;
  ativo: boolean;
  areaSistema?: string | null;
}

export interface UnidadeProdutoRelacionada {
  id: string;
  nome: string;
  sigla: string;
  tipo: string;
  permiteFracionamento: boolean;
  casasDecimais: number;
  ativo: boolean;
  areaSistema?: string | null;
}

export interface Produto {
  id: string;

  nome: string;
  codigoInterno: string | null;

  categoriaId: string | null;
  categoria: string;
  categoriaCadastro: CategoriaProdutoRelacionada | null;

  marcaId: string | null;
  fabricante: string | null;
  marcaCadastro: MarcaProdutoRelacionada | null;

  fornecedorId: string | null;
  fornecedor: string | null;
  fornecedorCadastro: FornecedorProdutoRelacionado | null;

  unidadeMedidaId: string | null;
  unidadeMedida: string;
  unidadeCadastro: UnidadeProdutoRelacionada | null;

  lote: string | null;
  dataValidade: string | null;

  custoUnitario: number;
  estoqueAtual: number;
  estoqueMinimo: number;

  localizacao: string | null;
  controlaValidade: boolean;
  ativo: boolean;
  // Status explícito e saldo só da área ativa (backend).
  status?: "ATIVO" | "INATIVO";
  temMovimentacaoEstoque?: boolean;
  areaSistema?: string | null;
  saldoAreaAtiva?: number | null;
  saldosPorArea?: Array<{ areaSistema: string; saldoAtual: number }>;
  observacoes: string | null;

  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DadosProduto {
  nome: string;
  codigoInterno?: string | null;

  categoriaId: string;
  marcaId?: string | null;
  fornecedorId?: string | null;
  unidadeMedidaId: string;

  lote?: string | null;
  dataValidade?: string | null;

  custoUnitario: number;
  estoqueAtual: number;
  estoqueMinimo: number;

  localizacao?: string | null;
  controlaValidade: boolean;
  ativo: boolean;
  observacoes?: string | null;
  areaSistema?: string | null;
}

export interface FiltrosProdutos {
  pagina?: number;
  limite?: number;
  busca?: string;

  categoriaId?: string;
  marcaId?: string;
  fornecedorId?: string;
  unidadeMedidaId?: string;

  controlaValidade?: "" | "true" | "false";
  ativo?: "" | "true" | "false";
}

export interface RespostaListaProdutos {
  itens: Produto[];

  paginacao: {
    pagina: number;
    limite: number;
    total: number;
    totalPaginas: number;
  };
}