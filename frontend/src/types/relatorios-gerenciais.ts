export interface ItemQuantidadeRelatorio {
  nome: string;
  quantidade: number;
}

export interface ItemValorRelatorio {
  nome: string;
  valor: number;
}

export interface PacienteResumoRelatorio {
  id: string;
  nome: string;
  cpf: string | null;
  telefone: string | null;
  whatsapp: string | null;
  email: string | null;
  cidade: string | null;
  statusPaciente: string;
  classificacaoPaciente: string;
  areaSistema?: string | null;
  areasAtendimento?: Array<{ areaSistema: string }> | null;
}

export interface ProfissionalResumoRelatorio {
  id: string;
  nome: string;
  email: string;
  perfil: string;
  profissao?: string | null;
  areasPermitidas?: string[] | null;
  areaSistema?: string | null;
}

export interface OpcoesRelatoriosGerenciais {
  pacientes: Array<{
    id: string;
    nome: string;
    cpf: string | null;
    statusPaciente: string;
    areaSistema?: string | null;
    areasAtendimento?: Array<{ areaSistema: string }> | null;
  }>;

  profissionais:
    ProfissionalResumoRelatorio[];

  categoriasFinanceiras: Array<{
    id: string;
    nome: string;
    tipo: string;
    natureza: string;
    areaSistema?: string | null;
  }>;

  procedimentos: Array<{
    id: string;
    nome: string;
    categoria: string;
    valorPadrao: number;
    custoEstimado: number | null;
  }>;

  statusPacientes: string[];
  statusAgendamentos: string[];
  statusOrcamentos: string[];
}

export interface RelatoriosGerenciais {
  geradoEm: string;

  filtros: {
    dataInicio: string;
    dataFim: string;
    pacienteId: string | null;
    profissionalId: string | null;
    categoriaId: string | null;
    statusPaciente: string | null;
    statusAgendamento: string | null;
    procedimento: string | null;
    limite: number;
  };

  resumo: {
    receitas: number;
    despesas: number;
    resultado: number;
    contasReceberAbertas: number;
    contasPagarAbertas: number;
    novosPacientes: number;
    atendimentos: number;
    faltas: number;
    cancelamentos: number;
    taxaComparecimento: number;
    totalOrcamentos: number;
    valorOrcado: number;
    valorAprovado: number;
    taxaConversaoOrcamentos: number;
    npsMedio: number | null;
    produtosAbaixoMinimo: number;
    valorAtualEstoque: number;
  };

  evolucaoMensal: Array<{
    chave: string;
    ano: number;
    mes: number;
    receitas: number;
    despesas: number;
    resultado: number;
    novosPacientes: number;
    atendimentos: number;
  }>;

  financeiro: {
    resumo: {
      quantidadeRecebimentos: number;
      quantidadePagamentos: number;
      parcelasReceberAbertas: number;
      parcelasPagarAbertas: number;
    };

    receitasPorForma:
      ItemValorRelatorio[];

    despesasPorForma:
      ItemValorRelatorio[];

    despesasPorCategoria:
      ItemValorRelatorio[];

    despesasPorFornecedor:
      ItemValorRelatorio[];

    recebimentos: Array<{
      id: string;
      dataPagamento: string;
      valor: number;
      formaPagamento: string;
      formaPagamentoNome?: string | null;
      numeroDocumento: string | null;
      descricao: string;
      paciente:
        PacienteResumoRelatorio;
    }>;

    pagamentos: Array<{
      id: string;
      dataPagamento: string;
      valor: number;
      formaPagamento: string;
      formaPagamentoNome?: string | null;
      numeroDocumento: string | null;
      descricao: string;

      categoria: {
        id: string;
        nome: string;
        natureza: string;
      } | null;

      fornecedor: {
        id: string;
        nomeFantasia: string;
        razaoSocial: string | null;
      } | null;
    }>;

    contasReceberAbertas: Array<{
      id: string;
      numero: number;
      vencimento: string;
      status: string;
      valor: number;
      valorPago: number;
      saldo: number;
      descricao: string;
      paciente:
        PacienteResumoRelatorio;
    }>;

    contasPagarAbertas: Array<{
      id: string;
      numero: number;
      vencimento: string;
      status: string;
      valor: number;
      valorPago: number;
      saldo: number;
      descricao: string;

      categoria: {
        id: string;
        nome: string;
        natureza: string;
      } | null;

      fornecedor: {
        id: string;
        nomeFantasia: string;
        razaoSocial: string | null;
      } | null;
    }>;
  };

  pacientes: {
    totalNovos: number;
    npsMedio: number | null;
    avaliacoesNps: number;

    porStatus:
      ItemQuantidadeRelatorio[];

    porClassificacao:
      ItemQuantidadeRelatorio[];

    porOrigem:
      ItemQuantidadeRelatorio[];

    porCidade:
      ItemQuantidadeRelatorio[];

    porResponsavel:
      ItemQuantidadeRelatorio[];

    itens: Array<
      PacienteResumoRelatorio & {
        dataNascimento: string | null;
        createdAt: string;
        nps: number | null;

        origemPaciente: {
          id: string;
          nome: string;
          grupo: string;
          canal: string | null;
        } | null;

        responsavelAtendimento:
          ProfissionalResumoRelatorio | null;
      }
    >;
  };

