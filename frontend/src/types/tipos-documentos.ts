export interface TipoDocumento {
  id: string;
  nome: string;
  codigo: string | null;
  categoriaDocumento: string;
  aplicacao: string;
  exigeAssinatura: boolean;
  assinaturaPaciente: boolean;
  assinaturaProfissional: boolean;
  obrigatorioNoProntuario: boolean;
  permiteMultiplosArquivos: boolean;
  possuiValidade: boolean;
  validadePadraoDias: number | null;
  formatosPermitidos: string | null;
  descricao: string | null;
  ativo: boolean;
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface RespostaListaTiposDocumentos {
  itens: TipoDocumento[];

  paginacao: {
    pagina: number;
    limite: number;
    total: number;
    totalPaginas: number;
  };
}
