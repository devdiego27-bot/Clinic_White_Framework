import type {
  AcumuladoProducaoRepasse,
  OpcoesRelatoriosGerenciais,
  RelatoriosGerenciais as RelatoriosGerenciaisType,
} from "../../types/relatorios-gerenciais";

/**
 * Normaliza o payload de GET /relatorios/gerenciais antes de ele entrar
 * no estado da tela.
 *
 * Causa raiz da tela branca (varredura 4): o backend devolve a chave
 * "evoluçãoMensal" (com acento, relatorios-gerenciais.controller.js)
 * e a tela lê "evolucaoMensal". O useMemo do gráfico fazia
 * relatorio?.evolucaoMensal.map(...) -> TypeError no render e, sem
 * ErrorBoundary, a árvore inteira desmontava (página branca nas duas
 * áreas). Aqui aceitamos as duas grafias e garantimos que toda lista
 * e objeto acessado pela tela (e pela exportação PDF/Excel) exista,
 * para dado ausente virar "sem dados", nunca exceção de render.
 */

type Registro = Record<string, unknown>;

function comoRegistro(valor: unknown): Registro {
  return valor && typeof valor === "object" && !Array.isArray(valor)
    ? (valor as Registro)
    : {};
}

function comoLista<T>(valor: unknown): T[] {
  return Array.isArray(valor) ? (valor as T[]) : [];
}

function comoNumero(valor: unknown): number {
  const numero = Number(valor);
  return Number.isFinite(numero) ? numero : 0;
}

function acumuladoVazio(): AcumuladoProducaoRepasse {
  return {
    quantidade: 0,
    valorCobrado: 0,
    valorBaseRepasse: 0,
    valorRepasse: 0,
    valorCustosProfissionais: 0,
    valorRepasseLiquido: 0,
  };
}

const STATUS_REPASSE = [
  "PREVISTO",
  "LIBERADO",
  "EM_FECHAMENTO",
  "COMPENSADO",
  "PAGO",
  "CORTESIA",
  "CANCELADO",
] as const;

export function normalizarOpcoesRelatorios(
  bruto: unknown,
): OpcoesRelatoriosGerenciais {
  const opcoes = comoRegistro(bruto);

  return {
    pacientes: comoLista(opcoes.pacientes),
    profissionais: comoLista(opcoes.profissionais),
    categoriasFinanceiras: comoLista(opcoes.categoriasFinanceiras),
    procedimentos: comoLista(opcoes.procedimentos),
    statusPacientes: comoLista(opcoes.statusPacientes),
    statusAgendamentos: comoLista(opcoes.statusAgendamentos),
    statusOrcamentos: comoLista(opcoes.statusOrcamentos),
  };
}

