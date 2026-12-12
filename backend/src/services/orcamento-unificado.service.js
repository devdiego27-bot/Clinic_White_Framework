import { Prisma } from "@prisma/client";

import { converterDataCalendario } from "../utils/data-calendario.js";
import { normalizarTextoComparacao } from "../utils/normalizacao-texto.js";

/*
 * Orçamento unificado (aprovado pelo Diego em 2026-12-12).
 *
 * Um objeto só para Odontologia (plano de tratamento) e Harmonização
 * (orçamento), criável pela tela de Orçamentos nas duas áreas: o model
 * Orcamento (já multi-área) ganhou profissional, itens vinculados ao
 * procedimento cadastrado (snapshot nome/valor/duração) e aprovação que
 * gera/sincroniza a conta a receber sem duplicar.
 *
 * Dados existentes: orçamentos antigos seguem legíveis (campos novos
 * anuláveis) e planos de tratamento odontológicos legados continuam nas
 * suas rotas, além de aparecerem mapeados na leitura unificada
 * (GET /orcamentos/unificados) e poderem ser aprovados por ela gerando
 * a conta vinculada ao plano. Nada é migrado nem apagado.
 */

export function erroOrcamentoUnificado(mensagem, status = 422, codigo = "ORCAMENTO_UNIFICADO_INVALIDO") {
  const erro = new Error(mensagem);
  erro.status = status;
  erro.statusCode = status;
  erro.codigo = codigo;
  return erro;
}

const TIPOS_FORMA_PAGAMENTO = new Set([
  "DINHEIRO", "PIX", "CARTAO_CREDITO", "CARTAO_DEBITO",
  "BOLETO", "TRANSFERENCIA", "CHEQUE", "MISTO", "OUTRO",
]);

const ROTULOS_TIPO_FORMA = {
  DINHEIRO: "Dinheiro",
  PIX: "Pix",
  CARTAO_CREDITO: "Cartão de crédito",
  CARTAO_DEBITO: "Cartão de débito",
  BOLETO: "Boleto",
  TRANSFERENCIA: "Transferência",
  CHEQUE: "Cheque",
  MISTO: "Misto",
  OUTRO: "Outro",
};

// Forma de pagamento do orçamento validada contra as formas cadastradas
// (ativas): aceita o nome cadastrado (sem diferenciar caixa/acentos) ou
// o tipo (PIX, CARTAO_CREDITO...) quando existe forma ativa daquele
// tipo; grava sempre o nome cadastrado. Sem nenhuma forma cadastrada,
// aceita somente os tipos conhecidos — texto livre não entra.
export async function validarFormaPagamentoCadastrada(cliente, valor) {
  const texto = String(valor ?? "").trim();
  if (!texto) return null;

  const formas = await cliente.formaPagamento.findMany({
    where: { ativo: true, deletedAt: null },
    select: { id: true, nome: true, tipo: true },
    orderBy: { nome: "asc" },
  });

  const chave = normalizarTextoComparacao(texto);
  const porNome = formas.find((forma) => normalizarTextoComparacao(forma.nome) === chave);
  if (porNome) return { id: porNome.id, nome: porNome.nome, tipo: porNome.tipo };

  const tipo = texto.toUpperCase().replace(/[\s-]+/g, "_");
  if (TIPOS_FORMA_PAGAMENTO.has(tipo)) {
    const porTipo = formas.find((forma) => forma.tipo === tipo);
    if (porTipo) return { id: porTipo.id, nome: porTipo.nome, tipo: porTipo.tipo };
    if (formas.length === 0) return { id: null, nome: ROTULOS_TIPO_FORMA[tipo], tipo };
  }

  throw erroOrcamentoUnificado(
    formas.length
      ? `Forma de pagamento não cadastrada: "${texto}". Cadastre a forma ou escolha uma das cadastradas (${formas.map((f) => f.nome).join(", ")}).`
      : `Forma de pagamento inválida: "${texto}". Informe um tipo conhecido (Pix, Dinheiro, Cartão de crédito...) ou cadastre as formas de pagamento.`,
    422,
    "FORMA_PAGAMENTO_NAO_CADASTRADA",
  );
}

