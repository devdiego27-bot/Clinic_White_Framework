// Auditoria em linguagem da clínica: a tela mostra o que aconteceu
// (quem fez, o quê, onde), nunca o bastidor técnico (rota de API,
// método HTTP, IP, IDs internos ou JSON cru).

import { formatarRotuloClinica } from "../../utils/rotulos-clinica.ts";

export interface RegistroAuditoriaTraduzivel {
  acao: string;
  modulo: string;
  entidade: string | null;
  descricao: string;
  usuarioNome: string | null;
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
};

const VERBOS_ACAO: Record<string, string> = {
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
};

export function traduzirEntidadeAuditoria(
  entidade: string | null | undefined,
): string | null {
  if (!entidade) return null;
  const chave = entidade.trim().toLowerCase();
  if (ENTIDADES[chave]) return ENTIDADES[chave];
  // Entidade desconhecida: só mostra se parecer nome legível, nunca
  // código/rota/ID.
  if (/^[a-z_]+$/.test(chave)) {
    return formatarRotuloClinica(entidade).toLowerCase();
  }
  return null;
}

function descricaoTecnica(descricao: string): boolean {
  return (
    /\b(GET|POST|PUT|PATCH|DELETE)\b/.test(descricao) ||
    /\/[a-z0-9/_-]+/i.test(descricao) ||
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
  if (descricao && !descricaoTecnica(descricao)) {
    return descricao;
  }

  const quem = registro.usuarioNome?.trim() || "Alguém da equipe";
  const verbo = VERBOS_ACAO[registro.acao] ?? "alterou";
  const entidade = traduzirEntidadeAuditoria(registro.entidade);
  const modulo = formatarRotuloClinica(registro.modulo).toLowerCase();

  if (registro.acao === "LOGIN" || registro.acao === "LOGOUT") {
    return `${quem} ${verbo}.`;
  }
  if (entidade) {
    return `${quem} ${verbo} ${entidade} em ${modulo}.`;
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
  if (valor === undefined) return "Não existia";
  if (valor === null) return "Em branco";
  if (typeof valor === "boolean") return valor ? "Sim" : "Não";
  if (typeof valor === "number") return String(valor);
  if (typeof valor === "string") {
    if (/^[0-9a-f]{8}-[0-9a-f-]{27,}$/i.test(valor)) return "Registro vinculado";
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
    return valor;
  }
  return "Detalhe registrado";
}
