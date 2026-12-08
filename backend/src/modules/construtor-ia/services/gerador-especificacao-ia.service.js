import {
  validarEspecificacaoModulo,
} from "./especificacao.service.js";

import {
  obterConfiguracaoConstrutorIa,
} from "./status.service.js";

const endpointOpenAi =
  "https://api.openai.com/v1/responses";

const tiposCampoPermitidos = [
  "texto",
  "texto_longo",
  "email",
  "telefone",
  "cpf",
  "cnpj",
  "data",
  "data_hora",
  "inteiro",
  "decimal",
  "moeda",
  "booleano",
  "selecao",
  "relacao",
];

const secoesPermitidas = [
  "GESTAO",
  "CLINICA",
  "FINANCEIRO",
  "ADMINISTRACAO",
];

const perfisPermitidos = [
  "ADMIN",
  "RECEPCAO",
  "PROFISSIONAL",
  "FINANCEIRO",
];

const iconesSugeridos = [
  "FiGrid",
  "FiUsers",
  "FiUser",
  "FiBriefcase",
  "FiPackage",
  "FiTruck",
  "FiDollarSign",
  "FiCalendar",
  "FiClipboard",
  "FiFileText",
  "FiSettings",
  "FiActivity",
  "FiHeart",
  "FiShoppingCart",
  "FiTag",
  "FiArchive",
  "FiLayers",
  "FiDatabase",
];

export class ErroGeracaoEspecificacaoIa extends Error {
  constructor(
    mensagem,
    {
      status = 400,
      codigo = "erro_geracao_especificacao_ia",
      detalhes = [],
    } = {},
  ) {
    super(
      mensagem,
    );

    this.name =
      "ErroGeracaoEspecificacaoIa";

    this.status =
      status;

    this.codigo =
      codigo;

    this.detalhes =
      detalhes;
  }
}

function inteiroConfiguracao(
  valor,
  valorPadrao,
  minimo,
  maximo,
) {
  const numero =
    Number(
      valor,
    );

  if (
    !Number.isFinite(
      numero,
    )
  ) {
    return valorPadrao;
  }

  return Math.min(
    Math.max(
      Math.trunc(
        numero,
      ),
      minimo,
    ),
    maximo,
  );
}

function obterConfiguracaoIa() {
  const provedor =
    String(
      process.env
        .AI_BUILDER_AI_PROVIDER ||
      "openai",
    )
      .trim()
      .toLowerCase();

  if (
    provedor !==
    "openai"
  ) {
    throw new ErroGeracaoEspecificacaoIa(
      `O provedor de IA "${provedor}" ainda não está disponível.`,
      {
        status:
          503,

        codigo:
          "provedor_ia_nao_suportado",
      },
    );
  }

  const chaveApi =
    String(
      process.env
        .OPENAI_API_KEY ||
      "",
    ).trim();

  if (
    !chaveApi
  ) {
    throw new ErroGeracaoEspecificacaoIa(
      "A chave OPENAI_API_KEY ainda não foi configurada no backend.",
      {
        status:
          503,

        codigo:
          "ia_nao_configurada",
      },
    );
  }

  return {
    provedor,

    chaveApi,

    modelo:
      String(
        process.env
          .AI_BUILDER_AI_MODEL ||
        "gpt-5.6-luna",
      ).trim(),

    timeoutMs:
      inteiroConfiguracao(
        process.env
          .AI_BUILDER_AI_TIMEOUT_MS,
        120_000,
        15_000,
        300_000,
      ),

    maximoTentativas:
      inteiroConfiguracao(
        process.env
          .AI_BUILDER_AI_MAX_ATTEMPTS,
        2,
        1,
        3,
      ),
  };
}

function normalizarPrompt(
  prompt,
) {
  if (
    typeof prompt !==
    "string"
  ) {
    throw new ErroGeracaoEspecificacaoIa(
      "Informe uma descrição textual do módulo.",
      {
        status:
          422,

        codigo:
          "prompt_invalido",
      },
    );
  }

  const texto =
    prompt.trim();

  if (
    texto.length <
    15
  ) {
    throw new ErroGeracaoEspecificacaoIa(
      "Descreva o módulo com pelo menos 15 caracteres.",
      {
        status:
          422,

        codigo:
          "prompt_muito_curto",
      },
    );
  }

  if (
    texto.length >
    6_000
  ) {
    throw new ErroGeracaoEspecificacaoIa(
      "A descrição do módulo deve possuir no máximo 6.000 caracteres.",
      {
        status:
          422,

        codigo:
          "prompt_muito_longo",
      },
    );
  }

  return texto;
}

