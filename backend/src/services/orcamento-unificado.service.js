import { Prisma } from "@prisma/client";

import { converterDataCalendario } from "../utils/data-calendario.js";
import { normalizarTextoComparacao } from "../utils/normalizacao-texto.js";
import {
  SELECAO_PROFISSIONAL_SELETOR,
  comFlagsProfissional,
  profissionalAtendeArea,
  profissionalPodeSerPadrao,
  whereProfissionaisDaArea,
} from "../lib/profissionais-area.js";
import {
  avaliarAdocaoContaOrcamento,
  avisoReutilizacaoConta,
  buscarContaManualCompativel,
  centavosDe as centavosDeConta,
  limparTextoFinanceiroVisivel,
} from "./cobranca-unica.service.js";
import {
  liberarProducoesDaContaQuitada,
  reverterProducoesVinculadas,
  vincularProducoesSemConta,
} from "./gestao-repasse-profissional.service.js";
import {
  executarComAcessoEntreAreas,
  obterAreaAtivaContexto,
} from "../lib/contexto-area-requisicao.js";
import { normalizarAreaSistema, rotuloAreaSistema } from "../lib/escopo-area.js";
import {
  deCentavos,
  numeroMonetario,
  multiplicarCentavos,
  paraCentavos,
  parcelasCentavos,
  previsaoParcelas,
} from "../utils/dinheiro.js";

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
export async function validarFormaPagamentoCadastrada(cliente, valor, opcoes = {}) {
  const texto = String(valor ?? "").trim();
  if (!texto) return null;
  // Varredura 7: forma "somente esta área" NÃO vaza para a outra.
  // Vale a forma da área do lançamento ou Ambas (areaSistema null,
  // escolha explícita/legado compartilhado com selo). A leitura é
  // entre áreas só para distinguir "não cadastrada" de "cadastrada
  // somente na outra área" e recusar com mensagem clara — nunca
  // para aceitar a forma da outra área. Sem área conhecida
  // (chamada interna legada), mantém o comportamento anterior.
  const areaSistema = normalizarAreaSistema(
    opcoes?.areaSistema ?? obterAreaAtivaContexto(),
  );
  const formas = await executarComAcessoEntreAreas(() =>
    cliente.formaPagamento.findMany({
      where: { ativo: true, deletedAt: null },
      select: { id: true, nome: true, tipo: true, areaSistema: true },
      orderBy: { nome: "asc" },
    }),
  );
  const visivel = (forma) =>
    !areaSistema || !forma.areaSistema || forma.areaSistema === areaSistema;
  const comSelo = (forma) => ({
    id: forma.id,
    nome: forma.nome,
    tipo: forma.tipo,
    areaSistema: forma.areaSistema ?? null,
    compartilhadoAmbas: !forma.areaSistema,
    areaSistemaRotulo: rotuloAreaSistema(forma.areaSistema),
  });
  const erroOutraArea = (forma) =>
    erroOrcamentoUnificado(
      `A forma de pagamento "${forma.nome}" é somente de ${rotuloAreaSistema(forma.areaSistema)} ` +
        `e não pode ser usada em ${rotuloAreaSistema(areaSistema)}. ` +
        "Escolha uma forma desta área ou uma forma Ambas.",
      422,
      "FORMA_PAGAMENTO_OUTRA_AREA",
    );

  // Id da forma cadastrada (dropdown pode enviar o id): nome exato
  // gravado, sem depender de tipo/nome digitado.
  const porId = formas.find((forma) => forma.id === texto);
  if (porId) {
    if (!visivel(porId)) throw erroOutraArea(porId);
    return comSelo(porId);
  }

  const chave = normalizarTextoComparacao(texto);
  const porNome = formas.filter(
    (forma) => normalizarTextoComparacao(forma.nome) === chave,
  );
  if (porNome.length) {
    const escolhida =
      porNome.find((forma) => forma.areaSistema === areaSistema) ||
      porNome.find((forma) => visivel(forma));
    if (!escolhida) throw erroOutraArea(porNome[0]);
    return comSelo(escolhida);
  }

  const tipo = texto.toUpperCase().replace(/[\s-]+/g, "_");
  if (TIPOS_FORMA_PAGAMENTO.has(tipo)) {
    const doTipo = formas.filter((forma) => forma.tipo === tipo);
    // Tipo puro: prefere a forma da área ativa, depois Ambas. Com
    // várias formas do mesmo tipo, o nome gravado é o dessa forma;
    // para escolher outra do mesmo tipo, envie o nome ou o id.
    const escolhida =
      doTipo.find((forma) => forma.areaSistema === areaSistema) ||
      doTipo.find((forma) => visivel(forma));
    if (escolhida) return comSelo(escolhida);
    if (doTipo.length && areaSistema) throw erroOutraArea(doTipo[0]);
    if (formas.length === 0) {
      return {
        id: null,
        nome: ROTULOS_TIPO_FORMA[tipo],
        tipo,
        areaSistema: null,
        compartilhadoAmbas: true,
        areaSistemaRotulo: "Ambas",
      };
    }
  }

  const visiveis = formas.filter(visivel);
  throw erroOrcamentoUnificado(
    visiveis.length
      ? `Forma de pagamento não cadastrada nesta área: "${texto}". Cadastre a forma ou escolha uma das cadastradas (${visiveis.map((f) => f.nome).join(", ")}).`
      : `Forma de pagamento inválida: "${texto}". Informe um tipo conhecido (Pix, Dinheiro, Cartão de crédito...) ou cadastre as formas de pagamento.`,
    422,
    "FORMA_PAGAMENTO_NAO_CADASTRADA",
  );
}

