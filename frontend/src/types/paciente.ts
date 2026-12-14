export type StatusPaciente =
  | "ATIVO"
  | "INATIVO"
  | "PERDIDO";

export type ClassificacaoPaciente =
  | "PADRAO"
  | "BRONZE"
  | "PRATA"
  | "OURO"
  | "VIP";

export type PreferenciaContatoPaciente =
  | "WHATSAPP"
  | "TELEFONE"
  | "EMAIL"
  | "INSTAGRAM"
  | "NAO_CONTATAR";

/* PACIENTE_MULTIAREA_TYPES_V12 */

export type AreaSistemaPaciente =
  | "HARMONIZACAO"
  | "ODONTOLOGIA";

export interface PacienteAreaResumo {
  areaSistema:
    AreaSistemaPaciente;
}


export interface OrigemPacienteResumo {
  areaSistema?: string | null;
  id: string;
  nome: string;
  codigo: string | null;
  grupo: string;
  canal: string | null;
}

export interface ResponsavelAtendimentoResumo {
  id: string;
  nome: string;
  email: string;
  profissao?: string | null;
  areasPermitidas?: string[];
  conselhoProfissional?: string | null;
  numeroRegistroProfissional?: string | null;
  ufRegistroProfissional?: string | null;
  especialidadeProfissional?: string | null;
  perfil:
    | "ADMIN"
    | "RECEPCAO"
    | "PROFISSIONAL"
    | "FINANCEIRO";
}

export interface OpcoesPacienteCadastro {
  origens: OrigemPacienteResumo[];
  profissionais: ResponsavelAtendimentoResumo[];
}

export interface Paciente {
  id: string;
  // Código público sequencial estável (varredura 6): é ele que vai
  // na URL da ficha (/pacientes/123) nas duas áreas; o id interno
  // continua existindo só para as chamadas da API.
  slug?: string | null;
  codigoPublico?: number | null;

  nome: string | null;
  cpf: string | null;
  rg: string | null;
  dataNascimento: string | null;

  sexo: string | null;
  telefone: string | null;
  whatsapp: string | null;
  email: string | null;
  instagram: string | null;
  profissao: string | null;
  estadoCivil: string | null;

  cep: string | null;
  rua: string | null;
  numero: string | null;
  bairro: string | null;
  cidade: string | null;
  estado: string | null;
  complemento: string | null;

  statusPaciente: StatusPaciente;
  classificacaoPaciente: ClassificacaoPaciente;

  dataUltimoContato: string | null;
  dataPrevistaRetorno: string | null;

  autorizaContato: boolean;
  preferenciaContato: PreferenciaContatoPaciente;

  origemPacienteId: string | null;
  origemPaciente: OrigemPacienteResumo | null;

  indicadorNome: string | null;
  campanhaOrigem: string | null;
  observacaoOrigem: string | null;

  responsavelAtendimentoId: string | null;
  responsavelAtendimento:
    | ResponsavelAtendimentoResumo
    | null;

  nps: number | null;

  motivoInatividade: string | null;
  motivoPerda: string | null;

  observacoes: string | null;

  areasAtendimento?:
    PacienteAreaResumo[];

  createdAt: string;
  updatedAt: string;
}

export interface PacienteFormData {
  nome: string;
  cpf: string;
  rg: string;
  dataNascimento: string;

  sexo: string;
  telefone: string;
  whatsapp: string;
  email: string;
  instagram: string;
  profissao: string;
  estadoCivil: string;

  cep: string;
  rua: string;
  numero: string;
  bairro: string;
  cidade: string;
  estado: string;
  complemento: string;

  statusPaciente: StatusPaciente;
  classificacaoPaciente: ClassificacaoPaciente;

  dataUltimoContato: string;
  dataPrevistaRetorno: string;

  autorizaContato: boolean;
  preferenciaContato: PreferenciaContatoPaciente;

  origemPacienteId: string;
  indicadorNome: string;
  campanhaOrigem: string;
  observacaoOrigem: string;

  responsavelAtendimentoId: string;

  nps: string;

  motivoInatividade: string;
  motivoPerda: string;

  observacoes: string;

  areasAtendimento?:
    AreaSistemaPaciente[];
}