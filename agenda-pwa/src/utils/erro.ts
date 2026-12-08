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
          }
        | undefined;

    return (
      data?.mensagem ||
      data?.message ||
      data?.erro ||
      fallback
    );
  }

  if (erro instanceof Error) {
    return erro.message;
  }

  return fallback;
}
