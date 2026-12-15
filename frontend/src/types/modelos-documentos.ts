export interface TipoDocumentoModelo {
  id: string;
  nome: string;
  codigo?: string | null;
  categoriaDocumento: string;
  aplicacao: string;
  exigeAssinatura: boolean;
  assinaturaPaciente: boolean;
  assinaturaProfissional: boolean;
  ativo: boolean;
  areaSistema?: string | null;
}

export interface UsuarioResumoModelo {
  id: string;
  nome: string;
  email?: string;
}

export interface MargensDocumento {
  superior: number;
  direita: number;
  inferior: number;
  esquerda: number;
}

export interface ModeloDocumento {
  id: string;
  nome: string;
  descricao: string | null;

  tipoDocumentoId: string;
  tipoDocumento: TipoDocumentoModelo;

  conteudoHtml: string;
  parametros: string[];

  cabecalhoHtml: string | null;
  rodapeHtml: string | null;

  orientacao: string;
  tamanhoPapel: string;
  margens: MargensDocumento | null;

  exigeAssinaturaPaciente: boolean;
  exigeAssinaturaProfissional: boolean;

  ativo: boolean;
  areaSistema?: string | null;
  versaoAtual: number;

  criadoPorId: string | null;
  criadoPor: UsuarioResumoModelo | null;

  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;

  _count?: {
    versoes: number;
    documentos: number;
  };
}

export interface ModeloDocumentoVersao {
  id: string;
  modeloId: string;
  numero: number;
  conteudoHtml: string;
  parametros: string[];
  cabecalhoHtml: string | null;
  rodapeHtml: string | null;
  criadoPorId: string | null;
  criadoPor: UsuarioResumoModelo | null;
  createdAt: string;
}

export interface DadosModeloDocumento {
  nome: string;
  descricao?: string | null;
  tipoDocumentoId: string;
  conteudoHtml: string;
  cabecalhoHtml?: string | null;
  rodapeHtml?: string | null;
  orientacao: string;
  tamanhoPapel: string;
  margens: MargensDocumento;
  exigeAssinaturaPaciente: boolean;
  exigeAssinaturaProfissional: boolean;
  ativo: boolean;
  // null = Ambas as áreas; área explícita grava o escopo do modelo.
  areaSistema?: string | null;
}

export interface FiltrosModelosDocumentos {
  pagina?: number;
  limite?: number;
  busca?: string;
  tipoDocumentoId?: string;
  ativo?: "" | "true" | "false";
}

export interface RespostaModelosDocumentos {
  itens: ModeloDocumento[];

  paginacao: {
    pagina: number;
    limite: number;
    total: number;
    totalPaginas: number;
  };
}