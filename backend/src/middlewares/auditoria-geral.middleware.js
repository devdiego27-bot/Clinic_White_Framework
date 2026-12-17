import {
  registrarAuditoria,
} from "../utils/auditoria.js";

// Auditoria ampliada (2026-12-12): financeiro, estoque e cadastros
// também registram quem fez o quê. Antes só pacientes, clínica e
// agenda eram auditados, então baixa de parcela, entrada de estoque
// ou alteração de fornecedor não apareciam na tela de Auditoria.
//
// Registra no "finish" da resposta, só em mutação (POST/PUT/PATCH/
// DELETE) com sucesso (2xx) e usuário autenticado. Caminhos já
// auditados pelos middlewares específicos (pacientes, clínica,
// agenda, usuários, autenticação) ficam de fora para não duplicar.
//
// Varredura 3: a operação gravada tem entidade e nome do registro em
// linguagem da clínica ("Diego cadastrou o procedimento
// 'Clareamento'"), nunca rota/método HTTP ("executou POST em
// /api/procedimentos").

const ROTAS_AUDITORIA = [
  ["/api/financeiro", "FINANCEIRO", "movimentação financeira"],
  ["/api/contas-receber", "CONTAS_RECEBER", "conta a receber"],
  ["/api/contas-pagar", "CONTAS_PAGAR", "conta a pagar"],
  ["/api/recibos", "RECIBOS", "recibo"],
  ["/api/producao-profissional", "PRODUCAO_REPASSE", "produção e repasse"],
  ["/api/fechamento-procedimento", "FECHAMENTO_PROCEDIMENTO", "fechamento de procedimento"],
  ["/api/orcamentos", "ORCAMENTOS", "orçamento"],
  ["/api/movimentacoes-estoque", "MOVIMENTACOES_ESTOQUE", "movimentação de estoque"],
  ["/api/movimentacao-estoque-lote", "MOVIMENTACOES_ESTOQUE", "movimentação de estoque"],
  ["/api/produto-estoque", "ESTOQUE_PRODUTOS", "estoque do produto"],
  ["/api/produto-lote", "ESTOQUE_PRODUTOS", "lote do produto"],
  ["/api/produtos", "PRODUTOS", "produto do estoque"],
  ["/api/compras", "COMPRAS", "pedido de compra"],
  ["/api/estoque", "ESTOQUE", "estoque"],
  ["/api/procedimentos", "PROCEDIMENTOS", "procedimento"],
  ["/api/convenios", "CONVENIOS", "convênio"],
  ["/api/categorias-produtos", "CATEGORIAS_PRODUTOS", "categoria de produto"],
  ["/api/marcas-produtos", "MARCAS_PRODUTOS", "marca de produto"],
  ["/api/unidades-medida", "UNIDADES_MEDIDA", "unidade de medida"],
  ["/api/origens-pacientes", "ORIGENS_PACIENTES", "origem de paciente"],
  ["/api/salas-atendimento", "SALAS_ATENDIMENTO", "sala de atendimento"],
  ["/api/equipamentos", "EQUIPAMENTOS", "equipamento"],
  ["/api/tipos-documentos", "TIPOS_DOCUMENTOS", "tipo de documento"],
  ["/api/modelos-documentos", "MODELOS_DOCUMENTOS", "modelo de documento"],
  ["/api/formas-pagamento", "FORMAS_PAGAMENTO", "forma de pagamento"],
  ["/api/laboratorio-protese", "LABORATORIO_PROTESE", "pedido de laboratório de prótese"],
  ["/api/ortodontia", "ORTODONTIA", "tratamento ortodôntico"],
  ["/api/marketing", "MARKETING", "marketing"],
];

const ACOES_POR_METODO = {
  POST: "CRIAR",
  PUT: "EDITAR",
  PATCH: "EDITAR",
  DELETE: "EXCLUIR",
};

const VERBOS_ACAO = {
  CRIAR: "cadastrou",
  EDITAR: "editou",
  EXCLUIR: "excluiu",
  ENVIAR: "enviou para aprovação",
  APROVAR: "aprovou",
  RECEBER: "registrou o recebimento de",
  CANCELAR: "cancelou",
  RECUSAR: "recusou",
  EMITIR: "emitiu",
  FINALIZAR: "finalizou",
  CONCLUIR: "concluiu",
  ENTRADA_ESTOQUE: "registrou entrada de estoque de",
  SAIDA_ESTOQUE: "registrou saída de estoque de",
  AJUSTE_ESTOQUE: "ajustou o inventário de",
  ESTORNO_ESTOQUE: "estornou a movimentação de estoque de",
  ESTORNAR: "estornou",
};

