import { Prisma } from "@prisma/client";

import {
  estornarConsumoProcedimentoEstoque,
  registrarConsumoProdutoEstoque,
} from "../modules/estoque/handlers-movimentacao-estoque.js";

function erroConsumo(codigo, mensagem, status = 422) {
  const erro = new Error(mensagem);
  erro.codigo = codigo;
  erro.status = status;
  erro.statusCode = status;
  return erro;
}

function quantidadePositiva(valor, campo) {
  let quantidade;
  try {
    quantidade = new Prisma.Decimal(valor).toDecimalPlaces(3);
  } catch {
    throw erroConsumo("quantidade_realizada_invalida", `${campo} deve ser uma quantidade decimal valida.`);
  }
  if (quantidade.lessThanOrEqualTo(0)) {
    throw erroConsumo("quantidade_realizada_invalida", `${campo} deve ser maior que zero.`);
  }
  return quantidade;
}

// Baixa automática de estoque (decisão do Diego, 2026-12-12): lançou o
// procedimento, baixa o que foi usado — sem travar a clínica. Saldo
// insuficiente NÃO bloqueia: baixa o que existe (parcial) e registra o
// faltante em pendenciasEstoque do consumo, visível para reposição.
// Idempotência por origem (unique) e, com pacienteId, dedupe entre
// origens no mesmo dia (evolução x item do plano do mesmo procedimento
// e paciente não baixam duas vezes).
const CODIGOS_SEM_SALDO = [
  "estoque_insuficiente",
  "estoque_lote_insuficiente",
  "produto_estoque_nao_encontrado",
];

function inicioFimDiaSaoPaulo(agora = new Date()) {
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(agora);
  const valor = (tipo) => partes.find((p) => p.type === tipo).value;
  const inicio = new Date(`${valor("year")}-${valor("month")}-${valor("day")}T03:00:00.000Z`);
  return { inicio, fim: new Date(inicio.getTime() + 24 * 60 * 60 * 1000) };
}

