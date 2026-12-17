// Auditoria em linguagem da clínica: a tela mostra o que aconteceu
// (quem fez, o quê, onde), nunca o bastidor técnico (rota de API,
// método HTTP, IP, IDs internos ou JSON cru).

import { formatarRotuloClinica } from "../../utils/rotulos-clinica.ts";
import { limparCodigosInternos } from "../../utils/texto-legivel.ts";

export interface RegistroAuditoriaTraduzivel {
  acao: string;
  modulo: string;
  entidade: string | null;
  descricao: string;
  usuarioNome: string | null;
  nomeRegistro?: string | null;
}

const ENTIDADES: Record<string, string> = {
  agendamento: "agendamento",
  agendamentos: "agendamento",
  anamnese: "anamnese",
  anamneses: "anamnese",
  autenticacao: "acesso ao sistema",
  conta_pagar: "conta a pagar",
  conta_receber: "conta a receber",
  contas_pagar: "conta a pagar",
  contas_receber: "conta a receber",
  convenio: "convênio",
  convenios: "convênio",
  documento: "documento do paciente",
  documentos: "documento do paciente",
  evolucao: "evolução clínica",
  evolucoes: "evolução clínica",
  foto: "foto clínica",
  fotos: "foto clínica",
  marketing: "marketing",
  orcamento: "orçamento",
  orcamentos: "orçamento",
  paciente: "paciente",
  pacientes: "paciente",
  procedimento: "procedimento",
  procedimentos: "procedimento",
  produto: "produto do estoque",
  produtos: "produto do estoque",
  recibo: "recibo",
  recibos: "recibo",
  usuario: "usuário da equipe",
  usuarios: "usuário da equipe",
  whatsapp: "mensagem de WhatsApp",
  recibopagamento: "recibo",
  contareceber: "conta a receber",
  contasreceber: "conta a receber",
  contapagar: "conta a pagar",
  contaspagar: "conta a pagar",
  movimentacaofinanceira: "movimentação financeira",
  producaoprofissional: "produção e repasse",
  producaorepasse: "produção e repasse",
  fechamentoprocedimento: "fechamento de procedimento",
  fechamentorepasse: "fechamento de repasse",
  formapagamento: "forma de pagamento",
  formasdepagamento: "forma de pagamento",
  planotratamentoodontologico: "plano de tratamento odontológico",
  evolucaoclinica: "evolução clínica",
  anamneseodontologica: "anamnese odontológica",
  pedidocompra: "pedido de compra",
  pedidolaboratorio: "pedido de laboratório de prótese",
  laboratorio: "pedido de laboratório de prótese",
  ortodontia: "tratamento ortodôntico",
  sala: "sala de atendimento",
  equipamento: "equipamento",
  modelodocumento: "modelo de documento",
};

const VERBOS_ACAO: Record<string, string> = {
  ENVIAR: "enviou para aprovação",
  RECEBER: "registrou o recebimento de",
  CRIACAO: "cadastrou",
  ATUALIZACAO: "atualizou",
  CADASTRO: "cadastrou",
  APROVAR: "aprovou",
  EMITIR: "emitiu",
  FECHAR: "fechou",
  FINALIZAR: "finalizou",
  LIBERAR: "liberou o repasse de",
  REGISTRAR_ACEITE: "registrou o aceite de",
  REABRIR: "reabriu",
  ALTERAR_SENHA: "alterou a senha",
  ATIVAR: "ativou",
  CANCELAR: "cancelou",
  CONFIRMAR: "confirmou",
  CRIAR: "cadastrou",
  DESATIVAR: "desativou",
  EDITAR: "editou",
  ESTORNAR: "estornou",
  EXCLUIR: "excluiu",
  LOGIN: "entrou no sistema",
  LOGOUT: "saiu do sistema",
  PAGAR: "registrou pagamento de",
  REDEFINIR_SENHA: "redefiniu a senha",
  RECEBIMENTO: "registrou o recebimento de",
  ESTORNO: "estornou",
  CANCELAMENTO: "cancelou",
  CRIACAO_CONTA: "cadastrou",
  BAIXA_ESTOQUE: "baixou do estoque",
  DEVOLUCAO_ESTOQUE: "devolveu ao estoque",
};

export function traduzirEntidadeAuditoria(
  entidade: string | null | undefined,
): string | null {
  if (!entidade) return null;
  const bruto = entidade.trim();
  // Entidade já em linguagem da clínica (gravada pelo backend novo).
  if (/\s/.test(bruto) && !/[/_]/.test(bruto)) return bruto.toLowerCase();
  // Normaliza PascalCase/snake_case/hífen: ReciboPagamento,
  // contas-receber e conta_receber caem na mesma chave.
  const chave = bruto.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (ENTIDADES[chave]) return ENTIDADES[chave];
  if (/^[a-z_]+$/.test(bruto.toLowerCase())) {
    return formatarRotuloClinica(bruto).toLowerCase();
  }
  if (/^[A-Z][A-Za-z]+$/.test(bruto)) {
    return formatarRotuloClinica(bruto).toLowerCase();
  }
  return null;
}

