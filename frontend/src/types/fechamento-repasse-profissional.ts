/*
 * CONTRATOS_FRONTEND_FECHAMENTO_REPASSE
 *
 * Contratos utilizados por:
 *
 * GET  /producao-profissional/fechamentos/simular
 * POST /producao-profissional/fechamentos
 * GET  /producao-profissional/fechamentos
 */

export type StatusFechamentoRepasseProfissional =
  | "AGUARDANDO_PAGAMENTO"
  | "LIQUIDADO"
  | "CANCELADO";

export type StatusContaPagarRepasse =
  | "PENDENTE"
  | "PARCIAL"
  | "PAGA"
  | "ATRASADA"
  | "CANCELADA";

export type StatusParcelaPagarRepasse =
  | "PENDENTE"
  | "PARCIAL"
  | "PAGA"
  | "ATRASADA"
  | "CANCELADA";

export interface ProfissionalFechamentoRepasse {
  id:
    string;

  nome:
    string;

  email:
    string | null;

  profissao:
    string | null;
}

export interface PeriodoFechamentoRepasse {
  inicio:
    string;

  fim:
    string;
}

export interface ProducaoSimulacaoFechamentoRepasse {
  id:
    string;

  pacienteId:
    string;

  pacienteNome:
    string;

  procedimentoId:
    string | null;

  procedimentoNome:
    string;

  produzidoEm:
    string;

  liberadoEm:
    string | null;

  valorCobrado:
    number;

  valorRepasse:
    number;

  valorCustosProfissionais:
    number;

  valorRepasseLiquido:
    number;

  origem?:
    string | null;

  origemRegistroId?:
    string | null;

  areaSistema?:
    string | null;

  statusRepasse?:
    string | null;

  valorTabela?:
    number;

  tipoRepasseAplicado?:
    string | null;

  percentualRepasseAplicado?:
    number | null;

  valorFixoRepasseAplicado?:
    number | null;

  baseCalculoRepasseAplicada?:
    string | null;

  valorBaseRepasse?:
    number;

  contaReceber?:
    {
      id: string;
      status: string;
      valorTotal: number;
      valorRecebido: number;
      saldo: number;
      quitada: boolean;
    } | null;
}

export interface ProducaoExcluidaFechamentoRepasse
  extends ProducaoSimulacaoFechamentoRepasse {
  codigo:
    string;

  motivo:
    string;
}

export interface SimulacaoFechamentoRepasseProfissional {
  profissional:
    ProfissionalFechamentoRepasse;

  periodo:
    PeriodoFechamentoRepasse;

  quantidadeProducoes:
    number;

  valorRepasseBruto:
    number;

  valorCustosProfissionais:
    number;

  valorLiquidoPeriodo:
    number;

  saldoAnterior:
    number;

  saldoFechamento:
    number;

  valorPagar:
    number;

  saldoTransportado:
    number;

  geraContaPagar:
    boolean;

  podeFechar:
    boolean;

  producoes:
    ProducaoSimulacaoFechamentoRepasse[];

  quantidadeExcluidas?:
    number;

  producoesExcluidas?:
    ProducaoExcluidaFechamentoRepasse[];
}

export interface ParametrosSimulacaoFechamentoRepasse {
  profissionalId:
    string;

  dataInicio:
    string;

  dataFim:
    string;
}

export interface DadosCriacaoFechamentoRepasse
  extends ParametrosSimulacaoFechamentoRepasse {
  vencimento?:
    string | null;

  observacoes?:
    string | null;
}

/*
 * O POST de fechamento ja possui resposta propria no backend.
 *
 * A tela nao depende estruturalmente dela para montar o
 * historico: depois da criacao, o historico sera recarregado
 * pelo endpoint GET /fechamentos.
 *
 * Mantemos somente os campos seguros usados pela interface,
 * deixando os demais opcionais.
 */
export interface RespostaCriacaoFechamentoRepasse {
  fechamento?:
    {
      id:
        string;

      numero:
        number;

      status:
        StatusFechamentoRepasseProfissional;

      contaPagarId?:
        string | null;
    };