export async function consumirEstoqueDoProcedimento({
  cliente,
  areaSistema,
  usuario,
  procedimentoId,
  quantidadeRealizada = 1,
  origemTipo,
  origemRegistroId,
  pacienteId = null,
  pacienteNome = null,
  registrarConsumo = registrarConsumoProdutoEstoque,
}) {
  if (!cliente || !areaSistema || !usuario?.id) {
    throw erroConsumo("contexto_consumo_invalido", "Nao foi possivel identificar a transacao, area e usuario do consumo.", 500);
  }

  const quantidade = quantidadePositiva(quantidadeRealizada, "Quantidade realizada");
  const existente = await cliente.consumoEstoqueProcedimento.findFirst({
    where: { areaSistema, origemTipo, origemRegistroId },
    include: { construtorIaConsumoEstoqueProcedimentoMovimentacaoConsumoEstoqueProcedimentoId: true },
  });
  if (existente) return { consumo: existente, idempotente: true, movimentacoes: [], pendencias: existente.pendenciasEstoque || [] };

  if (pacienteId) {
    const { inicio, fim } = inicioFimDiaSaoPaulo();
    const mesmoDia = await cliente.consumoEstoqueProcedimento.findFirst({
      where: {
        areaSistema, pacienteId, procedimentoId, estornadoEm: null,
        createdAt: { gte: inicio, lt: fim },
        NOT: { origemTipo, origemRegistroId },
      },
    });
    if (mesmoDia) {
      return { consumo: mesmoDia, idempotente: true, duplicadoMesmoDia: true, movimentacoes: [], pendencias: mesmoDia.pendenciasEstoque || [] };
    }
  }

  const procedimento = await cliente.procedimento.findFirst({
    where: { id: procedimentoId, areaSistema, ativo: true, deletedAt: null },
    select: {
      id: true,
      nome: true,
      construtorIaProcedimentoInsumoProcedimentoId: {
        where: { areaSistema, ativo: true },
        orderBy: { produtoId: "asc" },
        select: { produtoId: true, quantidadePrevista: true, produto: { select: { nome: true } } },
      },
    },
  });
  if (!procedimento) {
    throw erroConsumo("procedimento_invalido_para_area", "O procedimento nao existe ou nao pertence a area ativa.", 404);
  }

  const consumo = await cliente.consumoEstoqueProcedimento.create({
    data: {
      areaSistema,
      origemTipo,
      origemRegistroId,
      procedimentoId,
      pacienteId,
      quantidadeRealizada: quantidade,
      estornadoEm: null,
    },
  });

  const movimentacoes = [];
  const pendencias = [];
  const rotuloPaciente = pacienteNome ? ` Paciente: ${pacienteNome}.` : "";
  for (const insumo of procedimento.construtorIaProcedimentoInsumoProcedimentoId) {
    const quantidadeConsumir = quantidade
      .times(insumo.quantidadePrevista)
      .toDecimalPlaces(3);
    if (quantidadeConsumir.lessThanOrEqualTo(0)) continue;

    const baixar = async (quantidadeBaixa, parcial) => {
      const resultado = await registrarConsumo({
        prisma: cliente,
        areaSistema,
        usuario,
        entrada: {
          produtoId: insumo.produtoId,
          quantidade: quantidadeBaixa,
          observacao: `Baixa automática do procedimento ${procedimento.nome} (${origemTipo}:${origemRegistroId}).${rotuloPaciente}${parcial ? " Baixa parcial por saldo insuficiente." : ""}`,
        },
      });
      movimentacoes.push(resultado.movimentacao);
      await cliente.consumoEstoqueProcedimentoMovimentacao.create({
        data: {
          consumoEstoqueProcedimentoId: consumo.id,
          movimentacaoEstoqueId: resultado.movimentacao.id,
          areaSistema,
        },
      });
    };

    try {
      await baixar(quantidadeConsumir, false);
    } catch (erro) {
      if (!CODIGOS_SEM_SALDO.includes(erro?.codigo)) throw erro;
      // Sem saldo para tudo: baixa o que existe e registra o faltante.
      // Nunca bloqueia o lançamento do procedimento.
      let saldo = new Prisma.Decimal(0);
      try {
        const estoque = await cliente.produtoEstoque?.findFirst({
          where: { produtoId: insumo.produtoId, areaSistema },
          select: { saldoAtual: true },
        });
        if (estoque) saldo = new Prisma.Decimal(estoque.saldoAtual).toDecimalPlaces(3);
      } catch { /* saldo segue zero: pendência integral */ }

      let baixado = new Prisma.Decimal(0);
      if (saldo.greaterThan(0)) {
        const parcial = Prisma.Decimal.min(saldo, quantidadeConsumir);
        try {
          await baixar(parcial, true);
          baixado = parcial;
        } catch (erroParcial) {
          if (!CODIGOS_SEM_SALDO.includes(erroParcial?.codigo)) throw erroParcial;
        }
      }
      pendencias.push({
        produtoId: insumo.produtoId,
        produtoNome: insumo.produto.nome,
        quantidadeNecessaria: quantidadeConsumir.toFixed(3),
        quantidadeBaixada: baixado.toFixed(3),
        quantidadeFaltante: quantidadeConsumir.minus(baixado).toDecimalPlaces(3).toFixed(3),
        motivo: erro.message,
      });
    }
  }

  const consumoFinal = pendencias.length
    ? await cliente.consumoEstoqueProcedimento.update({
        where: { id: consumo.id },
        data: { pendenciasEstoque: pendencias },
      })
    : consumo;
  return { consumo: consumoFinal, idempotente: false, movimentacoes, pendencias };
}

export async function estornarEstoqueDoProcedimento({
  cliente,
  areaSistema,
  usuario,
  origemTipo,
  origemRegistroId,
  observacao,
  estornarMovimentacao = estornarConsumoProcedimentoEstoque,
}) {
  const consumo = await cliente.consumoEstoqueProcedimento.findFirst({
    where: { areaSistema, origemTipo, origemRegistroId },
    include: {
      construtorIaConsumoEstoqueProcedimentoMovimentacaoConsumoEstoqueProcedimentoId: {
        where: { areaSistema },
        include: { movimentacaoEstoque: { select: { id: true, produtoId: true } } },
      },
    },
  });
  if (!consumo) return { consumo: null, idempotente: true, estornos: [] };
  if (consumo.estornadoEm) return { consumo, idempotente: true, estornos: [] };

  const vinculos = [...consumo.construtorIaConsumoEstoqueProcedimentoMovimentacaoConsumoEstoqueProcedimentoId]
    .sort((a, b) => a.movimentacaoEstoque.produtoId.localeCompare(b.movimentacaoEstoque.produtoId));
  const estornos = [];
  for (const vinculo of vinculos) {
    const resultado = await estornarMovimentacao({
      prisma: cliente,
      areaSistema,
      usuario,
      entrada: {
        movimentacaoId: vinculo.movimentacaoEstoqueId,
        observacao: observacao || `Estorno automatico do procedimento ${origemTipo}:${origemRegistroId}.`,
      },
    });
    estornos.push(resultado.movimentacao);
  }

  const atualizado = await cliente.consumoEstoqueProcedimento.update({
    where: { id: consumo.id },
    data: { estornadoEm: new Date() },
  });
  return { consumo: atualizado, idempotente: false, estornos };
}