// Enum do PagamentoReceber a partir do nome/tipo gravado na conta.
export function formaPagamentoParaEnum(valor) {
  const texto = String(valor ?? "").trim();
  if (!texto) return null;
  const tipo = texto.toUpperCase().replace(/[\s-]+/g, "_");
  if (TIPOS_FORMA_PAGAMENTO.has(tipo)) return tipo;
  const chave = normalizarTextoComparacao(texto);
  for (const [codigo, rotulo] of Object.entries(ROTULOS_TIPO_FORMA)) {
    if (normalizarTextoComparacao(rotulo) === chave) return codigo;
  }
  if (chave.includes("pix")) return "PIX";
  if (chave.includes("credito")) return "CARTAO_CREDITO";
  if (chave.includes("debito")) return "CARTAO_DEBITO";
  if (chave.includes("dinheiro") || chave.includes("especie")) return "DINHEIRO";
  if (chave.includes("boleto")) return "BOLETO";
  if (chave.includes("transferencia") || chave.includes("ted") || chave.includes("doc")) return "TRANSFERENCIA";
  if (chave.includes("cheque")) return "CHEQUE";
  return "OUTRO";
}

// Profissionais reais da clínica para plano/orçamento. Causa do
// "Não definido": a lista antiga exigia perfil PROFISSIONAL + área
// permitida, excluindo o ADMIN (quem normalmente lança). Agora entram
// ADMIN e PROFISSIONAL ativos com acesso à área, e o usuário logado
// sempre aparece (é o profissional padrão quando não informado).
export async function listarProfissionaisClinica(cliente, { areaSistema = null, usuarioLogado = null } = {}) {
  const condicoes = [
    {
      perfil: { in: ["ADMIN", "PROFISSIONAL"] },
      ...(areaSistema
        ? { OR: [{ perfil: "ADMIN" }, { areasPermitidas: { has: areaSistema } }] }
        : {}),
    },
  ];
  if (usuarioLogado?.id) condicoes.push({ id: usuarioLogado.id });

  const profissionais = await cliente.usuario.findMany({
    where: { ativo: true, OR: condicoes },
    select: {
      id: true, nome: true, email: true, perfil: true,
      profissao: true, areasPermitidas: true, areaInicial: true,
    },
    orderBy: { nome: "asc" },
  });
  return profissionais.map((profissional) => ({
    ...profissional,
    usuarioLogado: profissional.id === usuarioLogado?.id,
  }));
}

export async function validarProfissionalOrcamento(cliente, profissionalId, { areaSistema = null, usuarioLogado = null } = {}) {
  const id = String(profissionalId ?? "").trim() || usuarioLogado?.id || null;
  if (!id) return null;
  const profissional = await cliente.usuario.findFirst({
    where: { id, ativo: true },
    select: { id: true, nome: true, perfil: true, areasPermitidas: true },
  });
  if (!profissional) {
    throw erroOrcamentoUnificado(
      "O profissional informado não existe ou está inativo.",
      422,
      "PROFISSIONAL_INVALIDO",
    );
  }
  const podeAtender = profissional.perfil === "ADMIN"
    || profissional.perfil === "PROFISSIONAL"
    || profissional.id === usuarioLogado?.id;
  if (!podeAtender) {
    throw erroOrcamentoUnificado(
      "O usuário informado não atua como profissional de atendimento.",
      422,
      "PROFISSIONAL_INVALIDO",
    );
  }
  if (
    areaSistema
    && profissional.perfil !== "ADMIN"
    && profissional.id !== usuarioLogado?.id
    && !(profissional.areasPermitidas || []).includes(areaSistema)
  ) {
    throw erroOrcamentoUnificado(
      "O profissional informado não possui acesso à área ativa.",
      422,
      "PROFISSIONAL_SEM_ACESSO_AREA",
    );
  }
  return { id: profissional.id, nome: profissional.nome };
}

