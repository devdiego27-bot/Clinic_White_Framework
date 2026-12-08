import type {
  ArcadaOdontologica,
  FaceDentaria,
  LadoOdontologico,
  TipoDenticaoOdontograma,
} from "./odontologia";

export type ValorMonetario =
  | number
  | string;

export type StatusPlanoTratamentoOdontologico =
  | "RASCUNHO"
  | "EM_ANALISE"
  | "APROVADO"
  | "EM_EXECUCAO"
  | "CONCLUIDO"
  | "RECUSADO"
  | "CANCELADO";

export type StatusItemPlanoTratamentoOdontologico =
  | "PLANEJADO"
  | "AUTORIZADO"
  | "AGENDADO"
  | "EM_ANDAMENTO"
  | "CONCLUIDO"
  | "CANCELADO";

export type PrioridadePlanoTratamentoOdontologico =
  | "BAIXA"
  | "NORMAL"
  | "ALTA"
  | "URGENTE";

export type MetodoAceitePlanoTratamento =
  | "CONFIRMACAO_PRESENCIAL"
  | "ASSINATURA_MANUAL"
  | "ACEITE_DIGITAL";

export interface RegistrarAceitePlanoTratamentoDados {
  confirmado: true;

  nome?: string;
  documento?: string | null;

  metodo?: MetodoAceitePlanoTratamento;
  declaracao?: string;
}

export interface PacienteResumoPlanoTratamento {
  id: string;
  nome: string | null;
  cpf: string | null;
  telefone: string | null;
  whatsapp: string | null;
}

export interface UsuarioResumoPlanoTratamento {
  id: string;
  nome: string;
  email?: string | null;
  profissao?: string | null;
}

export interface ProcedimentoOpcaoPlanoTratamento {
  id: string;
  nome: string;
  categoria: string;
  descricao: string | null;
  valorPadrao: ValorMonetario;
  duracaoMinutos: number;
}

export interface FaceOpcaoPlanoTratamento {
  id: string;
  face: FaceDentaria;
  condicao: string;
}

export interface DenteOpcaoPlanoTratamento {
  id: string;
  numero: string;
  nome: string;
  arcada: ArcadaOdontologica;
  lado: LadoOdontologico;
  faces: FaceOpcaoPlanoTratamento[];
}

export interface OdontogramaOpcaoPlanoTratamento {
  id: string;
  titulo: string | null;
  versao: number;
  tipoDenticao: TipoDenticaoOdontograma;
  status: string;
  dataAvaliacao: string | null;
  dentes: DenteOpcaoPlanoTratamento[];
}

export interface PlanoTratamentoOpcoes {
  procedimentos: ProcedimentoOpcaoPlanoTratamento[];
  odontogramas: OdontogramaOpcaoPlanoTratamento[];
  profissionais: UsuarioResumoPlanoTratamento[];

  statusPlanos: StatusPlanoTratamentoOdontologico[];
  statusItens: StatusItemPlanoTratamentoOdontologico[];
  prioridades: PrioridadePlanoTratamentoOdontologico[];
  facesDentarias: FaceDentaria[];
}

export interface ProcedimentoVinculadoPlanoTratamento {
  id: string;
  nome: string;
  categoria: string;
  valorPadrao: ValorMonetario;
  duracaoMinutos: number;
  ativo: boolean;
}

export interface OdontogramaVinculadoPlanoTratamento {
  id: string;
  titulo: string | null;
  versao: number;
  tipoDenticao: TipoDenticaoOdontograma;
  status: string;
}

export interface DenteVinculadoPlanoTratamento {
  id: string;
  numero: string;
  nome: string;
  arcada: ArcadaOdontologica;
  lado: LadoOdontologico;
}

export interface FaceVinculadaPlanoTratamento {
  id: string;
  face: FaceDentaria;
  condicao: string;
}

export interface ItemPlanoTratamentoOdontologico {
  id: string;
  areaSistema: "ODONTOLOGIA";

  planoId: string;

  procedimentoId: string | null;
  odontogramaId: string | null;
  denteId: string | null;
  faceId: string | null;

  ordem: number;
  etapa: number;

  procedimentoNome: string;
  descricao: string | null;

  denteNumero: string | null;
  faceDentaria: FaceDentaria | null;

  quantidade: ValorMonetario;
  valorUnitario: ValorMonetario;
  desconto: ValorMonetario;
  acrescimo: ValorMonetario;
  valorTotal: ValorMonetario;

