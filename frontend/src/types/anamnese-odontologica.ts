import type { DivergenciaSaudeGeral } from "../components/MensagemAcao";

export type StatusAnamneseOdontologica =
  | "RASCUNHO"
  | "FINALIZADA"
  | "ASSINADA"
  | "CANCELADA";

export interface PacienteResumoAnamneseOdontologica {
  id: string;
  nome: string | null;
  cpf: string | null;
  dataNascimento: string | null;
  telefone: string | null;
  whatsapp: string | null;
}

export interface CamposAnamneseOdontologica {
  queixaPrincipal: string | null;
  historicoOdontologico: string | null;
  ultimaConsultaOdontologica: string | null;
  tratamentosOdontologicosAnteriores: string | null;

  diabetes: boolean;
  hipertensao: boolean;
  cardiopatias: boolean;
  gestante: boolean;
  lactante: boolean;
  epilepsia: boolean;
  autoimunes: boolean;
  hiv: boolean;
  hepatite: boolean;
  cancer: boolean;
  tabagismo: boolean;
  consumoAlcool: boolean;

  usaAnticoagulante: boolean;
  possuiAlergias: boolean;
  sangramentoExcessivo: boolean;
  reacaoAnestesia: boolean;

  medicamentosUso: string | null;
  cirurgiasAnteriores: string | null;
  alergiasDescricao: string | null;
  reacaoAnestesiaDescricao: string | null;
  observacoesSaude: string | null;

  frequenciaEscovacao: string | null;
  usaFioDental: boolean;
  sangramentoGengival: boolean;
  sensibilidadeDentaria: boolean;
  dorDentaria: boolean;
  dorLocalizacao: string | null;
  dorIntensidade: number | null;
  mauHalito: boolean;
  bocaSeca: boolean;
  feridasBucais: boolean;

  bruxismo: boolean;
  apertamentoDentario: boolean;
  usaProteseDentaria: boolean;
  usaAparelhoOrtodontico: boolean;
  respiracaoBucal: boolean;
  habitosBucais: string | null;

  estalosAtm: boolean;
  dorAtm: boolean;
  dificuldadeMastigacao: boolean;
  dificuldadeAberturaBoca: boolean;

  observacoes: string | null;
}

export type DadosAnamneseOdontologica =
  Partial<CamposAnamneseOdontologica>;

export interface CancelarAnamneseOdontologicaDados {
  motivo: string;
}

export interface ReabrirAnamneseOdontologicaDados {
  motivo: string;
}

export interface AnamneseOdontologica
  extends CamposAnamneseOdontologica {
  id: string;
  areaSistema: "ODONTOLOGIA";

  pacienteId: string;
  paciente: PacienteResumoAnamneseOdontologica;

  dataPreenchimento: string;
  status: StatusAnamneseOdontologica;
  versao: number;

  profissionalId: string | null;
  profissionalNome: string | null;

  finalizadaEm: string | null;
  canceladaEm: string | null;
  motivoCancelamento: string | null;

  motivoReabertura: string | null;
  reabertaEm: string | null;
  reabertaPorId: string | null;
  reabertaPorNome: string | null;

  dadosSnapshot: Record<string, unknown> | null;
  hashDocumento: string | null;
  assinaturaPacienteUrl: string | null;
  assinaturaProfissionalUrl: string | null;

  pdfUrl: string | null;
  nomeArquivo: string | null;

  assinadoProfissionalEm: string | null;

  certificadoTitular: string | null;
  certificadoEmissor: string | null;
  certificadoThumbprint: string | null;
  assinaturaPadrao: string | null;

  // Saúde geral compartilhada entre áreas (varredura 13).
  divergenciasSaudeGeral?: DivergenciaSaudeGeral[];

  createdAt: string;
  updatedAt: string;
}

export interface VersaoAnamneseOdontologica {
  id: string;
  areaSistema: "ODONTOLOGIA";

  anamneseId: string;
  numero: number;
  statusOriginal: StatusAnamneseOdontologica;

  motivoReabertura: string | null;

  dadosSnapshot: Record<string, unknown> | null;
  hashDocumento: string | null;

  finalizadaEm: string | null;

  profissionalId: string | null;
  profissionalNome: string | null;

  reabertaPorId: string | null;
  reabertaPorNome: string | null;

  createdAt: string;
}

export interface RespostaListaAnamnesesOdontologicas {
  itens: AnamneseOdontologica[];
}

export interface RespostaAnamneseOdontologica {
  item: AnamneseOdontologica;
}

export interface RespostaListaVersoesAnamneseOdontologica {
  itens: VersaoAnamneseOdontologica[];
}