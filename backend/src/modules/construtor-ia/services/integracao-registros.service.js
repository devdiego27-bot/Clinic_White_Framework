import fs from "node:fs/promises";
import path from "node:path";

import {
  fileURLToPath,
} from "node:url";

const arquivoAtual =
  fileURLToPath(
    import.meta.url,
  );

const diretorioAtual =
  path.dirname(
    arquivoAtual,
  );

const raizProjeto =
  path.resolve(
    diretorioAtual,
    "../../../../..",
  );

const registroBackend = {
  destino:
    "backend/src/modules/construtor-ia/integracoes/rotas-publicadas.js",

  marcadorFim:
    "// CONSTRUTOR_IA_ROTAS_PUBLICADAS_FIM",
};

const registroFrontend = {
  destino:
    "frontend/src/modules/modulos-publicados.tsx",

  marcadorFim:
    "// CONSTRUTOR_IA_MODULOS_PUBLICADOS_FIM",
};

const perfisPermitidos =
  new Set([
    "ADMIN",
    "RECEPCAO",
    "PROFISSIONAL",
    "FINANCEIRO",
  ]);

const secoesPermitidas =
  new Set([
    "GESTAO",
    "CLINICA",
    "FINANCEIRO",
    "ADMINISTRACAO",
  ]);

export class ErroIntegracaoRegistros extends Error {
  constructor(
    mensagem,
    {
      status = 400,
      codigo = "erro_integracao_registros",
      detalhes = [],
    } = {},
  ) {
    super(
      mensagem,
    );

    this.name =
      "ErroIntegracaoRegistros";

    this.status =
      status;

    this.codigo =
      codigo;

    this.detalhes =
      detalhes;
  }
}

function escaparExpressaoRegular(
  valor,
) {
  return String(
    valor,
  ).replace(
    /[.*+?^${}()|[\]\\]/g,
    "\\$&",
  );
}

function normalizarTrecho(
  conteudo,
) {
  return String(
    conteudo || "",
  )
    .replace(
      /\r\n/g,
      "\n",
    )
    .trim();
}

function contarOcorrencias(
  conteudo,
  marcador,
) {
  if (!marcador) {
    return 0;
  }

  return conteudo
    .split(
      marcador,
    )
    .length - 1;
}

function caminhoCompleto(
  caminhoRelativo,
) {
  const base =
    path.resolve(
      raizProjeto,
    );

  const destino =
    path.resolve(
      base,
      caminhoRelativo,
    );

  if (
    destino !== base &&
    !destino.startsWith(
      `${base}${path.sep}`,
    )
  ) {
    throw new ErroIntegracaoRegistros(
      "Foi bloqueado um caminho externo ao projeto.",
      {
        status:
          403,

        codigo:
          "caminho_externo_bloqueado",
      },
    );
  }

  return destino;
}

async function caminhoExiste(
  caminho,
) {
  try {
    await fs.access(
      caminho,
    );

    return true;
  } catch {
    return false;
  }
}

function nomeRecursoPermissao(
  nomeTecnico,
) {
  const recurso =
    String(
      nomeTecnico || "",
    )
      .trim()
      .replace(
        /([A-Z]+)([A-Z][a-z])/g,
        "$1_$2",
      )
      .replace(
        /([a-z0-9])([A-Z])/g,
        "$1_$2",
      )
      .toUpperCase();

  if (
    !/^[A-Z][A-Z0-9_]*$/.test(
      recurso,
    )
  ) {
    throw new ErroIntegracaoRegistros(
      "Não foi possível gerar o recurso de permissão do módulo.",
      {
        codigo:
          "recurso_invalido",
      },
    );
  }

  return recurso;
}