// Sub-rotas de ação têm verbo próprio (liberar repasse, aprovar
// orçamento, emitir recibo...), mais claro que o método HTTP.
const ACOES_POR_SUBROTA = [
  [/\/acoes\/registrar-entrada$/, "ENTRADA_ESTOQUE", "registrou entrada de estoque de"],
  [/\/acoes\/registrar-saida$/, "SAIDA_ESTOQUE", "registrou saída de estoque de"],
  [/\/acoes\/ajustar-inventario$/, "AJUSTE_ESTOQUE", "ajustou o inventário de"],
  [/\/acoes\/estornar-movimentacao$/, "ESTORNO_ESTOQUE", "estornou a movimentação de estoque de"],
  [/\/recebimentos\/[^/]+\/estornar$/, "ESTORNAR_RECEBIMENTO", "estornou o recebimento de"],
  [/\/liberar$/, "LIBERAR", "liberou o repasse de"],
  [/\/fechamentos\/[^/]+\/desfazer$/, "DESFAZER_FECHAMENTO", "desfez"],
  // Pedido de compra: enviar/aprovar/receber são operações distintas
  // na auditoria (antes as três viravam "cadastrou").
  [/\/enviar$/, "ENVIAR", "enviou para aprovação"],
  [/\/receber$/, "RECEBER", "registrou o recebimento de"],
  [/\/aprovar$/, "APROVAR", "aprovou"],
  [/\/emitir$/, "EMITIR", "emitiu"],
  // Documento do recibo é preparação do PDF do recibo existente,
  // nunca "cadastrou recibo" (varredura 9); o controller audita a
  // criação e suprime a resposta idempotente, isto é só a rede de
  // segurança se o registro explícito falhar.
  [/\/recibos\/[^/]+\/documento$/, "PREPARAR_DOCUMENTO", "preparou o documento de"],
  [/\/cancelar$/, "CANCELAR", "cancelou"],
  [/\/finalizar$/, "FINALIZAR", "finalizou"],
  [/\/concluir$/, "CONCLUIR", "concluiu"],
  [/\/aceite$/, "ACEITAR", "registrou o aceite de"],
  [/\/reabrir$/, "REABRIR", "reabriu"],
  [/\/assinatura-local$/, "ASSINAR", "registrou assinatura de"],
  [/\/cancelar-conclusao$/, "CANCELAR_CONCLUSAO", "cancelou a conclusão de"],
  [/\/pagamentos$/, "PAGAR", "registrou pagamento em"],
  [/\/estornar$/, "ESTORNAR", "estornou pagamento em"],
  [/\/fechar$/, "FECHAR", "fechou"],
  [/\/simular$/, null, null],
];

// Rotas aninhadas/de ação que o prefixo simples não alcançava
// (varredura 10): cadastro de orçamento e de conta nascem em
// /pacientes/:id/..., parcela/pagamento têm prefixo próprio,
// atestado/receita saem por documentos-pacientes e prescrições, e
// finalizar/cancelar evolução não era auditado por nenhum
// middleware. Cada padrão casa UMA ação; o dedupe central em
// registrarAuditoria garante uma entrada mesmo se outro middleware
// ou o controller também registrar.
const ROTAS_AUDITORIA_PADRAO = [
  // Contas vivem aninhadas em /api/financeiro/... (varredura 16):
  // o prefixo genérico /api/financeiro gravava FINANCEIRO/
  // "movimentação financeira" e o filtro específico Contas pagar/
  // Contas receber retornava 0. Específico antes do genérico,
  // sempre — mesma fonte para gravar, exibir e filtrar.
  [/^\/api\/financeiro\/(contas-pagar|parcelas-pagar|pagamentos-pagar)(?:\/|$)/, "CONTAS_PAGAR", "conta a pagar"],
  [/^\/api\/financeiro\/(contas-receber|parcelas-receber|pagamentos-receber)(?:\/|$)/, "CONTAS_RECEBER", "conta a receber"],
  [/^\/api\/pacientes\/[^/]+\/orcamentos(?:\/|$)/, "ORCAMENTOS", "orçamento"],
  [/^\/api\/pacientes\/[^/]+\/contas-receber(?:\/|$)/, "CONTAS_RECEBER", "conta a receber"],
  [/^\/api\/parcelas-receber(?:\/|$)/, "CONTAS_RECEBER", "parcela a receber"],
  [/^\/api\/pagamentos-receber(?:\/|$)/, "CONTAS_RECEBER", "pagamento recebido"],
  [/^\/api\/documentos-pacientes(?:\/|$)/, "DOCUMENTOS_PACIENTE", "documento do paciente"],
  [/^\/api\/pacientes\/[^/]+\/odontologia\/prescricoes(?:\/|$)/, "PRESCRICOES", "receita/prescrição"],
  [/^\/api\/evolucoes\/[^/]+\/(finalizar|cancelar|assinatura-local)$/, "EVOLUCOES", "evolução clínica"],
  [/^\/api\/procedimentos\/[^/]+\/insumos$/, "FICHA_INSUMOS", "ficha de insumos do procedimento"],
  [/^\/api\/pacientes\/[^/]+\/odontologia\/prontuario$/, "PRONTUARIOS", "prontuário odontológico"],
  [/^\/api\/pacientes\/[^/]+\/odontologia\/odontogramas(?:\/|$)/, "PRONTUARIOS", "odontograma"],
  [/^\/api\/pacientes\/[^/]+\/odontologia\/planos-tratamento\/[^/]+\/itens(?:\/|$)/, "PLANOS_TRATAMENTO", "item do plano de tratamento"],
  [/^\/api\/pacientes\/[^/]+\/odontologia\/planos-tratamento(?:\/|$)/, "PLANOS_TRATAMENTO", "plano de tratamento"],
  [/^\/api\/anamneses\/[^/]+\/(finalizar|cancelar)$/, "ANAMNESES", "anamnese"],
  [/^\/api\/pacientes\/[^/]+\/odontologia\/anamneses\/[^/]+\/(finalizar|cancelar|reabrir)$/, "ANAMNESES", "anamnese odontológica"],
];

