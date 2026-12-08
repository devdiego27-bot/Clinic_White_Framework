import api from "./api";

import type {
  CategoriaFinanceira,
  DadosCategoriaFinanceira,
  DadosCriacaoContaPagar,
  DadosEstornoPagamentoPagar,
  DadosRegistroPagamentoPagar,
  FiltrosCategoriasFinanceiras,
  FiltrosContasPagar,
  FornecedorFinanceiro,
  OrigemContaPagar,
  PeriodicidadeFinanceira,
  RespostaCategoriaFinanceira,
  RespostaCategoriasFinanceiras,
  RespostaContasPagar,
  DreGerencial,
  FluxoCaixa,
  PeriodoFinanceiroParametros,
  RespostaCriacaoContaPagar,
  RespostaEstornoPagamentoPagar,
  RespostaFornecedores,
  RespostaRegistroPagamentoPagar,
  ResumoCategoriasFinanceiras,
} from "../types/gestao-financeira";

export interface DadosAtualizacaoContaPagar {
  descricao?: string;
  categoriaId?: string;
  fornecedorId?: string | null;
  dataCompetencia?: string;
  dataEmissao?: string | null;
  valorTotal?: number;
  numeroParcelas?: number;
  primeiroVencimento?: string;
  origem?: OrigemContaPagar;
  periodicidade?: PeriodicidadeFinanceira;
  numeroDocumento?: string | null;
  observacoes?: string | null;
}

export interface RespostaAtualizacaoContaPagar {
  mensagem: string;
  conta: import("../types/gestao-financeira").ContaPagar;
}

export interface RespostaCancelamentoContaPagar {
  mensagem: string;
  conta: import("../types/gestao-financeira").ContaPagar;
}

function calcularResumoCategorias(
  categorias: CategoriaFinanceira[],
): ResumoCategoriasFinanceiras {
  return {
    total: categorias.length,

    ativas: categorias.filter(
      (categoria) => categoria.ativa,
    ).length,

    inativas: categorias.filter(
      (categoria) => !categoria.ativa,
    ).length,

    despesas: categorias.filter(
      (categoria) => categoria.tipo === "DESPESA",
    ).length,

    receitas: categorias.filter(
      (categoria) => categoria.tipo === "RECEITA",
    ).length,

    principais: categorias.filter(
      (categoria) => !categoria.categoriaPaiId,
    ).length,

    subcategorias: categorias.filter(
      (categoria) => Boolean(categoria.categoriaPaiId),
    ).length,
  };
}

function normalizarListaCategorias(
  dados: unknown,
): RespostaCategoriasFinanceiras {
  if (Array.isArray(dados)) {
    const categorias = dados as CategoriaFinanceira[];

    return {
      categorias,
      resumo: calcularResumoCategorias(categorias),
    };
  }

  const objeto = dados as {
    categorias?: CategoriaFinanceira[];
    dados?: CategoriaFinanceira[];
    resumo?: Partial<ResumoCategoriasFinanceiras>;
  };

  const categorias =
    objeto.categorias ??
    objeto.dados ??
    [];

  const resumoCalculado =
    calcularResumoCategorias(categorias);

  return {
    categorias,

    resumo: {
      ...resumoCalculado,
      ...objeto.resumo,
    },
  };
}

function normalizarRespostaCategoria(
  dados: unknown,
  mensagemPadrao: string,
): RespostaCategoriaFinanceira {
  const objeto = dados as {
    mensagem?: string;
    categoria?: CategoriaFinanceira;
    dados?: CategoriaFinanceira;
    id?: string;
  };

  const categoria =
    objeto.categoria ??
    objeto.dados ??
    (dados as CategoriaFinanceira);

  return {
    mensagem:
      objeto.mensagem ??
      mensagemPadrao,

    categoria,
  };
}

export async function obterFluxoCaixa(
  params: PeriodoFinanceiroParametros = {},
): Promise<FluxoCaixa> {
  const resposta =
    await api.get<FluxoCaixa>(
      "/financeiro/fluxo-caixa",
      {
        params,
      },
    );

  return resposta.data;
}

export async function obterDre(
  params: PeriodoFinanceiroParametros = {},
): Promise<DreGerencial> {
  const resposta =
    await api.get<DreGerencial>(
      "/financeiro/dre",
      {
        params,
      },
    );

  return resposta.data;
}

export async function listarContasPagar(
  filtros: FiltrosContasPagar = {},
): Promise<RespostaContasPagar> {
  const resposta =
    await api.get<RespostaContasPagar>(
      "/financeiro/contas-pagar",
      {
        params: filtros,
      },
    );

  return resposta.data;
}

