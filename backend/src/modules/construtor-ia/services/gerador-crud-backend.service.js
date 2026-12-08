const tiposTexto =
  new Set([
    "texto",
    "texto_longo",
    "email",
    "telefone",
    "cpf",
    "cnpj",
    "selecao",
  ]);

function primeiraLetraMinuscula(
  valor,
) {
  return `${valor
    .charAt(0)
    .toLowerCase()}${valor.slice(
      1,
    )}`;
}

export function gerarServicoBackendCompleto(
  especificacao,
) {
  const clientePrisma =
    primeiraLetraMinuscula(
      especificacao
        .modelo
        .nome,
    );

  const campos =
    especificacao
      .modelo
      .campos
      .map(
        (
          campo,
        ) => ({
          nome:
            campo.nome,

          rotulo:
            campo.rotulo,

          tipo:
            campo.tipo,

          obrigatorio:
            campo.obrigatorio,

          unico:
            campo.unico,

          opcoes:
            campo.opcoes ||
            [],

          somenteLeitura:
            campo.somenteLeitura === true,

          relacao:
            campo.relacao || null,
        }),
      );

  const camposPesquisa =
    especificacao
      .modelo
      .campos
      .filter(
        (
          campo,
        ) =>
          campo
            .permitirPesquisa &&
          tiposTexto.has(
            campo.tipo,
          ),
      )
      .map(
        (
          campo,
        ) =>
          campo.nome,
      );

  const camposFiltro =
    especificacao
      .modelo
      .campos
      .filter(
        (
          campo,
        ) =>
          campo
            .permitirFiltro,
      )
      .map(
        (
          campo,
        ) =>
          campo.nome,
      );

  const campoOrdenacao =
    especificacao
      .modelo
      .campos
      .find(
        (
          campo,
        ) =>
          campo
            .exibirNaListagem &&
          tiposTexto.has(
            campo.tipo,
          ),
      )
      ?.nome ||
    especificacao
      .modelo
      .campos[
        0
      ]
      ?.nome ||
    null;

  const configuracao = {
    titulo:
      especificacao.titulo,

    clientePrisma,

    campos,

    camposPesquisa,

    camposFiltro,

    exclusaoLogica:
      especificacao
        .recursos
        .exclusaoLogica,

    campoOrdenacao,

    multiArea:
      especificacao.multiArea,

    camposRelacaoAcoes:
      especificacao.acoes.flatMap((acao) =>
        acao.campos
          .filter((campo) => campo.tipo === "relacao" && campo.relacao)
          .map((campo) => ({ nome: campo.nome, tipo: campo.tipo, relacao: campo.relacao })),
      ),
  };

  return `import {
  ErroCrudGenerico,
  criarCrudGenerico,
} from "../modules/construtor-ia/runtime/crud-generico.js";

const crud =
  criarCrudGenerico(
    ${JSON.stringify(
      configuracao,
      null,
      4,
    )},
  );

export {
  ErroCrudGenerico,
};

export function listar${especificacao.nome}(
  parametros,
) {
  return crud.listar(
    parametros,
  );
}

export function buscar${especificacao.modelo.nome}PorId(
  id,
) {
  return crud.buscarPorId(
    id,
  );
}

export function criar${especificacao.modelo.nome}(
  entrada,
) {
  return crud.criar(
    entrada,
  );
}

export function atualizar${especificacao.modelo.nome}(
  id,
  entrada,
) {
  return crud.atualizar(
    id,
    entrada,
  );
}

export function excluir${especificacao.modelo.nome}(
  id,
) {
  return crud.excluir(
    id,
  );
}

export function listarOpcoesRelacao(
  campo,
  busca,
  limite,
) {
  return crud.listarOpcoesRelacao(campo, busca, limite);
}
`;
}

export function gerarControllerBackendCompleto(
  especificacao,
) {
  return `import {
  ErroCrudGenerico,
  atualizar${especificacao.modelo.nome},
  buscar${especificacao.modelo.nome}PorId,
  criar${especificacao.modelo.nome},
  excluir${especificacao.modelo.nome},
  listar${especificacao.nome},
  listarOpcoesRelacao,
} from "../services/${especificacao.rota}.service.js";

function responderErroConhecido(
  error,
  response,
  next,
) {
  if (
    error instanceof
    ErroCrudGenerico
  ) {
    return response
      .status(
        error.status,
      )
      .json({
        erro:
          error.message,

        codigo:
          error.codigo,

        detalhes:
          error.detalhes,
      });
  }

  return next(
    error,
  );
}

export async function listar(
  request,
  response,
  next,
) {
  try {
    const {
      pagina,
      limite,
      busca,
      ...filtros
    } =
      request.query;

    const resultado =
      await listar${especificacao.nome}({
        pagina,
        limite,
        busca,
        filtros,
      });

    return response
      .status(200)
      .json(
        resultado,
      );
  } catch (error) {
    return responderErroConhecido(
      error,
      response,
      next,
    );
  }
}

export async function buscarPorId(
  request,
  response,
  next,
) {
  try {
    const item =
      await buscar${especificacao.modelo.nome}PorId(
        request.params.id,
      );

    if (
      !item
    ) {
      return response
        .status(404)
        .json({
          erro:
            "O registro solicitado não foi encontrado.",

          codigo:
            "registro_nao_encontrado",
        });
    }

    return response
      .status(200)
      .json({
        item,
      });
  } catch (error) {
    return responderErroConhecido(
      error,
      response,
      next,
    );
  }
}

export async function criar(
  request,
  response,
  next,
) {
  try {
    const item =
      await criar${especificacao.modelo.nome}(
        request.body,
      );

    return response
      .status(201)
      .json({
        mensagem:
          ${JSON.stringify(
            `${especificacao.titulo} cadastrado com sucesso.`,
          )},

        item,
      });
  } catch (error) {
    return responderErroConhecido(
      error,
      response,
      next,
    );
  }
}

export async function atualizar(
  request,
  response,
  next,
) {
  try {
    const item =
      await atualizar${especificacao.modelo.nome}(
        request.params.id,
        request.body,
      );

    return response
      .status(200)
      .json({
        mensagem:
          ${JSON.stringify(
            `${especificacao.titulo} atualizado com sucesso.`,
          )},

        item,
      });
  } catch (error) {
    return responderErroConhecido(
      error,
      response,
      next,
    );
  }
}

export async function excluir(
  request,
  response,
  next,
) {
  try {
    await excluir${especificacao.modelo.nome}(
      request.params.id,
    );

    return response
      .status(200)
      .json({
        mensagem:
          "Registro excluído com sucesso.",
      });
  } catch (error) {
    return responderErroConhecido(
      error,
      response,
      next,
    );
  }
}

export async function opcoesRelacao(request, response, next) {
  try {
    const itens = await listarOpcoesRelacao(
      request.params.campo,
      request.query.busca,
      request.query.limite,
    );
    return response.status(200).json({ itens });
  } catch (error) {
    return responderErroConhecido(error, response, next);
  }
}
`;
}
