export type TipoFotoPaciente =
  | "ANTES"
  | "DEPOIS"
  | "FRONTAL"
  | "PERFIL"
  | "ANGULO_45"
  | "SORRISO"
  | "INTRAORAL"
  | "OUTRA";

export interface FotoPaciente {
  id: string;
  pacienteId: string;

  tipo: TipoFotoPaciente;

  titulo: string | null;
  descricao: string | null;

  dataFoto: string;

  arquivoNome: string;
  arquivoOriginal: string;
  arquivoUrl: string;
  mimeType: string;
  tamanhoBytes: number;

  createdAt: string;
  updatedAt: string;
}

export interface FotoPacienteFormData {
  tipo: TipoFotoPaciente;
  titulo: string;
  descricao: string;
  dataFoto: string;
}