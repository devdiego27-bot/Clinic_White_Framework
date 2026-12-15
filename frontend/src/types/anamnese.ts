import type { DivergenciaSaudeGeral } from "../components/MensagemAcao";

export type StatusAnamnese =
  | "RASCUNHO"
  | "FINALIZADA"
  | "ASSINADA"
  | "CANCELADA";

export type TipoFotoAnamnese =
  | "ANTES"
  | "DEPOIS"
  | "PERFIL"
  | "FRONTAL"
  | "ANGULO_45";

export interface AnamneseFoto {
  id: string;
  anamneseId: string;
  tipo: TipoFotoAnamnese;
  url: string;
  createdAt: string;
}

export interface Anamnese {
  id: string;
  pacienteId: string;

  dataPreenchimento: string;
  status: StatusAnamnese;

  diabetes: boolean;
  hipertensao: boolean;
  cardiopatias: boolean;
  gestante: boolean;
  lactante: boolean;
  alergias: boolean;
  epilepsia: boolean;
  autoimunes: boolean;
  herpes: boolean;
  hiv: boolean;
  hepatite: boolean;
  cancer: boolean;
  tabagismo: boolean;
  consumoAlcool: boolean;

  medicamentosUso: string | null;
  cirurgiasAnteriores: string | null;
  procedimentosEsteticos: string | null;
  alergiasDescricao: string | null;
  observacoes: string | null;

  frontal: boolean;
  glabela: boolean;
  olheiras: boolean;
  nariz: boolean;
  malar: boolean;
  bigodeChines: boolean;
  mandibula: boolean;
  queixo: boolean;
  labios: boolean;
  mento: boolean;
  pescoco: boolean;
  papada: boolean;
  pele: boolean;
  flacidez: boolean;
  assimetria: boolean;

  fototipo: string | null;
  classificacaoGlogau: string | null;

  assinaturaPacienteUrl: string | null;
  assinaturaProfissionalUrl: string | null;

  finalizadaEm: string | null;
  canceladaEm: string | null;

  motivoCancelamento: string | null;

  dadosSnapshot: Record<string, unknown> | null;
  hashDocumento: string | null;

  pdfUrl: string | null;
  nomeArquivo: string | null;

  assinadoProfissionalEm: string | null;

  certificadoTitular: string | null;
  certificadoEmissor: string | null;
  certificadoThumbprint: string | null;
  assinaturaPadrao: string | null;

  fotos: AnamneseFoto[];
  // Saúde geral compartilhada entre áreas (varredura 13).
  divergenciasSaudeGeral?: DivergenciaSaudeGeral[];

  createdAt: string;
  updatedAt: string;
}

export interface AnamneseFormData {
  dataPreenchimento: string;

  diabetes: boolean;
  hipertensao: boolean;
  cardiopatias: boolean;
  gestante: boolean;
  lactante: boolean;
  alergias: boolean;
  epilepsia: boolean;
  autoimunes: boolean;
  herpes: boolean;
  hiv: boolean;
  hepatite: boolean;
  cancer: boolean;
  tabagismo: boolean;
  consumoAlcool: boolean;

  medicamentosUso: string;
  cirurgiasAnteriores: string;
  procedimentosEsteticos: string;
  alergiasDescricao: string;
  observacoes: string;

  frontal: boolean;
  glabela: boolean;
  olheiras: boolean;
  nariz: boolean;
  malar: boolean;
  bigodeChines: boolean;
  mandibula: boolean;
  queixo: boolean;
  labios: boolean;
  mento: boolean;
  pescoco: boolean;
  papada: boolean;
  pele: boolean;
  flacidez: boolean;
  assimetria: boolean;

  fototipo: string;
  classificacaoGlogau: string;
}

export type CampoBooleanoAnamnese =
  | "diabetes"
  | "hipertensao"
  | "cardiopatias"
  | "gestante"
  | "lactante"
  | "alergias"
  | "epilepsia"
  | "autoimunes"
  | "herpes"
  | "hiv"
  | "hepatite"
  | "cancer"
  | "tabagismo"
  | "consumoAlcool"
  | "frontal"
  | "glabela"
  | "olheiras"
  | "nariz"
  | "malar"
  | "bigodeChines"
  | "mandibula"
  | "queixo"
  | "labios"
  | "mento"
  | "pescoco"
  | "papada"
  | "pele"
  | "flacidez"
  | "assimetria";