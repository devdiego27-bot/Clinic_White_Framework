export interface Equipamento {
  id: string;
  nome: string;
  codigoPatrimonio: string | null;
  tipo: string;
  marca: string | null;
  modeloEquipamento: string | null;
  numeroSerie: string | null;
  salaAtual: string | null;
  dataAquisicao: string | null;
  valorAquisicao: number | null;
  garantiaAte: string | null;
  ultimaManutencao: string | null;
  proximaManutencao: string | null;
  periodicidadeManutencaoDias: number | null;
  exigeManutencao: boolean;
  statusEquipamento: string;
  observacoes: string | null;
  ativo: boolean;
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface RespostaListaEquipamentos {
  itens: Equipamento[];

  paginacao: {
    pagina: number;
    limite: number;
    total: number;
    totalPaginas: number;
  };
}
