import { Prisma } from "@prisma/client";
import prisma from "../lib/prisma.js";
import { estornarEntradaCompraEstoque, registrarEntradaEstoqueComMetadados } from "../modules/estoque/handlers-movimentacao-estoque.js";
import { converterDataCalendario } from "../utils/data-calendario.js";
import { escopoVisivelNaArea } from "../lib/escopo-area.js";

// Pedido de compra é de uma área: fornecedor/produto de outra área
// (escopo preenchido) não entra; compartilhado (null) entra nas duas.
async function validarEscopoPedido({ areaSistema, fornecedorId, itens }) {
  if (fornecedorId) {
    const fornecedor = await prisma.fornecedor.findUnique({
      where: { id: fornecedorId },
      select: { id: true, ativo: true, areaSistema: true },
    });
    if (!fornecedor || !escopoVisivelNaArea(fornecedor.areaSistema, areaSistema)) {
      throw erro("fornecedor_outra_area", "O fornecedor selecionado pertence à outra área.");
    }
  }
  const produtoIds = [...new Set((itens || []).map((item) => String(item.produtoId)))];
  if (produtoIds.length) {
    const produtos = await prisma.produto.findMany({
      where: { id: { in: produtoIds }, deletedAt: null },
      select: { id: true, nome: true, areaSistema: true },
    });
    const foraDaArea = produtos.find(
      (produto) => !escopoVisivelNaArea(produto.areaSistema, areaSistema),
    );
    if (foraDaArea) {
      throw erro(
        "produto_outra_area",
        `O produto ${foraDaArea.nome} pertence à outra área e não entra neste pedido.`,
      );
    }
    if (produtos.length !== produtoIds.length) {
      throw erro("produto_invalido", "Um dos produtos do pedido não foi encontrado.", 404);
    }
  }
}

// Datas puras do pedido (previsão, vencimento, validade do lote):
// meio-dia UTC, sem -1 dia em America/Sao_Paulo.
const dataPura = (valor, campo) => {
  if (!valor) return null;
  try { return converterDataCalendario(valor); }
  catch { throw erro(`${campo}_invalido`, `Informe uma data válida para ${campo}.`); }
};

// Decimal exato também para texto brasileiro ("10,00" /
// "1.000,00"): Prisma.Decimal("10,00") lança erro e o pedido de
// 1 x R$ 10,00 não fechava em R$ 10,00 (varredura 10). Número JS
// entra pela forma textual curta, nunca pela expansão binária.
const D = (valor, campo = "valor") => {
  try {
    if (typeof valor === "number") return new Prisma.Decimal(String(valor));
    if (typeof valor === "string" && valor.includes(",")) {
      return new Prisma.Decimal(valor.trim().replace(/\./g, "").replace(",", "."));
    }
    return new Prisma.Decimal(valor);
  } catch { throw erro(`${campo}_invalido`, `Informe ${campo} valido.`); }
};
const erro = (codigo, mensagem, statusCode = 422) => Object.assign(new Error(mensagem), { codigo, statusCode });
const positivo = (valor, campo, escala) => {
  const d = D(valor, campo);
  if (d.lte(0) || !d.eq(d.toDecimalPlaces(escala))) throw erro(`${campo}_invalido`, `${campo} deve ser positivo e possuir no maximo ${escala} casas decimais.`);
  return d;
};
const naoNegativo = (valor, campo, escala = 2) => {
  const d = D(valor ?? 0, campo);
  if (d.lt(0) || !d.eq(d.toDecimalPlaces(escala))) throw erro(`${campo}_invalido`, `${campo} deve ser nao negativo.`);
  return d;
};
const incluirPedido = {
  fornecedor: { select: { id: true, nomeFantasia: true, areaSistema: true } },
  criadoPor: { select: { id: true, nome: true } },
  aprovadoPor: { select: { id: true, nome: true } },
  itens: { include: { produto: { select: { id: true, nome: true, controlaValidade: true, categoriaCadastro: { select: { controlaLote: true, controlaValidade: true } } } } }, orderBy: { createdAt: "asc" } },
  contasPagar: { include: { parcelas: { orderBy: { numero: "asc" } } } },
  recebimentos: { include: { contaPagar: { include: { parcelas: { orderBy: { numero: "asc" } } } }, estornadoPor: { select: { id: true, nome: true } }, itens: { include: { pedidoCompraItem: { include: { produto: { select: { id: true, nome: true } } } }, movimentacaoEstoque: true, movimentacaoEstorno: true } } }, orderBy: { recebidoEm: "desc" } },
};