function descricaoTecnica(descricao: string): boolean {
  return (
    /\b(GET|POST|PUT|PATCH|DELETE)\b/.test(descricao) ||
    // Rota de verdade começa com barra após espaço/início
    // ("/api/..."). Barra colada em palavra é linguagem da
    // clínica ("Produção/repasse revertidos", varredura 15):
    // tratar como rota reconstruía a descrição genérica e
    // escondia produção/repasse e os valores revertidos.
    /(^|\s)\/[a-z0-9/_-]+/i.test(descricao) ||
    /\b[0-9a-f]{8}-[0-9a-f-]{27,}\b/i.test(descricao) ||
    /\b(api|endpoint|request|payload)\b/i.test(descricao)
  );
}

// Descrição exibida: mantém a frase da clínica quando ela já é legível;
// quando é técnica ("Fulano executou PATCH em /agendamentos/..."),
// reconstrói a partir de ação + entidade + módulo.
export function traduzirDescricaoAuditoria(
  registro: RegistroAuditoriaTraduzivel,
): string {
  const descricao = String(registro.descricao ?? "").trim();
  // Descrição que contradiz a ação (varredura 11: cancelamento/
  // estorno exibido como "cadastrou/criou", recibo duplicado com
  // texto de criação) é reconstruída da ação+entidade — a ação
  // gravada manda, não a frase errada.
  const acaoDestrutiva = /^(CANCELAR|CANCELAMENTO|ESTORNAR|ESTORNO|EXCLUIR|DESATIVAR)$/.test(
    String(registro.acao ?? "").toUpperCase(),
  );
  const descricaoDeCriacao =
    /\b(criou|cadastrou|registrou|emitiu|gerou|lançou|lancou)\b/i.test(descricao) &&
    !/\b(cancelou|estornou|excluiu|desativou)\b/i.test(descricao);
  if (
    descricao &&
    !descricaoTecnica(descricao) &&
    !(acaoDestrutiva && descricaoDeCriacao)
  ) {
    return limparCodigosInternos(descricao);
  }

  const quem = registro.usuarioNome?.trim() || "Alguém da equipe";
  const verbo = VERBOS_ACAO[registro.acao] ?? "alterou";
  const entidade = traduzirEntidadeAuditoria(registro.entidade);
  const modulo = formatarRotuloClinica(registro.modulo).toLowerCase();

  if (registro.acao === "LOGIN" || registro.acao === "LOGOUT") {
    return `${quem} ${verbo}.`;
  }
  if (entidade) {
    const nome = registro.nomeRegistro ? limparCodigosInternos(registro.nomeRegistro) : "";
    return nome
      ? `${quem} ${verbo} ${entidade} “${nome}”.`
      : `${quem} ${verbo} ${entidade} em ${modulo}.`;
  }
  return `${quem} ${verbo} um registro em ${modulo}.`;
}

// Campo alterado em linguagem da clínica; campos internos (IDs, hashes,
// tokens) não aparecem.
const CAMPOS_OCULTOS =
  /(^id$|Id$|_id$|token|senha|password|hash|secret|ip$|userAgent|rota|metodo)/i;

export function campoAuditoriaVisivel(campo: string): boolean {
  return !CAMPOS_OCULTOS.test(campo);
}

export function traduzirCampoAuditoria(campo: string): string {
  return formatarRotuloClinica(campo);
}

// Valor antes/depois legível: código interno vira rótulo, ID/JSON some.
export function traduzirValorAuditoria(valor: unknown): string {
  if (valor === undefined || valor === null) return "—";
  if (typeof valor === "boolean") return valor ? "Sim" : "Não";
  if (typeof valor === "number") return valor.toLocaleString("pt-BR", { maximumFractionDigits: 2 });
  if (typeof valor === "string") {
    if (/^[0-9a-f]{8}-[0-9a-f-]{27,}$/i.test(valor)) return "Registro vinculado";
    if (/^[0-9a-f]{32,}$/i.test(valor) || /^c[a-z0-9]{20,}$/i.test(valor)) return "Registro vinculado";
    if (/^(MOV|REC|DOC)[-_]?[A-Z0-9-]{4,}$/i.test(valor)) return "Registro vinculado";
    if (/^[A-Z][A-Z0-9_]{2,}$/.test(valor)) return formatarRotuloClinica(valor);
    if (/^\d{4}-\d{2}-\d{2}T/.test(valor)) {
      const data = new Date(valor);
      if (!Number.isNaN(data.getTime())) {
        return new Intl.DateTimeFormat("pt-BR", {
          dateStyle: "short",
          timeStyle: "short",
        }).format(data);
      }
    }
    return limparCodigosInternos(valor);
  }
  if (Array.isArray(valor)) {
    const itens = valor
      .map((item) => traduzirValorAuditoria(item))
      .filter((item) => item && item !== "—");
    return itens.length ? itens.join("; ") : "—";
  }
  if (typeof valor === "object") {
    // Objeto (ex.: dados novos de um desfazimento) vira os campos
    // legíveis dele (varredura 17).
    const partes = Object.entries(valor as Record<string, unknown>)
      .filter(([campo, item]) => campoAuditoriaVisivel(campo) && item !== null && item !== undefined && item !== "")
      .map(([campo, item]) => `${traduzirCampoAuditoria(campo)}: ${traduzirValorAuditoria(item)}`)
      .filter((parte) => !parte.endsWith(": —"));
    return partes.length ? partes.join("; ") : "—";
  }
  return "—";
}