  pagamentoCriado?:
    boolean;

  [campo:
    string]:
    unknown;
}

export interface PagamentoContaPagarRepasse {
  id:
    string;

  parcelaId:
    string | null;

  dataPagamento:
    string;

  valor:
    number;

  formaPagamento:
    string;

  formaPagamentoNome?: string | null;

  numeroDocumento:
    string | null;

  estornado:
    boolean;

  dataEstorno:
    string | null;

  motivoEstorno:
    string | null;
}

export interface ParcelaContaPagarRepasse {
  id:
    string;

  numero:
    number;

  vencimento:
    string;

  valor:
    number;

  valorPago:
    number;

  status:
    StatusParcelaPagarRepasse;

  dataQuitacao:
    string | null;
}

export interface ContaPagarFechamentoRepasse {
  id:
    string;

  descricao:
    string;

  status:
    StatusContaPagarRepasse;

  origem:
    "REPASSE_PROFISSIONAL";

  valorTotal:
    number;

  valorPagoAtivo:
    number;

  numeroDocumento:
    string | null;

  dataCompetencia:
    string;

  dataEmissao:
    string | null;

  parcelas:
    ParcelaContaPagarRepasse[];

  pagamentos:
    PagamentoContaPagarRepasse[];
}

export interface FechamentoRepasseProfissional {
  id:
    string;

  numero:
    number;

  profissionalId:
    string;

  profissionalNome:
    string;

  periodoInicio:
    string;

  periodoFim:
    string;

  quantidadeProducoes:
    number;

  valorRepasseBruto:
    number;

  valorCustosProfissionais:
    number;

  valorLiquidoPeriodo:
    number;

  saldoAnterior:
    number;

  saldoFechamento:
    number;

  valorPagar:
    number;

  saldoTransportado:
    number;

  status:
    StatusFechamentoRepasseProfissional;

  fechadoEm:
    string;

  liquidadoEm:
    string | null;

  canceladoEm:
    string | null;

  fechadoPorId:
    string | null;

  fechadoPorNome:
    string | null;

  canceladoPorId:
    string | null;

  canceladoPorNome:
    string | null;

  motivoCancelamento:
    string | null;

  observacoes:
    string | null;

  contaPagarId:
    string | null;

  contaPagar:
    ContaPagarFechamentoRepasse | null;

  itens?:
    Array<
      ProducaoSimulacaoFechamentoRepasse & {
        producaoId?: string;
      }
    >;

  createdAt:
    string;

  updatedAt:
    string;
}

export interface ResumoStatusFechamentoRepasse {
  quantidade:
    number;

  valorPagar:
    number;
}

export interface ResumoHistoricoFechamentoRepasse {
  quantidade:
    number;

  valorRepasseBruto:
    number;

  valorCustosProfissionais:
    number;

  valorLiquidoPeriodo:
    number;

  valorPagar:
    number;

  porStatus:
    Record<
      StatusFechamentoRepasseProfissional,
      ResumoStatusFechamentoRepasse
    >;
}

export interface FiltrosAplicadosHistoricoFechamentoRepasse {
  profissionalId:
    string | null;

  status:
    StatusFechamentoRepasseProfissional | null;

  dataInicio:
    string | null;

  dataFim:
    string | null;
}

export interface PaginacaoHistoricoFechamentoRepasse {
  pagina:
    number;

  limite:
    number;

  total:
    number;

  totalPaginas:
    number;
}

export interface RespostaHistoricoFechamentoRepasse {
  filtrosAplicados:
    FiltrosAplicadosHistoricoFechamentoRepasse;

  resumo:
    ResumoHistoricoFechamentoRepasse;

  paginacao:
    PaginacaoHistoricoFechamentoRepasse;

  fechamentos:
    FechamentoRepasseProfissional[];
}

export interface FiltrosHistoricoFechamentoRepasse {
  pagina?:
    number;

  limite?:
    number;

  profissionalId?:
    string;

  status?:
    StatusFechamentoRepasseProfissional | "";

  dataInicio?:
    string;

  dataFim?:
    string;
}