export function totalOrcamentoCentavos({ itens = [], desconto = 0, acrescimo = 0 }) {
  const subtotal = itens.reduce(
    (total, item) => total + Math.round(Number(item.quantidade) * Number(item.valorUnitario) * 100),
    0,
  );
  return Math.max(0, subtotal - Math.round(Number(desconto) * 100) + Math.round(Number(acrescimo) * 100));
}

function adicionarMeses(dataOriginal, quantidade) {
  const data = new Date(dataOriginal);
  const diaOriginal = data.getUTCDate();
  data.setUTCDate(1);
  data.setUTCMonth(data.getUTCMonth() + quantidade);
  const ultimoDiaMes = new Date(Date.UTC(data.getUTCFullYear(), data.getUTCMonth() + 1, 0)).getUTCDate();
  data.setUTCDate(Math.min(diaOriginal, ultimoDiaMes));
  return data;
}

export function gerarParcelasReceber({ valorTotalCentavos, numeroParcelas, primeiroVencimento }) {
  const parcelas = Number(numeroParcelas) || 1;
  if (!Number.isInteger(parcelas) || parcelas <= 0) {
    throw erroOrcamentoUnificado("A quantidade de parcelas deve ser um número inteiro maior que zero.");
  }
  if (valorTotalCentavos < parcelas) {
    throw erroOrcamentoUnificado("O valor total é muito baixo para a quantidade de parcelas informada.");
  }
  const vencimento = converterDataCalendario(primeiroVencimento) || converterDataCalendario(new Date().toISOString().slice(0, 10));
  const valorBase = Math.floor(valorTotalCentavos / parcelas);
  const restantes = valorTotalCentavos - valorBase * parcelas;
  return Array.from({ length: parcelas }, (_, indice) => ({
    numero: indice + 1,
    vencimento: adicionarMeses(vencimento, indice),
    valor: new Prisma.Decimal(((valorBase + (indice < restantes ? 1 : 0)) / 100).toFixed(2)),
    valorPago: new Prisma.Decimal(0),
    status: "PENDENTE",
  }));
}

function centavosDe(valor, campo) {
  if (valor === undefined || valor === null || valor === "") return null;
  const numero = Number(String(valor).replace(",", "."));
  if (!Number.isFinite(numero) || numero < 0) {
    throw erroOrcamentoUnificado(`${campo} deve ser um valor válido, igual ou maior que zero.`);
  }
  return Math.round(numero * 100);
}

