export interface UnidadeMedida {
  id: string;
  nome: string;
  sigla: string;
  tipo: string;
  permiteFracionamento: boolean;
  casasDecimais: number;
  descricao: string | null;
  areaSistema?: string | null;
  ativo: boolean;
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface RespostaListaUnidadesMedida {
  itens: UnidadeMedida[];

  paginacao: {
    pagina: number;
    limite: number;
    total: number;
    totalPaginas: number;
  };
}
