export type TipoPrescricaoOdontologica =
  | "RECEITA"
  | "FORMULA"
  | "EXAME_CIRURGIA"
  | "ATESTADO";

export type StatusPrescricaoOdontologica =
  | "RASCUNHO"
  | "EMITIDA"
  | "ASSINADA"
  | "CANCELADA";

export type TipoItemPrescricaoOdontologica =
  | "MEDICAMENTO"
  | "FORMULA"
  | "EXAME"
  | "CIRURGIA"
  | "ATESTADO"
  | "TEXTO_LIVRE";

export type NivelAlertaClinicoPrescritor =
  | "ALTO"
  | "ATENCAO"
  | "INFORMATIVO";

export interface OpcaoPrescritor<
  TValor extends string = string,
> {
  valor: TValor;
  nome: string;
}

export interface PacienteResumoPrescritor {
  id: string;
  nome: string;
  cpf?: string | null;
  rg?: string | null;
  dataNascimento?: string | null;
  sexo?: string | null;
  telefone?: string | null;
  whatsapp?: string | null;
  email?: string | null;
  cidade?: string | null;
  estado?: string | null;
  statusPaciente?: string | null;
}

export interface ProfissionalResumoPrescritor {
  id: string;
  nome: string;
  email?: string | null;
  perfil?: string | null;
  profissao?: string | null;
  acessoSistema?: boolean;
  semLogin?: boolean;
  registroCompleto?: boolean;
  conselhoProfissional?: string | null;
  numeroRegistroProfissional?: string | null;
  ufRegistroProfissional?: string | null;
  especialidadeProfissional?: string | null;
}

export interface AlertaClinicoPrescritor {
  codigo: string;
  nivel: NivelAlertaClinicoPrescritor;
  titulo: string;
  descricao?: string | null;
}

export interface AlertasClinicosPrescritor {
  anamneseDisponivel: boolean;
  anamneseId?: string | null;
  versaoAnamnese?: number | null;
  statusAnamnese?: string | null;
  alertas: AlertaClinicoPrescritor[];
}

export interface ContextoPrescritorOdontologico {
  paciente: PacienteResumoPrescritor;
  profissional: ProfissionalResumoPrescritor | null;
  // Dentistas selecionáveis (com/sem login) — varredura 8.
  profissionais?: ProfissionalResumoPrescritor[];
  mensagemProfissionaisVazio?: string | null;
  alertasClinicos: AlertasClinicosPrescritor;

  tiposPrescricao: Array<
    OpcaoPrescritor<TipoPrescricaoOdontologica>
  >;

  tiposItem: Array<
    OpcaoPrescritor<TipoItemPrescricaoOdontologica>
  >;
}

export interface MedicamentoCatalogoPrescritor {
  id: string;
  nome: string;
  nomeComercial?: string | null;
  principioAtivo?: string | null;
  apresentacao?: string | null;
  concentracao?: string | null;
  formaFarmaceutica?: string | null;
  fabricante?: string | null;
  viaAdministracaoPadrao?: string | null;
  registroSanitario?: string | null;
  fonte?: string | null;
  codigoFonte?: string | null;
}

export interface DadosSnapshotItemPrescricao {
  origem?: "CATALOGO" | "MANUAL" | string;
  medicamento?: MedicamentoCatalogoPrescritor | null;
  capturadoEm?: string | null;
  [chave: string]: unknown;
}

export interface ItemPrescricaoOdontologica {
  id: string;
  prescricaoId: string;
  medicamentoCatalogoId?: string | null;

  tipo: TipoItemPrescricaoOdontologica;
  ordem: number;

  nome: string;
  nomeComercial?: string | null;
  principioAtivo?: string | null;
  apresentacao?: string | null;
  concentracao?: string | null;
  formaFarmaceutica?: string | null;
  fabricante?: string | null;

  viaAdministracao?: string | null;
  posologia?: string | null;
  frequencia?: string | null;
  duracao?: string | null;
  quantidade?: string | null;
  unidade?: string | null;

  instrucoes?: string | null;
  observacoes?: string | null;

  dadosSnapshot?: DadosSnapshotItemPrescricao | null;

  createdAt: string;
  updatedAt: string;
}

