export interface OrigemPaciente {
  id: string;
  nome: string;
  codigo: string | null;
  grupo: string;
  canal: string | null;
  permiteIdentificarIndicador: boolean;
  permiteCampanha: boolean;
  custoEstimadoAquisicao: number | null;
  descricao: string | null;
  ativo: boolean;
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface RespostaListaOrigensPacientes {
  itens: OrigemPaciente[];

  paginacao: {
    pagina: number;
    limite: number;
    total: number;
    totalPaginas: number;
  };
}
