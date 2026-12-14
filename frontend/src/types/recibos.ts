import type {
  FormaPagamentoFinanceiro,
} from "./financeiro";

export type TipoReciboPagamento =
  | "PAGAMENTO"
  | "MANUAL";

export type StatusReciboPagamento =
  | "RASCUNHO"
  | "EMITIDO"
  | "ASSINADO"
  | "CANCELADO";

export type AreaSistemaRecibo =
  | "HARMONIZACAO"
  | "ODONTOLOGIA";

export interface PacienteReciboResumo {
  id: string;
  nome: string | null;
  cpf: string | null;
  telefone: string | null;
  whatsapp: string | null;
  email: string | null;
}

export interface PagamentoReciboResumo {
  id: string;
  contaReceberId: string;
  parcelaId: string | null;

  dataPagamento: string;
  valor: number;

  formaPagamento:
    FormaPagamentoFinanceiro;

  numeroDocumento: string | null;
  observacoes: string | null;

  estornado: boolean;
  dataEstorno: string | null;
}

export interface DocumentoReciboResumo {
  id: string;
  titulo: string;
  status: string;

  pdfUrl: string | null;
  nomeArquivo: string | null;
  hashDocumento: string | null;

  assinadoProfissionalEm:
    string | null;

  emitidoEm:
    string | null;
}

export interface UsuarioReciboResumo {
  id: string;
  nome: string | null;
  email: string | null;
}

export interface ReciboPagamento {
  jaExistia?: boolean;
  id: string;

  areaSistema:
    AreaSistemaRecibo;

  numero: string | null;
  ano: number | null;
  sequencial: number | null;

  tipo:
    TipoReciboPagamento;

  status:
    StatusReciboPagamento;

  pacienteId: string;

  pagamentoReceberId:
    string | null;

  documentoEmitidoId:
    string | null;

  valor: number;
  dataPagamento: string;

  formaPagamento:
    FormaPagamentoFinanceiro;

  referenteA: string;
  observacoes: string | null;

  dadosSnapshot:
    unknown | null;

  criadoPorId: string;

  emitidoEm:
    string | null;

  assinadoEm:
    string | null;

  canceladoEm:
    string | null;

  canceladoPorId:
    string | null;

  motivoCancelamento:
    string | null;

  createdAt: string;
  updatedAt: string;

  paciente:
    PacienteReciboResumo;

  pagamentoReceber:
    PagamentoReciboResumo | null;

  documentoEmitido:
    DocumentoReciboResumo | null;

  criadoPor:
    UsuarioReciboResumo;

  canceladoPor:
    UsuarioReciboResumo | null;
}

export interface RespostaRecibosPaciente {
  paciente: {
    id: string;
    nome: string | null;
  };

  recibos:
    ReciboPagamento[];
}

export interface NovoReciboManual {
  pacienteId: string;
  // Vínculo opcional com a parcela/pagamento (defensivo: se o
  // backend ainda não aceitar, ele precisa passar a aceitar e
  // gravar — ver necessidades backend no relatório).
  parcelaId?: string | null;
  contaReceberId?: string | null;
  pagamentoReceberId?: string | null;

  valor: string;

  dataPagamento: string;

  formaPagamento: string;

  referenteA: string;

  observacoes?: string;
}
