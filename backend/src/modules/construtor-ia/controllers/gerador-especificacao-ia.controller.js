import {
  ErroGeracaoEspecificacaoIa,
  gerarEspecificacaoPorPrompt,
} from "../services/gerador-especificacao-ia.service.js";

export async function gerarEspecificacaoPorPromptController(
  request,
  response,
  next,
) {
  try {
    const resultado =
      await gerarEspecificacaoPorPrompt(
        request.body
          ?.prompt,
      );

    const geradoEm =
      new Date()
        .toISOString();

    return response
      .status(
        200,
      )
      .json({
        ...resultado,

        validacao: {
          ...resultado.validacao,

          validadoPor: {
            id:
              request.usuario.id,

            nome:
              request.usuario.nome,

            perfil:
              request.usuario.perfil,
          },

          validadoEm:
            geradoEm,
        },

        geradoPor: {
          id:
            request.usuario.id,

          nome:
            request.usuario.nome,

          perfil:
            request.usuario.perfil,
        },

        geradoEm,
      });
  } catch (
    error
  ) {
    if (
      error instanceof
      ErroGeracaoEspecificacaoIa
    ) {
      return response
        .status(
          error.status,
        )
        .json({
          sucesso:
            false,

          especificacao:
            null,

          validacao:
            null,

          erro: {
            codigo:
              error.codigo,

            mensagem:
              error.message,

            detalhes:
              error.detalhes,
          },
        });
    }

    return next(
      error,
    );
  }
}