export function identificarRotaAuditoria(caminho) {
  for (const [padrao, modulo, entidade] of ROTAS_AUDITORIA_PADRAO) {
    if (padrao.test(caminho)) return { modulo, entidade };
  }
  for (const [prefixo, modulo, entidade] of ROTAS_AUDITORIA) {
    if (caminho === prefixo || caminho.startsWith(`${prefixo}/`)) {
      return { modulo, entidade };
    }
  }
  return null;
}

// Ordem do objeto certo (varredura 11): título/descrição/
// procedimento/paciente nomeiam o registro; profissionalNome NUNCA
// nomeia (orçamento cancelado virava "orçamento 'Dra. Fulana'").
const CAMPOS_NOME_REGISTRO = [
  "pedidoNumero",
  "titulo",
  "procedimentoNome",
  "referenteA",
  "descricao",
  "nome",
  "pacienteNome",
  "produtoNome",
  "razaoSocial",
  "nomeFantasia",
  "numero",
];

function nomeDeObjeto(objeto) {
  if (!objeto || typeof objeto !== "object" || Array.isArray(objeto)) {
    return null;
  }
  if (objeto.numeroRecibo != null && objeto.numeroRecibo !== "") {
    return `Recibo nº ${objeto.numeroRecibo}`;
  }
  if (typeof objeto.numero === "number") {
    return `Recibo nº ${objeto.numero}`;
  }
  for (const campo of CAMPOS_NOME_REGISTRO) {
    const valor = objeto[campo];
    if (typeof valor === "string" && valor.trim()) return valor.trim();
    if (typeof valor === "number" && campo === "numero") return String(valor);
  }
  if (objeto.produto?.nome) return String(objeto.produto.nome).trim();
  if (objeto.paciente?.nome) return String(objeto.paciente.nome).trim();
  if (objeto.procedimento?.nome) return String(objeto.procedimento.nome).trim();
  return null;
}

// Nome do registro afetado, a partir da resposta (item/recibo/conta
// devolvidos) ou do corpo enviado. Nunca um ID interno e nunca o
// nome do profissional como se fosse o objeto.
export function extrairNomeRegistroAuditoria({ corpoResposta, corpoRequisicao } = {}) {
  if (typeof corpoResposta?.nomeRegistro === "string"
    && corpoResposta.nomeRegistro.trim()) {
    return corpoResposta.nomeRegistro.trim().slice(0, 160);
  }
  const candidatos = [
    corpoResposta?.contaPagar,
    corpoResposta?.contaPagarCancelada,
    corpoResposta?.item,
    corpoResposta?.recibo,
    corpoResposta?.pedido,
    corpoResposta?.prescricao,
    corpoResposta?.documento,
    corpoResposta?.conta,
    corpoResposta?.contaReceber,
    corpoResposta?.producao,
    corpoResposta?.orcamento,
    corpoResposta?.plano,
    corpoResposta?.resultado?.movimentacao,
    corpoResposta?.resultado?.estoque,
    corpoResposta?.resultado,
    corpoResposta?.movimentacao,
    corpoResposta?.estoque,
    corpoResposta?.recebimento,
    corpoResposta,
    corpoRequisicao,
  ];
  for (const candidato of candidatos) {
    const nome = nomeDeObjeto(candidato);
    if (nome) return nome.slice(0, 160);
  }
  return null;
}

function entidadeDocumento(corpoResposta, corpoRequisicao, entidadePadrao) {
  const fontes = [
    corpoResposta?.prescricao, corpoResposta?.documento,
    corpoResposta, corpoRequisicao,
  ];
  for (const fonte of fontes) {
    if (!fonte || typeof fonte !== "object") continue;
    const tipo = String(fonte.tipo || "").toUpperCase();
    if (tipo === "ATESTADO") return "atestado";
    if (tipo === "RECEITA") return "receita";
    if (tipo === "FORMULA") return "fórmula";
    if (tipo === "EXAME_CIRURGIA") return "solicitação de exame/cirurgia";
    const texto = [
      fonte.tipoDocumento?.nome, fonte.tipoDocumento?.categoriaDocumento,
      fonte.categoriaDocumento, fonte.categoria, fonte.titulo,
    ].filter(Boolean).join(" ").toLowerCase();
    if (texto.includes("atestado")) return "atestado";
    if (texto.includes("receita")) return "receita";
  }
  return entidadePadrao;
}

// Descrição completa de uma operação para a auditoria (varredura
// 11): uma função testável decide ação/módulo/entidade/nome a
// partir de caminho+método+corpos, para contagem e descrição por
// ação serem provadas sem depender de leitura de fonte.
function formatarQuantidadeAuditoria(valor) {
  const numero = Number(valor);
  if (!Number.isFinite(numero)) return String(valor ?? "").trim();
  return numero.toLocaleString("pt-BR", { maximumFractionDigits: 3 });
}

