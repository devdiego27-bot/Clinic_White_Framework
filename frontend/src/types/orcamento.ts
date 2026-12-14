export type StatusOrcamento =
  | "RASCUNHO"
  | "ENVIADO"
  | "APROVADO"
  | "RECUSADO"
  | "CANCELADO"
  | "CONCLUIDO";

export type VistaMapaAplicacao =
  | "FRONTAL"
  | "PERFIL_ESQUERDO"
  | "PERFIL_DIREITO";

export interface OrcamentoItem {
  id: string;
  orcamentoId: string;

  ordem: number;

  procedimento: string;
  procedimentoId?: string | null;
  duracaoMinutos?: number | null;
  descricao: string | null;

  quantidade: number;
  valorUnitario: number;

  createdAt: string;
  updatedAt: string;
}

export interface OrcamentoPontoAplicacao {
  id: string;
  orcamentoId: string;

  numero: number;
  vista: VistaMapaAplicacao;

  posicaoX: number;
  posicaoY: number;

  regiao: string | null;

  produto: string;
  marca: string | null;

  quantidade: number;
  unidade: string;

  lote: string | null;
  observacao: string | null;

  cor: string;

  createdAt: string;
  updatedAt: string;
}

export interface OrcamentoPacienteResumo {
  id: string;
  nome: string | null;
  cpf: string | null;
  rg: string | null;
  telefone: string | null;
  whatsapp: string | null;
  email: string | null;
  dataNascimento: string | null;
}

export interface Orcamento {
  id: string;
  pacienteId: string;

  paciente?: OrcamentoPacienteResumo;

  titulo: string | null;

  data: string;
  validade: string | null;

  status: StatusOrcamento;

  desconto: number;
  acrescimo: number;

  formaPagamento: string | null;

  formaPagamentoNome?: string | null;
  parcelas: number;

  observacoes: string | null;

  subtotal: number;
  total: number;
  valorParcela: number;

  origem?: string;
  areaSistema?: string;
  tipoDocumento?: string;
  profissionalId?: string | null;
  profissionalNome?: string | null;
  aprovadoEm?: string | null;
  primeiroVencimento?: string | null;
  contaReceber?: {
    id: string;
    descricao: string;
    valorTotal: number;
    numeroParcelas: number;
    status: string;
    formaPagamento: string | null;
    formaPagamentoNome?: string | null;
  } | null;

  itens: OrcamentoItem[];
  pontosAplicacao: OrcamentoPontoAplicacao[];

  createdAt: string;
  updatedAt: string;
}

export interface OrcamentoItemFormData {
  localId: string;

  ordem: number;

  procedimento: string;
  procedimentoId?: string;
  duracaoMinutos?: number | null;
  descricao: string;

  quantidade: string;
  valorUnitario: string;
}

export interface OrcamentoPontoFormData {
  localId: string;

  numero: number;
  vista: VistaMapaAplicacao;

  posicaoX: number;
  posicaoY: number;

  regiao: string;

  produto: string;
  marca: string;

  quantidade: string;
  unidade: string;

  lote: string;
  observacao: string;

  cor: string;
}

export interface OrcamentoFormData {
  titulo: string;

  data: string;
  validade: string;

  status: StatusOrcamento;

  desconto: string;
  acrescimo: string;

  formaPagamento: string;

  formaPagamentoNome?: string | null;
  parcelas: string;
  primeiroVencimento?: string;
  profissionalId?: string;

  observacoes: string;

  itens: OrcamentoItemFormData[];
  pontosAplicacao: OrcamentoPontoFormData[];
}
export interface ListarOrcamentosGeralParametros {
  status?: StatusOrcamento | "";
  busca?: string;
  pagina?: number;
  limite?: number;
}

export interface PaginacaoOrcamentosGeral {
  pagina: number;
  limite: number;
  total: number;
  totalPaginas: number;
}

export interface RespostaListaOrcamentosGeral {
  itens: Orcamento[];
  paginacao: PaginacaoOrcamentosGeral;
}