export const validarCondicaoPagamentoCompra = (dados, atual = {}) => {
  const numeroParcelas = Number(dados.numeroParcelas ?? atual.numeroParcelas ?? 1);
  const intervaloParcelasDias = Number(dados.intervaloParcelasDias ?? atual.intervaloParcelasDias ?? 30);
  if (!Number.isInteger(numeroParcelas) || numeroParcelas < 1 || numeroParcelas > 120) throw erro("parcelas_invalidas", "A quantidade de parcelas deve estar entre 1 e 120.");
  if (!Number.isInteger(intervaloParcelasDias) || intervaloParcelasDias < 1 || intervaloParcelasDias > 365) throw erro("intervalo_parcelas_invalido", "O intervalo entre parcelas deve estar entre 1 e 365 dias.");
  const primeiroVencimento = dados.primeiroVencimento ? dataPura(dados.primeiroVencimento, "primeiro_vencimento") : atual.primeiroVencimento || null;
  if (primeiroVencimento && Number.isNaN(primeiroVencimento.getTime())) throw erro("primeiro_vencimento_invalido", "Informe um primeiro vencimento valido.");
  return { numeroParcelas, intervaloParcelasDias, primeiroVencimento };
};

export const gerarParcelasCompra = (valor, quantidade, primeiroVencimento, intervaloDias) => {
  const centavos = Number(D(valor).mul(100).toDecimalPlaces(0).toString());
  const base = Math.floor(centavos / quantidade);
  const resto = centavos - base * quantidade;
  const inicio = new Date(primeiroVencimento || new Date());
  return Array.from({ length: quantidade }, (_, indice) => ({
    numero: indice + 1,
    valor: D(base + (indice < resto ? 1 : 0)).div(100),
    vencimento: new Date(inicio.getTime() + indice * intervaloDias * 86400000),
  }));
};

async function gerarContaPagarRecebimento(tx, { pedido, recebimentoId, completo }) {
  const existente = await tx.contaPagar.findUnique({ where: { recebimentoCompraId: recebimentoId } });
  if (existente) return existente;
  const recebimento = await tx.recebimentoCompra.findUnique({ where: { id: recebimentoId }, include: { itens: true } });
  const brutoRecebimento = recebimento.itens.reduce((s, i) => {
    const itemPedido = pedido.itens.find((item) => item.id === i.pedidoCompraItemId);
    return s.plus(D(i.quantidade).mul(D(itemPedido.valorTotal).div(itemPedido.quantidade)));
  }, D(0));
  const totalItens = D(pedido.subtotal);
  const anteriores = await tx.contaPagar.aggregate({ where: { pedidoCompraId: pedido.id, status: { not: "CANCELADA" } }, _sum: { valorTotal: true } });
  const jaGerado = D(anteriores._sum.valorTotal || 0);
  let valor = completo ? D(pedido.valorTotal).minus(jaGerado) : totalItens.gt(0) ? D(pedido.valorTotal).mul(brutoRecebimento).div(totalItens).toDecimalPlaces(2) : D(0);
  if (jaGerado.plus(valor).gt(pedido.valorTotal)) valor = D(pedido.valorTotal).minus(jaGerado);
  if (valor.lte(0)) return null;
  const categoria = await tx.categoriaFinanceira.findFirst({ where: { tipo: "DESPESA", ativa: true, natureza: "ESTOQUE" }, select: { id: true } });
  const primeiroVencimento = pedido.primeiroVencimento || new Date();
  return tx.contaPagar.create({ data: {
    areaSistema: pedido.areaSistema, categoriaId: categoria?.id || null, fornecedorId: pedido.fornecedorId,
    // Sem código interno na conta: descrição legível para o financeiro.
    descricao: `Compra de materiais — ${pedido.numero}`, dataCompetencia: recebimento.recebidoEm, dataEmissao: pedido.dataPedido,
    valorTotal: valor, numeroParcelas: pedido.numeroParcelas, status: "PENDENTE", origem: "COMPRA",
    numeroDocumento: null, pedidoCompraId: pedido.id, recebimentoCompraId: recebimentoId,
    observacoes: "Gerada automaticamente pelo recebimento do pedido de compra.",
    parcelas: { create: gerarParcelasCompra(valor, pedido.numeroParcelas, primeiroVencimento, pedido.intervaloParcelasDias) },
  } });
}

