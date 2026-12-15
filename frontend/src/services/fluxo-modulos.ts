import api from "./api";
import { registroDaArea, registroLegadoDaOutraArea } from "./area-e-forma-pagamento";

// Contratos do pacote "fluxo por módulos" (2026-12-12), consumidos
// exatamente como o backend entregou — ver
// validacao-local/contratos-fluxo-modulos-backend.md.

export interface ProcedimentoBusca {
  id: string;
  nome: string;
  categoria: string | null;
  descricao: string | null;
  valorPadrao: number;
  duracaoMinutos: number;
  areaSistema: string;
  controlaEstoque: boolean;
}

export async function buscarProcedimentosArea(
  busca = "",
  limite = 50,
): Promise<ProcedimentoBusca[]> {
  const resposta = await api.get<{ itens: ProcedimentoBusca[] }>(
    "/procedimentos/busca",
    { params: { busca: busca.trim() || undefined, limite } },
  );
  return resposta.data.itens ?? [];
}

export interface ProfissionalReal {
  id: string;
  nome: string;
  email: string;
  perfil: string;
  profissao: string | null;
  areasPermitidas: string[];
  areaInicial: string | null;
  usuarioLogado: boolean;
  // Sem login também atende/produz e é selecionável (varredura 8).
  acessoSistema?: boolean;
  semLogin?: boolean;
  ehDemo?: boolean;
  podeSerPadrao?: boolean;
  // Registro do profissional escolhido p/ documentos (varredura 9).
  conselhoProfissional?: string | null;
  numeroRegistroProfissional?: string | null;
  ufRegistroProfissional?: string | null;
  especialidadeProfissional?: string | null;
}

export async function listarProfissionaisReais(): Promise<{
  itens: ProfissionalReal[];
  profissionalPadraoId: string | null;
  mensagemVazio: string | null;
}> {
  const resposta = await api.get<{
    itens: ProfissionalReal[];
    profissionalPadraoId: string | null;
    mensagemVazio?: string | null;
  }>("/profissionais");
  const itens = resposta.data.itens ?? [];
  return {
    itens,
    profissionalPadraoId: resposta.data.profissionalPadraoId ?? null,
    mensagemVazio:
      resposta.data.mensagemVazio ??
      (itens.length === 0
        ? "Nenhum profissional ativo atende nesta área. Cadastre um profissional (com ou sem login) em Usuários, com esta área permitida, para ele aparecer aqui."
        : null),
  };
}

export interface FormaPagamentoCadastrada {
  id: string;
  nome: string;
  tipo: string;
  ativo: boolean;
  areaSistema?: string | null;
}

// Sem forma cadastrada ativa, a lista é vazia (varredura 5): Pix/
// Boleto não são inventados. As telas pedem o cadastro em Formas de
// Pagamento. formasPagamentoPadrao fica só como referência de nomes,
// não é mais devolvida como se fosse cadastro da clínica.
export const formasPagamentoPadrao: FormaPagamentoCadastrada[] = [
  { id: "padrao-pix", nome: "Pix", tipo: "PIX", ativo: true },
  { id: "padrao-dinheiro", nome: "Dinheiro", tipo: "DINHEIRO", ativo: true },
  { id: "padrao-cartao-credito", nome: "Cartão de crédito", tipo: "CARTAO_CREDITO", ativo: true },
  { id: "padrao-cartao-debito", nome: "Cartão de débito", tipo: "CARTAO_DEBITO", ativo: true },
  { id: "padrao-boleto", nome: "Boleto", tipo: "BOLETO", ativo: true },
  { id: "padrao-transferencia", nome: "Transferência", tipo: "TRANSFERENCIA", ativo: true },
];

export async function listarFormasPagamentoCadastradas(
  areaTela?: string | null,
): Promise<FormaPagamentoCadastrada[]> {
  try {
    const resposta = await api.get<{ itens: FormaPagamentoCadastrada[] }>(
      "/formas-pagamento",
      { params: { pagina: 1, limite: 100, ativo: true } },
    );
    // Só área da tela + Ambas; forma só da outra área nunca vaza,
    // mesmo se a API devolver tudo.
    const ativas = (resposta.data.itens ?? []).filter(
      (item) =>
        item.ativo &&
        registroDaArea(item.areaSistema, areaTela) &&
        !registroLegadoDaOutraArea(item, areaTela),
    );
    return ativas.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  } catch {
    return [];
  }
}

export interface ProdutoBusca {
  id: string;
  nome: string;
  unidadeMedida: string | null;
  estoqueAtual?: number | string | null;
}

export async function buscarProdutosEstoque(
  busca = "",
): Promise<ProdutoBusca[]> {
  const resposta = await api.get<{
    itens?: ProdutoBusca[];
    dados?: ProdutoBusca[];
  }>("/produtos", {
    params: {
      pagina: 1,
      limite: 50,
      ...(busca.trim() ? { busca: busca.trim() } : {}),
    },
  });
  const itens =
    resposta.data.itens ??
    resposta.data.dados ??
    (Array.isArray(resposta.data)
      ? (resposta.data as unknown as ProdutoBusca[])
      : []);
  return itens;
}

export interface InsumoFichaProcedimento {
  id: string;
  produtoId: string;
  quantidadePrevista: number | string;
  ativo: boolean;
  produto: { id: string; nome: string; unidadeMedida: string | null };
}

