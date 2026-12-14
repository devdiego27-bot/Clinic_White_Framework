// Recibo idempotente por parcela/pagamento (varreduras 6 e 7).
//
// Um recibo ATIVO por parcela/pagamento em TODOS os caminhos de
// entrada: gerar pelo pagamento, gerar pela parcela, manual
// vinculado (parcelaId, parcelaReceberId, pagamentoId,
// pagamentoReceberId ou contaReceberId resolvidos pelo controller),
// manual avulso vinculado depois e edição movendo o recibo para
// outra parcela. Recibo cancelado não bloqueia um novo.
//
// Varredura 7 — por que o manual ainda duplicava: a busca só casava
// `parcelaReceberId`/`pagamentoReceberId` exatos. Recibo legado
// criado só com pagamento (parcelaReceberId nulo, anterior ao
// backfill) não era achado pela busca por parcela, e manual
// vinculado só pelo pagamento não enxergava o recibo da parcela
// criado por outro pagamento dela. Agora a busca também casa pela
// relação pagamentoReceber.parcelaId e resolve a parcela dos
// pagamentos informados. Sem índice único (legado duplicado impedia
// a criação), a corrida é serializada com advisory lock por
// parcela/pagamento dentro de transação, quando o cliente suporta.

function idsUnicos(valores) {
  return [...new Set((valores || []).filter(Boolean).map(String))];
}

export function whereReciboAtivoParcelaOuPagamentos({
  parcelaId = null,
  parcelaIds = [],
  pagamentoIds = [],
} = {}) {
  const parcelas = idsUnicos([parcelaId, ...(parcelaIds || [])]);
  const pagamentos = idsUnicos(pagamentoIds);
  const condicoes = [];
  if (parcelas.length) condicoes.push({ parcelaReceberId: { in: parcelas } });
  if (pagamentos.length) condicoes.push({ pagamentoReceberId: { in: pagamentos } });
  // Legado: recibo só com pagamento vinculado, sem parcelaReceberId.
  if (parcelas.length) {
    condicoes.push({ pagamentoReceber: { parcelaId: { in: parcelas } } });
  }
  if (!condicoes.length) return null;
  return {
    status: { not: "CANCELADO" },
    OR: condicoes,
  };
}

// Resolve as parcelas dos pagamentos informados (manual vinculado só
// pelo pagamento precisa enxergar o recibo da parcela inteira).
async function resolverParcelaIds(cliente, { parcelaId, pagamentoIds }) {
  const parcelas = idsUnicos([parcelaId]);
  const pagamentos = idsUnicos(pagamentoIds);
  if (pagamentos.length && cliente?.pagamentoReceber?.findMany) {
    try {
      const encontrados = await cliente.pagamentoReceber.findMany({
        where: { id: { in: pagamentos } },
        select: { id: true, parcelaId: true },
      });
      for (const pagamento of encontrados || []) {
        if (pagamento?.parcelaId) parcelas.push(String(pagamento.parcelaId));
      }
    } catch {
      // Sem a resolução, a busca por pagamento continua valendo.
    }
  }
  return idsUnicos(parcelas);
}

export async function buscarReciboAtivoExistente(
  cliente,
  { parcelaId, pagamentoIds, include, ignorarReciboId = null } = {},
) {
  if (!cliente?.reciboPagamento?.findFirst) return null;
  const parcelaIds = await resolverParcelaIds(cliente, { parcelaId, pagamentoIds });
  const where = whereReciboAtivoParcelaOuPagamentos({ parcelaIds, pagamentoIds });
  if (!where) return null;
  if (ignorarReciboId) where.id = { not: ignorarReciboId };
  return cliente.reciboPagamento.findFirst({
    where,
    ...(include ? { include } : {}),
    orderBy: { createdAt: "asc" },
  });
}

