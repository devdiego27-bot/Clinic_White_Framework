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

export interface PontoAplicacaoEvolucao {
  id?: string;
  numero: number;
  regiao: string | null;
  produtoId: string | null;
  produtoNome: string;
  quantidade: number;
  unidade: string;
  vista: "FRONTAL" | "PERFIL_ESQUERDO" | "PERFIL_DIREITO";
  posicaoX: number;
  posicaoY: number;
  marca: string | null;
  lote: string | null;
  observacao: string | null;
  cor: string;
}

export interface PontoAplicacaoFormData {
  localId: string;
  numero: number;
  regiao: string;
  produtoId: string;
  produtoNome: string;
  quantidade: string;
  unidade: string;
  vista: "FRONTAL" | "PERFIL_ESQUERDO" | "PERFIL_DIREITO";
  posicaoX: number;
  posicaoY: number;
  marca: string;
  lote: string;
  observacao: string;
  cor: string;
}

export interface BaixaEstoqueEvolucao {
  movimentacoes: number;
  transferencias: Array<{
    produtoId: string;
    produtoNome: string;
    quantidade: string;
    areaOrigem: string;
    areaDestino: string;
  }>;
  pendencias: Array<{
    produtoId: string | null;
    produtoNome: string;
    quantidadeNecessaria: string;
    quantidadeBaixada: string;
    quantidadeFaltante: string;
    motivo: string;
  }>;
  idempotente: boolean;
}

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

  procedimento?: {
    id: string;
    nome: string;
    valorPadrao: number;
    duracaoMinutos: number;
    areaSistema: string;
  } | null;
  pontosAplicacao?: PontoAplicacaoEvolucao[];
  totalPontosPorProduto?: Array<{
    produtoId: string | null;
    produtoNome: string;
    unidade: string;
    quantidadeTotal: number;
  }>;
  baixaEstoque?: BaixaEstoqueEvolucao;
  // Varredura 11 (contrato defensivo com a frente A): prévia de
  // cancelamento e vínculo, quando o backend expuser.
  previaCancelamento?: Record<string, unknown> | null;
  contaReceber?: Record<string, unknown> | null;
  planoTratamentoItemId?: string | null;
  orcamentoItemId?: string | null;
  financeiro?: {
    contaReceberId: string | null;
    orcamentoId: string | null;
    contaReutilizada: boolean;
    mensagem: string;
  } | null;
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

  // Profissional que realizou (escolha na evolução de harmonização).
  profissionalId?: string;

  pontosAplicacao?: PontoAplicacaoFormData[];

  // Vínculo explícito a item aberto (varredura 11): chave do
  // seletor "plano:<id>"/"orcamento:<id>", "" = avulso.
  vinculoItemChave?: string;
  confirmarEvolucaoAvulsa?: boolean;
}