  agenda: {
    total: number;
    atendidos: number;
    faltas: number;
    cancelados: number;
    taxaComparecimento: number;

    porStatus:
      ItemQuantidadeRelatorio[];

    porTipo:
      ItemQuantidadeRelatorio[];

    porOrigem:
      ItemQuantidadeRelatorio[];

    porProfissional:
      ItemQuantidadeRelatorio[];

    porProcedimento:
      ItemQuantidadeRelatorio[];

    itens: Array<{
      id: string;
      titulo: string;
      procedimento: string | null;
      tipo: string;
      status: string;
      origem: string;
      inicio: string;
      fim: string;
      sala: string | null;
      motivoCancelamento: string | null;
      paciente:
        PacienteResumoRelatorio;

      profissional:
        ProfissionalResumoRelatorio | null;
    }>;
  };

  orcamentos: {
    total: number;
    valorTotal: number;
    valorAprovado: number;
    taxaConversao: number;

    porStatus:
      ItemQuantidadeRelatorio[];

    itens: Array<{
      id: string;
      data: string;
      validade: string | null;
      status: string;
      titulo: string | null;
      formaPagamento: string | null;
      formaPagamentoNome?: string | null;
      parcelas: number;
      valor: number;
      paciente:
        PacienteResumoRelatorio;
    }>;
  };

  procedimentos: {
    totalCatalogados: number;

    ranking: Array<{
      nome: string;
      categoria: string | null;
      atendimentos: number;
      quantidadeOrcada: number;
      valorOrcado: number;
      valorPadrao: number | null;
      custoEstimado: number | null;
      margemEstimada: number | null;
    }>;

    observacao: string;
  };

  producaoRepasses: RelatorioProducaoRepasses;

  estoque: {
    resumo: {
      produtosAtivos: number;
      quantidadeAtual: number;
      valorAtual: number;
      abaixoMinimo: number;
      proximosVencimento: number;
    };

    produtosAbaixoMinimo:
      ProdutoRelatorio[];

    produtosProximosVencimento:
      ProdutoRelatorio[];

    produtos:
      ProdutoRelatorio[];

    possuiHistoricoMovimentacoes:
      boolean;

    observacao: string;
  };
}

export interface ProdutoRelatorio {
  id: string;
  nome: string;
  codigoInterno: string | null;
  categoria: string;
  marca: string | null;
  fornecedor: string | null;
  unidadeMedida: string;
  lote: string | null;
  dataValidade: string | null;
  estoqueAtual: number;
  estoqueMinimo: number;
  custoUnitario: number;
  valorEstoque: number;
  abaixoMinimo: boolean;
  proximoVencimento: boolean;
}
export interface AcumuladoProducaoRepasse {
  quantidade: number;
  valorCobrado: number;
  valorBaseRepasse: number;
  valorRepasse: number;
  valorCustosProfissionais: number;
  valorRepasseLiquido: number;
}

export interface RelatorioProducaoRepasses {
  areaSistema:
    | "ODONTOLOGIA"
    | "HARMONIZACAO";

  resumo: AcumuladoProducaoRepasse & {
    quantidadeRegistros: number;
    cancelados: AcumuladoProducaoRepasse;
    cortesias?: AcumuladoProducaoRepasse;
    definicaoTotais: string;
    valorPago: number;
    valorPendente: number;
    valorCompensado: number;
    saldoClinicaAposRepasseLiquido: number;
  };

  porStatus: Record<
    | "PREVISTO"
    | "LIBERADO"
    | "EM_FECHAMENTO"
    | "COMPENSADO"
    | "PAGO"
    | "CORTESIA"
    | "CANCELADO",
    AcumuladoProducaoRepasse
  >;

  porProfissional: Array<
    AcumuladoProducaoRepasse & {
      profissionalId: string;
      profissionalNome: string;

      status: Record<
        string,
        number
      >;
    }
  >;

  porProcedimento: Array<
    AcumuladoProducaoRepasse & {
      procedimentoId:
        string | null;

      procedimentoNome:
        string;
    }
  >;

  producoes: Array<{
    id: string;
    areaSistema: string;
    pacienteId: string;
    pacienteNome: string;
    profissionalId: string;
    profissionalNome: string;
    procedimentoId:
      string | null;
    procedimentoNome: string;
    origem: string;
    valorTabela: number;
    valorCobrado: number;
    valorBaseRepasse: number;
    valorRepasse: number;
    valorCustosProfissionais: number;
    valorRepasseLiquido: number;
    statusRepasse: string;
    produzidoEm: string;
    liberadoEm:
      string | null;
    pagoEm:
      string | null;
    fechamentoRepasseId:
      string | null;
  }>;

  fechamentos: {
    total: number;

    itens: Array<{
      id: string;
      numero: number;
      profissionalId: string;
      profissionalNome: string;
      periodoInicio: string;
      periodoFim: string;
      quantidadeProducoes: number;
      valorRepasseBruto: number;
      valorCustosProfissionais: number;
      valorLiquidoPeriodo: number;
      saldoAnterior: number;
      saldoFechamento: number;
      valorPagar: number;
      saldoTransportado: number;
      status: string;
      contaPagarId:
        string | null;
      fechadoEm: string;
      liquidadoEm:
        string | null;
      canceladoEm:
        string | null;
      areasProducoes:
        string[];
      escopoFinanceiro:
        "GLOBAL_PROFISSIONAL";
    }>;

    escopo:
      "GLOBAL_PROFISSIONAL";

    observacao:
      string;
  };

  filtrosAplicados: {
    areaSistema: string;

    periodo: {
      dataInicio: string;
      dataFim: string;
    };

    pacienteId:
      string | null;

    profissionalId:
      string | null;

    procedimento:
      string | null;
  };
}
