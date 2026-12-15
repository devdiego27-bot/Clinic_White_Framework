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
};

// Sub-rotas de ação têm verbo próprio (liberar repasse, aprovar
// orçamento, emitir recibo...), mais claro que o método HTTP.
const ACOES_POR_SUBROTA = [
  [/\/liberar$/, "LIBERAR", "liberou o repasse de"],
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
  [/^\/api\/pacientes\/[^/]+\/orcamentos(?:\/|$)/, "ORCAMENTOS", "orçamento"],
  [/^\/api\/pacientes\/[^/]+\/contas-receber(?:\/|$)/, "CONTAS_RECEBER", "conta a receber"],
  [/^\/api\/parcelas-receber(?:\/|$)/, "CONTAS_RECEBER", "parcela a receber"],
  [/^\/api\/pagamentos-receber(?:\/|$)/, "CONTAS_RECEBER", "pagamento recebido"],
  [/^\/api\/documentos-pacientes(?:\/|$)/, "DOCUMENTOS_PACIENTE", "documento do paciente"],
  [/^\/api\/pacientes\/[^/]+\/odontologia\/prescricoes(?:\/|$)/, "PRESCRICOES", "receita/prescrição"],
  [/^\/api\/evolucoes\/[^/]+\/(finalizar|cancelar|assinatura-local)$/, "EVOLUCOES", "evolução clínica"],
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

const CAMPOS_NOME_REGISTRO = [
  "nome",
  "pacienteNome",
  "profissionalNome",
  "procedimentoNome",
  "titulo",
  "descricao",
  "referenteA",
  "numero",
  "razaoSocial",
  "nomeFantasia",
];

function nomeDeObjeto(objeto) {
  if (!objeto || typeof objeto !== "object" || Array.isArray(objeto)) {
    return null;
  }
  for (const campo of CAMPOS_NOME_REGISTRO) {
    const valor = objeto[campo];
    if (typeof valor === "string" && valor.trim()) return valor.trim();
    if (typeof valor === "number" && campo === "numero") return String(valor);
  }
  if (objeto.paciente?.nome) return String(objeto.paciente.nome).trim();
  return null;
}

// Nome do registro afetado, a partir da resposta (item/recibo/conta
// devolvidos) ou do corpo enviado. Nunca um ID interno.
export function extrairNomeRegistroAuditoria({ corpoResposta, corpoRequisicao } = {}) {
  const candidatos = [
    corpoResposta?.item,
    corpoResposta?.recibo,
    corpoResposta?.conta,
    corpoResposta?.contaReceber,
    corpoResposta?.producao,
    corpoResposta?.orcamento,
    corpoResposta?.documento,
    corpoResposta,
    corpoRequisicao,
  ];
  for (const candidato of candidatos) {
    const nome = nomeDeObjeto(candidato);
    if (nome) return nome.slice(0, 160);
  }
  return null;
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
export function deveAuditarOperacaoGeral({ request, statusCode } = {}) {
  if (!request?.usuario) return false;
  if (statusCode < 200 || statusCode >= 300) return false;
  if (request.auditoriaExplicitaRegistrada) return false;
  if (request.auditoriaSuprimida) return false;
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
      })
    ) {
      return;
    }
    // Último segmento parecido com id vira entidadeId (best-effort),
    // mas nunca aparece na descrição exibida.
    const segmentos = caminho.split("/").filter(Boolean);
    const ultimo = segmentos[segmentos.length - 1] || "";
    const entidadeId =
      corpoResposta?.documento?.id ||
      corpoResposta?.orcamento?.id ||
      corpoResposta?.recibo?.id ||
      corpoResposta?.item?.id ||
      corpoResposta?.id ||
      (segmentos.length > 2 && /^[a-z0-9_-]{8,}$/i.test(ultimo)
        ? ultimo
        : null);

    const nomeRegistro = extrairNomeRegistroAuditoria({
      corpoResposta,
      corpoRequisicao: request.body,
    });
    const descricao = verbo
      ? `${request.usuario.nome || "Alguém da equipe"} ${verbo} ${rota.entidade}${nomeRegistro ? ` “${nomeRegistro}”` : ""}.`
      : descreverOperacaoAuditoria({
          usuarioNome: request.usuario.nome,
          acao,
          entidade: rota.entidade,
          nomeRegistro,
        });

    void registrarAuditoria({
      request,
      acao,
      modulo: rota.modulo,
      entidade: rota.entidade,
      entidadeId,
      descricao,
      dadosNovos: {
        ...(request.body && typeof request.body === "object"
          ? request.body
          : {}),
        ...(nomeRegistro ? { nomeRegistro } : {}),
      },
    }).catch(() => {
      // Auditoria nunca derruba a operação já concluída.
    });
  });

  return next();
}