export function normalizarRelatorioGerencial(
  bruto: unknown,
): RelatoriosGerenciaisType {
  const dados = comoRegistro(bruto);
  const resumo = comoRegistro(dados.resumo);
  const financeiro = comoRegistro(dados.financeiro);
  const pacientes = comoRegistro(dados.pacientes);
  const agenda = comoRegistro(dados.agenda);
  const orcamentos = comoRegistro(dados.orcamentos);
  const procedimentos = comoRegistro(dados.procedimentos);
  const estoque = comoRegistro(dados.estoque);
  const producao = comoRegistro(dados.producaoRepasses);
  const producaoResumo = comoRegistro(producao.resumo);
  const producaoPorStatus = comoRegistro(producao.porStatus);
  const fechamentos = comoRegistro(producao.fechamentos);

  // Aceita a grafia atual do backend ("evoluçãoMensal") e a esperada
  // pelo tipo ("evolucaoMensal").
  const evolucaoBruta = comoLista<Registro>(
    dados.evolucaoMensal ?? dados["evoluçãoMensal"],
  );

  const porStatus = Object.fromEntries(
    STATUS_REPASSE.map((status) => [
      status,
      {
        ...acumuladoVazio(),
        ...comoRegistro(producaoPorStatus[status]),
      },
    ]),
  ) as RelatoriosGerenciaisType["producaoRepasses"]["porStatus"];

  return {
    ...(dados as Partial<RelatoriosGerenciaisType>),

    geradoEm:
      typeof dados.geradoEm === "string"
        ? dados.geradoEm
        : new Date().toISOString(),

    filtros: {
      dataInicio: "",
      dataFim: "",
      pacienteId: null,
      profissionalId: null,
      categoriaId: null,
      statusPaciente: null,
      statusAgendamento: null,
      procedimento: null,
      limite: 0,
      ...comoRegistro(dados.filtros),
    } as RelatoriosGerenciaisType["filtros"],

    resumo: {
      receitas: comoNumero(resumo.receitas),
      despesas: comoNumero(resumo.despesas),
      resultado: comoNumero(resumo.resultado),
      contasReceberAbertas: comoNumero(resumo.contasReceberAbertas),
      contasPagarAbertas: comoNumero(resumo.contasPagarAbertas),
      novosPacientes: comoNumero(resumo.novosPacientes),
      atendimentos: comoNumero(resumo.atendimentos),
      faltas: comoNumero(resumo.faltas),
      cancelamentos: comoNumero(resumo.cancelamentos),
      taxaComparecimento: comoNumero(resumo.taxaComparecimento),
      totalOrcamentos: comoNumero(resumo.totalOrcamentos),
      valorOrcado: comoNumero(resumo.valorOrcado),
      valorAprovado: comoNumero(resumo.valorAprovado),
      taxaConversaoOrcamentos: comoNumero(
        resumo.taxaConversaoOrcamentos,
      ),
      npsMedio:
        resumo.npsMedio === null || resumo.npsMedio === undefined
          ? null
          : comoNumero(resumo.npsMedio),
      produtosAbaixoMinimo: comoNumero(resumo.produtosAbaixoMinimo),
      valorAtualEstoque: comoNumero(resumo.valorAtualEstoque),
    },

    evolucaoMensal: evolucaoBruta.map((item) => ({
      chave: String(item.chave ?? ""),
      ano: comoNumero(item.ano),
      mes: comoNumero(item.mes),
      receitas: comoNumero(item.receitas),
      despesas: comoNumero(item.despesas),
      resultado: comoNumero(item.resultado),
      novosPacientes: comoNumero(item.novosPacientes),
      atendimentos: comoNumero(item.atendimentos),
    })),

    financeiro: {
      resumo: {
        quantidadeRecebimentos: 0,
        quantidadePagamentos: 0,
        parcelasReceberAbertas: 0,
        parcelasPagarAbertas: 0,
        ...comoRegistro(financeiro.resumo),
      },
      receitasPorForma: comoLista(financeiro.receitasPorForma),
      despesasPorForma: comoLista(financeiro.despesasPorForma),
      despesasPorCategoria: comoLista<Registro>(
        financeiro.despesasPorCategoria,
      ).map((item) => ({
        nome: String(item.nome ?? "Sem categoria"),
        valor: comoNumero(item.valor),
      })),
      despesasPorFornecedor: comoLista(financeiro.despesasPorFornecedor),
      recebimentos: comoLista(financeiro.recebimentos),
      pagamentos: comoLista(financeiro.pagamentos),
      contasReceberAbertas: comoLista(financeiro.contasReceberAbertas),
      contasPagarAbertas: comoLista(financeiro.contasPagarAbertas),
    },

    pacientes: {
      totalNovos: comoNumero(pacientes.totalNovos),
      npsMedio:
        pacientes.npsMedio === null || pacientes.npsMedio === undefined
          ? null
          : comoNumero(pacientes.npsMedio),
      avaliacoesNps: comoNumero(pacientes.avaliacoesNps),
      porStatus: comoLista<Registro>(pacientes.porStatus).map((item) => ({
        nome: String(item.nome ?? ""),
        quantidade: comoNumero(item.quantidade),
      })),
      porClassificacao: comoLista(pacientes.porClassificacao),
      porOrigem: comoLista(pacientes.porOrigem),
      porCidade: comoLista(pacientes.porCidade),
      porResponsavel: comoLista(pacientes.porResponsavel),
      itens: comoLista(pacientes.itens),
    },

    agenda: {
      total: comoNumero(agenda.total),
      atendidos: comoNumero(agenda.atendidos),
      faltas: comoNumero(agenda.faltas),
      cancelados: comoNumero(agenda.cancelados),
      taxaComparecimento: comoNumero(agenda.taxaComparecimento),
      porStatus: comoLista(agenda.porStatus),
      porTipo: comoLista(agenda.porTipo),
      porOrigem: comoLista(agenda.porOrigem),
      porProfissional: comoLista(agenda.porProfissional),
      porProcedimento: comoLista(agenda.porProcedimento),
      itens: comoLista(agenda.itens),
    },

    orcamentos: {
      total: comoNumero(orcamentos.total),
      valorTotal: comoNumero(orcamentos.valorTotal),
      valorAprovado: comoNumero(orcamentos.valorAprovado),
      taxaConversao: comoNumero(orcamentos.taxaConversao),
      porStatus: comoLista(orcamentos.porStatus),
      itens: comoLista(orcamentos.itens),
    },

    procedimentos: {
      totalCatalogados: comoNumero(procedimentos.totalCatalogados),
      ranking: comoLista(procedimentos.ranking),
      observacao: String(procedimentos.observacao ?? ""),
    },

    producaoRepasses: {
      areaSistema:
        producao.areaSistema === "HARMONIZACAO"
          ? "HARMONIZACAO"
          : "ODONTOLOGIA",
      resumo: {
        ...acumuladoVazio(),
        valorPago: 0,
        valorPendente: 0,
        valorCompensado: 0,
        saldoClinicaAposRepasseLiquido: 0,
        ...producaoResumo,
      } as RelatoriosGerenciaisType["producaoRepasses"]["resumo"],
      porStatus,
      porProfissional: comoLista(producao.porProfissional),
      porProcedimento: comoLista(producao.porProcedimento),
      producoes: comoLista(producao.producoes),
      fechamentos: {
        total: comoNumero(fechamentos.total),
        itens: comoLista(fechamentos.itens),
        escopo: "GLOBAL_PROFISSIONAL",
        observacao: String(fechamentos.observacao ?? ""),
      },
      filtrosAplicados: {
        areaSistema: String(producao.areaSistema ?? ""),
        periodo: { dataInicio: "", dataFim: "" },
        pacienteId: null,
        profissionalId: null,
        procedimento: null,
        ...comoRegistro(producao.filtrosAplicados),
      } as RelatoriosGerenciaisType["producaoRepasses"]["filtrosAplicados"],
    },

    estoque: {
      resumo: {
        produtosAtivos: 0,
        quantidadeAtual: 0,
        valorAtual: 0,
        abaixoMinimo: 0,
        proximosVencimento: 0,
        ...comoRegistro(estoque.resumo),
      },
      produtosAbaixoMinimo: comoLista(estoque.produtosAbaixoMinimo),
      produtosProximosVencimento: comoLista(
        estoque.produtosProximosVencimento,
      ),
      produtos: comoLista(estoque.produtos),
      possuiHistoricoMovimentacoes: Boolean(
        estoque.possuiHistoricoMovimentacoes,
      ),
      observacao: String(estoque.observacao ?? ""),
    },
  };
}