export async function criarContaPagar(
  dados: DadosCriacaoContaPagar,
): Promise<RespostaCriacaoContaPagar> {
  const resposta =
    await api.post<RespostaCriacaoContaPagar>(
      "/financeiro/contas-pagar",
      dados,
    );

  return resposta.data;
}

export async function atualizarContaPagar(
  contaId: string,
  dados: DadosAtualizacaoContaPagar,
): Promise<RespostaAtualizacaoContaPagar> {
  const resposta =
    await api.put<RespostaAtualizacaoContaPagar>(
      `/financeiro/contas-pagar/${contaId}`,
      dados,
    );

  return resposta.data;
}

export async function cancelarContaPagar(
  contaId: string,
): Promise<RespostaCancelamentoContaPagar> {
  const resposta =
    await api.patch<RespostaCancelamentoContaPagar>(
      `/financeiro/contas-pagar/${contaId}/cancelar`,
    );

  return resposta.data;
}

export async function registrarPagamentoParcela(
  parcelaId: string,
  dados: DadosRegistroPagamentoPagar,
): Promise<RespostaRegistroPagamentoPagar> {
  const resposta =
    await api.post<RespostaRegistroPagamentoPagar>(
      `/financeiro/parcelas-pagar/${parcelaId}/pagamentos`,
      dados,
      { headers: { "Idempotency-Key": crypto.randomUUID() } },
    );

  return resposta.data;
}

export async function estornarPagamentoPagar(
  pagamentoId: string,
  dados: DadosEstornoPagamentoPagar,
): Promise<RespostaEstornoPagamentoPagar> {
  const resposta =
    await api.patch<RespostaEstornoPagamentoPagar>(
      `/financeiro/pagamentos-pagar/${pagamentoId}/estornar`,
      dados,
    );

  return resposta.data;
}

export async function listarCategoriasFinanceiras(
  filtros: FiltrosCategoriasFinanceiras = {},
): Promise<RespostaCategoriasFinanceiras> {
  const resposta =
    await api.get<unknown>(
      "/financeiro/categorias",
      {
        params: filtros,
      },
    );

  return normalizarListaCategorias(
    resposta.data,
  );
}

export async function buscarCategoriaFinanceira(
  categoriaId: string,
): Promise<CategoriaFinanceira> {
  const resposta =
    await api.get<unknown>(
      `/financeiro/categorias/${categoriaId}`,
    );

  return normalizarRespostaCategoria(
    resposta.data,
    "Categoria encontrada.",
  ).categoria;
}

export async function criarCategoriaFinanceira(
  dados: DadosCategoriaFinanceira,
): Promise<RespostaCategoriaFinanceira> {
  const resposta =
    await api.post<unknown>(
      "/financeiro/categorias",
      dados,
    );

  return normalizarRespostaCategoria(
    resposta.data,
    "Categoria criada com sucesso.",
  );
}

export async function atualizarCategoriaFinanceira(
  categoriaId: string,
  dados: DadosCategoriaFinanceira,
): Promise<RespostaCategoriaFinanceira> {
  const resposta =
    await api.put<unknown>(
      `/financeiro/categorias/${categoriaId}`,
      dados,
    );

  return normalizarRespostaCategoria(
    resposta.data,
    "Categoria atualizada com sucesso.",
  );
}

export async function alterarStatusCategoriaFinanceira(
  categoriaId: string,
  ativa: boolean,
): Promise<RespostaCategoriaFinanceira> {
  const resposta =
    await api.patch<unknown>(
      `/financeiro/categorias/${categoriaId}/status`,
      {
        ativa,
      },
    );

  return normalizarRespostaCategoria(
    resposta.data,
    ativa
      ? "Categoria ativada com sucesso."
      : "Categoria inativada com sucesso.",
  );
}

export async function excluirCategoriaFinanceira(
  categoriaId: string,
): Promise<void> {
  await api.delete(
    `/financeiro/categorias/${categoriaId}`,
  );
}

export async function listarCategoriasDespesa(): Promise<
  CategoriaFinanceira[]
> {
  const resposta =
    await listarCategoriasFinanceiras();

  return resposta.categorias.filter(
    (categoria) =>
      categoria.tipo === "DESPESA" &&
      categoria.ativa,
  );
}

export async function listarFornecedoresAtivos(): Promise<
  FornecedorFinanceiro[]
> {
  const resposta =
    await api.get<RespostaFornecedores>(
      "/financeiro/fornecedores",
      {
        params: {
          ativo: true,
        },
      },
    );

  return resposta.data.fornecedores;
}