// Estoque na auditoria (varreduras 12 e 13): TODA ação que mexe no
// estoque nomeia produto+quantidade no detalhe — baixa/devolução da
// evolução e do plano, entrada/saída/ajuste/estorno manual e
// recebimento/estorno de compra. Nunca só "movimentação de estoque"
// genérica nem "produto × 2" sem dizer qual produto.
const ROTULOS_MOVIMENTACAO_ESTOQUE = {
  ENTRADA: "Entrada de estoque",
  SAIDA: "Saída de estoque",
  CONSUMO: "Baixa de estoque",
  AJUSTE_POSITIVO: "Ajuste de inventário (entrada)",
  AJUSTE_NEGATIVO: "Ajuste de inventário (saída)",
  SALDO_INICIAL: "Saldo inicial de estoque",
  ESTORNO: "Estorno de movimentação de estoque",
  TRANSFERENCIA_ENTRADA: "Transferência de estoque (entrada)",
  TRANSFERENCIA_SAIDA: "Transferência de estoque (saída)",
};

function formatarItemEstoqueAuditoria(item) {
  const nome = item?.produtoNome || item?.produto?.nome || null;
  const quantidade = formatarQuantidadeAuditoria(item?.quantidade);
  const saldo = item?.saldoAnterior !== undefined && item?.saldoAnterior !== null
    && item?.saldoPosterior !== undefined && item?.saldoPosterior !== null
    ? ` (saldo ${formatarQuantidadeAuditoria(item.saldoAnterior)} → ${formatarQuantidadeAuditoria(item.saldoPosterior)})`
    : "";
  // Sem nome resolvido não se inventa "produto": registra a
  // quantidade e que o nome não veio, para a falha ser visível.
  return nome
    ? `${nome} × ${quantidade}${saldo}`
    : `item sem nome resolvido × ${quantidade}${saldo}`;
}

export function resumirEstoqueAuditoria(corpoResposta, { acao = null } = {}) {
  const baixa = corpoResposta?.baixaEstoque;
  const cancelamento = corpoResposta?.cancelamento;
  const itensBaixa = Array.isArray(baixa?.itens) ? baixa.itens : [];
  const pendencias = Array.isArray(baixa?.pendencias) ? baixa.pendencias : [];
  const transferencias = Array.isArray(baixa?.transferencias) ? baixa.transferencias : [];
  const itensDevolvidos = Array.isArray(cancelamento?.itensDevolvidos)
    ? cancelamento.itensDevolvidos
    : [];
  // Compra: itens que entraram (recebimento) ou saíram (estorno).
  const itensCompra = Array.isArray(corpoResposta?.itensEstoque)
    ? corpoResposta.itensEstoque
    : [];
  // Movimentação manual: resultado.movimentacao nomeada pelo handler.
  const movimentacaoManual = corpoResposta?.resultado?.movimentacao || null;
  const itemManual = movimentacaoManual
    ? [{
      ...movimentacaoManual,
      produtoNome: movimentacaoManual.produtoNome
        || corpoResposta?.resultado?.produtoNome
        || null,
    }]
    : [];
  const partes = [];
  const dados = {};
  if (itensBaixa.length) {
    partes.push(
      `Baixa de estoque: ${itensBaixa.map(formatarItemEstoqueAuditoria).join("; ")}.`,
    );
    dados.baixaEstoqueItens = itensBaixa;
  }
  const pendenciasReais = pendencias.filter(
    (item) => Number(item.quantidadeFaltante) > 0,
  );
  if (pendenciasReais.length) {
    partes.push(
      `Pendência de estoque: ${pendenciasReais
        .map((item) => `${item.produtoNome || "item sem nome resolvido"} (baixou ${formatarQuantidadeAuditoria(item.quantidadeBaixada)}, faltou ${formatarQuantidadeAuditoria(item.quantidadeFaltante)})`)
        .join("; ")}.`,
    );
    dados.pendenciasEstoque = pendenciasReais;
  }
  if (transferencias.length) {
    partes.push(
      `Transferência entre áreas: ${transferencias.map(formatarItemEstoqueAuditoria).join("; ")}.`,
    );
    dados.transferenciasEstoque = transferencias;
  }
  if (itensDevolvidos.length) {
    partes.push(
      `Devolução ao estoque: ${itensDevolvidos.map(formatarItemEstoqueAuditoria).join("; ")}.`,
    );
    dados.devolucaoEstoqueItens = itensDevolvidos;
  } else if (cancelamento?.estoqueEstornado) {
    partes.push("Estoque devolvido (itens não detalhados na resposta).");
  }
  if (itensCompra.length) {
    const rotulo = acao === "ESTORNAR_RECEBIMENTO"
      ? "Saída de estoque por estorno do recebimento"
      : "Entrada de estoque do recebimento";
    partes.push(
      `${rotulo}: ${itensCompra.map(formatarItemEstoqueAuditoria).join("; ")}.`,
    );
    dados.itensEstoqueCompra = itensCompra;
  }
  if (itemManual.length) {
    const rotulo = ROTULOS_MOVIMENTACAO_ESTOQUE[itemManual[0].tipoMovimentacao]
      || "Movimentação de estoque";
    partes.push(
      `${rotulo}: ${itemManual.map(formatarItemEstoqueAuditoria).join("; ")}.`,
    );
    dados.movimentacaoEstoque = itemManual[0];
  }
  return { detalhe: partes.join(" ") || null, dados };
}