function criarInstrucaoSistema() {
  return `
Você é o arquiteto de módulos do Marcella ERP, um sistema brasileiro
para clínicas odontológicas e de harmonização facial.

Sua tarefa é transformar o pedido do usuário em um único objeto JSON
ModuleSpec válido.

Responda exclusivamente com JSON. Não use markdown, comentários,
explicações ou blocos de código.

ESTRUTURA OBRIGATÓRIA:

{
  "versao": "1.0",
  "nome": "NomeTecnicoPascalCase",
  "titulo": "Título visível",
  "descricao": "Descrição objetiva",
  "rota": "rota-em-kebab-case",
  "modelo": {
    "nome": "ModeloPrismaPascalCase",
    "tabela": "tabela_em_snake_case",
    "campos": []
  },
  "menu": {
    "titulo": "Título no menu",
    "secao": "CLINICA",
    "ordem": 100,
    "icone": "FiGrid"
  },
  "permissoes": {
    "visualizar": ["ADMIN"],
    "criar": ["ADMIN"],
    "editar": ["ADMIN"],
    "excluir": ["ADMIN"]
  },
  "recursos": {
    "listagem": true,
    "cadastro": true,
    "edicao": true,
    "exclusao": true,
    "filtros": true,
    "paginacao": true,
    "auditoria": true,
    "exclusaoLogica": true
  },
  "multiArea": { "modo": "GLOBAL" },
  "acoes": []
}

REGRAS DOS CAMPOS:

Cada campo deve possuir:
- nome em camelCase;
- rotulo;
- tipo;
- obrigatorio;
- unico;
- exibirNaListagem;
- permitirFiltro;
- permitirPesquisa.

Tipos permitidos:
${tiposCampoPermitidos.join(", ")}.

Para campos de seleção, inclua "opcoes" com pelo menos duas opções.

Para relações, use tipo "relacao" e inclua "relacao" com modelo,
campoValor, campoRotulo e, quando conhecida, rota. O campo deve armazenar
a chave estrangeira (exemplo: produtoId), nunca uma cópia do rótulo.

Use "somenteLeitura": true para valores calculados ou protegidos pelo backend.
Não marque campos somente leitura como entrada obrigatória do usuário.

Ações de negócio podem ser declaradas em "acoes" com nome, rotulo, metodo,
rota, perfis, campos, handler, transacional e visivelNoFrontend. O handler é
apenas um identificador camelCase de um handler seguro registrado no backend.
Nunca produza código JavaScript dentro do JSON.

Use multiArea.modo "DIRETO" quando cada registro pertencer à área ativa
(ODONTOLOGIA ou HARMONIZACAO); caso contrário use "GLOBAL".

Para campos de texto, número, data ou seleção, pode incluir
"placeholder".

Não crie os campos:
id, createdAt, updatedAt, deletedAt, criadoEm, atualizadoEm ou excluidoEm.
Esses campos são administrados pelo gerador.

REGRAS TÉCNICAS:

- "nome" e "modelo.nome" devem usar PascalCase.
- "rota" deve usar letras minúsculas, números e hífens.
- "modelo.tabela" deve usar snake_case.
- Não use acentos nos identificadores técnicos.
- Use títulos e rótulos em português do Brasil.
- Gere entre 3 e 20 campos.
- Marque como único somente dados realmente únicos.
- Campos booleanos obrigatórios devem ser usados para situações como ativo.
- Prefira exclusão lógica.
- Só declare relações com modelos e campos existentes no schema do projeto.
- Escolha apenas uma seção entre:
  ${secoesPermitidas.join(", ")}.
- Escolha somente perfis entre:
  ${perfisPermitidos.join(", ")}.
- Escolha preferencialmente um ícone entre:
  ${iconesSugeridos.join(", ")}.
- ADMIN deve possuir todas as permissões.
- RECEPCAO, PROFISSIONAL e FINANCEIRO devem receber apenas acessos
  coerentes com o pedido.
- O resultado deve ser um único objeto ModuleSpec.
`.trim();
}

