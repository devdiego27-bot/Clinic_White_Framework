// Custo do laboratório de prótese ligado ao financeiro.
//
// Regra (decisão de Diego, 2026-12-12): registrar custo > 0 num pedido de
// prótese gera automaticamente UMA conta a pagar vinculada ao pedido
// (origem LABORATORIO_PROTESE, categoria "Laboratório de prótese").
// Editar o custo atualiza a mesma conta — nunca duplica. Zerar/remover o
// custo ou cancelar o pedido remove a conta vinculada, desde que ela
// ainda não tenha baixa; conta já baixada/paga (total ou parcial) é
// preservada intacta e sinalizada, nunca apagada nem alterada em
// silêncio.
//
// Vencimento: data de recebimento quando o trabalho já voltou do
// laboratório; senão o prazo prometido; sem nenhum dos dois, 30 dias
// após a criação do pedido. Competência: data de envio ou criação.
//
// Todas as funções recebem o client transacional (tx) do controller e
// rodam na mesma transação da gravação do pedido: ou os dois gravam, ou
// nenhum grava.

export const ROTULOS_TIPO_PROTESE = {
  COROA: "Coroa",
  PONTE_FIXA: "Ponte fixa",
  PROTESE_TOTAL: "Prótese total",
  PROTESE_PARCIAL_REMOVIVEL: "Prótese parcial removível",
  PROTESE_SOBRE_IMPLANTE: "Prótese sobre implante",
  FACETA_LENTE: "Faceta / lente",
  APARELHO: "Aparelho",
  OUTRO: "Outro",
};

export const NOME_CATEGORIA_LABORATORIO = "Laboratório de prótese";

const incluirConta = {
  parcelas: { orderBy: { numero: "asc" } },
  pagamentos: { select: { id: true } },
};

export function descricaoContaLaboratorio(pedido) {
  const tipo = ROTULOS_TIPO_PROTESE[pedido.tipo] || pedido.tipo;
  const paciente = pedido.paciente?.nome || "paciente";
  return `Laboratório de prótese — ${tipo} — ${paciente} — ${pedido.laboratorio}`;
}

export function vencimentoContaLaboratorio(pedido) {
  if (pedido.dataRecebimento) return new Date(pedido.dataRecebimento);
  if (pedido.prazoEntrega) return new Date(pedido.prazoEntrega);
  const base = pedido.createdAt ? new Date(pedido.createdAt) : new Date();
  return new Date(base.getTime() + 30 * 24 * 60 * 60 * 1000);
}

// Conta com qualquer baixa (pagamento registrado ou valorPago > 0) ou já
// encerrada manualmente não é tocada pela sincronização.
export function contaTemBaixa(conta) {
  if (!conta) return false;
  if (conta.status === "PAGA" || conta.status === "PARCIAL") return true;
  if ((conta.pagamentos || []).length > 0) return true;
  return (conta.parcelas || []).some(
    (parcela) => Number(parcela.valorPago || 0) > 0,
  );
}

async function garantirCategoriaLaboratorio(tx) {
  const existente = await tx.categoriaFinanceira.findFirst({
    where: {
      nome: NOME_CATEGORIA_LABORATORIO,
      tipo: "DESPESA",
      OR: [{ areaSistema: "ODONTOLOGIA" }, { areaSistema: null }],
    },
    select: { id: true, ativa: true },
  });
  if (existente) {
    if (!existente.ativa) {
      await tx.categoriaFinanceira.update({
        where: { id: existente.id },
        data: { ativa: true },
      });
    }
    return existente.id;
  }
  const criada = await tx.categoriaFinanceira.create({
    data: {
      nome: NOME_CATEGORIA_LABORATORIO,
      descricao:
        "Custos de laboratório de prótese gerados automaticamente pelos pedidos do módulo Laboratório de Prótese.",
      tipo: "DESPESA",
      natureza: "VARIAVEL",
      ativa: true,
      areaSistema: "ODONTOLOGIA",
    },
    select: { id: true },
  });
  return criada.id;
}

