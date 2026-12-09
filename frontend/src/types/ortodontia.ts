// Tipos do módulo Acompanhamento Ortodôntico (backend: /api/ortodontia).

export type TipoTratamentoOrtodontico =
  | "APARELHO_FIXO"
  | "ALINHADORES";

export type StatusTratamentoOrtodontico =
  | "ATIVO"
  | "PAUSADO"
  | "FINALIZADO";

export type StatusManutencaoOrtodontia =
  | "AGENDADA"
  | "REALIZADA"
  | "FALTOU";

export interface PessoaResumoOrtodontia {
  id: string;
  nome: string | null;
}

export interface TratamentoOrtodontico {
  id: string;
  pacienteId: string;
  paciente: PessoaResumoOrtodontia;
  tipo: TipoTratamentoOrtodontico;
  dataInicio: string;
  profissionalId: string | null;
  profissional: PessoaResumoOrtodontia | null;
  status: StatusTratamentoOrtodontico;
  previsaoAlta: string | null;
  finalizadoEm: string | null;
  motivoPausa: string | null;
  observacoes: string | null;
  totalManutencoes: number;
  totalTrocasAlinhador: number;
  proximoRetorno: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ManutencaoOrtodontia {
  id: string;
  tratamentoId: string;
  data: string;
  procedimento: string;
  profissionalId: string | null;
  profissional: PessoaResumoOrtodontia | null;
  status: StatusManutencaoOrtodontia;
  observacoes: string | null;
  agendamentoId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TrocaAlinhador {
  id: string;
  tratamentoId: string;
  numero: number;
  dataTroca: string;
  observacoes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TratamentoOrtodonticoDetalhado
  extends TratamentoOrtodontico {
  manutencoes: ManutencaoOrtodontia[];
  trocasAlinhador: TrocaAlinhador[];
}

export interface AgendamentoRetornoOrtodontia {
  id: string;
  inicio?: string;
  fim?: string;
  pacienteId?: string;
  profissionalId?: string | null;
  titulo?: string | null;
  status?: string;
}

export interface FiltrosTratamentosOrtodontia {
  pacienteId?: string;
  status?: StatusTratamentoOrtodontico;
  tipo?: TipoTratamentoOrtodontico;
  busca?: string;
  profissionalId?: string;
}

export interface CriarTratamentoOrtodontiaDados {
  pacienteId: string;
  tipo: TipoTratamentoOrtodontico;
  dataInicio: string;
  profissionalId?: string | null;
  previsaoAlta?: string | null;
  observacoes?: string | null;
}

export type AtualizarTratamentoOrtodontiaDados = Partial<{
  tipo: TipoTratamentoOrtodontico;
  dataInicio: string;
  profissionalId: string | null;
  status: StatusTratamentoOrtodontico;
  previsaoAlta: string | null;
  observacoes: string | null;
  motivoPausa: string | null;
}>;

export interface CriarManutencaoOrtodontiaDados {
  data: string;
  procedimento: string;
  profissionalId?: string | null;
  status?: StatusManutencaoOrtodontia;
  observacoes?: string | null;
  agendamentoId?: string | null;
}

export type AtualizarManutencaoOrtodontiaDados = Partial<{
  data: string;
  procedimento: string;
  profissionalId: string | null;
  status: StatusManutencaoOrtodontia;
  observacoes: string | null;
}>;

export interface CriarTrocaAlinhadorDados {
  numero: number;
  dataTroca: string;
  observacoes?: string | null;
}

export interface AgendarRetornoOrtodontiaDados {
  data: string;
  duracaoMinutos?: number;
  profissionalId?: string | null;
  observacoes?: string | null;
}
