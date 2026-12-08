export type TipoRepasseProfissional =
  | "NENHUM"
  | "PERCENTUAL"
  | "VALOR_FIXO";

export type BaseCalculoRepasseProfissional =
  | "VALOR_COBRADO"
  | "VALOR_TABELA";

export interface Procedimento {
  id: string;
  nome: string;
  categoria: string;
  descricao: string | null;
  valorPadrao: number;
  custoEstimado: number | null;

  tipoRepasseProfissional:
    TipoRepasseProfissional;

  percentualRepasseProfissional:
    number | null;

  valorFixoRepasseProfissional:
    number | null;

  baseCalculoRepasseProfissional:
    BaseCalculoRepasseProfissional;
  duracaoMinutos: number;
  prazoRetornoDias: number | null;
  controlaEstoque: boolean;
  ativo: boolean;
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface RespostaListaProcedimentos {
  itens: Procedimento[];

  paginacao: {
    pagina: number;
    limite: number;
    total: number;
    totalPaginas: number;
  };
}
