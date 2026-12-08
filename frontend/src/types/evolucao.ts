export type TipoEvolucaoClinica =
  | "AVALIACAO"
  | "PROCEDIMENTO"
  | "RETORNO"
  | "INTERCORRENCIA"
  | "OBSERVACAO";

export type StatusEvolucaoClinica =
  | "RASCUNHO"
  | "FINALIZADA"
  | "ASSINADA"
  | "CANCELADA";

export interface EvolucaoClinica {
  id: string;
  pacienteId: string;

  data: string;
  tipo: TipoEvolucaoClinica;
  procedimentoId: string | null;
  quantidadeRealizada: string | null;

  titulo: string | null;
  descricao: string;

  produtosUtilizados: string | null;
  fotos: string | null;
  observacoes: string | null;

  proximoRetorno: string | null;

  status: StatusEvolucaoClinica;

  profissionalId: string | null;
  profissionalNome: string | null;

  finalizadaEm: string | null;
  canceladaEm: string | null;

  motivoCancelamento: string | null;

  dadosSnapshot:
    | Record<string, unknown>
    | null;

  hashDocumento: string | null;

  pdfUrl: string | null;
  nomeArquivo: string | null;

  assinadoProfissionalEm: string | null;

  certificadoTitular: string | null;
  certificadoEmissor: string | null;
  certificadoThumbprint: string | null;
  assinaturaPadrao: string | null;

  createdAt: string;
  updatedAt: string;
}

export interface EvolucaoFormData {
  data: string;
  tipo: TipoEvolucaoClinica;
  procedimentoId?: string;
  quantidadeRealizada?: string;

  titulo: string;
  descricao: string;

  produtosUtilizados: string;
  fotos: string;
  observacoes: string;

  proximoRetorno: string;
}