async function criarReciboSemTrava(cliente, { dados, parcelaId, pagamentoIds, include }) {
  const existente = await buscarReciboAtivoExistente(cliente, {
    parcelaId,
    pagamentoIds,
    include,
  });
  if (existente) {
    return {
      recibo: existente,
      jaExistia: true,
      idempotente: true,
      mensagem:
        "Já existia um recibo ativo para esta parcela/pagamento; o recibo existente foi mantido e nenhum novo recibo foi criado.",
    };
  }
  try {
    const recibo = await cliente.reciboPagamento.create({
      data: {
        ...dados,
        ...(parcelaId ? { parcelaReceberId: parcelaId } : {}),
      },
      ...(include ? { include } : {}),
    });
    return { recibo, jaExistia: false, idempotente: false, mensagem: null };
  } catch (erro) {
    if (erro?.code === "P2002") {
      const vencedor = await buscarReciboAtivoExistente(cliente, {
        parcelaId,
        pagamentoIds,
        include,
      });
      if (vencedor) {
        return {
          recibo: vencedor,
          jaExistia: true,
          idempotente: true,
          mensagem:
            "Já existia um recibo ativo para esta parcela/pagamento; o recibo existente foi mantido e nenhum novo recibo foi criado.",
        };
      }
    }
    throw erro;
  }
}

