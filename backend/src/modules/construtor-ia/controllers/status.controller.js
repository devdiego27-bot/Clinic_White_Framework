import {
  ErroLeituraArquivoPreview,
  lerArquivoPreview,
} from "../services/preview-arquivo.service.js";

import {
  ErroGeracaoPreview,
  gerarPreviewModulo,
} from "../services/preview.service.js";

import {
  ErroPlanoPublicacao,
  planejarPublicacaoPreview,
} from "../services/plano-publicacao.service.js";

import {
  ErroPublicacaoPreparada,
  desfazerPreparacaoPublicacao,
  prepararPublicacaoPreview,
} from "../services/publicacao-preparada.service.js";

import {
  ErroConclusaoPublicacao,
  concluirPublicacaoPreparada,
} from "../services/conclusao-publicacao.service.js";

import {
  validarEspecificacaoModulo,
} from "../services/especificacao.service.js";

import {
  obterConfiguracaoConstrutorIa,
} from "../services/status.service.js";

export function consultarStatusConstrutorIa(
  request,
  response,
) {
  const configuracao =
    obterConfiguracaoConstrutorIa();

  return response
    .status(200)
    .json({
      sucesso:
        true,

      construtorIa: {
        ativo:
          configuracao.ativo,

        modo:
          configuracao.modo,

        maximoArquivos:
          configuracao.maximoArquivos,

        maximoTentativas:
          configuracao.maximoTentativas,

        execucaoComandosAtiva:
          process.env
            .AI_BUILDER_EXECUTION_ENABLED ===
          "true",
      },

      mensagem:
        configuracao.ativo
          ? "Construtor IA disponível."
          : "Construtor IA desativado.",

      data:
        new Date()
          .toISOString(),
    });
}

export function testarAcessoAdministrativo(
  request,
  response,
) {
  return response
    .status(200)
    .json({
      sucesso:
        true,

      mensagem:
        "Acesso administrativo autorizado.",

      usuario: {
        id:
          request.usuario.id,

        nome:
          request.usuario.nome,

        perfil:
          request.usuario.perfil,
      },
    });
}

export function validarEspecificacao(
  request,
  response,
) {
  const configuracao =
    obterConfiguracaoConstrutorIa();

  if (
    !configuracao.ativo
  ) {
    return response
      .status(503)
      .json({
        sucesso:
          false,

        valida:
          false,

        especificacao:
          null,

        erros: [
          {
            caminho:
              "construtorIa",

            codigo:
              "construtor_desativado",

            mensagem:
              "O Construtor IA está desativado nas configurações do backend.",
          },
        ],
      });
  }

  const entrada =
    request.body
      ?.especificacao ??
    request.body;

  const resultado =
    validarEspecificacaoModulo(
      entrada,
    );

  return response
    .status(
      resultado.valida
        ? 200
        : 422,
    )
    .json({
      ...resultado,

      validadoPor: {
        id:
          request.usuario.id,

        nome:
          request.usuario.nome,

        perfil:
          request.usuario.perfil,
      },

      validadoEm:
        new Date()
          .toISOString(),
    });
}

export async function gerarPreviewEspecificacao(
  request,
  response,
  next,
) {
  try {
    const entrada =
      request.body
        ?.especificacao ??
      request.body;

    const resultado =
      await gerarPreviewModulo(
        entrada,
        {
          usuario:
            request.usuario,
        },
      );

    return response
      .status(201)
      .json(
        resultado,
      );
  } catch (error) {
    if (
      error instanceof
      ErroGeracaoPreview
    ) {
      return response
        .status(
          error.status,
        )
        .json({
          sucesso:
            false,

          preview:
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

export async function consultarArquivoPreview(
  request,
  response,
  next,
) {
  try {
    const caminho =
      request.query
        .caminho;

    if (
      typeof caminho !==
      "string"
    ) {
      return response
        .status(400)
        .json({
          sucesso:
            false,

          arquivo:
            null,

          erro: {
            codigo:
              "caminho_nao_informado",

            mensagem:
              "Informe o caminho do arquivo que será visualizado.",
          },
        });
    }

    const arquivo =
      await lerArquivoPreview(
        request.params
          .previewId,
        caminho,
      );

    return response
      .status(200)
      .json({
        sucesso:
          true,

        arquivo,
      });
  } catch (error) {
    if (
      error instanceof
      ErroLeituraArquivoPreview
    ) {
      return response
        .status(
          error.status,
        )
        .json({
          sucesso:
            false,

          arquivo:
            null,

          erro: {
            codigo:
              error.codigo,

            mensagem:
              error.message,
          },
        });
    }

    return next(
      error,
    );
  }
}

export async function planejarPublicacao(
  request,
  response,
  next,
) {
  try {
    const resultado =
      await planejarPublicacaoPreview(
        request.params
          .previewId,
      );

    return response
      .status(200)
      .json(
        resultado,
      );
  } catch (error) {
    if (
      error instanceof
      ErroPlanoPublicacao
    ) {
      return response
        .status(
          error.status,
        )
        .json({
          sucesso:
            false,

          plano:
            null,

          erro: {
            codigo:
              error.codigo,

            mensagem:
              error.message,

            detalhes:
              error.detalhes ||
              [],
          },
        });
    }

    return next(
      error,
    );
  }
}

export async function prepararPublicacao(
  request,
  response,
  next,
) {
  try {
    const resultado =
      await prepararPublicacaoPreview(
        request.params
          .previewId,
        {
          confirmacao:
            request.body
              ?.confirmacao,

          usuario:
            request.usuario,
        },
      );

    return response
      .status(201)
      .json(
        resultado,
      );
  } catch (error) {
    if (
      error instanceof
      ErroPublicacaoPreparada
    ) {
      return response
        .status(
          error.status,
        )
        .json({
          sucesso:
            false,

          preparacao:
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

export async function concluirPublicacao(
  request,
  response,
  next,
) {
  try {
    const resultado =
      await concluirPublicacaoPreparada(
        request.params
          .preparacaoId,
        {
          confirmacao:
            request.body
              ?.confirmacao,

          usuario:
            request.usuario,
        },
      );

    return response
      .status(201)
      .json(
        resultado,
      );
  } catch (error) {
    if (
      error instanceof
      ErroConclusaoPublicacao
    ) {
      return response
        .status(
          error.status,
        )
        .json({
          sucesso:
            false,

          publicacao:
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

export async function desfazerPreparacao(
  request,
  response,
  next,
) {
  try {
    const resultado =
      await desfazerPreparacaoPublicacao(
        request.params
          .preparacaoId,
        {
          confirmacao:
            request.body
              ?.confirmacao,

          usuario:
            request.usuario,
        },
      );

    return response
      .status(200)
      .json(
        resultado,
      );
  } catch (error) {
    if (
      error instanceof
      ErroPublicacaoPreparada
    ) {
      return response
        .status(
          error.status,
        )
        .json({
          sucesso:
            false,

          desfazer:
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