// Sincroniza a conta a pagar do pedido. Retorna
// { conta, preservada } — conta null quando não deve existir conta;
// preservada true quando existe conta baixada que foi mantida intacta
// mesmo com custo zerado/cancelamento/edição.
export async function sincronizarContaPagarPedidoProtese(tx, pedido) {
  const existente = await tx.contaPagar.findUnique({
    where: { pedidoProteseId: pedido.id },
    include: incluirConta,
  });

  const custo =
    pedido.custoLaboratorio === null || pedido.custoLaboratorio === undefined
      ? null
      : Number(pedido.custoLaboratorio);
  const deveExistir =
    custo !== null && custo > 0 && pedido.status !== "CANCELADO";

  if (!deveExistir) {
    if (!existente) return { conta: null, preservada: false };
    if (contaTemBaixa(existente)) {
      return { conta: existente, preservada: true };
    }
    await tx.contaPagar.delete({ where: { id: existente.id } });
    return { conta: null, preservada: false };
  }

  if (existente && contaTemBaixa(existente)) {
    // Já houve baixa: o financeiro manda. Não altera valor nem apaga.
    return { conta: existente, preservada: true };
  }

  const vencimento = vencimentoContaLaboratorio(pedido);
  const descricao = descricaoContaLaboratorio(pedido);
  const categoriaId = await garantirCategoriaLaboratorio(tx);

  if (!existente) {
    const conta = await tx.contaPagar.create({
      data: {
        areaSistema: "ODONTOLOGIA",
        categoriaId,
        descricao,
        dataCompetencia: pedido.dataEnvio
          ? new Date(pedido.dataEnvio)
          : new Date(pedido.createdAt || Date.now()),
        valorTotal: custo,
        numeroParcelas: 1,
        status: "PENDENTE",
        origem: "LABORATORIO_PROTESE",
        pedidoProteseId: pedido.id,
        observacoes:
          "Gerada automaticamente pelo custo do laboratório do pedido de prótese.",
        parcelas: {
          create: [{ numero: 1, vencimento, valor: custo }],
        },
      },
      include: incluirConta,
    });
    return { conta, preservada: false };
  }

  // Atualiza a mesma conta: valor, descrição e a parcela única.
  const conta = await tx.contaPagar.update({
    where: { id: existente.id },
    data: {
      categoriaId: existente.categoriaId || categoriaId,
      descricao,
      valorTotal: custo,
      numeroParcelas: 1,
      status: "PENDENTE",
    },
    include: incluirConta,
  });

  const [primeira, ...extras] = conta.parcelas;
  if (primeira) {
    await tx.parcelaPagar.update({
      where: { id: primeira.id },
      data: { numero: 1, vencimento, valor: custo, status: "PENDENTE" },
    });
  } else {
    await tx.parcelaPagar.create({
      data: { contaPagarId: conta.id, numero: 1, vencimento, valor: custo },
    });
  }
  // Parcelas extras só existem se alguém parcelou manualmente; sem baixa
  // (já conferido acima), voltam a ser parcela única do custo atual.
  for (const extra of extras) {
    await tx.parcelaPagar.delete({ where: { id: extra.id } });
  }

  const atualizada = await tx.contaPagar.findUnique({
    where: { id: conta.id },
    include: incluirConta,
  });
  return { conta: atualizada, preservada: false };
}

// Resumo para a tela do pedido: estado da conta vinculada.
export function resumirContaLaboratorio(conta, preservada = false) {
  if (!conta) return null;
  const parcela = (conta.parcelas || [])[0] || null;
  return {
    id: conta.id,
    valor: Number(conta.valorTotal),
    status: conta.status,
    vencimento: parcela ? parcela.vencimento : null,
    // true quando a conta já tinha baixa e foi preservada sem alteração
    // (custo editado/zerado ou pedido cancelado depois da baixa).
    preservadaAposBaixa: Boolean(preservada),
  };
}
