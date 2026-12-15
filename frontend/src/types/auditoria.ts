export type ValorJson =
  | string
  | number
  | boolean
  | null
  | ValorJson[]
  | {
      [chave: string]: ValorJson;
    };

export interface AuditoriaRegistro {
  id: string;

  usuarioId: string | null;
  usuarioNome: string | null;
  usuarioEmail: string | null;
  usuarioPerfil: string | null;

  acao: string;
  modulo: string;

  entidade: string | null;
  entidadeId: string | null;
  nomeRegistro?: string | null;

  descricao: string;

  dadosAnteriores:
    ValorJson | null;

  dadosNovos:
    ValorJson | null;

  metodoHttp: string | null;
  rota: string | null;
  ip: string | null;
  userAgent: string | null;

  createdAt: string;
  areaSistema?: string | null;
}

export interface PaginacaoAuditoria {
  pagina: number;
  limite: number;
  total: number;
  totalPaginas: number;
}

export interface RespostaListaAuditorias {
  auditorias:
    AuditoriaRegistro[];

  paginacao:
    PaginacaoAuditoria;

  modulosDisponiveis?: string[];
  areaSistema?: string | null;
}