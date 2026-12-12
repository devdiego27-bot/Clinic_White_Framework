import axios from "axios";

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

    const mensagem =
      data?.mensagem ||
      data?.message ||
      data?.erro ||
      fallback;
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
    return erro.message;
  }

  return fallback;
}
