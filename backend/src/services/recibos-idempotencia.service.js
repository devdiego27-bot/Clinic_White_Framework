// Recibo idempotente por parcela/pagamento (varredura 6).
//
// Um recibo ativo por parcela: gerar pelo pagamento, pela parcela ou
// manualmente vinculado devolve o recibo já existente em vez de
// duplicar — inclusive em corrida (índice único parcial no banco +
// captura de P2002 devolvendo o vencedor). Recibo cancelado não
// bloqueia um novo.

export function whereReciboAtivoParcelaOuPagamentos({ parcelaId = null, pagamentoIds = [] } = {}) {
  const ids = [...new Set((pagamentoIds || []).filter(Boolean))];
  const condicoes = [];
  if (parcelaId) condicoes.push({ parcelaReceberId: parcelaId });
  if (ids.length) condicoes.push({ pagamentoReceberId: { in: ids } });
  if (!condicoes.length) return null;
  return {
    status: { not: "CANCELADO" },
    OR: condicoes,
  };
}

export async function buscarReciboAtivoExistente(cliente, { parcelaId, pagamentoIds, include } = {}) {
  const where = whereReciboAtivoParcelaOuPagamentos({ parcelaId, pagamentoIds });
  if (!where || !cliente?.reciboPagamento?.findFirst) return null;
  return cliente.reciboPagamento.findFirst({
    where,
    ...(include ? { include } : {}),
    orderBy: { createdAt: "asc" },
  });
}

export async function criarReciboIdempotente(cliente, { dados, parcelaId, pagamentoIds, include } = {}) {
  const existente = await buscarReciboAtivoExistente(cliente, {
    parcelaId,
    pagamentoIds,
    include,
  });
  if (existente) return { recibo: existente, jaExistia: true, idempotente: true };
  try {
    const recibo = await cliente.reciboPagamento.create({
      data: {
        ...dados,
        ...(parcelaId ? { parcelaReceberId: parcelaId } : {}),
      },
      ...(include ? { include } : {}),
    });
    return { recibo, jaExistia: false, idempotente: false };
  } catch (erro) {
    if (erro?.code === "P2002") {
      const vencedor = await buscarReciboAtivoExistente(cliente, {
        parcelaId,
        pagamentoIds,
        include,
      });
      if (vencedor) return { recibo: vencedor, jaExistia: true, idempotente: true };
    }
    throw erro;
  }
}