function validarEspecificacao(
  especificacao,
) {
  if (
    !especificacao ||
    typeof especificacao !==
      "object"
  ) {
    throw new ErroIntegracaoRegistros(
      "A especificação do módulo é inválida.",
      {
        codigo:
          "especificacao_invalida",
      },
    );
  }

  const nome =
    String(
      especificacao.nome ||
      "",
    ).trim();

  const interno =
    !especificacao.menu;

  const rota =
    String(
      especificacao.rota ||
      "",
    ).trim();

  const titulo =
    String(
      especificacao.menu?.titulo ||
      especificacao.titulo ||
      "",
    ).trim();

  const descricao =
    String(
      especificacao.descricao ||
      "",
    ).trim();

  const secao =
    String(
      especificacao.menu?.secao ||
      "",
    )
      .trim()
      .toUpperCase();

  const ordem =
    Number(
      especificacao.menu?.ordem,
    );

  const iconeInformado =
    String(
      especificacao.menu?.icone ||
      "FiGrid",
    ).trim();

  const icone =
    /^Fi[A-Za-z0-9]+$/.test(
      iconeInformado,
    )
      ? iconeInformado
      : "FiGrid";

  const perfis =
    Array.isArray(
      especificacao.permissoes
        ?.visualizar,
    )
      ? [
          ...new Set(
            especificacao
              .permissoes
              .visualizar,
          ),
        ]
      : [];

  if (
    !/^[A-Z][A-Za-z0-9]*$/.test(
      nome,
    )
  ) {
    throw new ErroIntegracaoRegistros(
      "O nome técnico do módulo é inválido.",
      {
        codigo:
          "nome_modulo_invalido",
      },
    );
  }

  if (
    !/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(
      rota,
    )
  ) {
    throw new ErroIntegracaoRegistros(
      "A rota do módulo é inválida.",
      {
        codigo:
          "rota_modulo_invalida",
      },
    );
  }

  if (
    !interno &&
    !titulo
  ) {
    throw new ErroIntegracaoRegistros(
      "O título do menu não foi informado.",
      {
        codigo:
          "titulo_menu_invalido",
      },
    );
  }

  if (!descricao) {
    throw new ErroIntegracaoRegistros(
      "A descrição do módulo não foi informada.",
      {
        codigo:
          "descricao_modulo_invalida",
      },
    );
  }

  if (
    !interno &&
    !secoesPermitidas.has(
      secao,
    )
  ) {
    throw new ErroIntegracaoRegistros(
      `A seção ${secao || "(vazia)"} não é permitida.`,
      {
        codigo:
          "secao_menu_invalida",
      },
    );
  }

  if (
    !interno &&
    !Number.isInteger(
      ordem,
    ) ||
    ordem < 1 ||
    ordem > 999
  ) {
    throw new ErroIntegracaoRegistros(
      "A ordem do menu é inválida.",
      {
        codigo:
          "ordem_menu_invalida",
      },
    );
  }

  if (
    perfis.length ===
    0 ||
    perfis.some(
      (
        perfil,
      ) =>
        !perfisPermitidos.has(
          perfil,
        ),
    )
  ) {
    throw new ErroIntegracaoRegistros(
      "Os perfis de visualização são inválidos.",
      {
        codigo:
          "perfis_visualizacao_invalidos",
      },
    );
  }

  return {
    nome,
    rota,
    titulo,
    descricao,
    secao,
    ordem,
    icone,
    perfis,
    interno,
    recurso:
      nomeRecursoPermissao(
        nome,
      ),
  };
}

function criarMarcadores(
  recurso,
) {
  return {
    inicio:
      `// CONSTRUTOR_IA_MODULO_${recurso}_INICIO`,

    fim:
      `// CONSTRUTOR_IA_MODULO_${recurso}_FIM`,
  };
}

function criarBlocoBackend(
  dados,
) {
  const marcadores =
    criarMarcadores(
      dados.recurso,
    );

  return [
    `  ${marcadores.inicio}`,
    "  {",
    "    recurso:",
    `      ${JSON.stringify(
      dados.recurso,
    )},`,
    "",
    "    rota:",
    `      ${JSON.stringify(
      `/api/${dados.rota}`,
    )},`,
    "",
    "    arquivo:",
    `      ${JSON.stringify(
      `../../../routes/${dados.rota}.routes.js`,
    )},`,
    "  },",
    `  ${marcadores.fim}`,
  ].join(
    "\n",
  );
}

function criarBlocoFrontend(
  dados,
) {
  const marcadores =
    criarMarcadores(
      dados.recurso,
    );

  const linhasPerfis =
    dados.perfis
      .map(
        (
          perfil,
        ) =>
          `      ${JSON.stringify(
            perfil,
          )},`,
      )
      .join(
        "\n",
      );

  return [
    `  ${marcadores.inicio}`,
    "  {",
    "    recurso:",
    `      ${JSON.stringify(
      dados.recurso,
    )},`,
    "",
    "    rota:",
    `      ${JSON.stringify(
      `/${dados.rota}`,
    )},`,
    "",
    "    titulo:",
    `      ${JSON.stringify(
      dados.titulo,
    )},`,
    "",
    "    descricao:",
    `      ${JSON.stringify(
      dados.descricao,
    )},`,
    "",
    "    secao:",
    `      ${JSON.stringify(
      dados.secao,
    )},`,
    "",
    "    ordem:",
    `      ${dados.ordem},`,
    "",
    "    icone:",
    `      ${JSON.stringify(
      dados.icone,
    )},`,
    "",
    "    perfisVisualizar: [",
    linhasPerfis,
    "    ],",
    "",
    "    Componente:",
    "      lazy(",
    "        () =>",
    "          import(",
    `            ${JSON.stringify(
      `../pages/${dados.nome}`,
    )}`,
    "          ),",
    "      ),",
    "  },",
    `  ${marcadores.fim}`,
  ].join(
    "\n",
  );
}