export async function listarInsumosProcedimento(
  procedimentoId: string,
): Promise<InsumoFichaProcedimento[]> {
  const resposta = await api.get<{ itens: InsumoFichaProcedimento[] }>(
    `/procedimentos/${procedimentoId}/insumos`,
  );
  return (resposta.data.itens ?? []).filter((item) => item.ativo);
}

export interface ContaReceberResumo {
  id: string;
  descricao: string;
  valorTotal: number;
  numeroParcelas: number;
  status: string;
  formaPagamento: string | null;
  formaPagamentoNome?: string | null;
}

export interface AprovacaoOrcamentoResultado {
  // null = cortesia (desconto de 100%): aprovado sem conta.
  contaReceberGerada?: (ContaReceberResumo & {
    criada: boolean;
    sincronizada: boolean;
    adotada?: boolean;
    contaReutilizada?: boolean;
    origemContaReutilizada?: string | null;
    avisoCobrancaUnica?: string | null;
    idempotente: boolean;
    parcelas: Array<{
      id: string;
      numero: number;
      vencimento: string;
      valor: number;
      valorPago: number;
      status: string;
    }>;
  }) | null;
  [chave: string]: unknown;
}

export interface EdicaoManualAprovacao {
  valorTotal?: number;
  numeroParcelas?: number;
  primeiroVencimento?: string;
  formaPagamento?: string;
  confirmarCobrancaDistinta?: boolean;
}

export async function aprovarOrcamento(
  orcamentoId: string,
  edicao: EdicaoManualAprovacao,
  origem?: string | null,
): Promise<AprovacaoOrcamentoResultado> {
  const rota =
    origem === "PLANO_ODONTOLOGICO_LEGADO"
      ? `/orcamentos/unificados/plano-legado/${orcamentoId}/aprovar`
      : `/orcamentos/${orcamentoId}/aprovar`;
  const resposta = await api.post<AprovacaoOrcamentoResultado>(rota, edicao);
  return resposta.data;
}

export interface ParcelaReceberGestao {
  id: string;
  numero: number;
  vencimento: string;
  valor: number;
  valorPago: number;
  status: string;
  pagamentos?: Array<{
    id: string;
    valor: number;
    dataPagamento: string;
    formaPagamento: string | null;
    formaPagamentoNome?: string | null;
  }>;
}

export interface ContaReceberGestao {
  id: string;
  descricao: string;
  pacienteId: string;
  paciente?: { id: string; nome: string | null } | null;
  valorTotal: number;
  valorPago: number;
  saldo: number;
  status: string;
  formaPagamento: string | null;
  parcelas: ParcelaReceberGestao[];
}

export interface RespostaContasReceberGestao {
  itens: ContaReceberGestao[];
  paginacao: {
    pagina: number;
    limite: number;
    total: number;
    totalPaginas: number;
  };
  resumo: {
    quantidade: number;
    total: number;
    totalRecebido: number;
    totalPendente: number;
    totalVencido: number;
    porStatus: {
      pendentes: number;
      parciais: number;
      pagas: number;
      atrasadas: number;
      canceladas: number;
    };
  };
}

export async function listarContasReceberGestao(params: {
  busca?: string;
  status?: string;
  vencimentoDe?: string;
  vencimentoAte?: string;
  pagina?: number;
  limite?: number;
}): Promise<RespostaContasReceberGestao> {
  const resposta = await api.get<RespostaContasReceberGestao>(
    "/financeiro/contas-receber",
    {
      params: {
        busca: params.busca?.trim() || undefined,
        status: params.status || undefined,
        vencimentoDe: params.vencimentoDe || undefined,
        vencimentoAte: params.vencimentoAte || undefined,
        pagina: params.pagina ?? 1,
        limite: params.limite ?? 50,
      },
    },
  );
  return resposta.data;
}

export async function baixarParcelaReceber(
  parcelaId: string,
  dados: {
    valor: number;
    formaPagamento?: string;
    dataPagamento?: string;
    numeroDocumento?: string;
    observacoes?: string;
  },
) {
  const resposta = await api.post(
    `/financeiro/parcelas-receber/${parcelaId}/pagamentos`,
    dados,
  );
  return resposta.data;
}

export function formatarMoedaFluxo(valor: number | string | null | undefined) {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(Number(valor || 0));
}

// Data de calendário (AAAA-MM-DD ou ISO de meio-dia UTC) sem -1 dia:
// formata em UTC quando não há hora significativa de atendimento.
export function formatarDataCalendario(
  valor: string | null | undefined,
): string {
  if (!valor) return "—";
  const texto = String(valor);
  const data =
    texto.length === 10
      ? new Date(`${texto}T12:00:00Z`)
      : new Date(texto);
  if (Number.isNaN(data.getTime())) return texto;
  return new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC" }).format(data);
}

export function dataCalendarioDeIso(
  valor: string | null | undefined,
): string {
  if (!valor) return "";
  const texto = String(valor);
  if (texto.length === 10) return texto;
  const data = new Date(texto);
  if (Number.isNaN(data.getTime())) return "";
  // Meio-dia UTC = mesmo dia em Brasília; usar componentes UTC evita -1 dia.
  return data.toISOString().slice(0, 10);
}