// Cria ou sincroniza a conta a receber da aprovação, sem duplicar:
// reaprovar com edição manual (valor/parcelas/vencimento/forma) atualiza
// a mesma conta enquanto não houver pagamento; com pagamento registrado,
// mudança de valor/parcelas é recusada com erro claro (não reescreve o
// que já foi recebido).
async function sincronizarContaAprovacao(cliente, {
  pacienteId, areaSistema, descricao, vinculo, valorTotalCentavos,
  numeroParcelas, primeiroVencimento, formaPagamentoNome,
}) {
  const contaExistente = await cliente.contaReceber.findFirst({
    where: vinculo,
    include: { parcelas: { orderBy: { numero: "asc" } }, pagamentos: true },
  });
  const parcelasNovas = gerarParcelasReceber({ valorTotalCentavos, numeroParcelas, primeiroVencimento });
  const valorTotal = new Prisma.Decimal((valorTotalCentavos / 100).toFixed(2));

  if (!contaExistente) {
    const conta = await cliente.contaReceber.create({
      data: {
        pacienteId,
        areaSistema,
        ...vinculo,
        descricao,
        dataCompetencia: new Date(),
        valorTotal,
        numeroParcelas: parcelasNovas.length,
        status: "PENDENTE",
        formaPagamento: formaPagamentoNome,
        parcelas: { create: parcelasNovas },
      },
      include: { parcelas: { orderBy: { numero: "asc" } }, pagamentos: true },
    });
    return { conta, criada: true, sincronizada: false };
  }

  if (contaExistente.status === "CANCELADA") {
    throw erroOrcamentoUnificado(
      "A conta a receber vinculada foi cancelada; reative ou crie uma nova conta pelo financeiro do paciente antes de aprovar novamente.",
      409,
      "CONTA_APROVACAO_CANCELADA",
    );
  }

  const temPagamento = (contaExistente.pagamentos || []).some((pagamento) => !pagamento.estornado);
  const valorAtualCentavos = Math.round(Number(contaExistente.valorTotal) * 100);
  const mudouValor = valorAtualCentavos !== valorTotalCentavos;
  const mudouParcelas = contaExistente.parcelas.length !== parcelasNovas.length
    || contaExistente.parcelas.some((parcela, indice) =>
      Math.round(Number(parcela.valor) * 100) !== Math.round(Number(parcelasNovas[indice].valor) * 100)
      || new Date(parcela.vencimento).toISOString().slice(0, 10)
        !== parcelasNovas[indice].vencimento.toISOString().slice(0, 10));

  if (temPagamento && (mudouValor || mudouParcelas)) {
    throw erroOrcamentoUnificado(
      "A conta a receber já possui pagamento registrado; valor e parcelas não podem ser alterados pela reaprovação. Ajuste pelo financeiro do paciente.",
      409,
      "CONTA_APROVACAO_COM_PAGAMENTO",
    );
  }

  if (!mudouValor && !mudouParcelas && contaExistente.formaPagamento === formaPagamentoNome) {
    return { conta: contaExistente, criada: false, sincronizada: false };
  }

  if (mudouValor || mudouParcelas) {
    await cliente.parcelaReceber.deleteMany({ where: { contaReceberId: contaExistente.id } });
    await cliente.parcelaReceber.createMany({
      data: parcelasNovas.map((parcela) => ({ ...parcela, contaReceberId: contaExistente.id })),
    });
  }
  const conta = await cliente.contaReceber.update({
    where: { id: contaExistente.id },
    data: {
      descricao,
      valorTotal,
      numeroParcelas: parcelasNovas.length,
      formaPagamento: formaPagamentoNome,
      status: contaExistente.status === "PAGA" && mudouValor ? "PENDENTE" : contaExistente.status,
    },
    include: { parcelas: { orderBy: { numero: "asc" } }, pagamentos: true },
  });
  return { conta, criada: false, sincronizada: true };
}

function dadosContaAprovacao(dados = {}) {
  const conta = dados.conta && typeof dados.conta === "object" ? dados.conta : {};
  return {
    valorTotalCentavos: centavosDe(dados.valorTotal ?? conta.valorTotal, "Valor total da conta"),
    numeroParcelas: dados.numeroParcelas ?? conta.numeroParcelas ?? dados.parcelas ?? conta.parcelas,
    primeiroVencimento: dados.primeiroVencimento ?? conta.primeiroVencimento
      ?? dados.vencimento ?? conta.vencimento ?? null,
    formaPagamento: dados.formaPagamento ?? conta.formaPagamento ?? null,
  };
}