function extrairTextoResposta(
  resposta,
) {
  if (
    typeof resposta
      ?.output_text ===
    "string" &&
    resposta.output_text
      .trim()
  ) {
    return resposta
      .output_text
      .trim();
  }

  const partes =
    [];

  const saidas =
    Array.isArray(
      resposta?.output,
    )
      ? resposta.output
      : [];

  for (
    const item of
    saidas
  ) {
    if (
      !Array.isArray(
        item?.content,
      )
    ) {
      continue;
    }

    for (
      const conteudo of
      item.content
    ) {
      if (
        conteudo?.type ===
          "refusal"
      ) {
        throw new ErroGeracaoEspecificacaoIa(
          conteudo.refusal ||
          "O provedor recusou a solicitação.",
          {
            status:
              422,

            codigo:
              "solicitacao_recusada_pela_ia",
          },
        );
      }

      if (
        conteudo?.type ===
          "output_text" &&
        typeof conteudo.text ===
          "string"
      ) {
        partes.push(
          conteudo.text,
        );
      }
    }
  }

  const texto =
    partes
      .join(
        "\n",
      )
      .trim();

  if (
    !texto
  ) {
    throw new ErroGeracaoEspecificacaoIa(
      "O provedor de IA não retornou uma especificação.",
      {
        status:
          502,

        codigo:
          "resposta_ia_vazia",
      },
    );
  }

  return texto;
}

function interpretarJson(
  texto,
) {
  let conteudo =
    String(
      texto ||
      "",
    ).trim();

  if (
    conteudo.startsWith(
      "```",
    )
  ) {
    conteudo =
      conteudo
        .replace(
          /^```(?:json)?\s*/i,
          "",
        )
        .replace(
          /\s*```$/,
          "",
        )
        .trim();
  }

  let objeto;

  try {
    objeto =
      JSON.parse(
        conteudo,
      );
  } catch (
    error
  ) {
    throw new ErroGeracaoEspecificacaoIa(
      "A IA retornou um conteúdo que não é um JSON válido.",
      {
        status:
          502,

        codigo:
          "json_ia_invalido",

        detalhes: [
          {
            mensagem:
              error instanceof Error
                ? error.message
                : "Falha ao interpretar JSON.",
          },
        ],
      },
    );
  }

  if (
    objeto &&
    typeof objeto ===
      "object" &&
    !Array.isArray(
      objeto,
    ) &&
    objeto.especificacao &&
    typeof objeto.especificacao ===
      "object"
  ) {
    return objeto
      .especificacao;
  }

  return objeto;
}

async function chamarOpenAi({
  configuracao,
  instrucaoSistema,
  mensagemUsuario,
}) {
  const controlador =
    new AbortController();

  const temporizador =
    setTimeout(
      () => {
        controlador.abort();
      },
      configuracao.timeoutMs,
    );

  temporizador
    .unref?.();

  let respostaHttp;

  try {
    respostaHttp =
      await fetch(
        endpointOpenAi,
        {
          method:
            "POST",

          headers: {
            Authorization:
              `Bearer ${configuracao.chaveApi}`,

            "Content-Type":
              "application/json",
          },

          body:
            JSON.stringify({
              model:
                configuracao.modelo,

              store:
                false,

              max_output_tokens:
                6_000,

              reasoning: {
                effort:
                  "low",
              },

              input: [
                {
                  role:
                    "system",

                  content:
                    instrucaoSistema,
                },
                {
                  role:
                    "user",

                  content:
                    mensagemUsuario,
                },
              ],

              text: {
                format: {
                  type:
                    "json_object",
                },
              },
            }),

          signal:
            controlador.signal,
        },
      );
  } catch (
    error
  ) {
    if (
      error?.name ===
      "AbortError"
    ) {
      throw new ErroGeracaoEspecificacaoIa(
        "O provedor de IA excedeu o tempo máximo de resposta.",
        {
          status:
            504,

          codigo:
            "timeout_provedor_ia",
        },
      );
    }

    throw new ErroGeracaoEspecificacaoIa(
      "Não foi possível conectar ao provedor de IA.",
      {
        status:
          502,

        codigo:
          "falha_conexao_provedor_ia",

        detalhes: [
          {
            mensagem:
              error instanceof Error
                ? error.message
                : "Erro de conexão.",
          },
        ],
      },
    );
  } finally {
    clearTimeout(
      temporizador,
    );
  }

  let dados;

  try {
    dados =
      await respostaHttp.json();
  } catch {
    dados =
      null;
  }

  if (
    !respostaHttp.ok
  ) {
    const mensagemProvedor =
      dados?.error
        ?.message ||
      `O provedor respondeu com HTTP ${respostaHttp.status}.`;

    throw new ErroGeracaoEspecificacaoIa(
      mensagemProvedor,
      {
        status:
          respostaHttp.status ===
            401
            ? 503
            : 502,

        codigo:
          respostaHttp.status ===
            401
            ? "chave_ia_invalida"
            : "erro_provedor_ia",

        detalhes: [
          {
            statusHttp:
              respostaHttp.status,

            tipo:
              dados?.error
                ?.type ||
              null,

            codigoProvedor:
              dados?.error
                ?.code ||
              null,
          },
        ],
      },
    );
  }

  return {
    respostaId:
      dados?.id ||
      null,

    texto:
      extrairTextoResposta(
        dados,
      ),
  };
}

