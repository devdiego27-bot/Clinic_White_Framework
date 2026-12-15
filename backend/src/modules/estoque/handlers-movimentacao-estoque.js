import { Prisma } from "@prisma/client";

import { registrarHandlerModulo } from "../construtor-ia/runtime/actions-registry.js";
import { executarComAcessoEntreAreas } from "../../lib/contexto-area-requisicao.js";
import { converterDataCalendario } from "../../utils/data-calendario.js";

const ESCALA_QUANTIDADE = 3;
const ESCALA_CUSTO = 4;
const ESCALA_TOTAL = 2;

function erroEstoque(codigo, mensagem, status = 422) {
  const erro = new Error(mensagem);
  erro.codigo = codigo;
  erro.status = status;
  return erro;
}

function decimal(valor, campo) {
  try {
    return new Prisma.Decimal(valor);
  } catch {
    throw erroEstoque("valor_decimal_invalido", `O campo "${campo}" deve possuir um valor decimal valido.`);
  }
}

function decimalComEscala(valor, campo, escala, { positivo = false, naoNegativo = false } = {}) {
  const recebido = decimal(valor, campo);
  const normalizado = recebido.toDecimalPlaces(escala);

  if (!recebido.equals(normalizado)) {
    throw erroEstoque("escala_decimal_invalida", `O campo "${campo}" aceita no maximo ${escala} casas decimais.`);
  }
  if (positivo && normalizado.lessThanOrEqualTo(0)) {
    throw erroEstoque("quantidade_invalida", `O campo "${campo}" deve ser maior que zero.`);
  }
  if (naoNegativo && normalizado.lessThan(0)) {
    throw erroEstoque("valor_negativo_invalido", `O campo "${campo}" nao pode ser negativo.`);
  }

  return normalizado;
}

function textoObrigatorio(valor, campo) {
  const texto = String(valor ?? "").trim();
  if (!texto) {
    throw erroEstoque("campo_obrigatorio", `Informe o campo "${campo}".`);
  }
  return texto;
}

function textoOpcional(valor) {
  const texto = String(valor ?? "").trim();
  return texto || null;
}

function dataOpcional(valor, campo) {
  if (valor === undefined || valor === null || valor === "") return null;
  try {
    // Validade é data pura: "2027-01-01" grava meio-dia UTC, nunca
    // meia-noite UTC (que em America/Sao_Paulo exibe 31/12, -1 dia).
    return converterDataCalendario(valor);
  } catch {
    throw erroEstoque("data_invalida", `O campo "${campo}" deve possuir uma data valida.`);
  }
}

// Saldo reconciliado: se o produto já tem lote com saldo nesta área, a
// movimentação precisa passar pelos lotes, mesmo que a categoria não
// controle lote — senão o saldo da área diverge da soma dos lotes.
async function produtoTemLoteComSaldo(prisma, produtoId, areaSistema) {
  const lote = await prisma.produtoLote.findFirst({
    where: { produtoId, areaSistema, ativo: true, saldoAtual: { gt: 0 } },
  });
  return Boolean(lote);
}

// Saldo inicial/legado sem lote (seed antigo, migração, cadastro
// anterior ao controle de lote): o saldo da área existia, mas a soma
// dos lotes era menor — a baixa automática falhava com "lote
// insuficiente" mesmo havendo saldo. Antes de movimentar, a
// diferença vira um lote identificado ("Saldo anterior" ou o lote
// gravado no cadastro), reconciliando saldo da área = soma dos lotes.
async function reconciliarSaldoComLotes(prisma, { produto, areaSistema, estoque, agora }) {
  if (!estoque) return;
  const controles = controlesLote(produto);
  // Soma inclui lote inativo com saldo: ele já faz parte do saldo da
  // área (entrada no mesmo lote o reativa); contar só ativos criaria
  // um lote "Saldo anterior" duplicando esse saldo.
  const lotes = await prisma.produtoLote.findMany({
    where: { produtoId: produto.id, areaSistema, saldoAtual: { gt: 0 } },
    select: { saldoAtual: true },
  });
  if (!controles.controlaLote && lotes.length === 0) return;
  const saldoArea = decimal(estoque.saldoAtual, "saldoAtual");
  const somaLotes = lotes.reduce(
    (total, lote) => total.plus(decimal(lote.saldoAtual, "saldoAtualLote")),
    decimal(0, "saldoLotes"),
  );
  const diferenca = saldoArea.minus(somaLotes).toDecimalPlaces(ESCALA_QUANTIDADE);
  if (!diferenca.greaterThan(0)) return;
  await registrarEntradaLote(prisma, {
    produtoId: produto.id,
    areaSistema,
    numeroLote: textoOpcional(produto.lote) || "Saldo anterior",
    dataValidade: produto.dataValidade || null,
    quantidade: diferenca,
    custoUnitario: decimal(estoque.custoMedio ?? produto.custoUnitario ?? 0, "custoMedio")
      .toDecimalPlaces(ESCALA_CUSTO),
    agora: agora || new Date(),
  });
}

function validarContexto({ prisma, areaSistema, usuario }) {
  if (!prisma || typeof prisma.$executeRaw !== "function") {
    throw erroEstoque("transacao_obrigatoria", "A movimentacao de estoque exige uma transacao Prisma.", 500);
  }
  if (!areaSistema) {
    throw erroEstoque("area_ativa_obrigatoria", "A area ativa e obrigatoria para movimentar estoque.");
  }
  if (!usuario?.id) {
    throw erroEstoque("usuario_autenticado_obrigatorio", "O usuario autenticado e obrigatorio para movimentar estoque.", 401);
  }
}

function identificarResponsavel(usuario) {
  const nome = String(usuario.nome || usuario.email || "Usuario").trim();
  return `${nome} (${usuario.id})`;
}

