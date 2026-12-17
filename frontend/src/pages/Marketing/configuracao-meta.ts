// Contrato da aba Configuração do Marketing (GET
// /marketing/meta/configuracao) e traduções pt-BR da tela.
// O token nunca passa por aqui: só estado, conta e histórico.

import type { PermissoesMarketing } from "../../utils/permissoes-marketing";

export type EstadoConexaoMeta =
  | "DESCONECTADO"
  | "CONECTADO"
  | "ERRO_TOKEN"
  | "ERRO_DESCRIPTOGRAFIA";

export interface ErroMeta {
  codigo?: string | null;
  mensagem: string;
  acao?: string | null;
  quando?: string | null;
}

export interface SincronizacaoMeta {
  id: string;
  inicio?: string | null;
  fim?: string | null;
  status?: string | null;
  mensagem?: string | null;
  registros?: number | null;
}

export interface ConfiguracaoMeta {
  conexao: {
    estado: EstadoConexaoMeta;
    conectado: boolean;
    contaAnunciosId?: string | null;
    nomeConta?: string | null;
    moeda?: string | null;
    fuso?: string | null;
    paginaId?: string | null;
    instagramId?: string | null;
    ultimaSincronizacao?: string | null;
    ultimoErro?: ErroMeta | null;
  };
  sincronizacoes: SincronizacaoMeta[];
  permissoesUsuario: PermissoesMarketing;
  atribuicaoDias: number;
}

export function rotuloEstadoConexao(
  estado: EstadoConexaoMeta | null | undefined,
): string {
  switch (estado) {
    case "CONECTADO":
      return "Conectado";
    case "ERRO_TOKEN":
      return "Erro de token";
    case "ERRO_DESCRIPTOGRAFIA":
      return "Erro ao ler o token";
    default:
      return "Desconectado";
  }
}

export function rotuloSaudeToken(
  estado: EstadoConexaoMeta | null | undefined,
): string {
  switch (estado) {
    case "CONECTADO":
      return "Token guardado";
    case "ERRO_TOKEN":
      return "Token inválido ou expirado";
    case "ERRO_DESCRIPTOGRAFIA":
      return "Token não pôde ser lido";
    default:
      return "Sem token";
  }
}

// Selo do topo: em ERRO_* nunca aparece como conexão saudável.
export function seloConexaoMeta(
  estado: EstadoConexaoMeta | null | undefined,
  nomeConta?: string | null,
): { texto: string; classe: "conectado" | "erro" | "desconectado" } {
  switch (estado) {
    case "CONECTADO":
      return {
        texto: `Meta conectada • ${nomeConta?.trim() || "Conta"}`,
        classe: "conectado",
      };
    case "ERRO_TOKEN":
      return { texto: "Meta com erro de token", classe: "erro" };
    case "ERRO_DESCRIPTOGRAFIA":
      return { texto: "Meta com erro ao ler o token", classe: "erro" };
    default:
      return { texto: "Meta desconectada", classe: "desconectado" };
  }
}

export function valorOuTraco(
  valor: string | number | null | undefined,
): string {
  if (valor === null || valor === undefined) {
    return "—";
  }
  const texto = String(valor).trim();
  return texto ? texto : "—";
}

export function rotuloStatusSincronizacao(
  status: string | null | undefined,
): string {
  const mapa: Record<string, string> = {
    SUCESSO: "Concluída",
    CONCLUIDA: "Concluída",
    CONCLUIDO: "Concluída",
    OK: "Concluída",
    ERRO: "Erro",
    FALHA: "Erro",
    FALHOU: "Erro",
    EM_ANDAMENTO: "Em andamento",
    ANDAMENTO: "Em andamento",
    PENDENTE: "Pendente",
  };
  if (!status) {
    return "—";
  }
  return mapa[status.trim().toUpperCase()] || status;
}

// Erros do backend vêm em pt-BR como { codigo, mensagem, acao }
// ou no formato antigo { erro }. Nunca mostra código cru sozinho
// nem objeto serializado.
export function extrairErroMeta(
  error: unknown,
  fallback: string,
): ErroMeta {
  const dados = (error as { response?: { data?: unknown } })?.response?.data;

  if (dados && typeof dados === "object") {
    const registro = dados as Record<string, unknown>;
    const mensagem =
      typeof registro.mensagem === "string" && registro.mensagem.trim()
        ? registro.mensagem.trim()
        : typeof registro.erro === "string" && registro.erro.trim()
          ? registro.erro.trim()
          : "";
    if (mensagem) {
      return {
        codigo:
          typeof registro.codigo === "string" ? registro.codigo : null,
        mensagem,
        acao:
          typeof registro.acao === "string" && registro.acao.trim()
            ? registro.acao.trim()
            : null,
      };
    }
  }

  if (typeof dados === "string" && dados.trim()) {
    return { mensagem: dados.trim() };
  }

  return { mensagem: fallback };
}

export function textoErroMeta(erro: ErroMeta): string {
  return erro.acao ? `${erro.mensagem} ${erro.acao}` : erro.mensagem;
}

// Feedback da sincronização manual a partir das contagens que a
// rota existente já devolve; sem contagem, confirma sem inventar.
export function resumoSincronizacao(dados: unknown): string {
  const registro = (dados || {}) as Record<string, unknown>;
  const numero = (chave: string) =>
    typeof registro[chave] === "number" ? (registro[chave] as number) : null;

  const campanhas = numero("campanhas");
  const conjuntos = numero("conjuntos");
  const anuncios = numero("anuncios");
  const insights = numero("insights");
  const leads = numero("leads");

  if (campanhas === null && anuncios === null && insights === null) {
    return "Sincronização concluída.";
  }

  const partes = [
    campanhas !== null ? `${campanhas} campanhas` : null,
    conjuntos !== null ? `${conjuntos} conjuntos` : null,
    anuncios !== null ? `${anuncios} anúncios` : null,
    insights !== null ? `${insights} registros de desempenho` : null,
    leads !== null ? `${leads} leads` : null,
  ].filter(Boolean);

  return `Sincronização concluída: ${partes.join(", ")}.`;
}