function inserirBloco(
  conteudo,
  marcadorFim,
  bloco,
) {
  const quantidade =
    contarOcorrencias(
      conteudo,
      marcadorFim,
    );

  if (
    quantidade !==
    1
  ) {
    throw new ErroIntegracaoRegistros(
      `O marcador ${marcadorFim} não foi encontrado de forma única.`,
      {
        status:
          409,

        codigo:
          "marcador_registro_invalido",
      },
    );
  }

  const indice =
    conteudo.indexOf(
      marcadorFim,
    );

  const antes =
    conteudo
      .slice(
        0,
        indice,
      )
      .trimEnd();

  const depois =
    conteudo.slice(
      indice,
    );

  return (
    `${antes}\n\n` +
    `${bloco}\n\n` +
    `${depois}`
  );
}

function extrairBlocoExistente(
  conteudo,
  marcadores,
) {
  const quantidadeInicio =
    contarOcorrencias(
      conteudo,
      marcadores.inicio,
    );

  const quantidadeFim =
    contarOcorrencias(
      conteudo,
      marcadores.fim,
    );

  if (
    quantidadeInicio ===
      0 &&
    quantidadeFim ===
      0
  ) {
    return null;
  }

  if (
    quantidadeInicio !==
      1 ||
    quantidadeFim !==
      1
  ) {
    throw new ErroIntegracaoRegistros(
      "Os marcadores do módulo estão incompletos ou duplicados.",
      {
        status:
          409,

        codigo:
          "marcadores_modulo_invalidos",
      },
    );
  }

  const inicio =
    conteudo.indexOf(
      marcadores.inicio,
    );

  const fimMarcador =
    conteudo.indexOf(
      marcadores.fim,
      inicio,
    );

  if (
    fimMarcador <
    inicio
  ) {
    throw new ErroIntegracaoRegistros(
      "A ordem dos marcadores do módulo é inválida.",
      {
        status:
          409,

        codigo:
          "ordem_marcadores_invalida",
      },
    );
  }

  const fim =
    fimMarcador +
    marcadores.fim.length;

  return conteudo.slice(
    inicio,
    fim,
  );
}

function encontrarConflito(
  conteudo,
  expressoes,
) {
  return expressoes.find(
    (
      expressao,
    ) =>
      expressao.test(
        conteudo,
      ),
  );
}

async function analisarRegistro({
  tipo,
  destino,
  marcadorFimRegistro,
  blocoEsperado,
  recurso,
  conflitos,
  descricao,
}) {
  const destinoCompleto =
    caminhoCompleto(
      destino,
    );

  if (
    !await caminhoExiste(
      destinoCompleto,
    )
  ) {
    return {
      tipo,
      origem:
        null,

      destino,

      status:
        "CONFLITO",

      motivo:
        "O arquivo de registro não foi encontrado.",

      descricao,

      conteudoAtualizado:
        null,
    };
  }

  const conteudo =
    await fs.readFile(
      destinoCompleto,
      "utf8",
    );

  const marcadores =
    criarMarcadores(
      recurso,
    );

  let blocoExistente;

  try {
    blocoExistente =
      extrairBlocoExistente(
        conteudo,
        marcadores,
      );
  } catch (error) {
    return {
      tipo,
      origem:
        null,

      destino,

      status:
        "CONFLITO",

      motivo:
        error.message,

      descricao,

      conteudoAtualizado:
        null,
    };
  }

  if (blocoExistente) {
    const blocoValido =
      normalizarTrecho(
        blocoExistente,
      ) ===
      normalizarTrecho(
        blocoEsperado,
      );

    return {
      tipo,
      origem:
        null,

      destino,

      status:
        blocoValido
          ? "JA_INTEGRADO"
          : "CONFLITO",

      motivo:
        blocoValido
          ? `${descricao} já está registrada.`
          : `${descricao} possui um registro diferente do esperado.`,

      descricao,

      conteudoAtualizado:
        null,
    };
  }

  const conflito =
    encontrarConflito(
      conteudo,
      conflitos,
    );

  if (conflito) {
    return {
      tipo,
      origem:
        null,

      destino,

      status:
        "CONFLITO",

      motivo:
        `${descricao} conflita com outro registro existente.`,

      descricao,

      conteudoAtualizado:
        null,
    };
  }

  let conteudoAtualizado;

  try {
    conteudoAtualizado =
      inserirBloco(
        conteudo,
        marcadorFimRegistro,
        blocoEsperado,
      );
  } catch (error) {
    return {
      tipo,
      origem:
        null,

      destino,

      status:
        "CONFLITO",

      motivo:
        error.message,

      descricao,

      conteudoAtualizado:
        null,
    };
  }

  return {
    tipo,
    origem:
      null,

    destino,

    status:
      "PENDENTE",

    motivo:
      `${descricao} será adicionada automaticamente.`,

    descricao,

    conteudoAtualizado,
  };
}