// Aprova o orçamento unificado e gera/sincroniza a conta. Edição manual
// enviada na aprovação (valorTotal, numeroParcelas, primeiroVencimento,
// formaPagamento) vale sobre os valores do orçamento e fica gravada nele.
export async function aprovarOrcamentoUnificado({ cliente, orcamentoId, usuario = null, dados = {} }) {
  const orcamento = await cliente.orcamento.findUnique({
    where: { id: orcamentoId },
    include: { itens: { orderBy: { ordem: "asc" } }, paciente: { select: { id: true, nome: true } } },
  });
  if (!orcamento) {
    throw erroOrcamentoUnificado("Orçamento não encontrado.", 404, "ORCAMENTO_NAO_ENCONTRADO");
  }
  if (["RECUSADO", "CANCELADO"].includes(orcamento.status)) {
    throw erroOrcamentoUnificado(
      `Orçamento ${orcamento.status === "RECUSADO" ? "recusado" : "cancelado"} não pode ser aprovado.`,
      409,
      "ORCAMENTO_NAO_APROVAVEL",
    );
  }

  const edicao = dadosContaAprovacao(dados);
  const valorTotalCentavos = edicao.valorTotalCentavos
    ?? totalOrcamentoCentavos({ itens: orcamento.itens, desconto: orcamento.desconto, acrescimo: orcamento.acrescimo });
  if (valorTotalCentavos <= 0) {
    throw erroOrcamentoUnificado("O orçamento aprovado precisa ter valor total maior que zero para gerar a conta a receber.");
  }
  const numeroParcelas = Number(edicao.numeroParcelas ?? orcamento.parcelas) || 1;
  const primeiroVencimento = edicao.primeiroVencimento ?? orcamento.primeiroVencimento ?? new Date();
  const forma = await validarFormaPagamentoCadastrada(
    cliente,
    edicao.formaPagamento ?? orcamento.formaPagamento,
  );

  const { conta, criada, sincronizada } = await sincronizarContaAprovacao(cliente, {
    pacienteId: orcamento.pacienteId,
    areaSistema: orcamento.areaSistema,
    descricao: orcamento.titulo || `Orçamento aprovado — ${orcamento.paciente?.nome || "paciente"}`,
    vinculo: { orcamentoId: orcamento.id },
    valorTotalCentavos,
    numeroParcelas,
    primeiroVencimento,
    formaPagamentoNome: forma?.nome || null,
  });

  const atualizado = await cliente.orcamento.update({
    where: { id: orcamento.id },
    data: {
      status: orcamento.status === "CONCLUIDO" ? "CONCLUIDO" : "APROVADO",
      aprovadoEm: orcamento.aprovadoEm || new Date(),
      parcelas: numeroParcelas,
      primeiroVencimento: converterDataCalendario(primeiroVencimento),
      formaPagamento: forma?.nome || orcamento.formaPagamento,
      profissionalId: orcamento.profissionalId || usuario?.id || null,
      profissionalNome: orcamento.profissionalNome || usuario?.nome || null,
    },
  });

  return { orcamento: atualizado, conta, contaCriada: criada, contaSincronizada: sincronizada, idempotente: !criada && !sincronizada };
}

function numeroSeguro(valor) {
  const numero = Number(valor);
  return Number.isFinite(numero) ? numero : 0;
}

// Plano de tratamento legado mapeado para o formato unificado (leitura).
// Inclui subtotal/valorParcela como o orçamento serializado: sem eles a
// tela mostrava "R$NaN"/"NaNx" no card e no documento do plano odonto.
export function mapearPlanoLegado(plano) {
  const itens = (plano.itens || []).map((item) => ({
    id: item.id,
    ordem: item.ordem,
    procedimentoId: item.procedimentoId,
    procedimento: item.procedimentoNome,
    descricao: item.descricao,
    quantidade: numeroSeguro(item.quantidade) || 1,
    valorUnitario: numeroSeguro(item.valorUnitario),
    duracaoMinutos: item.procedimento?.duracaoMinutos ?? null,
    status: item.status,
  }));
  const desconto = numeroSeguro(plano.desconto);
  const acrescimo = numeroSeguro(plano.acrescimo);
  const subtotalItens = itens.reduce(
    (total, item) => total + item.quantidade * item.valorUnitario,
    0,
  );
  const totalCalculado = Math.max(0, subtotalItens - desconto + acrescimo);
  const total = numeroSeguro(plano.valorTotal) || totalCalculado;
  const subtotal = subtotalItens || Math.max(0, total + desconto - acrescimo);
  const parcelas = Math.max(1, Math.trunc(numeroSeguro(plano.parcelas)) || 1);
  return {
    id: plano.id,
    origem: "PLANO_ODONTOLOGICO_LEGADO",
    tipoDocumento: "PLANO_TRATAMENTO",
    areaSistema: plano.areaSistema,
    pacienteId: plano.prontuario?.pacienteId || null,
    paciente: plano.prontuario?.paciente || null,
    data: plano.dataPlano,
    validade: plano.validadeAte,
    status: plano.status,
    titulo: plano.titulo,
    desconto,
    acrescimo,
    subtotal,
    total,
    valorParcela: total / parcelas,
    formaPagamento: plano.formaPagamento ?? null,
    parcelas,
    primeiroVencimento: null,
    profissionalId: plano.profissionalResponsavelId,
    profissionalNome: plano.profissionalResponsavel?.nome || null,
    aprovadoEm: plano.aprovadoEm,
    observacoes: plano.observacoes,
    itens,
    pontosAplicacao: [],
    contaReceber: plano.contaReceberUnificada || null,
    createdAt: plano.createdAt,
    updatedAt: plano.updatedAt,
  };
}

