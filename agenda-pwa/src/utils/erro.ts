import axios from "axios";

// Erro técnico (Prisma/stack/runtime) nunca aparece na tela da
// agenda: vira o fallback genérico (varredura 6). Mensagem de
// negócio da API passa intacta.
const PADROES_TECNICOS = [
  /\bprisma\b/i,
  /\bP\d{4}\b/,
  /\b(?:TypeError|ReferenceError|RangeError|SyntaxError)\b/,
  /cannot read propert/i,
  /is not a function/i,
  /node_modules/i,
  /\b(?:ECONNREFUSED|ECONNRESET|ENOTFOUND|ETIMEDOUT)\b/,
  /violates\s+(?:foreign key|unique|not-null|check)\s+constraint/i,
  /postgres(?:ql)?:\/\//i,
];

function mensagemSegura(mensagem: string, fallback: string) {
  if (
    !mensagem.trim() ||
    mensagem.length > 400 ||
    mensagem.includes("\n") ||
    PADROES_TECNICOS.some((padrao) => padrao.test(mensagem))
  ) {
    return fallback;
  }
  return mensagem;
}

export function mensagemErro(
  erro: unknown,
  fallback = "Não foi possível concluir a operação.",
) {
  if (axios.isAxiosError(erro)) {
    const data =
      erro.response?.data as
        | {
            mensagem?: string;
            message?: string;
            erro?: string;
            detalhes?: {
              sugestoesHorariosLivres?: Array<{
                inicioLocal: string;
                fimLocal: string;
              }>;
            };
          }
        | undefined;

    const mensagem = mensagemSegura(
      data?.mensagem || data?.message || data?.erro || fallback,
      fallback,
    );
    const sugestoes = data?.detalhes?.sugestoesHorariosLivres;
    if (
      Array.isArray(sugestoes) &&
      sugestoes.length > 0 &&
      !mensagem.includes("Horários livres")
    ) {
      return `${mensagem} Horários livres próximos: ${sugestoes
        .map((sugestao) => `${sugestao.inicioLocal} às ${sugestao.fimLocal}`)
        .join("; ")}.`;
    }
    return mensagem;
  }

  if (erro instanceof Error) {
    return mensagemSegura(erro.message, fallback);
  }

  return fallback;
}
