import { Prisma } from "@prisma/client";

import {
  estornarConsumoProcedimentoEstoque,
  registrarConsumoProdutoEstoque,
  transferirEstoqueEntreAreas,
} from "../modules/estoque/handlers-movimentacao-estoque.js";
import { executarComAcessoEntreAreas } from "../lib/contexto-area-requisicao.js";
import { rotuloArea } from "../utils/data-calendario.js";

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
    throw erroConsumo("quantidade_realizada_invalida", `${campo} deve ser uma quantidade decimal válida.`);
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
// Idempotência SOMENTE por lançamento/origem (unique): repetir o
// mesmo lançamento não baixa duas vezes, mas lançamento NOVO baixa
// sempre. Varredura 7: o dedupe antigo por paciente+procedimento+
// dia bloqueava a evolução vinculada a orçamento ("já registrada")
// quando já havia consumo do mesmo procedimento naquele dia.
const CODIGOS_SEM_SALDO = [
  "estoque_insuficiente",
  "estoque_lote_insuficiente",
  "produto_estoque_nao_encontrado",
  // Produto inativado/excluído depois de entrar na ficha, ou lote
  // informado que não existe mais: também não bloqueia o lançamento
  // clínico — vira pendência visível para reposição/correção.
  "produto_ativo_nao_encontrado",
  "lote_nao_encontrado",
];

// Itens de estoque com nome+quantidade para auditoria/tela
// (varredura 13): baixa, devolução e entrada nomeiam o produto,
// nunca "produto × 2" genérico. A movimentação criada já traz
// produtoNome do handler; o nome é resolvido pelo produtoId só
// como reserva (movimentação antiga/legada sem o campo).
export async function itensEstoqueComNome(cliente, movimentacoes) {
  const lista = movimentacoes || [];
  const ids = [...new Set(lista.map((m) => m?.produtoId || m?.produto?.id).filter(Boolean))];
  let nomes = new Map();
  const semNome = lista.some((m) => !(m?.produto?.nome || m?.produtoNome));
  if (semNome && ids.length && cliente?.produto?.findMany) {
    const produtos = await cliente.produto.findMany({
      where: { id: { in: ids } },
      select: { id: true, nome: true },
    }).catch(() => []);
    nomes = new Map((produtos || []).map((produto) => [produto.id, produto.nome]));
  }
  return lista.map((movimentacao) => {
    const produtoId = movimentacao?.produtoId || movimentacao?.produto?.id || null;
    return {
      produtoId,
      produtoNome:
        movimentacao?.produto?.nome ||
        movimentacao?.produtoNome ||
        (produtoId ? nomes.get(produtoId) || null : null),
      quantidade:
        movimentacao?.quantidade === undefined || movimentacao?.quantidade === null
          ? null
          : String(movimentacao.quantidade),
    };
  });
}

