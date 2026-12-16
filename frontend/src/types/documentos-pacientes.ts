export interface DocumentoModeloResumo {
  id: string;
  nome: string;
  versaoAtual: number;
}

export interface DocumentoTipoResumo {
  id: string;
  nome: string;
  categoriaDocumento: string;
}

export interface DocumentoProfissionalResumo {
  id: string;
  nome: string;
  email: string;
}

export interface DocumentoEmitidoPaciente {
  id: string;

  modeloId: string | null;
  modeloVersao: number | null;

  tipoDocumentoId: string;
  pacienteId: string;
  profissionalId: string | null;

  titulo: string;
  conteudoHtml: string;

  dadosSnapshot:
    Record<string, unknown> |
    null;

  parametros:
    string[] |
    null;

  status: string;

  pdfUrl: string | null;
  nomeArquivo: string | null;
  hashDocumento: string | null;

  exigeAssinaturaPaciente: boolean;
  exigeAssinaturaProfissional: boolean;

  assinadoPacienteEm: string | null;
  assinadoProfissionalEm: string | null;
  emitidoEm: string | null;

  createdAt: string;
  updatedAt: string;

  modelo:
    DocumentoModeloResumo |
    null;

  tipoDocumento:
    DocumentoTipoResumo;

  profissional:
    DocumentoProfissionalResumo |
    null;
}

export interface DadosEmissaoDocumento {
  modeloId: string;
  titulo: string;
  // Profissional escolhido na tela (nunca presumido demo/Outro/logado).
  profissionalId?: string | null;

  camposAdicionais:
    Record<string, string>;
  // Idempotência do retry (varredura 14): mesma chave + mesmo
  // paciente = backend devolve o documento já emitido.
  chaveEmissao?: string;
}