export async function aprovarPlanoLegadoUnificado({ cliente, planoId, usuario = null, dados = {} }) {
  const plano = await cliente.planoTratamentoOdontologico.findUnique({
    where: { id: planoId },
    include: {
      itens: { where: { status: { not: "CANCELADO" } }, orderBy: { ordem: "asc" } },
      prontuario: { select: { pacienteId: true, paciente: { select: { id: true, nome: true } } } },
      profissionalResponsavel: { select: { id: true, nome: true } },
    },
  });
  if (!plano) {
    throw erroOrcamentoUnificado("Plano de tratamento não encontrado.", 404, "PLANO_NAO_ENCONTRADO");
  }
  if (["RECUSADO", "CANCELADO", "CONCLUIDO"].includes(plano.status)) {
    throw erroOrcamentoUnificado("Este plano de tratamento não pode ser aprovado.", 409, "PLANO_NAO_APROVAVEL");
  }

  const edicao = dadosContaAprovacao(dados);
  const totalItens = plano.itens.reduce(
    (total, item) => total + Math.round(Number(item.valorTotal) * 100),
    0,
  );
  const valorTotalCentavos = edicao.valorTotalCentavos
    ?? (Math.round(Number(plano.valorTotal) * 100) || totalItens);
  if (valorTotalCentavos <= 0) {
    throw erroOrcamentoUnificado("O plano aprovado precisa ter valor total maior que zero para gerar a conta a receber.");
  }
  const numeroParcelas = Number(edicao.numeroParcelas) || 1;
  const primeiroVencimento = edicao.primeiroVencimento ?? new Date();
  const forma = await validarFormaPagamentoCadastrada(cliente, edicao.formaPagamento);

  const { conta, criada, sincronizada } = await sincronizarContaAprovacao(cliente, {
    pacienteId: plano.prontuario.pacienteId,
    areaSistema: plano.areaSistema,
    descricao: plano.titulo || `Plano de tratamento aprovado — ${plano.prontuario.paciente?.nome || "paciente"}`,
    vinculo: { planoTratamentoOdontologicoId: plano.id },
    valorTotalCentavos,
    numeroParcelas,
    primeiroVencimento,
    formaPagamentoNome: forma?.nome || null,
  });

  const atualizado = await cliente.planoTratamentoOdontologico.update({
    where: { id: plano.id },
    data: {
      status: plano.status === "EM_EXECUCAO" ? "EM_EXECUCAO" : "APROVADO",
      aprovadoEm: plano.aprovadoEm || new Date(),
      profissionalResponsavelId: plano.profissionalResponsavelId || usuario?.id || null,
    },
    include: {
      itens: { orderBy: { ordem: "asc" } },
      prontuario: { select: { pacienteId: true, paciente: { select: { id: true, nome: true } } } },
      profissionalResponsavel: { select: { id: true, nome: true } },
      contaReceberUnificada: true,
    },
  });

  return {
    orcamento: mapearPlanoLegado(atualizado),
    conta,
    contaCriada: criada,
    contaSincronizada: sincronizada,
    idempotente: !criada && !sincronizada,
  };
}