export function calcularTotaisPedido(itens, descontoPedido = 0, frete = 0) {
  let subtotal = D(0);
  const normalizados = itens.map((item) => {
    const quantidade = positivo(item.quantidade, "quantidade", 3);
    const valorUnitario = naoNegativo(item.valorUnitario, "valorUnitario", 4);
    const desconto = naoNegativo(item.desconto, "desconto");
    const bruto = quantidade.mul(valorUnitario).toDecimalPlaces(2);
    if (desconto.gt(bruto)) throw erro("desconto_item_invalido", "Desconto do item excede seu valor bruto.");
    const valorTotal = bruto.minus(desconto).toDecimalPlaces(2);
    subtotal = subtotal.plus(valorTotal);
    return { produtoId: String(item.produtoId), quantidade, valorUnitario, desconto, valorTotal, observacao: item.observacao || null };
  });
  const desconto = naoNegativo(descontoPedido, "desconto");
  const valorFrete = naoNegativo(frete, "frete");
  if (desconto.gt(subtotal)) throw erro("desconto_pedido_invalido", "Desconto excede o subtotal do pedido.");
  return { itens: normalizados, subtotal: subtotal.toDecimalPlaces(2), desconto, frete: valorFrete, valorTotal: subtotal.minus(desconto).plus(valorFrete).toDecimalPlaces(2) };
}

export async function listarPedidosCompra({ areaSistema, filtros = {} }) {
  return prisma.pedidoCompra.findMany({
    where: { areaSistema, ...(filtros.status ? { status: filtros.status } : {}), ...(filtros.fornecedorId ? { fornecedorId: filtros.fornecedorId } : {}) },
    include: incluirPedido,
    orderBy: { createdAt: "desc" },
  });
}

export async function obterPedidoCompra({ id, areaSistema }) {
  const pedido = await prisma.pedidoCompra.findFirst({ where: { id, areaSistema }, include: incluirPedido });
  if (!pedido) throw erro("pedido_nao_encontrado", "Pedido de compra nao encontrado.", 404);
  return pedido;
}

export async function criarPedidoCompra({ areaSistema, usuario, dados }) {
  if (!Array.isArray(dados.itens) || !dados.itens.length) throw erro("itens_obrigatorios", "Adicione ao menos um item.");
  await validarEscopoPedido({ areaSistema, fornecedorId: dados.fornecedorId, itens: dados.itens });
  const calculo = calcularTotaisPedido(dados.itens, dados.desconto, dados.frete);
  // Número legível (antes era código interno com timestamp):
  // "Pedido 12/12/2026-4831". Pedidos antigos mantêm o número antigo
  // no banco, mas a interface não o exibe como código (ver frontend).
  const hoje = new Date();
  const numero = `Pedido ${hoje.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}-${Math.floor(1000 + Math.random() * 9000)}`;
  const pagamento = validarCondicaoPagamentoCompra(dados);
  return prisma.pedidoCompra.create({ data: {
    numero, areaSistema, fornecedorId: dados.fornecedorId || null, previsaoEntrega: dataPura(dados.previsaoEntrega, "previsao_entrega"),
    observacao: dados.observacao || null, criadoPorId: usuario.id, subtotal: calculo.subtotal, desconto: calculo.desconto, frete: calculo.frete, valorTotal: calculo.valorTotal,
    ...pagamento, itens: { create: calculo.itens },
  }, include: incluirPedido });
}

