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

export async function consumirEstoqueDoProcedimento({
  cliente,
  areaSistema,
  usuario,
  procedimentoId,
  quantidadeRealizada = 1,
  origemTipo,
  origemRegistroId,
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
  if (existente) return { consumo: existente, idempotente: true, movimentacoes: [] };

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
      quantidadeRealizada: quantidade,
      estornadoEm: null,
    },
  });

  const movimentacoes = [];
  for (const insumo of procedimento.construtorIaProcedimentoInsumoProcedimentoId) {
    const quantidadeConsumir = quantidade
      .times(insumo.quantidadePrevista)
      .toDecimalPlaces(3);
    if (quantidadeConsumir.lessThanOrEqualTo(0)) continue;

    try {
      const resultado = await registrarConsumo({
        prisma: cliente,
        areaSistema,
        usuario,
        entrada: {
          produtoId: insumo.produtoId,
          quantidade: quantidadeConsumir,
          observacao: `Consumo automatico do procedimento ${procedimento.nome} (${origemTipo}:${origemRegistroId}).`,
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
    } catch (erro) {
      if (["estoque_insuficiente", "estoque_lote_insuficiente", "produto_estoque_nao_encontrado"].includes(erro?.codigo)) {
        throw erroConsumo(
          erro.codigo,
          `${insumo.produto.nome}: ${erro.message}`,
          erro.status || erro.statusCode || 409,
        );
      }
      throw erro;
    }
  }

  return { consumo, idempotente: false, movimentacoes };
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