async function bloquearProdutoArea(prisma, produtoId, areaSistema) {
  const chave = `estoque:${produtoId}:${areaSistema}`;
  await prisma.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${chave}, 0))`;
}

async function buscarProdutoAtivo(prisma, produtoId, areaSistema = null) {
  const produto = await prisma.produto.findFirst({
    where: { id: produtoId, ativo: true, deletedAt: null },
    select: {
      id: true,
      nome: true,
      areaSistema: true,
      estoqueMinimo: true,
      custoUnitario: true,
      controlaValidade: true,
      lote: true,
      dataValidade: true,
      categoriaCadastro: {
        select: { controlaLote: true, controlaValidade: true },
      },
    },
  });
  if (!produto) {
    throw erroEstoque("produto_ativo_nao_encontrado", "O produto informado nao existe ou esta inativo.", 404);
  }
  // Produto com área definida não movimenta na outra área;
  // "Ambas" (null) movimenta nas duas, com saldo separado.
  if (areaSistema && produto.areaSistema && produto.areaSistema !== areaSistema) {
    throw erroEstoque(
      "produto_outra_area",
      "Este produto pertence à outra área e não pode ser movimentado neste ambiente.",
      422,
    );
  }
  return produto;
}

function controlesLote(produto) {
  const controlaValidade = Boolean(
    produto.controlaValidade || produto.categoriaCadastro?.controlaValidade,
  );
  return {
    controlaValidade,
    controlaLote: Boolean(produto.categoriaCadastro?.controlaLote || controlaValidade),
  };
}

function buscarSaldo(prisma, produtoId, areaSistema) {
  return prisma.produtoEstoque.findFirst({
    where: { produtoId, areaSistema, deletedAt: null },
  });
}

// Nome do produto junto da movimentação devolvida (varredura 13):
// a auditoria e a tela nomeiam produto+quantidade sem nova consulta;
// sem isto a entrada manual auditava "movimentação de estoque"
// genérica, sem dizer qual produto nem quanto.
function comProdutoNome(resultado, produtoNome) {
  if (!produtoNome) return resultado;
  return {
    ...resultado,
    produtoNome,
    movimentacao: resultado.movimentacao
      ? { ...resultado.movimentacao, produtoNome }
      : resultado.movimentacao,
  };
}

function criarMovimentacao(prisma, dados) {
  return prisma.movimentacaoEstoque.create({ data: dados });
}

function custoTotal(quantidade, custo) {
  return quantidade.times(custo).toDecimalPlaces(ESCALA_TOTAL);
}

function criarDetalheLote(prisma, dados) {
  return prisma.movimentacaoEstoqueLote.create({ data: dados });
}

// Lote vencido (varredura 10): decisão — bloqueia por padrão;
// só entra com confirmação explícita (confirmarValidadeVencida),
// registrada na observação da movimentação e na auditoria (o
// middleware grava o corpo da requisição). Validade 2020 sem aviso
// nunca mais entra em silêncio.
export function validarValidadeLote(dataValidade, entrada = {}) {
  if (!dataValidade) return false;
  const hoje = new Date();
  hoje.setUTCHours(0, 0, 0, 0);
  const vencida = new Date(dataValidade).getTime() < hoje.getTime();
  if (vencida && entrada.confirmarValidadeVencida !== true) {
    const erro = erroEstoque(
      "data_validade_vencida",
      "A data de validade deste lote já venceu. Confira a validade; para registrar mesmo assim, confirme explicitamente o lote vencido.",
      422,
    );
    erro.requerConfirmacaoValidadeVencida = true;
    throw erro;
  }
  return vencida;
}

async function recalcularCustoMedioLotes(prisma, produtoId, areaSistema, custoAnterior = null) {
  const lotes = await prisma.produtoLote.findMany({
    where: { produtoId, areaSistema, saldoAtual: { gt: 0 } },
    select: { saldoAtual: true, custoUnitario: true },
  });
  const calculado = calcularCustoMedioLotes(lotes);
  // Custo médio preservado (varredura 10): saldo zerado (baixa
  // parcial que consumiu tudo + pendência) não zera o custo médio
  // — ele é a referência da próxima entrada/reposição.
  if (calculado.equals(0) && custoAnterior && decimal(custoAnterior, "custoMedio").greaterThan(0)) {
    return decimal(custoAnterior, "custoMedio").toDecimalPlaces(ESCALA_CUSTO);
  }
  return calculado;
}

function calcularCustoMedioLotes(lotes) {
  let quantidade = decimal(0, "saldoLotes");
  let valor = decimal(0, "valorLotes");
  for (const lote of lotes) {
    const saldo = decimal(lote.saldoAtual, "saldoAtualLote");
    if (saldo.lessThanOrEqualTo(0)) continue;
    quantidade = quantidade.plus(saldo);
    valor = valor.plus(saldo.times(decimal(lote.custoUnitario, "custoUnitarioLote")));
  }
  return quantidade.equals(0)
    ? decimal(0, "custoMedio")
    : valor.dividedBy(quantidade).toDecimalPlaces(ESCALA_CUSTO);
}

async function registrarEntradaLote(prisma, { produtoId, areaSistema, numeroLote, dataValidade, quantidade, custoUnitario, agora }) {
  const existente = await prisma.produtoLote.findFirst({
    where: { produtoId, areaSistema, numeroLote },
  });
  if (!existente) {
    const lote = await prisma.produtoLote.create({
      data: {
        produtoId,
        areaSistema,
        numeroLote,
        dataValidade,
        saldoAtual: quantidade,
        custoUnitario,
        recebidoEm: agora,
        ultimaMovimentacaoEm: agora,
        ativo: true,
      },
    });
    return { lote, saldoAnterior: decimal(0, "saldoLoteAnterior") };
  }

  if (
    dataValidade &&
    existente.dataValidade &&
    new Date(dataValidade).getTime() !== new Date(existente.dataValidade).getTime()
  ) {
    throw erroEstoque(
      "lote_validade_divergente",
      `O lote ${numeroLote} já existe nesta área com outra data de validade. Confira o lote ou informe um número de lote diferente.`,
      409,
    );
  }
  const saldoAnterior = decimal(existente.saldoAtual, "saldoLoteAnterior");
  const saldoPosterior = saldoAnterior.plus(quantidade).toDecimalPlaces(ESCALA_QUANTIDADE);
  const custoAnterior = decimal(existente.custoUnitario, "custoUnitarioLote");
  const custoPonderado = saldoAnterior.equals(0)
    ? custoUnitario
    : saldoAnterior.times(custoAnterior).plus(quantidade.times(custoUnitario)).dividedBy(saldoPosterior).toDecimalPlaces(ESCALA_CUSTO);
  const lote = await prisma.produtoLote.update({
    where: { id: existente.id },
    data: {
      saldoAtual: saldoPosterior,
      custoUnitario: custoPonderado,
      dataValidade: dataValidade ?? existente.dataValidade,
      ultimaMovimentacaoEm: agora,
      ativo: true,
    },
  });
  return { lote, saldoAnterior };
}

async function selecionarLotesSaida(prisma, { produtoId, areaSistema, numeroLote, quantidade }) {
  const lotes = numeroLote
    ? [await prisma.produtoLote.findFirst({ where: { produtoId, areaSistema, numeroLote, ativo: true } })].filter(Boolean)
    : await prisma.produtoLote.findMany({
      where: { produtoId, areaSistema, ativo: true, saldoAtual: { gt: 0 } },
      orderBy: [
        { dataValidade: { sort: "asc", nulls: "last" } },
        { recebidoEm: "asc" },
        { id: "asc" },
      ],
    });
  if (numeroLote && lotes.length === 0) {
    throw erroEstoque("lote_nao_encontrado", "O lote informado nao existe ou esta inativo na area atual.", 404);
  }

  let restante = quantidade;
  const alocacoes = [];
  for (const lote of lotes) {
    if (restante.equals(0)) break;
    const saldo = decimal(lote.saldoAtual, "saldoAtualLote");
    if (saldo.lessThanOrEqualTo(0)) continue;
    const consumida = Prisma.Decimal.min(saldo, restante).toDecimalPlaces(ESCALA_QUANTIDADE);
    alocacoes.push({ lote, quantidade: consumida, saldoAnterior: saldo });
    restante = restante.minus(consumida);
  }
  if (!restante.equals(0)) {
    throw erroEstoque("estoque_lote_insuficiente", "O saldo dos lotes disponíveis na área ativa é insuficiente para esta saída.", 409);
  }
  return alocacoes;
}

export async function registrarEntradaEstoqueComMetadados(
  contexto,
  { origem = "MANUAL", observacaoPrefixo = null, tipoMovimentacao = "ENTRADA" } = {},
) {
  validarContexto(contexto);
  const { prisma, areaSistema, usuario, entrada = {} } = contexto;
  const produtoId = textoObrigatorio(entrada.produtoId, "produtoId");
  const quantidade = decimalComEscala(entrada.quantidade, "quantidade", ESCALA_QUANTIDADE, { positivo: true });
  const custoUnitario = decimalComEscala(entrada.custoUnitario, "custoUnitario", ESCALA_CUSTO, { naoNegativo: true });

  await bloquearProdutoArea(prisma, produtoId, areaSistema);
  const produto = await buscarProdutoAtivo(prisma, produtoId, areaSistema);
  const controles = controlesLote(produto);
  const numeroLote = controles.controlaLote
    ? textoObrigatorio(entrada.numeroLote, "numeroLote")
    : textoOpcional(entrada.numeroLote);
  const dataValidade = controles.controlaValidade
    ? dataOpcional(entrada.dataValidade, "dataValidade")
    : dataOpcional(entrada.dataValidade, "dataValidade");
  if (controles.controlaValidade && !dataValidade) {
    throw erroEstoque("data_validade_obrigatoria", "Informe a data de validade do produto controlado por validade.");
  }
  const validadeVencidaConfirmada = validarValidadeLote(dataValidade, entrada);
  if (!numeroLote && await produtoTemLoteComSaldo(prisma, produtoId, areaSistema)) {
    throw erroEstoque(
      "numero_lote_obrigatorio",
      "Este produto já tem saldo em lotes nesta área: informe o número do lote da entrada para o saldo continuar reconciliado com os lotes.",
    );
  }
  let estoque = await buscarSaldo(prisma, produtoId, areaSistema);
  const agora = new Date();
  await reconciliarSaldoComLotes(prisma, { produto, areaSistema, estoque, agora });
  // Lote informado na entrada/compra sempre vira lote de verdade, mesmo
  // se a categoria do produto não estiver marcada como "controla lote":
  // antes o número ficava só como texto na movimentação e a tela de
  // Lotes permanecia zerada.
  const entradaLote = controles.controlaLote || numeroLote
    ? await registrarEntradaLote(prisma, { produtoId, areaSistema, numeroLote, dataValidade, quantidade, custoUnitario, agora })
    : null;

  if (!estoque) {
    estoque = await prisma.produtoEstoque.create({
      data: {
        produtoId,
        areaSistema,
        saldoAtual: decimal(0, "saldoAtual"),
        estoqueMinimo: decimalComEscala(produto.estoqueMinimo, "estoqueMinimo", ESCALA_QUANTIDADE, { naoNegativo: true }),
        custoMedio: custoUnitario,
        ultimaMovimentacaoEm: null,
      },
    });
  }

  const saldoAnterior = decimal(estoque.saldoAtual, "saldoAtual");
  const saldoPosterior = saldoAnterior.plus(quantidade).toDecimalPlaces(ESCALA_QUANTIDADE);
  const custoAnterior = decimal(estoque.custoMedio, "custoMedio");
  const custoMedio = entradaLote
    ? await recalcularCustoMedioLotes(prisma, produtoId, areaSistema, custoAnterior)
    : saldoAnterior.equals(0)
      ? custoUnitario
      : saldoAnterior.times(custoAnterior).plus(quantidade.times(custoUnitario)).dividedBy(saldoPosterior).toDecimalPlaces(ESCALA_CUSTO);

  const estoqueAtualizado = await prisma.produtoEstoque.update({
    where: { id: estoque.id },
    data: { saldoAtual: saldoPosterior, custoMedio, ultimaMovimentacaoEm: agora },
  });
  const movimentacao = await criarMovimentacao(prisma, {
    produtoId,
    areaSistema,
    tipoMovimentacao,
    quantidade,
    saldoAnterior,
    saldoPosterior,
    custoUnitario,
    custoTotal: custoTotal(quantidade, custoUnitario),
    numeroLote,
    dataValidade,
    origem,
    responsavel: identificarResponsavel(usuario),
    observacao: [
      observacaoPrefixo,
      textoOpcional(entrada.observacao),
      validadeVencidaConfirmada
        ? "Lote com validade vencida registrado com confirmação explícita."
        : null,
    ].filter(Boolean).join(" - ") || null,
    movimentacaoOrigemId: null,
    estornadaEm: null,
  });

  let detalhesLote = [];
  if (entradaLote) {
    const saldoLotePosterior = decimal(entradaLote.lote.saldoAtual, "saldoLotePosterior");
    detalhesLote = [await criarDetalheLote(prisma, {
      movimentacaoEstoqueId: movimentacao.id,
      produtoLoteId: entradaLote.lote.id,
      quantidade,
      custoUnitario,
      custoTotal: custoTotal(quantidade, custoUnitario),
      saldoLoteAnterior: entradaLote.saldoAnterior,
      saldoLotePosterior,
      areaSistema,
    })];
  }

  return comProdutoNome({ estoque: estoqueAtualizado, movimentacao, detalhesLote }, produto.nome);
}

export function registrarEntradaEstoque(contexto) {
  return registrarEntradaEstoqueComMetadados(contexto);
}

async function registrarSaidaEstoqueComMetadados(
  contexto,
  { tipoMovimentacao = "SAIDA", origem = "MANUAL" } = {},
) {
  validarContexto(contexto);
  const { prisma, areaSistema, usuario, entrada = {} } = contexto;
  const produtoId = textoObrigatorio(entrada.produtoId, "produtoId");
  const quantidade = decimalComEscala(entrada.quantidade, "quantidade", ESCALA_QUANTIDADE, { positivo: true });

  await bloquearProdutoArea(prisma, produtoId, areaSistema);
  const produto = await buscarProdutoAtivo(prisma, produtoId, areaSistema);
  const controles = controlesLote(produto);
  const estoque = await buscarSaldo(prisma, produtoId, areaSistema);
  if (!estoque) throw erroEstoque("produto_estoque_nao_encontrado", "Não existe saldo operacional para este produto na área ativa.", 404);

  const saldoAnterior = decimal(estoque.saldoAtual, "saldoAtual");
  const numeroLote = textoOpcional(entrada.numeroLote);
  const usaLotes = controles.controlaLote || Boolean(numeroLote)
    || await produtoTemLoteComSaldo(prisma, produtoId, areaSistema);
  if (usaLotes) {
    await reconciliarSaldoComLotes(prisma, { produto, areaSistema, estoque });
  }
  const alocacoes = usaLotes
    ? await selecionarLotesSaida(prisma, { produtoId, areaSistema, numeroLote, quantidade })
    : [];
  if (saldoAnterior.lessThan(quantidade)) {
    throw erroEstoque(
      "estoque_insuficiente",
      `Estoque insuficiente para ${produto.nome || produtoId}: saldo disponível ${saldoAnterior.toString()}, quantidade necessária ${quantidade.toString()}.`,
      409,
    );
  }
  const saldoPosterior = saldoAnterior.minus(quantidade).toDecimalPlaces(ESCALA_QUANTIDADE);
  let custoMedio = decimal(estoque.custoMedio, "custoMedio").toDecimalPlaces(ESCALA_CUSTO);
  const agora = new Date();
  let totalEfetivo = custoTotal(quantidade, custoMedio);
  if (usaLotes) {
    totalEfetivo = decimal(0, "custoTotal");
    for (const alocacao of alocacoes) {
      const saldoPosteriorLote = alocacao.saldoAnterior.minus(alocacao.quantidade).toDecimalPlaces(ESCALA_QUANTIDADE);
      alocacao.saldoPosterior = saldoPosteriorLote;
      alocacao.custoUnitario = decimal(alocacao.lote.custoUnitario, "custoUnitarioLote").toDecimalPlaces(ESCALA_CUSTO);
      alocacao.custoTotal = custoTotal(alocacao.quantidade, alocacao.custoUnitario);
      totalEfetivo = totalEfetivo.plus(alocacao.custoTotal);
      await prisma.produtoLote.update({
        where: { id: alocacao.lote.id },
        data: { saldoAtual: saldoPosteriorLote, ultimaMovimentacaoEm: agora },
      });
    }
    totalEfetivo = totalEfetivo.toDecimalPlaces(ESCALA_TOTAL);
    custoMedio = await recalcularCustoMedioLotes(prisma, produtoId, areaSistema, custoMedio);
  }
  const custoUnitarioMovimentacao = usaLotes
    ? totalEfetivo.dividedBy(quantidade).toDecimalPlaces(ESCALA_CUSTO)
    : custoMedio;
  const estoqueAtualizado = await prisma.produtoEstoque.update({
    where: { id: estoque.id },
    data: { saldoAtual: saldoPosterior, custoMedio, ultimaMovimentacaoEm: agora },
  });
  const movimentacao = await criarMovimentacao(prisma, {
    produtoId,
    areaSistema,
    tipoMovimentacao,
    quantidade,
    saldoAnterior,
    saldoPosterior,
    custoUnitario: custoUnitarioMovimentacao,
    custoTotal: totalEfetivo,
    numeroLote: numeroLote || (alocacoes.length === 1 ? alocacoes[0].lote.numeroLote : null),
    dataValidade: alocacoes.length === 1 ? alocacoes[0].lote.dataValidade : null,
    origem,
    responsavel: identificarResponsavel(usuario),
    observacao: textoOpcional(entrada.observacao),
    movimentacaoOrigemId: null,
    estornadaEm: null,
  });
  const detalhesLote = [];
  for (const alocacao of alocacoes) {
    detalhesLote.push(await criarDetalheLote(prisma, {
      movimentacaoEstoqueId: movimentacao.id,
      produtoLoteId: alocacao.lote.id,
      quantidade: alocacao.quantidade,
      custoUnitario: alocacao.custoUnitario,
      custoTotal: alocacao.custoTotal,
      saldoLoteAnterior: alocacao.saldoAnterior,
      saldoLotePosterior: alocacao.saldoPosterior,
      areaSistema,
    }));
  }
  return comProdutoNome({ estoque: estoqueAtualizado, movimentacao, detalhesLote }, produto.nome);
}

export function registrarSaidaEstoque(contexto) {
  return registrarSaidaEstoqueComMetadados(contexto);
}

export function registrarConsumoProdutoEstoque(contexto) {
  return registrarSaidaEstoqueComMetadados(contexto, {
    tipoMovimentacao: "CONSUMO",
    origem: "PROCEDIMENTO",
  });
}

export async function ajustarInventarioEstoque(contexto) {
  validarContexto(contexto);
  const { prisma, areaSistema, usuario, entrada = {} } = contexto;
  const produtoId = textoObrigatorio(entrada.produtoId, "produtoId");
  const quantidadeFisica = decimalComEscala(entrada.quantidadeFisica, "quantidadeFisica", ESCALA_QUANTIDADE, { naoNegativo: true });
  const observacao = textoObrigatorio(entrada.observacao, "observacao");
  const custoInformado = entrada.custoUnitario === undefined || entrada.custoUnitario === null || entrada.custoUnitario === ""
    ? null
    : decimalComEscala(entrada.custoUnitario, "custoUnitario", ESCALA_CUSTO, { naoNegativo: true });

  await bloquearProdutoArea(prisma, produtoId, areaSistema);
  const produto = await buscarProdutoAtivo(prisma, produtoId, areaSistema);
  const controles = controlesLote(produto);
  // Produto novo (sem saldo operacional) também ajusta: o saldo
  // nasce zerado aqui e a contagem física vira a movimentação —
  // antes era 404 e o ajuste positivo era impossível (varredura 5).
  let estoque = await buscarSaldo(prisma, produtoId, areaSistema);
  const agora = new Date();
  if (!estoque) {
    estoque = await prisma.produtoEstoque.create({
      data: {
        produtoId,
        areaSistema,
        saldoAtual: decimal(0, "saldoAtual"),
        estoqueMinimo: decimalComEscala(produto.estoqueMinimo, "estoqueMinimo", ESCALA_QUANTIDADE, { naoNegativo: true }),
        custoMedio: custoInformado ?? decimal(produto.custoUnitario ?? 0, "custoUnitario").toDecimalPlaces(ESCALA_CUSTO),
        ultimaMovimentacaoEm: null,
      },
    });
  }

  const saldoAnterior = decimal(estoque.saldoAtual, "saldoAtual");
  if (saldoAnterior.equals(quantidadeFisica)) {
    throw erroEstoque("estoque_sem_divergencia", "O saldo fisico informado e igual ao saldo atual.", 409);
  }
  const diferenca = quantidadeFisica.minus(saldoAnterior);
  const quantidade = diferenca.absoluteValue().toDecimalPlaces(ESCALA_QUANTIDADE);
  const custoMedioAnterior = decimal(estoque.custoMedio, "custoMedio").toDecimalPlaces(ESCALA_CUSTO);
  const custoAjuste = custoInformado ?? custoMedioAnterior;

  const temLoteComSaldo = await produtoTemLoteComSaldo(prisma, produtoId, areaSistema);
  const numeroLoteInformado = textoOpcional(entrada.numeroLote);
  const usaLotes = controles.controlaLote || temLoteComSaldo || Boolean(numeroLoteInformado);
  if (usaLotes) {
    await reconciliarSaldoComLotes(prisma, { produto, areaSistema, estoque, agora });
  }

  // Soma atual dos lotes: o ajuste leva a soma dos lotes à contagem
  // física (deltaLotes), mesmo se ela divergia do saldo da área —
  // no fim, saldo da área = soma dos lotes = físico contado.
  let somaLotes = decimal(0, "somaLotes");
  if (usaLotes) {
    const lotes = await prisma.produtoLote.findMany({
      where: { produtoId, areaSistema, saldoAtual: { gt: 0 } },
      select: { saldoAtual: true },
    });
    somaLotes = lotes.reduce(
      (total, lote) => total.plus(decimal(lote.saldoAtual, "saldoAtualLote")),
      decimal(0, "somaLotes"),
    );
  }
  const deltaLotes = usaLotes
    ? quantidadeFisica.minus(somaLotes).toDecimalPlaces(ESCALA_QUANTIDADE)
    : decimal(0, "deltaLotes");

  const detalhesLote = [];
  if (usaLotes && deltaLotes.greaterThan(0)) {
    // Ajuste positivo completo: lote explícito sempre; validade
    // explícita e não vencida quando o produto controla validade.
    // Nada de lote genérico "AJUSTE DE INVENTÁRIO" sem validade.
    if (!numeroLoteInformado) {
      throw erroEstoque(
        "numero_lote_obrigatorio",
        "Informe o número do lote do ajuste positivo para o saldo ficar reconciliado com os lotes.",
      );
    }
    const dataValidade = dataOpcional(entrada.dataValidade, "dataValidade");
    if (controles.controlaValidade && !dataValidade) {
      throw erroEstoque(
        "data_validade_obrigatoria",
        "Produto controlado por validade: informe o lote e a data de validade do ajuste positivo.",
      );
    }
    validarValidadeLote(dataValidade, entrada);
    const entradaLote = await registrarEntradaLote(prisma, {
      produtoId, areaSistema, numeroLote: numeroLoteInformado, dataValidade,
      quantidade: deltaLotes, custoUnitario: custoAjuste, agora,
    });
    detalhesLote.push({
      produtoLoteId: entradaLote.lote.id,
      quantidade: deltaLotes,
      custoUnitario: custoAjuste,
      saldoLoteAnterior: entradaLote.saldoAnterior,
      saldoLotePosterior: decimal(entradaLote.lote.saldoAtual, "saldoLotePosterior"),
      numeroLote: entradaLote.lote.numeroLote,
      dataValidade: entradaLote.lote.dataValidade,
    });
  } else if (usaLotes && deltaLotes.lessThan(0)) {
    const alocacoes = await selecionarLotesSaida(prisma, {
      produtoId, areaSistema,
      numeroLote: diferenca.lessThan(0) ? numeroLoteInformado : null,
      quantidade: deltaLotes.absoluteValue(),
    });
    for (const alocacao of alocacoes) {
      const saldoPosteriorLote = alocacao.saldoAnterior.minus(alocacao.quantidade).toDecimalPlaces(ESCALA_QUANTIDADE);
      await prisma.produtoLote.update({
        where: { id: alocacao.lote.id },
        data: { saldoAtual: saldoPosteriorLote, ultimaMovimentacaoEm: agora },
      });
      detalhesLote.push({
        produtoLoteId: alocacao.lote.id,
        quantidade: alocacao.quantidade,
        custoUnitario: decimal(alocacao.lote.custoUnitario, "custoUnitarioLote").toDecimalPlaces(ESCALA_CUSTO),
        saldoLoteAnterior: alocacao.saldoAnterior,
        saldoLotePosterior: saldoPosteriorLote,
        numeroLote: alocacao.lote.numeroLote,
        dataValidade: alocacao.lote.dataValidade,
      });
    }
  }

  const custoMedio = usaLotes
    ? await recalcularCustoMedioLotes(prisma, produtoId, areaSistema, custoMedioAnterior)
    : custoMedioAnterior;
  const estoqueAtualizado = await prisma.produtoEstoque.update({
    where: { id: estoque.id },
    data: { saldoAtual: quantidadeFisica, custoMedio, ultimaMovimentacaoEm: agora },
  });
  const movimentacao = await criarMovimentacao(prisma, {
    produtoId,
    areaSistema,
    tipoMovimentacao: diferenca.isPositive() ? "AJUSTE_POSITIVO" : "AJUSTE_NEGATIVO",
    quantidade,
    saldoAnterior,
    saldoPosterior: quantidadeFisica,
    custoUnitario: custoAjuste,
    custoTotal: custoTotal(quantidade, custoAjuste),
    numeroLote: detalhesLote.length === 1 ? detalhesLote[0].numeroLote : numeroLoteInformado,
    dataValidade: detalhesLote.length === 1 ? detalhesLote[0].dataValidade : dataOpcional(entrada.dataValidade, "dataValidade"),
    origem: "INVENTARIO",
    responsavel: identificarResponsavel(usuario),
    observacao,
    movimentacaoOrigemId: null,
    estornadaEm: null,
  });
  const detalhes = [];
  for (const detalhe of detalhesLote) {
    detalhes.push(await criarDetalheLote(prisma, {
      movimentacaoEstoqueId: movimentacao.id,
      produtoLoteId: detalhe.produtoLoteId,
      quantidade: detalhe.quantidade,
      custoUnitario: detalhe.custoUnitario,
      custoTotal: custoTotal(detalhe.quantidade, detalhe.custoUnitario),
      saldoLoteAnterior: detalhe.saldoLoteAnterior,
      saldoLotePosterior: detalhe.saldoLotePosterior,
      areaSistema,
    }));
  }
  return comProdutoNome({ estoque: estoqueAtualizado, movimentacao, detalhesLote: detalhes }, produto.nome);
}

function saldoAposEstorno(tipo, saldoAtual, quantidade) {
  if (["ENTRADA", "AJUSTE_POSITIVO", "SALDO_INICIAL", "TRANSFERENCIA_ENTRADA"].includes(tipo)) {
    if (saldoAtual.lessThan(quantidade)) {
      throw erroEstoque("estoque_insuficiente_para_estorno", "O estorno deixaria o saldo da area ativo negativo.", 409);
    }
    return saldoAtual.minus(quantidade).toDecimalPlaces(ESCALA_QUANTIDADE);
  }
  if (["SAIDA", "CONSUMO", "AJUSTE_NEGATIVO", "TRANSFERENCIA_SAIDA"].includes(tipo)) {
    return saldoAtual.plus(quantidade).toDecimalPlaces(ESCALA_QUANTIDADE);
  }
  throw erroEstoque("tipo_movimentacao_nao_estornavel", "Esta movimentacao nao pode ser estornada.", 409);
}

function custoMedioAposEstorno(original, estoque, saldoPosterior) {
  const custoAtual = decimal(estoque.custoMedio, "custoMedio").toDecimalPlaces(ESCALA_CUSTO);
  if (!["ENTRADA", "SALDO_INICIAL"].includes(original.tipoMovimentacao)) return custoAtual;
  // Saldo zerado preserva o último custo médio (varredura 10).
  if (saldoPosterior.equals(0)) return custoAtual;

  const saldoAtual = decimal(estoque.saldoAtual, "saldoAtual");
  const quantidade = decimal(original.quantidade, "quantidade");
  const custoEntrada = decimal(original.custoUnitario, "custoUnitario");
  const valorAnterior = saldoAtual.times(custoAtual).minus(quantidade.times(custoEntrada));
  if (valorAnterior.lessThan(0)) {
    throw erroEstoque("custo_medio_nao_reconstituivel", "Nao foi possivel reconstituir com seguranca o custo medio anterior.", 409);
  }
  return valorAnterior.dividedBy(saldoPosterior).toDecimalPlaces(ESCALA_CUSTO);
}

async function estornarMovimentacaoEstoqueComPolitica(
  contexto,
  { exigirUltimaMovimentacao = true } = {},
) {
  validarContexto(contexto);
  const { prisma, areaSistema, usuario, entrada = {} } = contexto;
  const movimentacaoId = textoObrigatorio(entrada.movimentacaoId, "movimentacaoId");
  const observacao = textoObrigatorio(entrada.observacao, "observacao");
  const referencia = await prisma.movimentacaoEstoque.findFirst({
    where: { id: movimentacaoId, areaSistema },
  });
  if (!referencia) throw erroEstoque("movimentacao_nao_encontrada", "A movimentacao nao existe na area ativa.", 404);

  await bloquearProdutoArea(prisma, referencia.produtoId, areaSistema);
  const [original, ultima, estoque, lotesProduto] = await Promise.all([
    prisma.movimentacaoEstoque.findFirst({
      where: { id: movimentacaoId, areaSistema },
      include: {
        construtorIaMovimentacaoEstoqueLoteMovimentacaoEstoqueId: {
          where: { areaSistema },
          orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        },
      },
    }),
    prisma.movimentacaoEstoque.findFirst({
      where: { produtoId: referencia.produtoId, areaSistema },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    }),
    buscarSaldo(prisma, referencia.produtoId, areaSistema),
    prisma.produtoLote.findMany({
      where: { produtoId: referencia.produtoId, areaSistema },
    }),
  ]);
  if (!original) throw erroEstoque("movimentacao_nao_encontrada", "A movimentacao nao existe na area ativa.", 404);
  if (original.tipoMovimentacao === "ESTORNO") throw erroEstoque("estorno_de_estorno_bloqueado", "Uma movimentacao de estorno nao pode ser estornada.", 409);
  if (original.estornadaEm) throw erroEstoque("movimentacao_ja_estornada", "Esta movimentacao ja foi estornada.", 409);

  if (exigirUltimaMovimentacao && (!ultima || ultima.id !== original.id)) {
    throw erroEstoque("estorno_apenas_ultima_movimentacao", "Por seguranca, somente a movimentacao operacional mais recente do produto pode ser estornada.", 409);
  }

  if (!estoque) throw erroEstoque("produto_estoque_nao_encontrado", "Não existe saldo operacional para a movimentação.", 404);
  const saldoAnterior = decimal(estoque.saldoAtual, "saldoAtual");
  const quantidade = decimalComEscala(original.quantidade, "quantidade", ESCALA_QUANTIDADE, { positivo: true });
  const saldoPosterior = saldoAposEstorno(original.tipoMovimentacao, saldoAnterior, quantidade);
  const detalhesOriginais = original.construtorIaMovimentacaoEstoqueLoteMovimentacaoEstoqueId;
  const agora = new Date();
  const detalhesEstorno = [];
  const lotesPorId = new Map(lotesProduto.map((lote) => [lote.id, lote]));
  const saldosPosterioresPorLote = new Map();
  for (const detalhe of detalhesOriginais) {
    const lote = lotesPorId.get(detalhe.produtoLoteId);
    if (!lote) {
      throw erroEstoque("lote_original_nao_encontrado", "Um lote da movimentacao original nao existe na area ativa.", 409);
    }
    const saldoLoteAnterior = decimal(lote.saldoAtual, "saldoLoteAnterior");
    const quantidadeLote = decimalComEscala(detalhe.quantidade, "quantidadeLote", ESCALA_QUANTIDADE, { positivo: true });
    const estornaEntrada = ["ENTRADA", "AJUSTE_POSITIVO", "SALDO_INICIAL", "TRANSFERENCIA_ENTRADA"].includes(original.tipoMovimentacao);
    if (estornaEntrada && saldoLoteAnterior.lessThan(quantidadeLote)) {
      throw erroEstoque("estoque_lote_insuficiente_para_estorno", "O estorno deixaria um lote da entrada com saldo negativo.", 409);
    }
    const saldoLotePosterior = estornaEntrada
      ? saldoLoteAnterior.minus(quantidadeLote).toDecimalPlaces(ESCALA_QUANTIDADE)
      : saldoLoteAnterior.plus(quantidadeLote).toDecimalPlaces(ESCALA_QUANTIDADE);
    saldosPosterioresPorLote.set(lote.id, saldoLotePosterior);
    detalhesEstorno.push({
      produtoLoteId: lote.id,
      quantidade: quantidadeLote,
      custoUnitario: decimal(detalhe.custoUnitario, "custoUnitarioLote").toDecimalPlaces(ESCALA_CUSTO),
      custoTotal: decimal(detalhe.custoTotal, "custoTotalLote").toDecimalPlaces(ESCALA_TOTAL),
      saldoLoteAnterior,
      saldoLotePosterior,
    });
  }
  const custoMedioLotesEstorno = detalhesOriginais.length > 0
    ? calcularCustoMedioLotes(lotesProduto.map((lote) => ({
      ...lote,
      saldoAtual: saldosPosterioresPorLote.get(lote.id) ?? lote.saldoAtual,
    })))
    : null;
  // Saldo zerado no estorno preserva o último custo médio.
  const custoMedio = custoMedioLotesEstorno
    ? (custoMedioLotesEstorno.equals(0)
      ? decimal(estoque.custoMedio, "custoMedio").toDecimalPlaces(ESCALA_CUSTO)
      : custoMedioLotesEstorno)
    : custoMedioAposEstorno(original, estoque, saldoPosterior);
  const custoUnitario = original.custoUnitario === null ? null : decimal(original.custoUnitario, "custoUnitario").toDecimalPlaces(ESCALA_CUSTO);

  const atualizacoesLotes = detalhesEstorno.map((detalhe) => {
    const lote = lotesPorId.get(detalhe.produtoLoteId);
    return prisma.produtoLote.update({
      where: { id: detalhe.produtoLoteId },
      data: {
        saldoAtual: detalhe.saldoLotePosterior,
        ultimaMovimentacaoEm: agora,
        ativo: ["ENTRADA", "AJUSTE_POSITIVO", "SALDO_INICIAL", "TRANSFERENCIA_ENTRADA"].includes(original.tipoMovimentacao) ? lote.ativo : true,
      },
    });
  });
  const [estoqueAtualizado, , movimentacao] = await Promise.all([
    prisma.produtoEstoque.update({
      where: { id: estoque.id },
      data: { saldoAtual: saldoPosterior, custoMedio, ultimaMovimentacaoEm: agora },
    }),
    prisma.movimentacaoEstoque.update({
      where: { id: original.id },
      data: { estornadaEm: agora },
    }),
    criarMovimentacao(prisma, {
      produtoId: original.produtoId,
      areaSistema,
      tipoMovimentacao: "ESTORNO",
      quantidade,
      saldoAnterior,
      saldoPosterior,
      custoUnitario,
      custoTotal: detalhesOriginais.length > 0 && original.custoTotal !== null
        ? decimal(original.custoTotal, "custoTotal").toDecimalPlaces(ESCALA_TOTAL)
        : custoUnitario === null ? null : custoTotal(quantidade, custoUnitario),
      numeroLote: original.numeroLote,
      dataValidade: original.dataValidade,
      origem: "ESTORNO",
      responsavel: identificarResponsavel(usuario),
      observacao,
      movimentacaoOrigemId: original.id,
      estornadaEm: null,
    }),
    ...atualizacoesLotes,
  ]);
  const detalhesLote = detalhesEstorno.map((detalhe) => ({
      movimentacaoEstoqueId: movimentacao.id,
      ...detalhe,
      areaSistema,
  }));
  if (detalhesLote.length > 0) {
    await prisma.movimentacaoEstoqueLote.createMany({ data: detalhesLote });
  }
  const produtoEstorno = prisma.produto?.findFirst
    ? await prisma.produto.findFirst({
      where: { id: original.produtoId },
      select: { nome: true },
    }).catch(() => null)
    : null;
  return comProdutoNome(
    { estoque: estoqueAtualizado, movimentacao, detalhesLote },
    produtoEstorno?.nome || null,
  );
}

export function estornarMovimentacaoEstoque(contexto) {
  return estornarMovimentacaoEstoqueComPolitica(contexto);
}

export function estornarConsumoProcedimentoEstoque(contexto) {
  return estornarMovimentacaoEstoqueComPolitica(contexto, {
    exigirUltimaMovimentacao: false,
  });
}

export function estornarEntradaCompraEstoque(contexto) {
  return estornarMovimentacaoEstoqueComPolitica(contexto, {
    exigirUltimaMovimentacao: false,
  });
}

registrarHandlerModulo("registrarEntradaEstoque", registrarEntradaEstoque);
registrarHandlerModulo("registrarSaidaEstoque", registrarSaidaEstoque);
registrarHandlerModulo("ajustarInventarioEstoque", ajustarInventarioEstoque);
registrarHandlerModulo("estornarMovimentacaoEstoque", estornarMovimentacaoEstoque);

/*
 * Transferência registrada entre áreas (decisão 2026-12-12): quando a
 * baixa automática não encontra saldo na área do atendimento, mas o
 * mesmo produto tem saldo na outra área da clínica, transfere-se o
 * faltante com movimentações dos dois lados (TRANSFERENCIA_SAIDA na
 * origem, TRANSFERENCIA_ENTRADA no destino, ligadas por
 * movimentacaoOrigemId) em vez de recusar a baixa ou consumir "por
 * fora" — o saldo por área continua auditável e o consumo fica na
 * área do atendimento. Lotes são preservados (número, validade, custo).
 */
export async function transferirEstoqueEntreAreas(contexto) {
  return executarComAcessoEntreAreas(async () => {
    const { prisma, usuario, entrada = {} } = contexto;
    validarContexto({ prisma, areaSistema: entrada.areaOrigem, usuario });
    const produtoId = textoObrigatorio(entrada.produtoId, "produtoId");
    const areaOrigem = textoObrigatorio(entrada.areaOrigem, "areaOrigem");
    const areaDestino = textoObrigatorio(entrada.areaDestino, "areaDestino");
    if (areaOrigem === areaDestino) {
      throw erroEstoque("transferencia_mesma_area", "A transferência entre áreas exige áreas diferentes.");
    }
    const quantidade = decimalComEscala(entrada.quantidade, "quantidade", ESCALA_QUANTIDADE, { positivo: true });
    const observacaoBase = textoOpcional(entrada.observacao);

    // Trava as duas áreas em ordem fixa para não travar com outra
    // transferência simultânea em sentido contrário.
    for (const area of [areaOrigem, areaDestino].sort()) {
      await bloquearProdutoArea(prisma, produtoId, area);
    }
    const produto = await buscarProdutoAtivo(prisma, produtoId);
    const controles = controlesLote(produto);
    const estoqueOrigem = await buscarSaldo(prisma, produtoId, areaOrigem);
    if (!estoqueOrigem) {
      throw erroEstoque("produto_estoque_nao_encontrado", "Não existe saldo operacional para este produto na área de origem.", 404);
    }
    const saldoOrigemAnterior = decimal(estoqueOrigem.saldoAtual, "saldoAtual");
    if (saldoOrigemAnterior.lessThan(quantidade)) {
      throw erroEstoque(
        "estoque_insuficiente",
        `Estoque insuficiente para ${produto.nome || produtoId} na área de origem: saldo disponível ${saldoOrigemAnterior.toString()}, quantidade necessária ${quantidade.toString()}.`,
        409,
      );
    }
    const usaLotesTransferencia = controles.controlaLote
      || await produtoTemLoteComSaldo(prisma, produtoId, areaOrigem);
    if (usaLotesTransferencia) {
      await reconciliarSaldoComLotes(prisma, {
        produto, areaSistema: areaOrigem, estoque: estoqueOrigem,
      });
    }
    const alocacoes = usaLotesTransferencia
      ? await selecionarLotesSaida(prisma, { produtoId, areaSistema: areaOrigem, numeroLote: null, quantidade })
      : [];

    const agora = new Date();
    const saldoOrigemPosterior = saldoOrigemAnterior.minus(quantidade).toDecimalPlaces(ESCALA_QUANTIDADE);
    let custoTotalTransferencia = decimal(0, "custoTotal");
    const detalhesOrigem = [];
    for (const alocacao of alocacoes) {
      const saldoPosteriorLote = alocacao.saldoAnterior.minus(alocacao.quantidade).toDecimalPlaces(ESCALA_QUANTIDADE);
      alocacao.saldoPosterior = saldoPosteriorLote;
      alocacao.custoUnitario = decimal(alocacao.lote.custoUnitario, "custoUnitarioLote").toDecimalPlaces(ESCALA_CUSTO);
      alocacao.custoTotal = custoTotal(alocacao.quantidade, alocacao.custoUnitario);
      custoTotalTransferencia = custoTotalTransferencia.plus(alocacao.custoTotal);
      await prisma.produtoLote.update({
        where: { id: alocacao.lote.id },
        data: { saldoAtual: saldoPosteriorLote, ultimaMovimentacaoEm: agora },
      });
      detalhesOrigem.push(alocacao);
    }
    const custoMedioOrigem = usaLotesTransferencia
      ? await recalcularCustoMedioLotes(prisma, produtoId, areaOrigem, estoqueOrigem.custoMedio)
      : decimal(estoqueOrigem.custoMedio, "custoMedio").toDecimalPlaces(ESCALA_CUSTO);
    if (!usaLotesTransferencia) {
      custoTotalTransferencia = custoTotal(quantidade, custoMedioOrigem);
    }
    custoTotalTransferencia = custoTotalTransferencia.toDecimalPlaces(ESCALA_TOTAL);
    const custoUnitarioTransferencia = custoTotalTransferencia.dividedBy(quantidade).toDecimalPlaces(ESCALA_CUSTO);

    const estoqueOrigemAtualizado = await prisma.produtoEstoque.update({
      where: { id: estoqueOrigem.id },
      data: { saldoAtual: saldoOrigemPosterior, custoMedio: custoMedioOrigem, ultimaMovimentacaoEm: agora },
    });
    const movimentacaoSaida = await criarMovimentacao(prisma, {
      produtoId,
      areaSistema: areaOrigem,
      tipoMovimentacao: "TRANSFERENCIA_SAIDA",
      quantidade,
      saldoAnterior: saldoOrigemAnterior,
      saldoPosterior: saldoOrigemPosterior,
      custoUnitario: custoUnitarioTransferencia,
      custoTotal: custoTotalTransferencia,
      numeroLote: alocacoes.length === 1 ? alocacoes[0].lote.numeroLote : null,
      dataValidade: alocacoes.length === 1 ? alocacoes[0].lote.dataValidade : null,
      origem: "TRANSFERENCIA_AREA",
      responsavel: identificarResponsavel(usuario),
      observacao: observacaoBase,
      movimentacaoOrigemId: null,
      estornadaEm: null,
    });
    for (const alocacao of detalhesOrigem) {
      await criarDetalheLote(prisma, {
        movimentacaoEstoqueId: movimentacaoSaida.id,
        produtoLoteId: alocacao.lote.id,
        quantidade: alocacao.quantidade,
        custoUnitario: alocacao.custoUnitario,
        custoTotal: alocacao.custoTotal,
        saldoLoteAnterior: alocacao.saldoAnterior,
        saldoLotePosterior: alocacao.saldoPosterior,
        areaSistema: areaOrigem,
      });
    }

    // Crédito no destino, preservando os lotes transferidos.
    let estoqueDestino = await buscarSaldo(prisma, produtoId, areaDestino);
    if (!estoqueDestino) {
      estoqueDestino = await prisma.produtoEstoque.create({
        data: {
          produtoId,
          areaSistema: areaDestino,
          saldoAtual: decimal(0, "saldoAtual"),
          estoqueMinimo: decimalComEscala(produto.estoqueMinimo, "estoqueMinimo", ESCALA_QUANTIDADE, { naoNegativo: true }),
          custoMedio: custoUnitarioTransferencia,
          ultimaMovimentacaoEm: null,
        },
      });
    }
    if (usaLotesTransferencia) {
      await reconciliarSaldoComLotes(prisma, {
        produto, areaSistema: areaDestino, estoque: estoqueDestino, agora,
      });
    }
    const saldoDestinoAnterior = decimal(estoqueDestino.saldoAtual, "saldoAtual");
    const saldoDestinoPosterior = saldoDestinoAnterior.plus(quantidade).toDecimalPlaces(ESCALA_QUANTIDADE);
    const entradasLoteDestino = [];
    for (const alocacao of alocacoes) {
      entradasLoteDestino.push(await registrarEntradaLote(prisma, {
        produtoId,
        areaSistema: areaDestino,
        numeroLote: alocacao.lote.numeroLote,
        dataValidade: alocacao.lote.dataValidade,
        quantidade: alocacao.quantidade,
        custoUnitario: alocacao.custoUnitario,
        agora,
      }));
    }
    const custoMedioDestino = usaLotesTransferencia
      ? await recalcularCustoMedioLotes(prisma, produtoId, areaDestino, estoqueDestino?.custoMedio)
      : saldoDestinoAnterior.equals(0)
        ? custoUnitarioTransferencia
        : saldoDestinoAnterior.times(decimal(estoqueDestino.custoMedio, "custoMedio"))
          .plus(quantidade.times(custoUnitarioTransferencia))
          .dividedBy(saldoDestinoPosterior)
          .toDecimalPlaces(ESCALA_CUSTO);
    const estoqueDestinoAtualizado = await prisma.produtoEstoque.update({
      where: { id: estoqueDestino.id },
      data: { saldoAtual: saldoDestinoPosterior, custoMedio: custoMedioDestino, ultimaMovimentacaoEm: agora },
    });
    const movimentacaoEntrada = await criarMovimentacao(prisma, {
      produtoId,
      areaSistema: areaDestino,
      tipoMovimentacao: "TRANSFERENCIA_ENTRADA",
      quantidade,
      saldoAnterior: saldoDestinoAnterior,
      saldoPosterior: saldoDestinoPosterior,
      custoUnitario: custoUnitarioTransferencia,
      custoTotal: custoTotalTransferencia,
      numeroLote: alocacoes.length === 1 ? alocacoes[0].lote.numeroLote : null,
      dataValidade: alocacoes.length === 1 ? alocacoes[0].lote.dataValidade : null,
      origem: "TRANSFERENCIA_AREA",
      responsavel: identificarResponsavel(usuario),
      observacao: observacaoBase,
      movimentacaoOrigemId: movimentacaoSaida.id,
      estornadaEm: null,
    });
    for (let indice = 0; indice < entradasLoteDestino.length; indice += 1) {
      const entradaLote = entradasLoteDestino[indice];
      const alocacao = alocacoes[indice];
      await criarDetalheLote(prisma, {
        movimentacaoEstoqueId: movimentacaoEntrada.id,
        produtoLoteId: entradaLote.lote.id,
        quantidade: alocacao.quantidade,
        custoUnitario: alocacao.custoUnitario,
        custoTotal: alocacao.custoTotal,
        saldoLoteAnterior: entradaLote.saldoAnterior,
        saldoLotePosterior: decimal(entradaLote.lote.saldoAtual, "saldoLotePosterior"),
        areaSistema: areaDestino,
      });
    }

    return {
      movimentacaoSaida,
      movimentacaoEntrada,
      estoqueOrigem: estoqueOrigemAtualizado,
      estoqueDestino: estoqueDestinoAtualizado,
    };
  });
}
