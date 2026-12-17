import type {
  AreaSistema,
} from "./auth";

export type StatusRepasseProfissional =
  | "PREVISTO"
  | "LIBERADO"
  | "EM_FECHAMENTO"
  | "COMPENSADO"
  | "PAGO"
  | "CORTESIA"
  | "CANCELADO";

export type OrigemProducaoProfissional =
  | "HARMONIZACAO_EVOLUCAO"
  | "ODONTOLOGIA_EVOLUCAO"
  | "ODONTOLOGIA_PLANO_ITEM"
  | "MANUAL";

export type TipoRepasseProfissional =
  | "NENHUM"
  | "PERCENTUAL"
  | "VALOR_FIXO";

export type BaseCalculoRepasseProfissional =
  | "VALOR_COBRADO"
  | "VALOR_TABELA";


/* LIBERACAO_REPASSE_FRONTEND */
export type BloqueioLiberacaoRepasse =
  | "SEM_CONTA_RECEBER"
  | "PACIENTE_NAO_QUITOU"
  | "STATUS_NAO_PREVISTO"
  | "CORTESIA_SEM_REPASSE"
  | null;

export interface ElegibilidadeLiberacaoRepasse {
  contaReceberId:
    string | null;

  statusContaReceber:
    string | null;

  valorContaReceber:
    number;

  valorRecebido:
    number;

  contaQuitada:
    boolean;

  podeLiberar:
    boolean;

  bloqueio:
    BloqueioLiberacaoRepasse;
}

export interface ProducaoProfissional {
  id: string;

  areaSistema:
    AreaSistema;

  pacienteId:
    string;

  pacienteNome:
    string;

  profissionalId:
    string;

  profissionalNome:
    string;

  procedimentoId:
    string | null;

  procedimentoNome:
    string;

  origem:
    OrigemProducaoProfissional;

  origemRegistroId:
    string;

  quantidade:
    number | null;

  valorUnitario:
    number | null;

  valorTabelaUnitario:
    number | null;

  descontoItem:
    number | null;

  acrescimoItem:
    number | null;

  denteNumero:
    string | null;

  faceDentaria:
    string | null;

  valorTabela:
    number;

  valorCobrado:
    number;

  tipoRepasseAplicado:
    TipoRepasseProfissional;

  percentualRepasseAplicado:
    number | null;

  valorFixoRepasseAplicado:
    number | null;

  baseCalculoRepasseAplicada:
    BaseCalculoRepasseProfissional;

  valorBaseRepasse:
    number;

  valorRepasse:
    number;

  valorCustosProfissionais:
    number;

  valorRepasseLiquido:
    number;

  statusRepasse:
    StatusRepasseProfissional;

  cortesia?:
    boolean;

  liberacaoRepasse:
    ElegibilidadeLiberacaoRepasse;

  produzidoEm:
    string;

  liberadoEm:
    string | null;

  pagoEm:
    string | null;

  canceladoEm:
    string | null;

  observacoes:
    string | null;

  createdAt:
    string;

  updatedAt:
    string;
}

export interface ResumoStatusRepasse {
  quantidade:
    number;

  valorTabela:
    number;

  valorCobrado:
    number;

  valorRepasse:
    number;

  valorCustosProfissionais:
    number;

  valorRepasseLiquido:
    number;
}

export interface ResumoProducaoProfissional {
  // Totais líquidos: só produções válidas (canceladas fora).
  quantidade:
    number;

  quantidadeRegistros:
    number;

  cancelados:
    ResumoStatusRepasse;

  cortesias?:
    ResumoStatusRepasse;

  definicaoTotais:
    string;

  valorTabela:
    number;

  valorCobrado:
    number;

  valorRepasse:
    number;

  valorCustosProfissionais:
    number;

  valorRepasseLiquido:
    number;

  porStatus:
    Record<
      StatusRepasseProfissional,
      ResumoStatusRepasse
    >;
}

export interface PaginacaoProducaoProfissional {
  pagina:
    number;

  limite:
    number;

  total:
    number;

  totalPaginas:
    number;
}

export interface FiltrosAplicadosProducao {
  areaSistema:
    AreaSistema;

  profissionalId:
    string | null;

  status:
    StatusRepasseProfissional | null;

  origem:
    OrigemProducaoProfissional | null;

  busca:
    string | null;

  dataInicio:
    string | null;

  dataFim:
    string | null;
}

export interface RespostaListaProducaoProfissional {
  filtrosAplicados:
    FiltrosAplicadosProducao;

  resumo:
    ResumoProducaoProfissional;

  paginacao:
    PaginacaoProducaoProfissional;

  producoes:
    ProducaoProfissional[];
}

export interface OpcaoProfissionalProducao {
  id:
    string;

  nome:
    string;

  ehDemo?: boolean;
  semLogin?: boolean;
}

export interface OpcoesProducaoProfissional {
  profissionais:
    OpcaoProfissionalProducao[];

  status:
    StatusRepasseProfissional[];

  origens:
    OrigemProducaoProfissional[];
}

export interface RespostaOpcoesProducaoProfissional {
  opcoes:
    OpcoesProducaoProfissional;
}