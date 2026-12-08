export type TipoDenticaoOdontograma =
  | "PERMANENTE"
  | "DECIDUA"
  | "MISTA";

export type StatusProntuarioOdontologico =
  | "ATIVO"
  | "ARQUIVADO";

export type StatusOdontograma =
  | "RASCUNHO"
  | "ATIVO"
  | "FINALIZADO"
  | "ARQUIVADO";

export type TipoDenteOdontograma =
  | "PERMANENTE"
  | "DECIDUO";

export type ArcadaOdontologica =
  | "SUPERIOR"
  | "INFERIOR";

export type LadoOdontologico =
  | "DIREITO"
  | "ESQUERDO";

export type FaceDentaria =
  | "VESTIBULAR"
  | "LINGUAL"
  | "PALATINA"
  | "MESIAL"
  | "DISTAL"
  | "OCLUSAL"
  | "INCISAL"
  | "CERVICAL"
  | "RAIZ";

export interface UsuarioResumoOdontologia {
  id: string;
  nome: string;
  email?: string | null;
  perfil?: string | null;
  profissao?: string | null;
}

export interface PacienteResumoOdontologia {
  id: string;
  nome: string | null;
  cpf: string | null;
  dataNascimento: string | null;
}

export interface ContagemOdontograma {
  dentes: number;
  historicos: number;
}

export interface OdontogramaResumo {
  id: string;
  tipoDenticao: TipoDenticaoOdontograma;
  status: StatusOdontograma;
  versao: number;
  titulo: string | null;
  dataAvaliacao: string;
  observacoes: string | null;
  finalizadoEm: string | null;
  arquivadoEm: string | null;
  createdAt: string;
  updatedAt: string;
  profissional?: UsuarioResumoOdontologia | null;
  _count?: ContagemOdontograma;
}

export interface ProntuarioOdontologico {
  id: string;
  areaSistema: "ODONTOLOGIA";
  pacienteId: string;
  profissionalResponsavelId: string | null;
  status: StatusProntuarioOdontologico;
  dataAbertura: string;
  observacoesGerais: string | null;
  alertasClinicos: string | null;
  createdAt: string;
  updatedAt: string;
  paciente?: PacienteResumoOdontologia;
  profissionalResponsavel?:
    | UsuarioResumoOdontologia
    | null;
  odontogramas?: OdontogramaResumo[];
}

export interface FaceOdontograma {
  id: string;
  areaSistema: "ODONTOLOGIA";
  denteId: string;
  face: FaceDentaria;
  condicao: string;
  diagnostico: string | null;
  tratamentoIndicado: string | null;
  tratamentoRealizado: string | null;
  statusTratamento: string;
  observacoes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DenteOdontograma {
  id: string;
  areaSistema: "ODONTOLOGIA";
  odontogramaId: string;
  numero: string;
  tipoDente: TipoDenteOdontograma;
  arcada: ArcadaOdontologica;
  lado: LadoOdontologico;
  nome: string | null;
  condicaoGeral: string;
  ausente: boolean;
  diagnostico: string | null;
  tratamentoIndicado: string | null;
  tratamentoRealizado: string | null;
  statusTratamento: string;
  observacoes: string | null;
  createdAt: string;
  updatedAt: string;
  faces: FaceOdontograma[];
}

export interface HistoricoOdontograma {
  id: string;
  areaSistema: "ODONTOLOGIA";
  odontogramaId: string;
  denteId: string | null;
  faceId: string | null;
  usuarioId: string | null;
  usuarioNome: string | null;
  entidade: string;
  tipoAlteracao: string;
  campo: string | null;
  valorAnterior: unknown;
  valorNovo: unknown;
  dadosSnapshot: unknown;
  observacao: string | null;
  createdAt: string;
  usuario?: UsuarioResumoOdontologia | null;
  dente?: {
    id: string;
    numero: string;
    nome: string | null;
  } | null;
  face?: {
    id: string;
    face: FaceDentaria;
  } | null;
}

export interface OdontogramaDetalhado {
  id: string;
  areaSistema: "ODONTOLOGIA";
  prontuarioId: string;
  profissionalId: string | null;
  tipoDenticao: TipoDenticaoOdontograma;
  status: StatusOdontograma;
  versao: number;
  titulo: string | null;
  dataAvaliacao: string;
  observacoes: string | null;
  finalizadoEm: string | null;
  arquivadoEm: string | null;
  createdAt: string;
  updatedAt: string;
  prontuario?: {
    id: string;
    pacienteId: string;
    paciente?: PacienteResumoOdontologia;
  };
  profissional?:
    | UsuarioResumoOdontologia
    | null;
  dentes: DenteOdontograma[];
  historicos: HistoricoOdontograma[];
}

export interface CriarProntuarioOdontologicoDados {
  observacoesGerais?: string;
  alertasClinicos?: string;
}

export interface CriarOdontogramaDados {
  tipoDenticao: TipoDenticaoOdontograma;
  titulo?: string;
  observacoes?: string;
  dataAvaliacao?: string;
}

export interface AtualizarOdontogramaDados {
  titulo?: string | null;
  observacoes?: string | null;
  dataAvaliacao?: string | null;
  status?: StatusOdontograma;
}

export interface AtualizarDenteOdontogramaDados {
  nome?: string;
  condicaoGeral?: string;
  ausente?: boolean;
  diagnostico?: string;
  tratamentoIndicado?: string;
  tratamentoRealizado?: string;
  statusTratamento?: string;
  observacoes?: string;
  observacaoHistorico?: string;
}

export interface SalvarFaceOdontogramaDados {
  condicao?: string;
  diagnostico?: string;
  tratamentoIndicado?: string;
  tratamentoRealizado?: string;
  statusTratamento?: string;
  observacoes?: string;
  observacaoHistorico?: string;
}