export async function criarReciboIdempotente(cliente, opcoes = {}) {
  const { parcelaId = null, pagamentoIds = [] } = opcoes;
  const chave = parcelaId
    ? `recibo-parcela:${parcelaId}`
    : idsUnicos(pagamentoIds).length
      ? `recibo-pagamento:${idsUnicos(pagamentoIds).sort().join(",")}`
      : null;
  // Corrida/clique duplo sem índice único parcial (legado duplicado
  // impedia o índice): serializa por parcela/pagamento. Clientes de
  // teste sem $transaction seguem o caminho direto.
  if (chave && typeof cliente?.$transaction === "function") {
    return cliente.$transaction(async (transacao) => {
      if (typeof transacao.$executeRaw === "function") {
        await transacao.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${chave}, 0))`;
      }
      return criarReciboSemTrava(transacao, opcoes);
    });
  }
  return criarReciboSemTrava(cliente, opcoes);
}

// Vínculo posterior / edição: mover um recibo (avulso ou de outra
// parcela) para uma parcela/pagamento que já tem recibo ativo é
// recusado com o recibo existente identificado — nunca cria o
// segundo ativo nem apaga/funde o legado.
export async function validarVinculoRecibo(cliente, {
  reciboId = null,
  parcelaId = null,
  pagamentoIds = [],
  include,
} = {}) {
  if (!parcelaId && !idsUnicos(pagamentoIds).length) {
    return { ok: true, existente: null };
  }
  const existente = await buscarReciboAtivoExistente(cliente, {
    parcelaId,
    pagamentoIds,
    include,
    ignorarReciboId: reciboId,
  });
  if (!existente) return { ok: true, existente: null };
  const erro = new Error(
    `Esta parcela/pagamento já possui o recibo ativo ${existente.numero || "(rascunho sem número)"}. ` +
      "Cancele o recibo excedente antes de vincular outro; nenhum recibo foi alterado.",
  );
  erro.status = 409;
  erro.statusCode = 409;
  erro.codigo = "RECIBO_ATIVO_JA_EXISTE";
  erro.reciboExistente = existente;
  throw erro;
}

// Legado duplicado: agrupa recibos ativos pelo vínculo
// (parcela, senão pagamento) e marca os excedentes. Nada é apagado
// ou fundido; a listagem expõe o alerta e o cancelamento do
// excedente é manual (cancelado não bloqueia novo).
export function chaveVinculoRecibo(recibo) {
  const parcelaId =
    recibo?.parcelaReceberId || recibo?.pagamentoReceber?.parcelaId || null;
  if (parcelaId) return `parcela:${parcelaId}`;
  if (recibo?.pagamentoReceberId) return `pagamento:${recibo.pagamentoReceberId}`;
  return null;
}

export function analisarDuplicadosRecibos(recibos = []) {
  const grupos = new Map();
  for (const recibo of recibos || []) {
    if (!recibo || recibo.status === "CANCELADO") continue;
    const chave = chaveVinculoRecibo(recibo);
    if (!chave) continue;
    if (!grupos.has(chave)) grupos.set(chave, []);
    grupos.get(chave).push(recibo);
  }
  const duplicados = [];
  const idsExcedentes = new Set();
  for (const [chave, grupo] of grupos.entries()) {
    if (grupo.length < 2) continue;
    const ordenado = [...grupo].sort(
      (a, b) => new Date(a.createdAt || 0) - new Date(b.createdAt || 0),
    );
    for (const excedente of ordenado.slice(1)) idsExcedentes.add(excedente.id);
    duplicados.push({
      chave,
      parcelaReceberId: chave.startsWith("parcela:") ? chave.slice(8) : null,
      pagamentoReceberId: chave.startsWith("pagamento:") ? chave.slice(10) : null,
      quantidadeAtivos: ordenado.length,
      reciboMantidoId: ordenado[0].id,
      recibosExcedentesIds: ordenado.slice(1).map((recibo) => recibo.id),
      numeros: ordenado.map((recibo) => recibo.numero || null),
      alerta:
        "Existem recibos ativos duplicados para a mesma parcela/pagamento (legado). " +
        "Cancele o excedente; o sistema não apaga nem funde recibos automaticamente.",
    });
  }
  return { duplicados, idsExcedentes };
}

// Contador/valor ativo coerentes: o valor ativo conta UMA vez por
// vínculo (o recibo mantido); o bruto e o excedente vão separados
// para a tela não mostrar o dobro como se fosse receita nova.
export function resumirRecibosAtivos(recibos = []) {
  const { duplicados, idsExcedentes } = analisarDuplicadosRecibos(recibos);
  const ativos = (recibos || []).filter(
    (recibo) => recibo && recibo.status !== "CANCELADO",
  );
  const centavos = (recibo) => Math.round(Number(recibo.valor || 0) * 100);
  const valorAtivoBrutoCentavos = ativos.reduce((total, r) => total + centavos(r), 0);
  const valorExcedenteCentavos = ativos
    .filter((recibo) => idsExcedentes.has(recibo.id))
    .reduce((total, r) => total + centavos(r), 0);
  return {
    quantidadeAtivos: ativos.length,
    quantidadeAtivosSemDuplicar: ativos.length - idsExcedentes.size,
    quantidadeCancelados: (recibos || []).filter(
      (recibo) => recibo?.status === "CANCELADO",
    ).length,
    quantidadeDuplicadosLegado: idsExcedentes.size,
    valorAtivo: (valorAtivoBrutoCentavos - valorExcedenteCentavos) / 100,
    valorAtivoBruto: valorAtivoBrutoCentavos / 100,
    valorExcedenteDuplicado: valorExcedenteCentavos / 100,
    duplicados,
    definicao:
      "Valor ativo conta um recibo por parcela/pagamento; excedentes legados duplicados aparecem separados e não dobram o total.",
  };
}

// Vínculo posterior com a MESMA trava da criação (varredura 8):
// validar e atualizar dentro da transação serializada por
// parcela/pagamento. Antes validarVinculoRecibo e o update eram
// duas operações soltas: dois avulsos vinculando à mesma parcela em
// paralelo passavam os dois na validação e viravam dois ativos.
export async function atualizarReciboComVinculoIdempotente(cliente, {
  reciboId,
  dados,
  parcelaId = null,
  pagamentoIds = [],
  include,
} = {}) {
  const executar = async (transacao) => {
    await validarVinculoRecibo(transacao, {
      reciboId,
      parcelaId,
      pagamentoIds,
      include,
    });
    try {
      return await transacao.reciboPagamento.update({
        where: { id: reciboId },
        data: dados,
        ...(include ? { include } : {}),
      });
    } catch (erro) {
      if (erro?.code === "P2002") {
        const existente = await buscarReciboAtivoExistente(transacao, {
          parcelaId,
          pagamentoIds,
          include,
          ignorarReciboId: reciboId,
        }).catch(() => null);
        const conflito = new Error(
          `Esta parcela/pagamento já possui o recibo ativo ${existente?.numero || "(rascunho sem número)"}. ` +
            "Cancele o recibo excedente antes de vincular outro; nenhum recibo foi alterado.",
        );
        conflito.status = 409;
        conflito.statusCode = 409;
        conflito.codigo = "RECIBO_ATIVO_JA_EXISTE";
        conflito.reciboExistente = existente;
        throw conflito;
      }
      throw erro;
    }
  };
  const chave = parcelaId
    ? `recibo-parcela:${parcelaId}`
    : idsUnicos(pagamentoIds).length
      ? `recibo-pagamento:${idsUnicos(pagamentoIds).sort().join(",")}`
      : null;
  if (chave && typeof cliente?.$transaction === "function") {
    return cliente.$transaction(async (transacao) => {
      if (typeof transacao.$executeRaw === "function") {
        await transacao.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${chave}, 0))`;
      }
      return executar(transacao);
    });
  }
  return executar(cliente);
}