export async function atualizarPedidoCompra({ id, areaSistema, dados }) {
  const atual = await obterPedidoCompra({ id, areaSistema });
  if (atual.status !== "RASCUNHO") throw erro("pedido_nao_editavel", "Somente pedidos em rascunho podem ser alterados.", 409);
  await validarEscopoPedido({ areaSistema, fornecedorId: dados.fornecedorId, itens: dados.itens });
  const calculo = calcularTotaisPedido(dados.itens, dados.desconto, dados.frete);
  const pagamento = validarCondicaoPagamentoCompra(dados, atual);
  return prisma.$transaction(async (tx) => {
    await tx.pedidoCompraItem.deleteMany({ where: { pedidoCompraId: id } });
    return tx.pedidoCompra.update({ where: { id }, data: { fornecedorId: dados.fornecedorId || null, previsaoEntrega: dataPura(dados.previsaoEntrega, "previsao_entrega"), observacao: dados.observacao || null, subtotal: calculo.subtotal, desconto: calculo.desconto, frete: calculo.frete, valorTotal: calculo.valorTotal, ...pagamento, itens: { create: calculo.itens } }, include: incluirPedido });
  });
}

export async function alterarStatusPedido({ id, areaSistema, usuario, acao }) {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`pedido-compra:${id}`}, 0))`;
    const pedido = await tx.pedidoCompra.findFirst({ where: { id, areaSistema }, include: { itens: true } });
    if (!pedido) throw erro("pedido_nao_encontrado", "Pedido de compra nao encontrado.", 404);
    if (acao === "enviar" && pedido.status === "RASCUNHO") {
      if (!pedido.fornecedorId) throw erro("fornecedor_obrigatorio", "Defina o fornecedor antes de enviar para aprovacao.");
      return tx.pedidoCompra.update({ where: { id }, data: { status: "PENDENTE_APROVACAO" } });
    }
    if (acao === "aprovar" && pedido.status === "PENDENTE_APROVACAO") return tx.pedidoCompra.update({ where: { id }, data: { status: "APROVADO", aprovadoPorId: usuario.id, aprovadoEm: new Date() } });
    if (acao === "cancelar" && ["RASCUNHO", "PENDENTE_APROVACAO", "APROVADO"].includes(pedido.status) && pedido.itens.every((i) => D(i.quantidadeRecebida).eq(0))) return tx.pedidoCompra.update({ where: { id }, data: { status: "CANCELADO", canceladoEm: new Date() } });
    throw erro("transicao_invalida", "A acao nao e permitida no estado atual do pedido.", 409);
  });
}

export async function sugerirReposicao({ areaSistema }) {
  // Mesmo critério/fonte do alerta de estoque baixo (varredura 13):
  // mínimo de Produtos (> 0) e saldo da área <= mínimo, incluindo
  // produto ativo ainda sem saldo operacional (saldo zero).
  const [saldos, produtos] = await Promise.all([
    prisma.produtoEstoque.findMany({ where: { areaSistema, deletedAt: null }, include: { produto: { select: { id: true, nome: true, fornecedorId: true, custoUnitario: true, estoqueMinimo: true, ativo: true, deletedAt: true } } }, orderBy: { produto: { nome: "asc" } } }),
    prisma.produto.findMany({ where: { ativo: true, deletedAt: null, OR: [{ areaSistema: null }, { areaSistema }] }, select: { id: true, nome: true, fornecedorId: true, custoUnitario: true, estoqueMinimo: true }, orderBy: { nome: "asc" } }),
  ]);
  const idsComSaldo = new Set(saldos.map((s) => s.produtoId));
  const linhas = [
    ...saldos
      .filter((s) => s.produto?.ativo !== false && !s.produto?.deletedAt)
      .map((s) => ({ produtoId: s.produtoId, produtoNome: s.produto.nome, fornecedorId: s.produto.fornecedorId, saldoAtual: s.saldoAtual, estoqueMinimo: s.produto.estoqueMinimo ?? s.estoqueMinimo, custoMedio: s.custoMedio, custoUnitario: s.produto.custoUnitario })),
    ...produtos
      .filter((produto) => !idsComSaldo.has(produto.id))
      .map((produto) => ({ produtoId: produto.id, produtoNome: produto.nome, fornecedorId: produto.fornecedorId, saldoAtual: D(0), estoqueMinimo: produto.estoqueMinimo, custoMedio: D(0), custoUnitario: produto.custoUnitario })),
  ];
  return linhas
    .filter((s) => D(s.estoqueMinimo).gt(0) && D(s.saldoAtual).lte(s.estoqueMinimo))
    .sort((a, b) => String(a.produtoNome).localeCompare(String(b.produtoNome), "pt-BR"))
    .map((s) => ({ produtoId: s.produtoId, produtoNome: s.produtoNome, fornecedorId: s.fornecedorId, saldoAtual: s.saldoAtual, estoqueMinimo: s.estoqueMinimo, quantidadeSugerida: Prisma.Decimal.max(D(0), D(s.estoqueMinimo).minus(s.saldoAtual).plus(D("0.001"))).toDecimalPlaces(3), valorUnitario: D(s.custoMedio).gt(0) ? s.custoMedio : s.custoUnitario }));
}

export async function receberPedidoCompra({ id, areaSistema, usuario, chaveIdempotencia, itens }) {
  if (!chaveIdempotencia?.trim()) throw erro("idempotencia_obrigatoria", "Informe a chave de idempotencia.", 400);
  if (!Array.isArray(itens) || !itens.length) throw erro("recebimento_vazio", "Informe os itens recebidos.");
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`pedido-compra:${id}`}, 0))`;
    const repetido = await tx.recebimentoCompra.findUnique({ where: { pedidoCompraId_chaveIdempotencia: { pedidoCompraId: id, chaveIdempotencia } }, include: { itens: true, pedidoCompra: { select: { numero: true } } } });
    if (repetido) return { recebimento: repetido, pedidoId: id, pedidoNumero: repetido.pedidoCompra?.numero || null, idempotente: true };
    const pedido = await tx.pedidoCompra.findFirst({ where: { id, areaSistema }, include: { itens: { include: { produto: { include: { categoriaCadastro: true } } } } } });
    if (!pedido) throw erro("pedido_nao_encontrado", "Pedido de compra nao encontrado.", 404);
    if (!["APROVADO", "PARCIALMENTE_RECEBIDO"].includes(pedido.status)) throw erro("pedido_nao_recebivel", "Pedido nao esta aprovado para recebimento.", 409);
    const recebimento = await tx.recebimentoCompra.create({ data: { pedidoCompraId: id, chaveIdempotencia, areaSistema, criadoPorId: usuario.id } });
    // Entrada nomeada (varredura 13): produto+quantidade que entrou
    // no estoque, para a auditoria do recebimento nunca ficar
    // genérica ("registrou o recebimento de pedido de compra").
    const itensEstoque = [];
    for (const entrada of itens) {
      const item = pedido.itens.find((i) => i.id === entrada.pedidoCompraItemId);
      if (!item) throw erro("item_invalido", "Item nao pertence ao pedido.");
      const lotes = Array.isArray(entrada.lotes) && entrada.lotes.length ? entrada.lotes : [{ quantidade: entrada.quantidade, numeroLote: entrada.numeroLote, dataValidade: entrada.dataValidade }];
      const total = lotes.reduce((acc, lote) => acc.plus(positivo(lote.quantidade, "quantidade", 3)), D(0));
      const pendente = D(item.quantidade).minus(item.quantidadeRecebida);
      if (total.gt(pendente)) throw erro("quantidade_excede_pendente", "Quantidade recebida excede o saldo pendente do item.", 409);
      for (const lote of lotes) {
        const quantidade = positivo(lote.quantidade, "quantidade", 3);
        const resultado = await registrarEntradaEstoqueComMetadados({ prisma: tx, areaSistema, usuario, entrada: { produtoId: item.produtoId, quantidade, custoUnitario: item.valorUnitario, numeroLote: lote.numeroLote, dataValidade: lote.dataValidade, confirmarValidadeVencida: lote.confirmarValidadeVencida === true || entrada.confirmarValidadeVencida === true, observacao: "Recebimento de pedido de compra." } }, { origem: "COMPRA", observacaoPrefixo: "Recebimento de compra" });
        await tx.recebimentoCompraItem.create({ data: { recebimentoCompraId: recebimento.id, pedidoCompraItemId: item.id, quantidade, valorUnitario: item.valorUnitario, numeroLote: lote.numeroLote || null, dataValidade: dataPura(lote.dataValidade, "data_validade"), movimentacaoEstoqueId: resultado.movimentacao.id } });
        itensEstoque.push({ produtoId: item.produtoId, produtoNome: resultado.produtoNome || item.produto?.nome || null, quantidade: quantidade.toString() });
      }
      await tx.pedidoCompraItem.update({ where: { id: item.id }, data: { quantidadeRecebida: { increment: total } } });
    }
    const restantes = await tx.pedidoCompraItem.findMany({ where: { pedidoCompraId: id } });
    const completo = restantes.every((i) => D(i.quantidadeRecebida).gte(i.quantidade));
    await gerarContaPagarRecebimento(tx, { pedido, recebimentoId: recebimento.id, completo });
    await tx.pedidoCompra.update({ where: { id }, data: { status: completo ? "RECEBIDO" : "PARCIALMENTE_RECEBIDO", recebidoEm: completo ? new Date() : null } });
    return { recebimento: await tx.recebimentoCompra.findUnique({ where: { id: recebimento.id }, include: { itens: true, contaPagar: { include: { parcelas: true } } } }), pedidoId: id, pedidoNumero: pedido.numero, idempotente: false, itensEstoque };
  }, { timeout: 30000 });
}