// Nome anterior mantido: testes e chamadores da varredura 12.
export function resumirEstoqueEvolucaoAuditoria(corpoResposta) {
  return resumirEstoqueAuditoria(corpoResposta);
}

// Detalhe financeiro nomeado (varredura 16): ação de dinheiro na
// auditoria nomeia valores e motivo na descrição e em campos
// planos de dadosNovos — nunca só "cadastrou produção e repasse" /
// "registrou pagamento em movimentação financeira" com o detalhe
// virando objeto genérico na tela. Uma entrada por ação.
function fmtBRLAuditoria(valor) {
  const numero = Number(valor);
  if (!Number.isFinite(numero)) return null;
  return numero.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

function numeroAuditoria(valor) {
  if (valor === null || valor === undefined || valor === "") return null;
  const numero = Number(valor);
  return Number.isFinite(numero) ? numero : null;
}

function motivoAuditoria(corpoRequisicao, corpoResposta) {
  const desfazimento = corpoResposta?.desfazimentoFechamentoRepasse;
  const candidatos = [
    corpoRequisicao?.motivo,
    corpoRequisicao?.motivoEstorno,
    corpoRequisicao?.motivoCancelamento,
    corpoRequisicao?.justificativa,
    corpoResposta?.pagamento?.motivoEstorno,
    // Desfazer sem motivo informado (varredura 17): o texto
    // genérico gravado no fechamento não vira "Motivo:" auditado.
    desfazimento?.motivoInformado ? desfazimento.motivo : null,
  ];
  for (const candidato of candidatos) {
    if (typeof candidato === "string" && candidato.trim()) {
      return candidato.trim().slice(0, 300);
    }
  }
  return null;
}

export function resumirFinanceiroAuditoria({
  caminho, acao, modulo, corpoResposta, corpoRequisicao,
} = {}) {
  const partes = [];
  const dados = {};
  const motivo = motivoAuditoria(corpoRequisicao, corpoResposta);
  const caminhoTexto = String(caminho || "");

  const desfazimento = corpoResposta?.desfazimentoFechamentoRepasse;
  if (desfazimento) {
    partes.push(
      `Fechamento #${desfazimento.fechamentoNumero} de ${desfazimento.profissionalNome} desfeito: `
      + `${desfazimento.quantidadeProducoes} produção(ões) de ${fmtBRLAuditoria(desfazimento.valorProducao)}, `
      + `repasse de ${fmtBRLAuditoria(desfazimento.valorRepasse)} liberado do fechamento, `
      + `conta a pagar de ${fmtBRLAuditoria(desfazimento.valorContaPagarCancelada)} cancelada.`,
    );
    Object.assign(dados, {
      fechamentoNumero: desfazimento.fechamentoNumero,
      profissionalNome: desfazimento.profissionalNome,
      quantidadeProducoes: desfazimento.quantidadeProducoes,
      valorProducao: numeroAuditoria(desfazimento.valorProducao),
      valorRepasse: numeroAuditoria(desfazimento.valorRepasse),
      valorPagar: numeroAuditoria(desfazimento.valorPagar),
      valorContaPagarCancelada: numeroAuditoria(
        desfazimento.valorContaPagarCancelada,
      ),
      motivoInformado: Boolean(desfazimento.motivoInformado),
    });
  }

  const fechamento = corpoResposta?.fechamento;
  if (fechamento && /\/producao-profissional\/fechamentos$/.test(caminhoTexto)) {
    const valorProducao = Array.isArray(fechamento.producoes)
      ? fechamento.producoes.reduce(
        (total, producao) => total + (numeroAuditoria(producao.valorCobrado) || 0),
        0,
      )
      : null;
    partes.push(
      `Fechamento #${fechamento.numero} de ${fechamento.profissionalNome}: `
      + `${fechamento.quantidadeProducoes} produção(ões)`
      + (valorProducao !== null
        ? ` de ${fmtBRLAuditoria(valorProducao)}`
        : "")
      + `, repasse de ${fmtBRLAuditoria(fechamento.valorRepasseBruto)}, `
      + `a pagar ${fmtBRLAuditoria(fechamento.valorPagar)}`
      + (fechamento.status === "AGUARDANDO_PAGAMENTO"
        ? " aguardando pagamento."
        : "."),
    );
    Object.assign(dados, {
      fechamentoNumero: fechamento.numero,
      profissionalNome: fechamento.profissionalNome,
      quantidadeProducoes: fechamento.quantidadeProducoes,
      valorProducao: valorProducao !== null
        ? Math.round(valorProducao * 100) / 100
        : null,
      valorRepasse: numeroAuditoria(fechamento.valorRepasseBruto),
      valorPagar: numeroAuditoria(fechamento.valorPagar),
      statusFechamento: fechamento.status || null,
    });
  }

  const producao = corpoResposta?.producao;
  if (producao && acao === "LIBERAR") {
    partes.push(
      `Produção de ${fmtBRLAuditoria(producao.valorCobrado ?? producao.valorRepasse)}`
      + (producao.pacienteNome ? ` de ${producao.pacienteNome}` : "")
      + `, repasse liberado de ${fmtBRLAuditoria(producao.valorRepasseLiquido ?? producao.valorRepasse)}.`,
    );
    Object.assign(dados, {
      pacienteNome: producao.pacienteNome || null,
      procedimentoNome: producao.procedimentoNome || null,
      valorProducao: numeroAuditoria(producao.valorCobrado),
      valorRepasse: numeroAuditoria(producao.valorRepasse),
    });
  }

  if (modulo === "CONTAS_PAGAR" || modulo === "CONTAS_RECEBER") {
    const conta = corpoResposta?.conta
      || corpoResposta?.contaReceber
      || corpoResposta?.contaPagar
      || (numeroAuditoria(corpoResposta?.valorTotal) !== null
        ? corpoResposta
        : null);
    const pagamento = corpoResposta?.pagamento
      || corpoResposta?.recebimento
      || null;
    const valorConta = numeroAuditoria(conta?.valorTotal);
    const valorPagamento = numeroAuditoria(
      pagamento?.valor ?? corpoRequisicao?.valor,
    );
    const rotuloConta = modulo === "CONTAS_PAGAR"
      ? "Conta a pagar"
      : "Conta a receber";
    if (valorConta !== null) {
      partes.push(
        `${rotuloConta}${conta?.descricao ? ` “${String(conta.descricao).slice(0, 120)}”` : ""} de ${fmtBRLAuditoria(valorConta)}`
        + (conta?.status ? ` (${String(conta.status).toLowerCase()})` : "")
        + ".",
      );
      dados.valorConta = valorConta;
      dados.statusConta = conta?.status || null;
      // Conta cancelada: saldo aberto é 0 (varredura 17), nunca o
      // valor total exibido como se ainda fosse devido.
      if (String(conta?.status || "").toUpperCase().startsWith("CANCELAD")) {
        dados.saldo = 0;
      }
      if (conta?.origem) dados.origemConta = conta.origem;
      if (conta?.pacienteNome) dados.pacienteNome = conta.pacienteNome;
    }
    if (valorPagamento !== null && ["PAGAR", "RECEBER", "ESTORNAR"].includes(acao)) {
      const rotuloValor = acao === "ESTORNAR"
        ? "Valor estornado"
        : modulo === "CONTAS_PAGAR"
          ? "Valor pago"
          : "Valor recebido";
      partes.push(`${rotuloValor}: ${fmtBRLAuditoria(valorPagamento)}.`);
      if (acao === "ESTORNAR") dados.valorEstorno = valorPagamento;
      else dados.valorPagamento = valorPagamento;
      const forma = pagamento?.formaPagamentoNome
        || pagamento?.formaPagamento
        || corpoRequisicao?.formaPagamento
        || null;
      if (forma) dados.formaPagamento = String(forma);
    }
  }

  if (motivo) {
    partes.push(`Motivo: ${motivo}.`);
    dados.motivo = motivo;
  }
  return { detalhe: partes.join(" ") || null, dados };
}

export function montarDescricaoAuditoriaGeral({
  caminho, metodo, corpoResposta, corpoRequisicao, usuarioNome,
} = {}) {
  const rota = identificarRotaAuditoria(String(caminho || ""));
  if (!rota) return null;
  let acao = ACOES_POR_METODO[String(metodo || "").toUpperCase()] || "EDITAR";
  let verbo = null;
  for (const [padrao, acaoSubrota, verboSubrota] of ACOES_POR_SUBROTA) {
    if (padrao.test(String(caminho || ""))) {
      if (!acaoSubrota) return null;
      acao = acaoSubrota;
      verbo = verboSubrota;
      break;
    }
  }
  // PATCH de status do orçamento/plano legado: a ação é o status
  // final (cancelou/recusou/aprovou), nunca "editou".
  const statusFinal = String(
    corpoRequisicao?.status || corpoResposta?.status || "",
  ).toUpperCase();
  if (["ORCAMENTOS", "PLANOS_TRATAMENTO"].includes(rota.modulo)
    && rota.entidade !== "item do plano de tratamento") {
    const porStatus = {
      CANCELADO: ["CANCELAR", "cancelou"],
      RECUSADO: ["RECUSAR", "recusou"],
      APROVADO: ["APROVAR", "aprovou"],
      CONCLUIDO: ["CONCLUIR", "concluiu"],
    }[statusFinal];
    if (porStatus && acao === "EDITAR") [acao, verbo] = porStatus;
  }
  if (String(metodo || "").toUpperCase() === "POST"
    && /\/producao-profissional\/fechamentos$/.test(String(caminho || ""))) {
    acao = "FECHAR";
    verbo = "fechou";
  }
  let entidade = rota.entidade;
  if (acao === "FECHAR" || acao === "DESFAZER_FECHAMENTO") {
    entidade = "fechamento de repasse";
  }
  if (["PRESCRICOES", "DOCUMENTOS_PACIENTE"].includes(rota.modulo)) {
    entidade = entidadeDocumento(corpoResposta, corpoRequisicao, entidade);
  }
  const nomeRegistro = extrairNomeRegistroAuditoria({
    corpoResposta, corpoRequisicao,
  });
  const quem = String(usuarioNome || "").trim() || "Alguém da equipe";
  let descricao = verbo
    ? `${quem} ${verbo} ${entidade}${nomeRegistro ? ` “${nomeRegistro}”` : ""}.`
    : descreverOperacaoAuditoria({
      usuarioNome: quem, acao, entidade, nomeRegistro,
    });
  let dadosResumo = {};
  // Rascunho de receita/atestado tem entrada própria e nomeada
  // (varredura 12): quem salvou, o quê e para qual paciente.
  const prescricao = corpoResposta?.prescricao;
  if (rota.modulo === "PRESCRICOES" && prescricao?.status === "RASCUNHO") {
    const pacienteNome = prescricao.paciente?.nome || null;
    const verboRascunho = acao === "CRIAR" ? "salvou rascunho de" : "atualizou o rascunho de";
    descricao = `${quem} ${verboRascunho} ${entidade}${pacienteNome ? ` para ${pacienteNome}` : ""}.`;
    dadosResumo = {
      statusPrescricao: "RASCUNHO",
      tipoPrescricao: prescricao.tipo || null,
      pacienteNome,
      profissionalNome: prescricao.profissional?.nome || null,
      semPrescritor: !prescricao.profissionalId,
    };
  }
  // Detalhe de estoque em toda ação que mexe no saldo (varredura
  // 13): evolução, plano, movimentação manual e compra — uma
  // entrada de auditoria por ação, com produto+quantidade.
  if (["EVOLUCOES", "PLANOS_TRATAMENTO", "MOVIMENTACOES_ESTOQUE", "COMPRAS"].includes(rota.modulo)) {
    const estoque = resumirEstoqueAuditoria(corpoResposta, { acao });
    if (estoque.detalhe) descricao = `${descricao} ${estoque.detalhe}`;
    dadosResumo = { ...dadosResumo, ...estoque.dados };
  }
  // Detalhe financeiro nomeado (varredura 16): fechamento,
  // desfazer, liberação e contas nomeiam valores/motivo na mesma
  // entrada única.
  if (["PRODUCAO_REPASSE", "CONTAS_PAGAR", "CONTAS_RECEBER"].includes(rota.modulo)) {
    const financeiro = resumirFinanceiroAuditoria({
      caminho, acao, modulo: rota.modulo, corpoResposta, corpoRequisicao,
    });
    if (financeiro.detalhe) descricao = `${descricao} ${financeiro.detalhe}`;
    dadosResumo = { ...dadosResumo, ...financeiro.dados };
  }
  // Cancelar conta revertendo produção/repasse (varredura 14):
  // UMA entrada nomeando a reversão com valores, nunca entrada
  // separada por produção nem cancelamento silencioso do repasse.
  const revertidas = corpoResposta?.producoesRevertidas
    || corpoResposta?.producoesRevertidasCortesia
    || corpoResposta?.contaReceberGerada?.producoesRevertidasCortesia
    || null;
  if (revertidas && Number(revertidas.quantidade) > 0) {
    const fmt = (valor) => Number(valor || 0).toLocaleString("pt-BR", {
      style: "currency",
      currency: "BRL",
    });
    descricao = revertidas.destinoCortesia
      ? `${descricao} Produção concluída como cortesia: ${revertidas.quantidade} produção(ões) de ${fmt(revertidas.valorProducao)}, repasse de ${fmt(revertidas.valorRepasse)} zerado(s), sem conta a receber (fora dos totais de dinheiro).`
      : `${descricao} Produção/repasse revertidos junto: ${revertidas.quantidade} produção(ões) de ${fmt(revertidas.valorProducao)}, repasse de ${fmt(revertidas.valorRepasse)} cancelado(s) (fora dos totais).`;
    dadosResumo = {
      ...dadosResumo,
      producoesRevertidas: {
        quantidade: revertidas.quantidade,
        valorProducao: revertidas.valorProducao,
        valorRepasse: revertidas.valorRepasse,
        destinoCortesia: revertidas.destinoCortesia === true,
        statusDestino: revertidas.statusDestino || null,
      },
      // Campos planos: o detalhe da tela mostra valores, nunca
      // objeto genérico (varredura 16).
      quantidadeProducoesRevertidas: revertidas.quantidade,
      valorProducaoRevertida: revertidas.valorProducao,
      valorRepasseRevertido: revertidas.valorRepasse,
    };
  }
  const idempotente = Boolean(
    corpoResposta?.idempotente
    || corpoResposta?.jaCancelado
    || corpoResposta?.jaCancelada
    || corpoResposta?.jaEmitido
    || corpoResposta?.jaExistia
    || corpoResposta?.contaReutilizada,
  );
  return {
    acao, modulo: rota.modulo, entidade, nomeRegistro, descricao, idempotente,
    dadosResumo,
  };
}

export function descreverOperacaoAuditoria({ usuarioNome, acao, entidade, nomeRegistro }) {
  const quem = String(usuarioNome || "").trim() || "Alguém da equipe";
  const verbo = VERBOS_ACAO[acao] || "alterou";
  const alvo = nomeRegistro
    ? `${entidade} “${nomeRegistro}”`
    : entidade;
  return `${quem} ${verbo} ${alvo}.`;
}

// Uma entrada por ação (varredura 8): o middleware geral só grava
// quando a operação teve efeito (2xx, usuário) e ainda não foi
// auditada explicitamente pelo controller nem é resposta
// idempotente sem efeito (recibo já existia/já emitido).
export function deveAuditarOperacaoGeral({ request, statusCode, corpoResposta } = {}) {
  if (!request?.usuario) return false;
  if (statusCode < 200 || statusCode >= 300) return false;
  if (request.auditoriaExplicitaRegistrada) return false;
  if (request.auditoriaSuprimida) return false;
  // Resposta idempotente sem efeito novo não audita de novo
  // (varredura 11): recebimento repetido, já cancelado/emitido,
  // conta reutilizada de aprovação repetida.
  if (corpoResposta?.idempotente
    || corpoResposta?.jaCancelado
    || corpoResposta?.jaCancelada
    || corpoResposta?.jaEmitido
    || corpoResposta?.jaExistia
    || corpoResposta?.contaReutilizada
    || corpoResposta?.contaReceberGerada?.contaReutilizada
    || corpoResposta?.contaReceberGerada?.idempotente) return false;
  return true;
}

export function auditarOperacoesGerais(request, response, next) {
  const metodo = String(request.method || "").toUpperCase();
  const acaoMetodo = ACOES_POR_METODO[metodo];

  if (!acaoMetodo) {
    return next();
  }

  const caminho = String(request.originalUrl || request.url || "")
    .split("?")[0];
  const rota = identificarRotaAuditoria(caminho);

  if (!rota) {
    return next();
  }

  // Simulação não altera nada: não vira operação de auditoria.
  let acao = acaoMetodo;
  let verbo = null;
  for (const [padrao, acaoSubrota, verboSubrota] of ACOES_POR_SUBROTA) {
    if (padrao.test(caminho)) {
      if (!acaoSubrota) return next();
      acao = acaoSubrota;
      verbo = verboSubrota;
      break;
    }
  }

  // Captura o corpo da resposta para nomear o registro afetado.
  let corpoResposta = null;
  const jsonOriginal = response.json?.bind(response);
  if (jsonOriginal) {
    response.json = (corpo) => {
      corpoResposta = corpo;
      return jsonOriginal(corpo);
    };
  }

  response.on("finish", () => {
    if (
      !deveAuditarOperacaoGeral({
        request,
        statusCode: response.statusCode,
        corpoResposta,
      })
    ) {
      return;
    }
    const montada = montarDescricaoAuditoriaGeral({
      caminho,
      metodo,
      corpoResposta,
      corpoRequisicao: request.body,
      usuarioNome: request.usuario.nome,
    });
    if (!montada || montada.idempotente) return;
    // Último segmento parecido com id vira entidadeId (best-effort),
    // mas nunca aparece na descrição exibida.
    const segmentos = caminho.split("/").filter(Boolean);
    const ultimo = segmentos[segmentos.length - 1] || "";
    const entidadeId =
      corpoResposta?.documento?.id ||
      corpoResposta?.orcamento?.id ||
      corpoResposta?.recibo?.id ||
      corpoResposta?.item?.id ||
      corpoResposta?.pedidoId ||
      corpoResposta?.recebimento?.pedidoCompraId ||
      corpoResposta?.id ||
      (segmentos.length > 2 && /^[a-z0-9_-]{8,}$/i.test(ultimo)
        ? ultimo
        : null);

    void registrarAuditoria({
      request,
      acao: montada.acao,
      modulo: montada.modulo,
      entidade: montada.entidade,
      entidadeId,
      descricao: montada.descricao,
      dadosNovos: {
        // Só escalares do corpo (varredura 17): objeto aninhado/
        // array de objetos virava "Detalhe registrado" na
        // comparação e poluía a busca com números soltos.
        ...Object.fromEntries(
          Object.entries(
            request.body && typeof request.body === "object"
              && !Array.isArray(request.body)
              ? request.body
              : {},
          ).filter(([chave, valor]) => (
            !/(^id$|Id$|token|senha|password|hash|secret)/i.test(chave)
            && (["string", "number", "boolean"].includes(typeof valor)
              || (Array.isArray(valor)
                && valor.every((item) => ["string", "number"].includes(typeof item))))
          )),
        ),
        ...(montada.nomeRegistro ? { nomeRegistro: montada.nomeRegistro } : {}),
        ...(montada.dadosResumo || {}),
      },
    }).catch(() => {
      // Auditoria nunca derruba a operação já concluída.
    });
  });

  return next();
}