function formatarErrosParaCorrecao(
  erros,
) {
  return erros
    .map(
      (
        erro,
      ) =>
        `- ${erro.caminho}: ${erro.mensagem}`,
    )
    .join(
      "\n",
    );
}

export async function gerarEspecificacaoPorPrompt(
  prompt,
) {
  const configuracaoConstrutor =
    obterConfiguracaoConstrutorIa();

  if (
    !configuracaoConstrutor
      .ativo
  ) {
    throw new ErroGeracaoEspecificacaoIa(
      "O Construtor IA está desativado no backend.",
      {
        status:
          503,

        codigo:
          "construtor_ia_desativado",
      },
    );
  }

  const promptNormalizado =
    normalizarPrompt(
      prompt,
    );

  const configuracaoIa =
    obterConfiguracaoIa();

  const instrucaoSistema =
    criarInstrucaoSistema();

  let especificacaoAnterior =
    null;

  let validacaoAnterior =
    null;

  let respostaId =
    null;

  for (
    let tentativa = 1;
    tentativa <=
    configuracaoIa
      .maximoTentativas;
    tentativa++
  ) {
    const mensagemUsuario =
      tentativa ===
        1
        ? `
Crie um ModuleSpec para o seguinte pedido:

${promptNormalizado}
`.trim()
        : `
O ModuleSpec abaixo foi gerado para este pedido:

PEDIDO ORIGINAL:
${promptNormalizado}

MODULESPEC ANTERIOR:
${JSON.stringify(
  especificacaoAnterior,
  null,
  2,
)}

ERROS DE VALIDAÇÃO:
${formatarErrosParaCorrecao(
  validacaoAnterior
    ?.erros ||
  [],
)}

Corrija todos os erros e devolva novamente somente o objeto JSON
ModuleSpec completo.
`.trim();

    const respostaIa =
      await chamarOpenAi({
        configuracao:
          configuracaoIa,

        instrucaoSistema,

        mensagemUsuario,
      });

    respostaId =
      respostaIa.respostaId;

    const especificacao =
      interpretarJson(
        respostaIa.texto,
      );

    const validacao =
      validarEspecificacaoModulo(
        especificacao,
      );

    if (
      validacao.valida &&
      validacao.especificacao
    ) {
      return {
        sucesso:
          true,

        especificacao:
          validacao.especificacao,

        validacao,

        ia: {
          provedor:
            configuracaoIa
              .provedor,

          modelo:
            configuracaoIa
              .modelo,

          tentativa,

          respostaId,
        },
      };
    }

    especificacaoAnterior =
      especificacao;

    validacaoAnterior =
      validacao;
  }

  throw new ErroGeracaoEspecificacaoIa(
    "A IA gerou uma especificação, mas ela não passou na validação do Marcella ERP.",
    {
      status:
        422,

      codigo:
        "especificacao_ia_invalida",

      detalhes: [
        {
          tentativas:
            configuracaoIa
              .maximoTentativas,

          erros:
            validacaoAnterior
              ?.erros ||
            [],

          especificacaoGerada:
            especificacaoAnterior,
        },
      ],
    },
  );
}