export async function estornarRecebimentoCompra({ pedidoId, recebimentoId, areaSistema, usuario, motivo }) {
  const motivoNormalizado = String(motivo || "").trim();
  if (!motivoNormalizado) throw erro("motivo_estorno_obrigatorio", "Informe o motivo do estorno.");
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`recebimento-compra:${recebimentoId}`}, 0))`;
    const recebimento = await tx.recebimentoCompra.findFirst({
      where: { id: recebimentoId, pedidoCompraId: pedidoId, areaSistema },
      include: { contaPagar: { include: { pagamentos: { where: { estornado: false } } } }, itens: { include: { pedidoCompraItem: { include: { produto: { select: { nome: true } } } }, movimentacaoEstoque: { include: { construtorIaMovimentacaoEstoqueLoteMovimentacaoEstoqueId: true } } } } },
    });
    if (!recebimento) throw erro("recebimento_nao_encontrado", "Recebimento nao encontrado na area ativa.", 404);
    if (recebimento.estornadoEm) throw erro("recebimento_ja_estornado", "Este recebimento ja foi estornado.", 409);
    if (recebimento.contaPagar?.pagamentos.length) throw erro("recebimento_financeiro_pago", "Estorne os pagamentos da conta a pagar antes de estornar este recebimento.", 409);

    const requeridoProduto = new Map();
    const requeridoLote = new Map();
    for (const item of recebimento.itens) {
      if (item.movimentacaoEstoque.estornadaEm) throw erro("movimentacao_recebimento_ja_estornada", "Uma entrada deste recebimento ja foi estornada.", 409);
      requeridoProduto.set(item.pedidoCompraItem.produtoId, (requeridoProduto.get(item.pedidoCompraItem.produtoId) || D(0)).plus(item.quantidade));
      for (const detalhe of item.movimentacaoEstoque.construtorIaMovimentacaoEstoqueLoteMovimentacaoEstoqueId) {
        requeridoLote.set(detalhe.produtoLoteId, (requeridoLote.get(detalhe.produtoLoteId) || D(0)).plus(detalhe.quantidade));
      }
    }
    const [estoques, lotes] = await Promise.all([
      tx.produtoEstoque.findMany({ where: { areaSistema, produtoId: { in: [...requeridoProduto.keys()] }, deletedAt: null } }),
      tx.produtoLote.findMany({ where: { areaSistema, id: { in: [...requeridoLote.keys()] } } }),
    ]);
    if ([...requeridoProduto].some(([produtoId, quantidade]) => !estoques.find((e) => e.produtoId === produtoId)?.saldoAtual.gte(quantidade)) || [...requeridoLote].some(([loteId, quantidade]) => !lotes.find((l) => l.id === loteId)?.saldoAtual.gte(quantidade))) {
      throw erro("recebimento_consumido_nao_estornavel", "Nao e possivel estornar: existem quantidades deste recebimento ja consumidas ou movimentadas.", 409);
    }

    const estornos = [];
    const itensEstoque = [];
    for (const item of [...recebimento.itens].reverse()) {
      const resultado = await estornarEntradaCompraEstoque({ prisma: tx, areaSistema, usuario, entrada: { movimentacaoId: item.movimentacaoEstoqueId, observacao: `Estorno de recebimento de compra: ${motivoNormalizado}` } });
      await tx.recebimentoCompraItem.update({ where: { id: item.id }, data: { movimentacaoEstornoId: resultado.movimentacao.id } });
      await tx.pedidoCompraItem.update({ where: { id: item.pedidoCompraItemId }, data: { quantidadeRecebida: { decrement: item.quantidade } } });
      estornos.push(resultado.movimentacao);
      itensEstoque.push({ produtoId: item.pedidoCompraItem.produtoId, produtoNome: resultado.produtoNome || item.pedidoCompraItem.produto?.nome || null, quantidade: String(item.quantidade) });
    }
    const agora = new Date();
    if (recebimento.contaPagar) {
      await tx.parcelaPagar.updateMany({ where: { contaPagarId: recebimento.contaPagar.id }, data: { status: "CANCELADA" } });
      await tx.contaPagar.update({ where: { id: recebimento.contaPagar.id }, data: { status: "CANCELADA", observacoes: `${recebimento.contaPagar.observacoes || ""}\nCancelada pelo estorno do recebimento em ${agora.toISOString()}: ${motivoNormalizado}`.trim() } });
    }
    await tx.recebimentoCompra.update({ where: { id: recebimento.id }, data: { estornadoEm: agora, estornadoPorId: usuario.id, motivoEstorno: motivoNormalizado } });
    const itensPedido = await tx.pedidoCompraItem.findMany({ where: { pedidoCompraId: pedidoId } });
    const recebidoTotal = itensPedido.some((item) => D(item.quantidadeRecebida).gt(0));
    const completo = itensPedido.every((item) => D(item.quantidadeRecebida).gte(item.quantidade));
    const status = completo ? "RECEBIDO" : recebidoTotal ? "PARCIALMENTE_RECEBIDO" : "APROVADO";
    await tx.pedidoCompra.update({ where: { id: pedidoId }, data: { status, recebidoEm: completo ? new Date() : null } });
    return { recebimentoId, estornadoEm: agora, status, estornos, itensEstoque };
  }, { timeout: 30000 });
}
