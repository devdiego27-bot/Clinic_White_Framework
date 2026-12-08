export interface Convenio {
  id: string;
  nome: string;

  cnpj:
    | string
    | null;

  telefone:
    | string
    | null;

  email:
    | string
    | null;

  percentualRepasse:
    | number
    | string
    | null;

  ativo: boolean;

  deletedAt:
    | string
    | null;

  createdAt: string;
  updatedAt: string;
}

export interface ConvenioFormData {
  nome: string;
  cnpj: string;
  telefone: string;
  email: string;
  percentualRepasse: string;
  ativo: boolean;
}

export interface ListarConveniosParametros {
  pagina?: number;
  limite?: number;
  busca?: string;
}

export interface PaginacaoConvenios {
  pagina: number;
  limite: number;
  total: number;
  totalPaginas: number;
}

export interface RespostaListaConvenios {
  itens: Convenio[];
  paginacao: PaginacaoConvenios;
}

export interface RespostaConvenio {
  mensagem?: string;
  item: Convenio;
}

export interface RespostaExclusaoConvenio {
  mensagem: string;
}