export interface DocumentoEmitidoResumoPrescricao {
  id: string;
  titulo?: string | null;
  conteudoHtml: string;
  status?: string | null;
  pdfUrl?: string | null;
  nomeArquivo?: string | null;
  hashDocumento?: string | null;
  assinadoProfissionalEm?: string | null;
  emitidoEm?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PrescricaoOdontologica {
  id: string;
  areaSistema: "ODONTOLOGIA";

  pacienteId: string;
  profissionalId?: string | null;
  documentoEmitidoId?: string | null;

  tipo: TipoPrescricaoOdontologica;
  status: StatusPrescricaoOdontologica;

  titulo?: string | null;
  conteudoLivre?: string | null;
  observacoes?: string | null;

  alertasClinicos?: AlertasClinicosPrescritor | null;
  dadosSnapshot?: Record<string, unknown> | null;

  codigoVerificacao?: string | null;
  hashDocumento?: string | null;

  emitidaEm?: string | null;
  assinadaEm?: string | null;
  canceladaEm?: string | null;
  motivoCancelamento?: string | null;

  createdAt: string;
  updatedAt: string;

  paciente?: PacienteResumoPrescritor;
  profissional?: ProfissionalResumoPrescritor | null;
  itens: ItemPrescricaoOdontologica[];
  documentoEmitido?: DocumentoEmitidoResumoPrescricao | null;
}

export interface ItemPrescricaoOdontologicaInput {
  medicamentoCatalogoId?: string | null;

  tipo: TipoItemPrescricaoOdontologica;
  ordem?: number;

  nome?: string | null;
  nomeComercial?: string | null;
  principioAtivo?: string | null;
  apresentacao?: string | null;
  concentracao?: string | null;
  formaFarmaceutica?: string | null;
  fabricante?: string | null;

  viaAdministracao?: string | null;
  posologia?: string | null;
  frequencia?: string | null;
  duracao?: string | null;
  quantidade?: string | null;
  unidade?: string | null;

  instrucoes?: string | null;
  observacoes?: string | null;
}

export interface CriarPrescricaoOdontologicaInput {
  profissionalId?: string | null;
  // Modelo selecionado em Documentos + campos extras do modelo:
  // gravados no snapshot do rascunho e renderizados na emissão.
  modeloId?: string | null;
  camposAdicionais?: Record<string, string>;
  tipo: TipoPrescricaoOdontologica;
  titulo?: string | null;
  conteudoLivre?: string | null;
  observacoes?: string | null;
  itens?: ItemPrescricaoOdontologicaInput[];
}

export interface AtualizarPrescricaoOdontologicaInput {
  profissionalId?: string | null;
  modeloId?: string | null;
  camposAdicionais?: Record<string, string>;
  tipo?: TipoPrescricaoOdontologica;
  titulo?: string | null;
  conteudoLivre?: string | null;
  observacoes?: string | null;
  itens?: ItemPrescricaoOdontologicaInput[];
}

export interface FiltrosPrescricoesOdontologicas {
  tipo?: TipoPrescricaoOdontologica;
  status?: StatusPrescricaoOdontologica;
}

export interface FiltrosMedicamentosPrescritor {
  busca?: string;
  limite?: number;
}

export interface RespostaContextoPrescritor {
  contexto: ContextoPrescritorOdontologico;
}

export interface RespostaMedicamentosPrescritor {
  medicamentos: MedicamentoCatalogoPrescritor[];
  total: number;
}

export interface RespostaListaPrescricoes {
  prescricoes: PrescricaoOdontologica[];
  total: number;
}

export interface RespostaPrescricao {
  prescricao: PrescricaoOdontologica;
}

export interface RespostaCriacaoPrescricao {
  mensagem: string;
  prescricao: PrescricaoOdontologica;
}

export interface RespostaAtualizacaoPrescricao {
  mensagem: string;
  prescricao: PrescricaoOdontologica;
}

export interface ResultadoExclusaoPrescricao {
  id: string;
  excluida: boolean;
}

export interface RespostaExclusaoPrescricao {
  mensagem: string;
  resultado: ResultadoExclusaoPrescricao;
}

export interface ErroPrescritorOdontologico {
  erro: string;
  codigo: string;
  detalhes?: unknown;
}