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

const MODULOS_POR_PREFIXO = [
  ["/api/financeiro", "FINANCEIRO"],
  ["/api/contas-receber", "FINANCEIRO"],
  ["/api/contas-pagar", "FINANCEIRO"],
  ["/api/recibos", "FINANCEIRO"],
  ["/api/producao-profissional", "FINANCEIRO"],
  ["/api/fechamento-procedimento", "FINANCEIRO"],
  ["/api/orcamentos", "ORCAMENTOS"],
  ["/api/movimentacoes-estoque", "ESTOQUE"],
  ["/api/movimentacao-estoque-lote", "ESTOQUE"],
  ["/api/produto-estoque", "ESTOQUE"],
  ["/api/produto-lote", "ESTOQUE"],
  ["/api/produtos", "ESTOQUE"],
  ["/api/compras", "ESTOQUE"],
  ["/api/estoque", "ESTOQUE"],
  ["/api/procedimentos", "CADASTROS"],
  ["/api/convenios", "CADASTROS"],
  ["/api/categorias-produtos", "CADASTROS"],
  ["/api/marcas-produtos", "CADASTROS"],
  ["/api/unidades-medida", "CADASTROS"],
  ["/api/origens-pacientes", "CADASTROS"],
  ["/api/salas-atendimento", "CADASTROS"],
  ["/api/equipamentos", "CADASTROS"],
  ["/api/tipos-documentos", "CADASTROS"],
  ["/api/modelos-documentos", "CADASTROS"],
  ["/api/formas-pagamento", "CADASTROS"],
  ["/api/laboratorio-protese", "LABORATORIO_PROTESE"],
  ["/api/ortodontia", "ORTODONTIA"],
  ["/api/marketing", "MARKETING"],
];

const ACOES_POR_METODO = {
  POST: "CRIAR",
  PUT: "EDITAR",
  PATCH: "EDITAR",
  DELETE: "EXCLUIR",
};

function identificarModulo(caminho) {
  for (const [prefixo, modulo] of MODULOS_POR_PREFIXO) {
    if (caminho === prefixo || caminho.startsWith(`${prefixo}/`)) {
      return modulo;
    }
  }
  return null;
}

export function auditarOperacoesGerais(request, response, next) {
  const metodo = String(request.method || "").toUpperCase();
  const acao = ACOES_POR_METODO[metodo];

  if (!acao) {
    return next();
  }

  const caminho = String(request.originalUrl || request.url || "")
    .split("?")[0];
  const modulo = identificarModulo(caminho);

  if (!modulo) {
    return next();
  }

  response.on("finish", () => {
    if (response.statusCode < 200 || response.statusCode >= 300) {
      return;
    }
    if (!request.usuario) {
      return;
    }
    // Último segmento parecido com id vira entidadeId (best-effort).
    const segmentos = caminho.split("/").filter(Boolean);
    const ultimo = segmentos[segmentos.length - 1] || "";
    const entidadeId =
      segmentos.length > 2 && /^[a-z0-9_-]{8,}$/i.test(ultimo)
        ? ultimo
        : null;

    void registrarAuditoria({
      request,
      acao,
      modulo,
      entidade: segmentos[1] || modulo,
      entidadeId,
      descricao: `${request.usuario.nome || "Usuário"} executou ${metodo} em ${caminho}.`,
      dadosNovos: request.body && typeof request.body === "object"
        ? request.body
        : null,
    }).catch(() => {
      // Auditoria nunca derruba a operação já concluída.
    });
  });

  return next();
}