async function analisarInternamente(
  especificacao,
) {
  const dados =
    validarEspecificacao(
      especificacao,
    );

  const recursoEscapado =
    escaparExpressaoRegular(
      dados.recurso,
    );

  const rotaEscapada =
    escaparExpressaoRegular(
      dados.rota,
    );

  const nomeEscapado =
    escaparExpressaoRegular(
      dados.nome,
    );

  const blocoBackend =
    criarBlocoBackend(
      dados,
    );

  const backend =
    await analisarRegistro({
      tipo:
        "REGISTRAR_ROTA_BACKEND",

      destino:
        registroBackend.destino,

      marcadorFimRegistro:
        registroBackend.marcadorFim,

      blocoEsperado:
        blocoBackend,

      recurso:
        dados.recurso,

      descricao:
        "A rota publicada do backend",

      conflitos: [
        new RegExp(
          `recurso\\s*:\\s*["']${recursoEscapado}["']`,
        ),

        new RegExp(
          `rota\\s*:\\s*["']/api/${rotaEscapada}["']`,
        ),

        new RegExp(
          `routes/${rotaEscapada}\\.routes\\.js`,
        ),
      ],
    });

  const operacoes = [
    backend,
  ];

  if (
    !dados.interno
  ) {
    const blocoFrontend =
      criarBlocoFrontend(
        dados,
      );

    operacoes.push(
      await analisarRegistro({
        tipo:
          "REGISTRAR_MODULO_FRONTEND",

        destino:
          registroFrontend.destino,

        marcadorFimRegistro:
          registroFrontend.marcadorFim,

        blocoEsperado:
          blocoFrontend,

        recurso:
          dados.recurso,

        descricao:
          "A página, o menu e as permissões do frontend",

        conflitos: [
          new RegExp(
            `recurso\\s*:\\s*["']${recursoEscapado}["']`,
          ),

          new RegExp(
            `rota\\s*:\\s*["']/${rotaEscapada}["']`,
          ),

          new RegExp(
            `pages/${nomeEscapado}["']`,
          ),
        ],
      }),
    );
  }

  return {
    dados,
    operacoes,
  };
}

export async function analisarIntegracaoRegistrosPublicados(
  especificacao,
) {
  const resultado =
    await analisarInternamente(
      especificacao,
    );

  return resultado
    .operacoes
    .map(
      (
        operacao,
      ) => {
        const {
          conteudoAtualizado,
          ...operacaoPublica
        } =
          operacao;

        return operacaoPublica;
      },
    );
}

export async function montarAlteracoesRegistrosPublicados(
  especificacao,
) {
  const resultado =
    await analisarInternamente(
      especificacao,
    );

  const conflitos =
    resultado
      .operacoes
      .filter(
        (
          operacao,
        ) =>
          operacao.status ===
          "CONFLITO",
      );

  if (
    conflitos.length >
    0
  ) {
    throw new ErroIntegracaoRegistros(
      "Os registros centrais possuem conflitos.",
      {
        status:
          409,

        codigo:
          "conflito_registros_centrais",

        detalhes:
          conflitos.map(
            (
              operacao,
            ) => ({
              tipo:
                operacao.tipo,

              destino:
                operacao.destino,

              motivo:
                operacao.motivo,
            }),
          ),
      },
    );
  }

  return resultado
    .operacoes
    .filter(
      (
        operacao,
      ) =>
        operacao.status ===
        "PENDENTE",
    )
    .map(
      (
        operacao,
      ) => ({
        tipo:
          operacao.tipo,

        origemRelativa:
          null,

        destinoRelativo:
          operacao.destino,

        destinoCompleto:
          caminhoCompleto(
            operacao.destino,
          ),

        conteudo:
          Buffer.from(
            operacao.conteudoAtualizado,
            "utf8",
          ),

        motivo:
          operacao.motivo,
      }),
    );
}