// Resumo da baixa para a resposta da ação (auditoria lê daqui):
// itens baixados com produto/quantidade + pendências com faltante.
export async function resumirBaixaEstoqueConsumo(cliente, resultado) {
  return {
    itens: await itensEstoqueComNome(cliente, resultado?.movimentacoes || []),
    transferencias: resultado?.transferencias || [],
    pendencias: resultado?.pendencias || [],
    idempotente: Boolean(resultado?.idempotente),
  };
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
  // Consumo além da ficha, somado a ela:
  // [{ produtoId, produtoNome, quantidade }].
  consumosExtras = [],
  // Quantidade real detalhada da MESMA aplicação (pontos de
  // aplicação da Harmonização, já somados por produto): substitui a
  // quantidade prevista da ficha para aquele produto, nunca soma —
  // ficha 2 + pontos 2 da mesma aplicação baixa 2, não 4
  // (varredura 9). Produto sem ponto continua baixando pela ficha;
  // produto só nos pontos baixa pelo total dos pontos.
  consumosDetalhados = [],
  // Conferência editável da baixa (frontend, 2026-12-12): quantidade
  // total ajustada por produto [{ produtoId, quantidade }]; 0 = não
  // baixar. Só vale para produtos da ficha/pontos já previstos.
  quantidadesAjustadas = [],
  registrarConsumo = registrarConsumoProdutoEstoque,
  transferirEstoque = transferirEstoqueEntreAreas,
}) {
  if (!cliente || !areaSistema || !usuario?.id) {
    throw erroConsumo("contexto_consumo_invalido", "Não foi possível identificar a transação, a área e o usuário do consumo.", 500);
  }

  const quantidade = quantidadePositiva(quantidadeRealizada, "Quantidade realizada");
  const existente = await cliente.consumoEstoqueProcedimento.findFirst({
    where: { areaSistema, origemTipo, origemRegistroId },
    include: { construtorIaConsumoEstoqueProcedimentoMovimentacaoConsumoEstoqueProcedimentoId: true },
  });
  if (existente && !existente.estornadoEm) {
    return {
      consumo: existente,
      idempotente: true,
      movimentacoes: [],
      transferencias: [],
      pendencias: existente.pendenciasEstoque || [],
      mensagem:
        "A baixa deste lançamento já estava registrada; nenhuma baixa nova foi feita.",
    };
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
    throw erroConsumo("procedimento_invalido_para_area", "O procedimento não existe ou não pertence à área ativa.", 404);
  }

  let consumo;
  if (existente?.estornadoEm) {
    // Cancelamento reverteu a baixa; relançar o mesmo registro
    // baixa de novo (unique por origem reaproveita a linha).
    consumo = await cliente.consumoEstoqueProcedimento.update({
      where: { id: existente.id },
      data: {
        procedimentoId,
        pacienteId,
        quantidadeRealizada: quantidade,
        pendenciasEstoque: null,
        estornadoEm: null,
      },
    });
  } else {
    try {
      consumo = await cliente.consumoEstoqueProcedimento.create({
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
    } catch (erro) {
      // Corrida do mesmo lançamento: unique por origem, devolve o
      // vencedor sem baixar duas vezes.
      if (erro?.code !== "P2002") throw erro;
      const vencedor = await cliente.consumoEstoqueProcedimento.findFirst({
        where: { areaSistema, origemTipo, origemRegistroId },
      });
      if (vencedor && !vencedor.estornadoEm) {
        return {
          consumo: vencedor,
          idempotente: true,
          movimentacoes: [],
          transferencias: [],
          pendencias: vencedor.pendenciasEstoque || [],
          mensagem:
            "A baixa deste lançamento já estava registrada; nenhuma baixa nova foi feita.",
        };
      }
      throw erro;
    }
  }

  const movimentacoes = [];
  const transferencias = [];
  const pendencias = [];
  const rotuloPaciente = pacienteNome ? ` Paciente: ${pacienteNome}.` : "";

  // Ficha de insumos (quantidade prevista x realizada), com a
  // quantidade real detalhada (pontos) substituindo a prevista do
  // mesmo produto e o consumo extra somando: um único consumo por
  // produto, uma única baixa por aplicação.
  const itensConsumo = new Map();
  for (const insumo of procedimento.construtorIaProcedimentoInsumoProcedimentoId) {
    const quantidadeConsumir = quantidade
      .times(insumo.quantidadePrevista)
      .toDecimalPlaces(3);
    if (quantidadeConsumir.lessThanOrEqualTo(0)) continue;
    itensConsumo.set(insumo.produtoId, {
      produtoId: insumo.produtoId,
      produtoNome: insumo.produto.nome,
      quantidadeConsumir,
    });
  }
  for (const extra of consumosExtras || []) {
    if (!extra?.produtoId) continue;
    const quantidadeExtra = new Prisma.Decimal(extra.quantidade).toDecimalPlaces(3);
    if (quantidadeExtra.lessThanOrEqualTo(0)) continue;
    const atual = itensConsumo.get(extra.produtoId);
    if (atual) {
      atual.quantidadeConsumir = atual.quantidadeConsumir.plus(quantidadeExtra).toDecimalPlaces(3);
    } else {
      itensConsumo.set(extra.produtoId, {
        produtoId: extra.produtoId,
        produtoNome: extra.produtoNome || extra.produtoId,
        quantidadeConsumir: quantidadeExtra,
      });
    }
  }

  for (const detalhado of consumosDetalhados || []) {
    if (!detalhado?.produtoId) continue;
    const quantidadeDetalhada = new Prisma.Decimal(detalhado.quantidade).toDecimalPlaces(3);
    if (quantidadeDetalhada.lessThanOrEqualTo(0)) continue;
    // Mesma aplicação registrada duas vezes (ficha prevista + pontos
    // reais): vale a quantidade real dos pontos, uma vez só.
    itensConsumo.set(detalhado.produtoId, {
      produtoId: detalhado.produtoId,
      produtoNome: detalhado.produtoNome || itensConsumo.get(detalhado.produtoId)?.produtoNome || detalhado.produtoId,
      quantidadeConsumir: quantidadeDetalhada,
    });
  }

  for (const ajuste of quantidadesAjustadas || []) {
    const item = ajuste?.produtoId ? itensConsumo.get(ajuste.produtoId) : null;
    if (!item) continue;
    let quantidadeAjustada;
    try { quantidadeAjustada = new Prisma.Decimal(ajuste.quantidade).toDecimalPlaces(3); }
    catch { throw erroConsumo("ajuste_baixa_invalido", "Quantidade ajustada da baixa inválida."); }
    if (quantidadeAjustada.lessThan(0)) {
      throw erroConsumo("ajuste_baixa_invalido", "Quantidade ajustada da baixa não pode ser negativa.");
    }
    if (quantidadeAjustada.equals(0)) itensConsumo.delete(ajuste.produtoId);
    else item.quantidadeConsumir = quantidadeAjustada;
  }

  const outraArea = areaSistema === "ODONTOLOGIA" ? "HARMONIZACAO" : "ODONTOLOGIA";
  async function saldoNaArea(produtoId, area) {
    try {
      const estoque = await executarComAcessoEntreAreas(() =>
        cliente.produtoEstoque?.findFirst({
          where: { produtoId, areaSistema: area, deletedAt: null },
          select: { saldoAtual: true },
        }));
      return estoque ? new Prisma.Decimal(estoque.saldoAtual).toDecimalPlaces(3) : new Prisma.Decimal(0);
    } catch {
      return new Prisma.Decimal(0);
    }
  }

  for (const insumo of itensConsumo.values()) {
    const quantidadeConsumir = insumo.quantidadeConsumir;
    let motivoTransferencia = null;

    // Saldo só na outra área não recusa a baixa: transfere o faltante
    // com movimentações registradas dos dois lados e consome na área
    // do atendimento. Falha na transferência não bloqueia a evolução:
    // vira baixa parcial + pendência, como o saldo insuficiente.
    const saldoArea = await saldoNaArea(insumo.produtoId, areaSistema);
    if (saldoArea.lessThan(quantidadeConsumir)) {
      const saldoOutra = await saldoNaArea(insumo.produtoId, outraArea);
      const faltante = quantidadeConsumir.minus(saldoArea).toDecimalPlaces(3);
      const transferir = Prisma.Decimal.min(faltante, saldoOutra);
      if (transferir.greaterThan(0)) {
        try {
          const resultadoTransferencia = await transferirEstoque({
            prisma: cliente,
            usuario,
            entrada: {
              produtoId: insumo.produtoId,
              quantidade: transferir,
              areaOrigem: outraArea,
              areaDestino: areaSistema,
              observacao: `Transferência automática entre áreas para a baixa do procedimento ${procedimento.nome}: saldo estava em ${rotuloArea(outraArea)}.${rotuloPaciente}`,
            },
          });
          for (const movimentacaoTransferencia of [
            resultadoTransferencia.movimentacaoSaida,
            resultadoTransferencia.movimentacaoEntrada,
          ]) {
            if (!movimentacaoTransferencia) continue;
            await cliente.consumoEstoqueProcedimentoMovimentacao.create({
              data: {
                consumoEstoqueProcedimentoId: consumo.id,
                movimentacaoEstoqueId: movimentacaoTransferencia.id,
                areaSistema: movimentacaoTransferencia.areaSistema || areaSistema,
              },
            });
          }
          transferencias.push({
            produtoId: insumo.produtoId,
            produtoNome: insumo.produtoNome,
            quantidade: transferir.toFixed(3),
            areaOrigem: outraArea,
            areaDestino: areaSistema,
            movimentacaoSaidaId: resultadoTransferencia.movimentacaoSaida?.id || null,
            movimentacaoEntradaId: resultadoTransferencia.movimentacaoEntrada?.id || null,
          });
        } catch (erroTransferencia) {
          motivoTransferencia = erroTransferencia.message;
        }
      }
    }

    const baixar = async (quantidadeBaixa, parcial) => {
      const resultado = await registrarConsumo({
        prisma: cliente,
        areaSistema,
        usuario,
        entrada: {
          produtoId: insumo.produtoId,
          quantidade: quantidadeBaixa,
          observacao: `Baixa automática do procedimento ${procedimento.nome}.${rotuloPaciente}${parcial ? " Baixa parcial por saldo insuficiente." : ""}`,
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
          // Saldo da área maior que a soma dos lotes (divergência
          // legada): baixa o que os lotes realmente têm, em vez de
          // pendência integral.
          try {
            const lotes = await cliente.produtoLote?.findMany({
              where: { produtoId: insumo.produtoId, areaSistema, ativo: true },
              select: { saldoAtual: true },
            });
            const saldoLotes = (lotes || []).reduce(
              (total, lote) => total.plus(new Prisma.Decimal(lote.saldoAtual)),
              new Prisma.Decimal(0),
            ).toDecimalPlaces(3);
            const parcialLotes = Prisma.Decimal.min(saldoLotes, quantidadeConsumir);
            if (parcialLotes.greaterThan(0) && !parcialLotes.equals(parcial)) {
              await baixar(parcialLotes, true);
              baixado = parcialLotes;
            }
          } catch (erroLotes) {
            if (!CODIGOS_SEM_SALDO.includes(erroLotes?.codigo)) throw erroLotes;
          }
        }
      }
      pendencias.push({
        produtoId: insumo.produtoId,
        produtoNome: insumo.produtoNome,
        quantidadeNecessaria: quantidadeConsumir.toFixed(3),
        quantidadeBaixada: baixado.toFixed(3),
        quantidadeFaltante: quantidadeConsumir.minus(baixado).toDecimalPlaces(3).toFixed(3),
        motivo: motivoTransferencia ? `${erro.message} Transferência entre áreas não concluída: ${motivoTransferencia}` : erro.message,
      });
    }
  }

  const consumoFinal = pendencias.length
    ? await cliente.consumoEstoqueProcedimento.update({
        where: { id: consumo.id },
        data: { pendenciasEstoque: pendencias },
      })
    : consumo;
  return { consumo: consumoFinal, idempotente: false, movimentacoes, transferencias, pendencias };
}

// Prévia real do estorno (varredura 11): o que volta ao estoque
// se cancelar — produto, quantidade exata baixada (parcial devolve
// só a parte baixada), área de cada perna (transferência entre
// áreas desfaz as duas) e pendências que serão limpas.
export async function preverEstornoEstoqueDoProcedimento({
  cliente,
  areaSistema,
  origemTipo,
  origemRegistroId,
}) {
  if (!cliente?.consumoEstoqueProcedimento?.findFirst) {
    return { itens: [], pendencias: [], jaEstornado: false };
  }
  const consumo = await cliente.consumoEstoqueProcedimento.findFirst({
    where: { areaSistema, origemTipo, origemRegistroId },
    include: {
      construtorIaConsumoEstoqueProcedimentoMovimentacaoConsumoEstoqueProcedimentoId: {
        include: {
          movimentacaoEstoque: {
            select: {
              id: true,
              produtoId: true,
              tipoMovimentacao: true,
              areaSistema: true,
              quantidade: true,
              produto: { select: { nome: true, unidadeMedida: true } },
            },
          },
        },
      },
    },
  });
  if (!consumo) return { itens: [], pendencias: [], jaEstornado: false };
  const vinculos = consumo
    .construtorIaConsumoEstoqueProcedimentoMovimentacaoConsumoEstoqueProcedimentoId
    || [];
  return {
    jaEstornado: Boolean(consumo.estornadoEm),
    itens: vinculos.map((vinculo) => {
      const movimentacao = vinculo.movimentacaoEstoque || {};
      return {
        produtoId: movimentacao.produtoId ?? null,
        produtoNome: movimentacao.produto?.nome
          || movimentacao.produtoNome
          || null,
        unidade: movimentacao.produto?.unidadeMedida || null,
        quantidade: movimentacao.quantidade === undefined
          || movimentacao.quantidade === null
          ? null
          : Number(new Prisma.Decimal(movimentacao.quantidade).toDecimalPlaces(3)),
        areaSistema: movimentacao.areaSistema || vinculo.areaSistema || areaSistema,
        tipoMovimentacao: movimentacao.tipoMovimentacao ?? null,
        seraDevolvido: !consumo.estornadoEm,
      };
    }),
    pendencias: Array.isArray(consumo.pendenciasEstoque)
      ? consumo.pendenciasEstoque
      : [],
  };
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
      // SEM filtro de área (varredura 10): a saída da transferência
      // automática mora na OUTRA área; filtrar por areaSistema
      // deixava essa perna sem estorno e o saldo da outra área
      // nunca voltava no cancelamento.
      construtorIaConsumoEstoqueProcedimentoMovimentacaoConsumoEstoqueProcedimentoId: {
        include: { movimentacaoEstoque: { select: { id: true, produtoId: true, tipoMovimentacao: true, areaSistema: true } } },
      },
    },
  });
  if (!consumo) return { consumo: null, idempotente: true, estornos: [] };
  if (consumo.estornadoEm) return { consumo, idempotente: true, estornos: [] };

  // Ordem do estorno: primeiro devolve o consumo à área do atendimento,
  // depois desfaz a entrada da transferência e por último a saída na
  // outra área — assim nenhum saldo fica negativo no caminho.
  const ordemEstorno = { CONSUMO: 0, TRANSFERENCIA_ENTRADA: 1, TRANSFERENCIA_SAIDA: 2 };
  const vinculos = [...consumo.construtorIaConsumoEstoqueProcedimentoMovimentacaoConsumoEstoqueProcedimentoId]
    .sort((a, b) =>
      (ordemEstorno[a.movimentacaoEstoque.tipoMovimentacao] ?? 0) -
        (ordemEstorno[b.movimentacaoEstoque.tipoMovimentacao] ?? 0) ||
      a.movimentacaoEstoque.produtoId.localeCompare(b.movimentacaoEstoque.produtoId));
  const estornos = [];
  for (const vinculo of vinculos) {
    const areaMovimentacao = vinculo.movimentacaoEstoque.areaSistema || areaSistema;
    const resultado = await executarComAcessoEntreAreas(() => estornarMovimentacao({
      prisma: cliente,
      areaSistema: areaMovimentacao,
      usuario,
      entrada: {
        movimentacaoId: vinculo.movimentacaoEstoqueId,
        observacao: observacao || "Estorno automático da baixa do procedimento.",
      },
    }));
    estornos.push(resultado.movimentacao);
  }

  // Devolve exatamente o que saiu (baixa parcial devolve só a
  // parte baixada, via estorno de cada movimentação) e limpa a
  // pendência: cancelada a evolução, não há reposição a cobrar.
  const pendenciasLimpas = Array.isArray(consumo.pendenciasEstoque)
    ? consumo.pendenciasEstoque.length
    : 0;
  const atualizado = await cliente.consumoEstoqueProcedimento.update({
    where: { id: consumo.id },
    data: { estornadoEm: new Date(), pendenciasEstoque: null },
  });
  return { consumo: atualizado, idempotente: false, estornos, pendenciasLimpas };
}