export function rotuloTipoFormaPagamento(tipo) {
  return ROTULOS_TIPO_FORMA[String(tipo || "").toUpperCase()] || null;
}

// Nome exibível da forma: nome cadastrado sempre que existe; nunca
// só o tipo (e nunca "Outro") quando há nome gravado.
export function nomeExibivelFormaPagamento(registro) {
  if (!registro) return null;
  const nome = String(
    registro.formaPagamentoNome || registro.nome || "",
  ).trim();
  if (nome) return nome;
  const forma = String(registro.formaPagamento || "").trim();
  if (forma && !TIPOS_FORMA_PAGAMENTO.has(forma.toUpperCase())) return forma;
  return rotuloTipoFormaPagamento(forma || registro.tipo);
}

// Descrição da conta do orçamento/plano com TODOS os itens
// (varredura 7: antes só o título/primeiro item aparecia).
export function descricaoContaOrcamento({ titulo = null, itens = [], pacienteNome = null } = {}) {
  const nomes = (itens || [])
    .map((item) => {
      const nome = String(
        item?.procedimento || item?.procedimentoNome || item?.nome || item?.descricao || "",
      ).trim();
      if (!nome) return null;
      const quantidade = Number(item?.quantidade);
      return Number.isFinite(quantidade) && quantidade !== 1
        ? `${quantidade}x ${nome}`
        : nome;
    })
    .filter(Boolean);
  const base = String(titulo || "").trim();
  if (nomes.length) {
    const lista = nomes.join(" + ");
    return base && !lista.toLowerCase().includes(base.toLowerCase())
      ? `${base} — ${lista}`
      : lista;
  }
  return base || `Orçamento aprovado — ${pacienteNome || "paciente"}`;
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

// Profissionais reais da clínica para plano/orçamento (varredura 5):
// regra única de profissionais-area.js — ativo, perfil de atendimento
// e área ativa em areasPermitidas. ADMIN sem a área não é curinga e o
// logado demo/OUTRO não vira padrão.
export async function listarProfissionaisClinica(cliente, { areaSistema = null, usuarioLogado = null } = {}) {
  const profissionais = await cliente.usuario.findMany({
    where: whereProfissionaisDaArea(areaSistema),
    select: SELECAO_PROFISSIONAL_SELETOR,
    orderBy: { nome: "asc" },
  });
  return profissionais
    .filter((profissional) => profissionalAtendeArea(profissional, areaSistema))
    .map((profissional) => ({
      ...comFlagsProfissional(profissional, areaSistema),
      usuarioLogado: profissional.id === usuarioLogado?.id,
    }));
}

export async function validarProfissionalOrcamento(cliente, profissionalId, { areaSistema = null, pacienteId = null, agendamentoId = null } = {}) {
  // Varredura 6: usuário logado NUNCA é presumido (antes o orçamento
  // nascia com quem estava logado). Sem profissional informado, o
  // único padrão é o profissional do agendamento ou o responsável
  // do paciente, validado clínico e da área; senão fica vazio.
  let id = String(profissionalId ?? "").trim() || null;
  let padrao = false;
  if (!id && agendamentoId && cliente.agendamento?.findFirst) {
    const agendamento = await cliente.agendamento.findFirst({
      where: { id: agendamentoId },
      select: { profissionalId: true },
    }).catch(() => null);
    id = agendamento?.profissionalId || null;
    padrao = Boolean(id);
  }
  if (!id && pacienteId && cliente.paciente?.findFirst) {
    const paciente = await cliente.paciente.findFirst({
      where: { id: pacienteId },
      select: { responsavelAtendimentoId: true },
    }).catch(() => null);
    id = paciente?.responsavelAtendimentoId || null;
    padrao = Boolean(id);
  }
  if (!id) return null;
  const profissional = await cliente.usuario.findFirst({
    where: { id, ativo: true },
    select: { id: true, nome: true, perfil: true, profissao: true, ativo: true, areasPermitidas: true },
  });
  if (!profissional) {
    throw erroOrcamentoUnificado(
      "O profissional informado não existe ou está inativo.",
      422,
      "PROFISSIONAL_INVALIDO",
    );
  }
  if (!profissionalAtendeArea(profissional, areaSistema)) {
    // Padrão inválido (responsável de outra área) só fica vazio;
    // profissional escolhido explicitamente de outra área é erro.
    if (padrao) return null;
    throw erroOrcamentoUnificado(
      "O profissional selecionado não atende nesta área. Escolha um profissional da área ativa.",
      422,
      "PROFISSIONAL_SEM_ACESSO_AREA",
    );
  }
  if (padrao && !profissionalPodeSerPadrao(profissional, areaSistema)) {
    return null;
  }
  return { id: profissional.id, nome: profissional.nome };
}

// Centavos exatos (varredura 10): item com desconto/acréscimo
// próprio entra na conta (antes era ignorado e o total divergia do
// item), e desconto maior que o total é erro claro, nunca clamp
// silencioso para zero.
export function subtotalOrcamentoCentavos(itens = []) {
  return (itens || []).reduce((total, item) => {
    const bruto = item?.valorTotal !== undefined && item?.valorTotal !== null
      && item?.quantidade === undefined
      ? (paraCentavos(item.valorTotal) ?? 0)
      : (multiplicarCentavos(item?.quantidade ?? 1, item?.valorUnitario ?? 0) ?? 0)
        - (paraCentavos(item?.desconto ?? 0) ?? 0)
        + (paraCentavos(item?.acrescimo ?? 0) ?? 0);
    return total + bruto;
  }, 0);
}

export function totalOrcamentoCentavos({ itens = [], desconto = 0, acrescimo = 0 }) {
  const subtotal = subtotalOrcamentoCentavos(itens);
  const descontoCentavos = paraCentavos(desconto ?? 0) ?? 0;
  const acrescimoCentavos = paraCentavos(acrescimo ?? 0) ?? 0;
  // Zero/negativos (varredura 13): desconto negativo inflava o
  // total em silêncio e subtotal negativo (item com desconto maior
  // que o valor) gerava conta negativa. Total zero (desconto de
  // 100%) é válido aqui; quem aprova decide a cortesia sem conta.
  if (descontoCentavos < 0 || acrescimoCentavos < 0) {
    throw erroOrcamentoUnificado(
      "Desconto e acréscimo não podem ser negativos.",
      422,
      "DESCONTO_OU_ACRESCIMO_NEGATIVO",
    );
  }
  if (subtotal < 0) {
    throw erroOrcamentoUnificado(
      "O subtotal dos itens ficou negativo. Confira desconto e valores dos itens.",
      422,
      "SUBTOTAL_NEGATIVO",
    );
  }
  if (descontoCentavos > subtotal + acrescimoCentavos) {
    throw erroOrcamentoUnificado(
      "O desconto é maior que o valor total do orçamento. Ajuste o desconto.",
      422,
      "DESCONTO_MAIOR_QUE_TOTAL",
    );
  }
  return subtotal - descontoCentavos + acrescimoCentavos;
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
  const valores = parcelasCentavos(valorTotalCentavos, parcelas);
  return Array.from({ length: parcelas }, (_, indice) => ({
    numero: indice + 1,
    vencimento: adicionarMeses(vencimento, indice),
    valor: new Prisma.Decimal(deCentavos(valores[indice]).toFixed(2)),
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
  return paraCentavos(numero) ?? 0;
}

// Cria ou sincroniza a conta a receber da aprovação, sem duplicar:
// reaprovar com edição manual (valor/parcelas/vencimento/forma) atualiza
// a mesma conta enquanto não houver pagamento; com pagamento registrado,
// mudança de valor/parcelas é recusada com erro claro (não reescreve o
// que já foi recebido).
// Varredura 5 (cobrança única, sentido inverso): a evolução/fechamento
// ou o lançamento manual pode ter gerado a conta ANTES da aprovação do
// orçamento manual. Adotar essa conta (gravando o vínculo) em vez de
// criar a segunda. Conservador: item único, valor total exatamente
// igual e (vínculo explícito via produção do procedimento OU regra
// manual compatível); ambiguidade não adota nada.
// Varredura 6: vale para item único E multi-item. Candidatas:
// 1) contas ligadas por produção de QUALQUER procedimento dos itens
//    (evolução Harmonização / fechamento Odonto já cobraram);
// 2) conta manual compatível com qualquer item (mesmo total).
// Retorna { adotavel, conflito, origemAdotavel }: conflito = cobrança
// prévia provada mas não unificável com segurança (várias contas,
// total diferente, outro orçamento) — aprovar duplicaria, então o
// chamador bloqueia com 409 salvo confirmação explícita.
async function buscarContaAdotavelOrcamento(cliente, {
  pacienteId, areaSistema, itens, valorTotalCentavos, orcamentoId = null,
}) {
  if (!cliente.contaReceber?.findMany || !itens?.length) {
    return { adotavel: null, conflito: null, origemAdotavel: null };
  }
  const procedimentoIds = [...new Set(itens.map((item) => item.procedimentoId).filter(Boolean))];
  let candidatas = [];
  if (procedimentoIds.length && cliente.producaoProfissional?.findMany) {
    const producoes = await cliente.producaoProfissional.findMany({
      where: {
        pacienteId,
        areaSistema,
        procedimentoId: { in: procedimentoIds },
        statusRepasse: { not: "CANCELADO" },
        contaReceberId: { not: null },
      },
      select: { contaReceberId: true },
    }).catch(() => []);
    const ids = [...new Set(producoes.map((prod) => prod.contaReceberId))];
    for (const id of ids) {
      const conta = await cliente.contaReceber.findFirst({
        where: { id, pacienteId, areaSistema, status: { not: "CANCELADA" } },
      }).catch(() => null);
      // Conta já deste orçamento é sincronização normal, não conflito.
      if (conta && conta.orcamentoId !== orcamentoId) candidatas.push(conta);
    }
  }
  if (!candidatas.length) {
    // Item sem procedimentoId (nome livre): a produção não casa, mas a
    // conta da evolução/fechamento do mesmo paciente/área com descrição
    // contendo o nome de um item é a mesma cobrança — adotar/bloquear,
    // nunca duplicar em silêncio (provado no Postgres real varredura 6).
    const nomes = itens
      .map((item) => normalizarTextoComparacao(item.procedimento || item.procedimentoNome || ""))
      .filter((nome) => nome.length >= 4);
    if (nomes.length) {
      const inicioJanela = new Date(Date.now() - 90 * 86400000);
      const contasEvolucao = await cliente.contaReceber.findMany({
        where: {
          pacienteId,
          areaSistema,
          status: { not: "CANCELADA" },
          dataCompetencia: { gte: inicioJanela },
        },
      }).catch(() => []);
      candidatas = (contasEvolucao || []).filter((conta) => {
        if (conta.orcamentoId === orcamentoId) return false;
        if (!conta.evolucaoClinicaId && !conta.planoTratamentoOdontologicoItemId) return false;
        const descricao = normalizarTextoComparacao(conta.descricao || "");
        return nomes.some((nome) => descricao.includes(nome) || nome.includes(descricao.replace(/^procedimento\s+/, "")));
      });
    }
  }
  if (candidatas.length) {
    const { adotavel, conflito } = avaliarAdocaoContaOrcamento(candidatas, {
      valorTotalCentavos,
      orcamentoId,
    });
    return {
      adotavel,
      conflito,
      origemAdotavel: adotavel
        ? (adotavel.evolucaoClinicaId ? "EVOLUCAO" : "FECHAMENTO_PROCEDIMENTO")
        : null,
    };
  }
  const manual = await buscarContaManualCompativel(cliente, {
    pacienteId,
    areaSistema,
    procedimentoNomes: itens.map((item) => item.procedimento || item.procedimentoNome || ""),
    valorCentavos: valorTotalCentavos,
    referenciaEm: new Date(),
  });
  return {
    adotavel: manual,
    conflito: null,
    origemAdotavel: manual ? "MANUAL" : null,
  };
}

function erroConflitoCobranca(conflito) {
  const erro = erroOrcamentoUnificado(
    "Já existe cobrança deste procedimento para o paciente (evolução/fechamento) que não pôde ser unificada automaticamente a este orçamento. Aprovar geraria cobrança duplicada. Use a conta existente, ajuste o valor do orçamento para o total já cobrado, ou confirme explicitamente que é uma cobrança distinta.",
    409,
    "COBRANCA_POSSIVEL_DUPLICADA",
  );
  erro.contasExistentes = (conflito || []).map((conta) => ({
    id: conta.id,
    descricao: limparTextoFinanceiroVisivel(conta.descricao) || conta.descricao,
    valorTotal: Number(conta.valorTotal),
    status: conta.status,
    origem: conta.evolucaoClinicaId ? "EVOLUCAO" : conta.orcamentoId ? "ORCAMENTO" : "FECHAMENTO_PROCEDIMENTO",
  }));
  return erro;
}

async function sincronizarContaAprovacao(cliente, {
  pacienteId, areaSistema, descricao, vinculo, valorTotalCentavos,
  numeroParcelas, primeiroVencimento, formaPagamentoNome, adotavel = null,
}) {
  let contaExistente = await cliente.contaReceber.findFirst({
    where: vinculo,
    include: { parcelas: { orderBy: { numero: "asc" } }, pagamentos: true },
  });
  let contaAdotada = false;
  if (!contaExistente && adotavel) {
    // Grava o vínculo na conta que já existia (evolução/manual/plano):
    // passa a ser A conta do orçamento, sem segunda cobrança.
    await cliente.contaReceber.update({
      where: { id: adotavel.id },
      data: { ...vinculo },
    });
    contaExistente = await cliente.contaReceber.findFirst({
      where: vinculo,
      include: { parcelas: { orderBy: { numero: "asc" } }, pagamentos: true },
    });
    contaAdotada = Boolean(contaExistente);
  }
  const parcelasNovas = gerarParcelasReceber({ valorTotalCentavos, numeroParcelas, primeiroVencimento });
  const valorTotal = new Prisma.Decimal((valorTotalCentavos / 100).toFixed(2));

  if (!contaExistente) {
    try {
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
      return { conta, criada: true, sincronizada: false, adotada: false };
    } catch (erro) {
      // Corrida de aprovação em paralelo: unique do vínculo
      // (orcamentoId/planoId) — devolve a conta vencedora.
      if (erro?.code === "P2002") {
        const vencedora = await cliente.contaReceber.findFirst({
          where: vinculo,
          include: { parcelas: { orderBy: { numero: "asc" } }, pagamentos: true },
        }).catch(() => null);
        if (vencedora) {
          return { conta: vencedora, criada: false, sincronizada: false, adotada: false };
        }
      }
      throw erro;
    }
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

  const descricaoNova = limparTextoFinanceiroVisivel(descricao) || descricao;
  if (!mudouValor && !mudouParcelas && contaExistente.formaPagamento === formaPagamentoNome
      && contaExistente.descricao === descricaoNova) {
    return { conta: contaExistente, criada: false, sincronizada: false, adotada: contaAdotada };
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
      descricao: descricaoNova,
      valorTotal,
      numeroParcelas: parcelasNovas.length,
      formaPagamento: formaPagamentoNome,
      status: contaExistente.status === "PAGA" && mudouValor ? "PENDENTE" : contaExistente.status,
    },
    include: { parcelas: { orderBy: { numero: "asc" } }, pagamentos: true },
  });
  return { conta, criada: false, sincronizada: true, adotada: contaAdotada };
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

// Desconto de 100% / cortesia (varredura 13): aprova SEM conta a
// receber — conta de R$ 0,00 com parcela de R$ 0,00 quebraria saldo,
// baixa e recibo. Se já existe conta vinculada não cancelada, não
// apaga cobrança em silêncio: bloqueia orientando cancelar antes.
async function garantirSemContaParaCortesia(cliente, vinculo, rotulo) {
  if (!cliente.contaReceber?.findFirst) return;
  const existente = await cliente.contaReceber.findFirst({
    where: { ...vinculo, status: { not: "CANCELADA" } },
  }).catch(() => null);
  if (existente) {
    throw erroOrcamentoUnificado(
      `Já existe conta a receber vinculada a este ${rotulo}. Para aprovar como cortesia (valor zero), cancele a conta no financeiro do paciente antes.`,
      409,
      "CONTA_EXISTENTE_PARA_CORTESIA",
    );
  }
}

// Cortesia com produção já registrada (item concluído/evolução
// vinculada antes do desconto de 100%): aprovar sem conta NÃO pode
// deixar produção/repasse previstos fantasmas sem cobrança para
// liberar (varredura 14). Produção com outra conta ativa bloqueia
// orientando cancelar a conta; sem conta ativa, a produção
// concluída é convertida para CORTESIA na mesma transação da
// aprovação, valor/repasse zerados (varredura 18; repasse
// fechado/pago bloqueia 409 no núcleo de reversão).
async function reverterProducoesParaCortesia(cliente, {
  pacienteId, areaSistema, rotulo, condicoes,
}) {
  const vazio = { quantidade: 0, valorProducao: 0, valorRepasse: 0 };
  if (!cliente.producaoProfissional?.findMany || !condicoes.length) return vazio;
  const producoes = await cliente.producaoProfissional.findMany({
    where: {
      pacienteId,
      areaSistema,
      statusRepasse: { notIn: ["CANCELADO", "CORTESIA"] },
      OR: condicoes,
    },
    include: { contaReceber: { select: { id: true, status: true } } },
  }).catch(() => []);
  if (!producoes?.length) return vazio;
  const comContaAtiva = producoes.filter(
    (producao) => producao.contaReceberId
      && producao.contaReceber?.status !== "CANCELADA",
  );
  if (comContaAtiva.length) {
    throw erroOrcamentoUnificado(
      `Já existe conta a receber vinculada à produção deste ${rotulo}. Para aprovar como cortesia (valor zero), cancele a conta no financeiro do paciente antes — o cancelamento reverte produção e repasse junto.`,
      409,
      "CONTA_EXISTENTE_PARA_CORTESIA",
    );
  }
  return reverterProducoesVinculadas(cliente, producoes, {
    destinoCortesia: true,
    motivo: "Cortesia (valor zero): nenhuma conta a receber foi gerada e não há repasse.",
  });
}

function validarValorAprovacao(valorTotalCentavos, rotulo) {
  if (valorTotalCentavos < 0) {
    throw erroOrcamentoUnificado(
      `O ${rotulo} aprovado não pode ter valor total negativo. Confira desconto e valores dos itens.`,
      422,
      "VALOR_TOTAL_NEGATIVO",
    );
  }
  return valorTotalCentavos === 0;
}

// Varredura 15 (ALTA cortesia exibindo errado): a edição manual do
// valor na aprovação (modal sempre envia valorTotal; cortesia = 0)
// valia para a conta, mas NÃO era gravada no orçamento/plano — a
// lista continuava exibindo o total sem o desconto aprovado
// (aprovado 0, lista R$ 500; aprovado 450, lista R$ 500). Regra
// única: desconto/acréscimo gravados são ajustados para
// subtotal - desconto + acréscimo == valor aprovado, fechando a
// invariante lista == detalhe == conta (ou ausência, na cortesia)
// em desconto 0, parcial e 100%, nas duas áreas.
export function ajustarDescontoAcrescimoParaTotal({
  subtotalCentavos,
  descontoCentavos = 0,
  acrescimoCentavos = 0,
  valorTotalCentavos,
}) {
  const subtotal = Math.trunc(Number(subtotalCentavos) || 0);
  const acrescimoAtual = Math.max(0, Math.trunc(Number(acrescimoCentavos) || 0));
  const valor = Math.trunc(Number(valorTotalCentavos) || 0);
  const descontoNecessario = subtotal + acrescimoAtual - valor;
  if (descontoNecessario >= 0) {
    return {
      descontoCentavos: descontoNecessario,
      acrescimoCentavos: acrescimoAtual,
    };
  }
  // Valor aprovado acima de subtotal + acréscimo: o excedente é
  // acréscimo (desconto zera), nunca desconto negativo.
  return {
    descontoCentavos: 0,
    acrescimoCentavos: valor - subtotal,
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
  const cortesia = validarValorAprovacao(valorTotalCentavos, "orçamento");
  // Total exibido = total aprovado (varredura 15): desconto/
  // acréscimo gravados acompanham a edição manual do valor.
  const ajusteTotal = ajustarDescontoAcrescimoParaTotal({
    subtotalCentavos: subtotalOrcamentoCentavos(orcamento.itens),
    descontoCentavos: paraCentavos(orcamento.desconto) ?? 0,
    acrescimoCentavos: paraCentavos(orcamento.acrescimo) ?? 0,
    valorTotalCentavos,
  });
  const numeroParcelas = Number(edicao.numeroParcelas ?? orcamento.parcelas) || 1;
  const primeiroVencimento = edicao.primeiroVencimento ?? orcamento.primeiroVencimento ?? new Date();
  let conta = null;
  let criada = false;
  let sincronizada = false;
  let adotada = false;
  let origemAdotavel = null;
  let forma = null;
  let producoesVinculadas = 0;
  let producoesRevertidasCortesia = null;
  if (cortesia) {
    await garantirSemContaParaCortesia(
      cliente,
      { orcamentoId: orcamento.id },
      "orçamento",
    );
    producoesRevertidasCortesia = await reverterProducoesParaCortesia(cliente, {
      pacienteId: orcamento.pacienteId,
      areaSistema: orcamento.areaSistema,
      rotulo: "orçamento",
      condicoes: [
        { dadosSnapshot: { path: ["orcamentoId"], equals: orcamento.id } },
        ...(orcamento.itens || []).map((item) => ({
          dadosSnapshot: { path: ["orcamentoItemId"], equals: item.id },
        })),
      ],
    });
  } else {
    forma = await validarFormaPagamentoCadastrada(
      cliente,
      edicao.formaPagamento ?? orcamento.formaPagamento,
      { areaSistema: orcamento.areaSistema },
    );
    const busca = await buscarContaAdotavelOrcamento(cliente, {
      pacienteId: orcamento.pacienteId,
      areaSistema: orcamento.areaSistema,
      itens: orcamento.itens,
      valorTotalCentavos,
      orcamentoId: orcamento.id,
    });
    origemAdotavel = busca.origemAdotavel;
    if (busca.conflito && dados?.confirmarCobrancaDistinta !== true) {
      throw erroConflitoCobranca(busca.conflito);
    }
    ({ conta, criada, sincronizada, adotada } = await sincronizarContaAprovacao(cliente, {
      adotavel: busca.adotavel,
      pacienteId: orcamento.pacienteId,
      areaSistema: orcamento.areaSistema,
      descricao: descricaoContaOrcamento({
        titulo: orcamento.titulo,
        itens: orcamento.itens,
        pacienteNome: orcamento.paciente?.nome,
      }),
      vinculo: { orcamentoId: orcamento.id },
      valorTotalCentavos,
      numeroParcelas,
      primeiroVencimento,
      formaPagamentoNome: forma?.nome || null,
    }));
    // Produção concluída/vinculada antes da conta existir passa a
    // apontar para a conta reaproveitada/criada (varredura 14:
    // nunca "Sem conta vinculada" com cobrança existente); conta
    // adotada já quitada libera o repasse previsto na hora.
    producoesVinculadas = await vincularProducoesSemConta(cliente, {
      contaId: conta.id,
      pacienteId: orcamento.pacienteId,
      areaSistema: orcamento.areaSistema,
      orcamentoId: orcamento.id,
      orcamentoItemIds: (orcamento.itens || []).map((item) => item.id),
    });
    if (conta.status === "PAGA") {
      await liberarProducoesDaContaQuitada(cliente, conta.id);
    }
  }

  // Profissional gravado só com id (legado) não pode exibir em
  // branco na prévia/lista: resolve o nome do cadastro.
  let profissionalNome = orcamento.profissionalNome || null;
  if (!profissionalNome && orcamento.profissionalId && cliente.usuario?.findFirst) {
    const profissional = await cliente.usuario.findFirst({
      where: { id: orcamento.profissionalId },
      select: { nome: true },
    }).catch(() => null);
    profissionalNome = profissional?.nome || null;
  }
  const atualizado = await cliente.orcamento.update({
    where: { id: orcamento.id },
    data: {
      status: orcamento.status === "CONCLUIDO" ? "CONCLUIDO" : "APROVADO",
      aprovadoEm: orcamento.aprovadoEm || new Date(),
      desconto: deCentavos(ajusteTotal.descontoCentavos),
      acrescimo: deCentavos(ajusteTotal.acrescimoCentavos),
      parcelas: numeroParcelas,
      primeiroVencimento: converterDataCalendario(primeiroVencimento),
      formaPagamento: forma?.nome || orcamento.formaPagamento,
      // Aprovador não vira profissional do orçamento (varredura 6).
      profissionalId: orcamento.profissionalId || null,
      profissionalNome,
    },
  });

  return {
    orcamento: atualizado,
    conta,
    contaCriada: criada,
    contaSincronizada: sincronizada,
    contaAdotada: Boolean(adotada),
    contaReutilizada: Boolean(adotada),
    origemContaReutilizada: adotada ? origemAdotavel : null,
    avisoCobrancaUnica: cortesia
      ? "Orçamento aprovado como cortesia (valor zero): nenhuma conta a receber foi gerada."
      : adotada ? avisoReutilizacaoConta(origemAdotavel) : null,
    cortesia,
    producoesVinculadas,
    producoesRevertidasCortesia,
    idempotente: !criada && !sincronizada,
  };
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
    valorUnitario: numeroMonetario(item.valorUnitario) ?? 0,
    desconto: numeroMonetario(item.desconto) ?? 0,
    acrescimo: numeroMonetario(item.acrescimo) ?? 0,
    valorTotal: numeroMonetario(item.valorTotal),
    duracaoMinutos: item.procedimento?.duracaoMinutos ?? null,
    status: item.status,
  }));
  // Centavos exatos (varredura 10): subtotal soma o valorTotal de
  // cada item (já com desconto/acréscimo do item); antes somava
  // quantidade x valorUnitario em float e o desconto exibido
  // divergia do desconto gravado (50,00 virava 49,93 na tela).
  const descontoCentavos = paraCentavos(plano.desconto) ?? 0;
  const acrescimoCentavos = paraCentavos(plano.acrescimo) ?? 0;
  const subtotalCentavos = (plano.itens || []).reduce((total, item) => {
    const gravado = paraCentavos(item.valorTotal);
    if (gravado !== null) return total + gravado;
    return total
      + multiplicarCentavos(item.quantidade || 1, item.valorUnitario)
      - (paraCentavos(item.desconto) ?? 0)
      + (paraCentavos(item.acrescimo) ?? 0);
  }, 0);
  // Varredura 15: total canônico é subtotal - desconto geral +
  // acréscimo geral (o mesmo do detalhe recalculado e da conta).
  // O `valorTotal || calculado` anterior tratava cortesia (0)
  // como ausência e recalculava sobre item já líquido do
  // fechamento com desconto redigitado: lista -R$ 500, detalhe 0.
  // Legado com desconto duplo (calculado negativo) exibe o total
  // gravado do detalhe e o desconto exibido fecha a aritmética;
  // a aprovação/fechamento novos não criam mais esse estado.
  const calculadoCentavos = subtotalCentavos - descontoCentavos + acrescimoCentavos;
  const gravadoCentavos = paraCentavos(plano.valorTotal);
  const totalCentavos = calculadoCentavos >= 0
    ? calculadoCentavos
    : Math.max(0, gravadoCentavos ?? 0);
  const descontoExibidoCentavos = calculadoCentavos >= 0
    ? descontoCentavos
    : Math.max(0, subtotalCentavos + acrescimoCentavos - totalCentavos);
  const desconto = deCentavos(descontoExibidoCentavos);
  const acrescimo = deCentavos(acrescimoCentavos);
  const subtotal = deCentavos(subtotalCentavos);
  const total = deCentavos(totalCentavos);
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
    valorParcela: deCentavos(parcelasCentavos(totalCentavos, parcelas)[0] ?? 0),
    previsaoParcelas: previsaoParcelas(totalCentavos, parcelas),
    formaPagamento: plano.formaPagamento ?? null,
    formaPagamentoCombinada: plano.formaPagamento ?? null,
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
  // Total do plano em centavos exatos, igual ao mapeamento de
  // leitura: subtotal dos itens - desconto + acréscimo. Antes,
  // valorTotal zero (desconto de 100%) caía para a soma cheia dos
  // itens e a aprovação cobrava o valor sem desconto.
  const subtotalPlanoCentavos = plano.itens.reduce((total, item) => {
    const gravado = paraCentavos(item.valorTotal);
    if (gravado !== null) return total + gravado;
    return total
      + (multiplicarCentavos(item.quantidade || 1, item.valorUnitario) ?? 0)
      - (paraCentavos(item.desconto) ?? 0)
      + (paraCentavos(item.acrescimo) ?? 0);
  }, 0);
  const totalCalculadoCentavos = subtotalPlanoCentavos
    - (paraCentavos(plano.desconto) ?? 0)
    + (paraCentavos(plano.acrescimo) ?? 0);
  const valorGravadoCentavos = paraCentavos(plano.valorTotal) ?? 0;
  // Varredura 15: total calculado é o canônico (lista/detalhe/
  // conta); valorTotal gravado só resgata legado com desconto
  // duplo (calculado negativo, detalhe 0). Edição manual do valor
  // ajusta desconto/acréscimo gravados, como no orçamento.
  const valorTotalCentavos = edicao.valorTotalCentavos
    ?? (totalCalculadoCentavos >= 0
      ? totalCalculadoCentavos
      : Math.max(0, valorGravadoCentavos));
  const cortesia = validarValorAprovacao(valorTotalCentavos, "plano");
  const ajusteTotal = ajustarDescontoAcrescimoParaTotal({
    subtotalCentavos: subtotalPlanoCentavos,
    descontoCentavos: paraCentavos(plano.desconto) ?? 0,
    acrescimoCentavos: paraCentavos(plano.acrescimo) ?? 0,
    valorTotalCentavos,
  });
  const numeroParcelas = Number(edicao.numeroParcelas) || 1;
  const primeiroVencimento = edicao.primeiroVencimento ?? new Date();
  const forma = cortesia
    ? null
    : await validarFormaPagamentoCadastrada(cliente, edicao.formaPagamento, {
        areaSistema: plano.areaSistema,
      });
  let producoesRevertidasCortesia = null;
  if (cortesia) {
    await garantirSemContaParaCortesia(
      cliente,
      { planoTratamentoOdontologicoId: plano.id },
      "plano",
    );
    producoesRevertidasCortesia = await reverterProducoesParaCortesia(cliente, {
      pacienteId: plano.prontuario.pacienteId,
      areaSistema: plano.areaSistema,
      rotulo: "plano",
      condicoes: [
        { dadosSnapshot: { path: ["planoId"], equals: plano.id } },
        ...(plano.itens || []).flatMap((item) => [
          { dadosSnapshot: { path: ["planoItemId"], equals: item.id } },
          { origem: "ODONTOLOGIA_PLANO_ITEM", origemRegistroId: item.id },
        ]),
      ],
    });
  }

  // Conta gerada na conclusão do plano (produções vinculadas) ou no
  // fechamento de item é adotada, não duplicada — inclusive plano
  // multi-item cuja conta única já existe. Várias contas de itens ou
  // total divergente = conflito: aprovar duplicaria (409 salvo
  // confirmação explícita de cobrança distinta).
  let adotavelPlano = null;
  let origemAdotavelPlano = null;
  const contaPlanoExistente = cliente.contaReceber?.findFirst
    ? await cliente.contaReceber.findFirst({
        where: { planoTratamentoOdontologicoId: plano.id, status: { not: "CANCELADA" } },
      }).catch(() => null)
    : null;
  if (!cortesia && !contaPlanoExistente && cliente.producaoProfissional?.findMany) {
    const producoes = await cliente.producaoProfissional.findMany({
      where: {
        pacienteId: plano.prontuario.pacienteId,
        areaSistema: plano.areaSistema,
        origem: "ODONTOLOGIA_PLANO_ITEM",
        origemRegistroId: { in: plano.itens.map((item) => item.id) },
        statusRepasse: { not: "CANCELADO" },
        contaReceberId: { not: null },
      },
      select: { contaReceberId: true },
    }).catch(() => []);
    const ids = [...new Set(producoes.map((prod) => prod.contaReceberId))];
    const candidatas = [];
    for (const id of ids) {
      const candidata = await cliente.contaReceber.findFirst({
        where: {
          id,
          pacienteId: plano.prontuario.pacienteId,
          status: { not: "CANCELADA" },
        },
      }).catch(() => null);
      if (candidata && !candidata.planoTratamentoOdontologicoId && !candidata.orcamentoId) {
        candidatas.push(candidata);
      }
    }
    if (candidatas.length) {
      const avaliacao = avaliarAdocaoContaOrcamento(candidatas, { valorTotalCentavos });
      adotavelPlano = avaliacao.adotavel;
      if (adotavelPlano) origemAdotavelPlano = "FECHAMENTO_PROCEDIMENTO";
      if (avaliacao.conflito && dados?.confirmarCobrancaDistinta !== true) {
        throw erroConflitoCobranca(avaliacao.conflito);
      }
    }
  }
  const { conta, criada, sincronizada, adotada } = cortesia
    ? { conta: null, criada: false, sincronizada: false, adotada: false }
    : await sincronizarContaAprovacao(cliente, {
    adotavel: adotavelPlano,
    pacienteId: plano.prontuario.pacienteId,
    areaSistema: plano.areaSistema,
    descricao: descricaoContaOrcamento({
      titulo: plano.titulo,
      itens: plano.itens,
      pacienteNome: plano.prontuario.paciente?.nome,
    }),
    vinculo: { planoTratamentoOdontologicoId: plano.id },
    valorTotalCentavos,
    numeroParcelas,
    primeiroVencimento,
    formaPagamentoNome: forma?.nome || null,
  });

  // Item concluído antes da aprovação gerou produção sem conta:
  // a conta do plano (criada/adotada/reaproveitada) passa a ser a
  // conta dela; já quitada, libera o repasse previsto (v14).
  let producoesVinculadas = 0;
  if (conta) {
    producoesVinculadas = await vincularProducoesSemConta(cliente, {
      contaId: conta.id,
      pacienteId: plano.prontuario.pacienteId,
      areaSistema: plano.areaSistema,
      planoId: plano.id,
      planoItemIds: (plano.itens || []).map((item) => item.id),
    });
    if (conta.status === "PAGA") {
      await liberarProducoesDaContaQuitada(cliente, conta.id);
    }
  }

  const atualizado = await cliente.planoTratamentoOdontologico.update({
    where: { id: plano.id },
    data: {
      status: plano.status === "EM_EXECUCAO" ? "EM_EXECUCAO" : "APROVADO",
      aprovadoEm: plano.aprovadoEm || new Date(),
      desconto: deCentavos(ajusteTotal.descontoCentavos),
      acrescimo: deCentavos(ajusteTotal.acrescimoCentavos),
      valorTotal: deCentavos(valorTotalCentavos),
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
    contaAdotada: Boolean(adotada),
    contaReutilizada: Boolean(adotada),
    origemContaReutilizada: adotada ? origemAdotavelPlano : null,
    avisoCobrancaUnica: cortesia
      ? "Plano aprovado como cortesia (valor zero): nenhuma conta a receber foi gerada."
      : adotada ? avisoReutilizacaoConta(origemAdotavelPlano) : null,
    cortesia,
    producoesVinculadas,
    producoesRevertidasCortesia,
    idempotente: !criada && !sincronizada,
  };
}
