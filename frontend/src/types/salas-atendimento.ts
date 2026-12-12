export interface SalaAtendimento {
  id: string;
  nome: string;
  codigo: string | null;
  tipo: string;
  localizacao: string | null;
  capacidade: number;
  permiteAgendamento: boolean;
  usoExclusivo: boolean;
  corAgenda: string | null;
  observacoes: string | null;
  ativo: boolean;
  areaSistema?: string | null;
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface RespostaListaSalasAtendimento {
  itens: SalaAtendimento[];

  paginacao: {
    pagina: number;
    limite: number;
    total: number;
    totalPaginas: number;
  };
}