  prioridade: PrioridadePlanoTratamentoOdontologico;
  status: StatusItemPlanoTratamentoOdontologico;

  dataPrevista: string | null;
  iniciadoEm: string | null;
  concluidoEm: string | null;
  canceladoEm: string | null;

  observacoes: string | null;

  createdAt: string;
  updatedAt: string;

  procedimento:
    | ProcedimentoVinculadoPlanoTratamento
    | null;

  odontograma:
    | OdontogramaVinculadoPlanoTratamento
    | null;

  dente:
    | DenteVinculadoPlanoTratamento
    | null;

  face:
    | FaceVinculadaPlanoTratamento
    | null;
}

export interface ProntuarioResumoPlanoTratamento {
  id: string;
  pacienteId: string;
  status: string;
  paciente: PacienteResumoPlanoTratamento;
}

export interface PlanoTratamentoOdontologico {
  id: string;
  areaSistema: "ODONTOLOGIA";

  prontuarioId: string;
  profissionalResponsavelId: string | null;
  criadoPorId: string | null;

  status: StatusPlanoTratamentoOdontologico;

  titulo: string | null;
  descricao: string | null;
  objetivoClinico: string | null;

  dataPlano: string;
  validadeAte: string | null;

  aprovadoEm: string | null;
  iniciadoEm: string | null;
  concluidoEm: string | null;
  canceladoEm: string | null;

  desconto: ValorMonetario;
  acrescimo: ValorMonetario;
  valorTotal: ValorMonetario;

  observacoes: string | null;

  dadosSnapshot: Record<string, unknown> | null;
  hashDocumento: string | null;

  aceitePacienteEm: string | null;
  aceitePacienteNome: string | null;
  aceitePacienteDocumento: string | null;
  aceitePacienteMetodo: MetodoAceitePlanoTratamento | null;
  aceitePacienteDeclaracao: string | null;

  assinaturaPacienteUrl: string | null;
  assinaturaProfissionalUrl: string | null;

  pdfUrl: string | null;
  nomeArquivo: string | null;

  assinadoProfissionalEm: string | null;

  certificadoTitular: string | null;
  certificadoEmissor: string | null;
  certificadoThumbprint: string | null;
  assinaturaPadrao: string | null;

  createdAt: string;
  updatedAt: string;

  prontuario: ProntuarioResumoPlanoTratamento;

  profissionalResponsavel:
    | UsuarioResumoPlanoTratamento
    | null;

  criadoPor:
    | UsuarioResumoPlanoTratamento
    | null;

  itens: ItemPlanoTratamentoOdontologico[];
}

export interface ItemPlanoTratamentoDados {
  procedimentoId?: string | null;
  odontogramaId?: string | null;
  denteId?: string | null;
  faceId?: string | null;

  procedimentoNome?: string;
  descricao?: string | null;

  denteNumero?: string | null;
  faceDentaria?: FaceDentaria | null;

  ordem?: number;
  etapa?: number;

  quantidade?: number;
  valorUnitario?: number;
  desconto?: number;
  acrescimo?: number;

  prioridade?: PrioridadePlanoTratamentoOdontologico;
  status?: StatusItemPlanoTratamentoOdontologico;

  dataPrevista?: string | null;
  observacoes?: string | null;
}

export interface CriarPlanoTratamentoDados {
  profissionalResponsavelId?: string | null;

  status?: StatusPlanoTratamentoOdontologico;

  titulo?: string;
  descricao?: string;
  objetivoClinico?: string;

  dataPlano?: string;
  validadeAte?: string | null;

  desconto?: number;
  acrescimo?: number;

  observacoes?: string;

  itens?: ItemPlanoTratamentoDados[];
}

export interface AtualizarPlanoTratamentoDados {
  profissionalResponsavelId?: string | null;
  assumirResponsabilidade?: boolean;

  status?: StatusPlanoTratamentoOdontologico;

  titulo?: string | null;
  descricao?: string | null;
  objetivoClinico?: string | null;

  dataPlano?: string;
  validadeAte?: string | null;

  desconto?: number;
  acrescimo?: number;

  observacoes?: string | null;
}

export interface ResultadoItemPlanoTratamento {
  item: ItemPlanoTratamentoOdontologico;
  plano: PlanoTratamentoOdontologico;
}

export interface ResultadoRemocaoItemPlanoTratamento {
  removidoId: string;
  plano: PlanoTratamentoOdontologico;
}