import {
  randomUUID,
} from "node:crypto";

import fs from "node:fs/promises";
import path from "node:path";

import {
  fileURLToPath,
} from "node:url";

import {
  validarEspecificacaoModulo,
} from "./especificacao.service.js";

import {
  obterConfiguracaoConstrutorIa,
} from "./status.service.js";

import {
  gerarControllerBackendCompleto,
  gerarServicoBackendCompleto,
} from "./gerador-crud-backend.service.js";

import {
  nomeRelacaoPrisma,
} from "./prisma-relacoes.service.js";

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

const raizPreviews =
  path.join(
    raizProjeto,
    ".ai-builder",
    "previews",
  );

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

export class ErroGeracaoPreview extends Error {
  constructor(
    mensagem,
    {
      status = 400,
      codigo = "erro_preview",
      detalhes = [],
    } = {},
  ) {
    super(
      mensagem,
    );

    this.name =
      "ErroGeracaoPreview";

    this.status =
      status;

    this.codigo =
      codigo;

    this.detalhes =
      detalhes;
  }
}

function primeiraLetraMinuscula(
  valor,
) {
  return `${valor
    .charAt(0)
    .toLowerCase()}${valor.slice(1)}`;
}

function tipoPrisma(
  tipo,
) {
  return {
    texto:
      "String",

    texto_longo:
      "String",

    email:
      "String",

    telefone:
      "String",

    cpf:
      "String",

    cnpj:
      "String",

    data:
      "DateTime",

    data_hora:
      "DateTime",

    inteiro:
      "Int",

    decimal:
      "Decimal",

    moeda:
      "Decimal",

    booleano:
      "Boolean",

    selecao:
      "String",

    relacao:
      "String",
  }[
    tipo
  ];
}

function tipoTypescript(
  tipo,
) {
  if (
    [
      "inteiro",
      "decimal",
      "moeda",
    ].includes(
      tipo,
    )
  ) {
    return "number";
  }

  if (
    tipo ===
    "booleano"
  ) {
    return "boolean";
  }

  return "string";
}

function gerarCampoPrisma(
  campo,
) {
  const opcional =
    campo.obrigatorio
      ? ""
      : "?";

  const unico =
    campo.unico
      ? " @unique"
      : "";

  const tipoNativo =
    campo.precisao !== undefined
      ? ` @db.Decimal(${campo.precisao}, ${campo.escala})`
      : "";

  let valorPadrao =
    "";

  if (
    campo.tipo ===
      "booleano" &&
    campo.obrigatorio
  ) {
    valorPadrao =
      campo.nome ===
      "ativo"
        ? " @default(true)"
        : " @default(false)";
  }

  return (
    `  ${campo.nome} ` +
    `${tipoPrisma(
      campo.tipo,
    )}` +
    `${opcional}` +
    `${tipoNativo}` +
    `${unico}` +
    `${valorPadrao}`
  );
}

function nomePropriedadeRelacao(campo) {
  return campo.nome.endsWith("Id")
    ? campo.nome.slice(0, -2)
    : `${campo.nome}Relacao`;
}

export function gerarModeloPrisma(
  especificacao,
) {
  const linhas = [
    `model ${especificacao.modelo.nome} {`,
    "  id String @id @default(cuid())",
    "  createdAt DateTime @default(now())",
    "  updatedAt DateTime @updatedAt",
  ];

  if (
    especificacao
      .recursos
      .exclusaoLogica
  ) {
    linhas.push(
      "  deletedAt DateTime?",
    );
  }

  linhas.push(
    ...especificacao
      .modelo
      .campos
      .filter((campo) => !["createdAt", "updatedAt", "deletedAt"].includes(campo.nome))
      .map(
        gerarCampoPrisma,
      ),
  );

  const composicoesDeclaradas = new Set(
    especificacao.modelo.indices.map((indice) => indice.campos.join("\u0000")),
  );

  for (const campo of especificacao.modelo.campos.filter((item) => item.tipo === "relacao")) {
    const propriedade = nomePropriedadeRelacao(campo);
    const opcional = campo.obrigatorio ? "" : "?";
    linhas.push(`  ${propriedade} ${campo.relacao.modelo}${opcional} @relation(${JSON.stringify(nomeRelacaoPrisma(especificacao, campo))}, fields: [${campo.nome}], references: [${campo.relacao.campoValor}])`);
    if (!composicoesDeclaradas.has(campo.nome)) linhas.push(`  @@index([${campo.nome}])`);
  }

  if (especificacao.multiArea.modo === "DIRETO") {
    linhas.push("  areaSistema AreaSistema");
  }

  for (const indice of especificacao.modelo.indices) {
    linhas.push(`  @@${indice.unico ? "unique" : "index"}([${indice.campos.join(", ")}])`);
  }

  linhas.push(
    "",
    `  @@map(${JSON.stringify(
      especificacao
        .modelo
        .tabela,
    )})`,
    "}",
    "",
  );

  return linhas.join(
    "\n",
  );
}

function gerarServicoBackend(
  especificacao,
) {
  const clientePrisma =
    primeiraLetraMinuscula(
      especificacao
        .modelo
        .nome,
    );

  const camposPermitidos =
    Object.fromEntries(
      especificacao
        .modelo
        .campos
        .map(
          (
            campo,
          ) => [
            campo.nome,
            campo.tipo,
          ],
        ),
    );

  const camposPesquisaveis =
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
      );

  const blocoPesquisa =
    camposPesquisaveis.length >
    0
      ? `...(busca
      ? {
          OR: [
${camposPesquisaveis
  .map(
    (
      campo,
    ) =>
      `            { ${campo.nome}: { contains: busca, mode: "insensitive" } },`,
  )
  .join(
    "\n",
  )}
          ],
        }
      : {}),`
      : "";

  const filtroExclusao =
    especificacao
      .recursos
      .exclusaoLogica
      ? "deletedAt: null,"
      : "";

  const exclusao =
    especificacao
      .recursos
      .exclusaoLogica
      ? `return prisma.${clientePrisma}.update({
    where: { id },
    data: { deletedAt: new Date() },
  });`
      : `return prisma.${clientePrisma}.delete({
    where: { id },
  });`;

  return `import prisma from "../lib/prisma.js";

const camposPermitidos = ${JSON.stringify(
    camposPermitidos,
    null,
    2,
  )};

function converterValor(tipo, valor) {
  if (valor === undefined) {
    return undefined;
  }

  if (valor === null) {
    return null;
  }

  if (tipo === "inteiro") {
    return Number.parseInt(
      String(valor),
      10,
    );
  }

  if (
    tipo === "decimal" ||
    tipo === "moeda"
  ) {
    return Number(
      String(valor).replace(
        ",",
        ".",
      ),
    );
  }

  if (tipo === "booleano") {
    return (
      valor === true ||
      valor === "true" ||
      valor === 1 ||
      valor === "1"
    );
  }

  if (
    tipo === "data" ||
    tipo === "data_hora"
  ) {
    return new Date(
      valor,
    );
  }

  return String(
    valor,
  ).trim();
}

function selecionarDados(
  entrada = {},
) {
  const dados = {};

  for (
    const [
      campo,
      tipo,
    ] of Object.entries(
      camposPermitidos,
    )
  ) {
    if (
      Object.prototype
        .hasOwnProperty
        .call(
          entrada,
          campo,
        )
    ) {
      dados[campo] =
        converterValor(
          tipo,
          entrada[campo],
        );
    }
  }

  return dados;
}

export async function listar${especificacao.nome}({
  pagina = 1,
  limite = 20,
  busca = "",
} = {}) {
  const paginaSegura =
    Math.max(
      1,
      Number(pagina) || 1,
    );

  const limiteSeguro =
    Math.min(
      100,
      Math.max(
        1,
        Number(limite) || 20,
      ),
    );

  const where = {
    ${filtroExclusao}
    ${blocoPesquisa}
  };

  const [
    itens,
    total,
  ] =
    await Promise.all([
      prisma.${clientePrisma}.findMany({
        where,

        orderBy: {
          createdAt:
            "desc",
        },

        skip:
          (
            paginaSegura -
            1
          ) *
          limiteSeguro,

        take:
          limiteSeguro,
      }),

      prisma.${clientePrisma}.count({
        where,
      }),
    ]);

  return {
    itens,

    paginacao: {
      pagina:
        paginaSegura,

      limite:
        limiteSeguro,

      total,

      totalPaginas:
        Math.max(
          1,
          Math.ceil(
            total /
            limiteSeguro,
          ),
        ),
    },
  };
}

export function buscar${especificacao.modelo.nome}PorId(
  id,
) {
  return prisma.${clientePrisma}.findFirst({
    where: {
      id,
      ${filtroExclusao}
    },
  });
}

export function criar${especificacao.modelo.nome}(
  entrada,
) {
  return prisma.${clientePrisma}.create({
    data:
      selecionarDados(
        entrada,
      ),
  });
}

export function atualizar${especificacao.modelo.nome}(
  id,
  entrada,
) {
  return prisma.${clientePrisma}.update({
    where: {
      id,
    },

    data:
      selecionarDados(
        entrada,
      ),
  });
}

export function excluir${especificacao.modelo.nome}(
  id,
) {
  ${exclusao}
}
`;
}

function gerarControllerBackend(
  especificacao,
) {
  return `import {
  atualizar${especificacao.modelo.nome},
  buscar${especificacao.modelo.nome}PorId,
  criar${especificacao.modelo.nome},
  excluir${especificacao.modelo.nome},
  listar${especificacao.nome},
} from "../services/${especificacao.rota}.service.js";

export async function listar(
  request,
  response,
  next,
) {
  try {
    const resultado =
      await listar${especificacao.nome}({
        pagina:
          request.query.pagina,

        limite:
          request.query.limite,

        busca:
          request.query.busca,
      });

    return response
      .status(200)
      .json(
        resultado,
      );
  } catch (error) {
    return next(
      error,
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

    if (!item) {
      return response
        .status(404)
        .json({
          erro:
            ${JSON.stringify(
              `${especificacao.titulo} não encontrado.`,
            )},
        });
    }

    return response
      .status(200)
      .json({
        item,
      });
  } catch (error) {
    return next(
      error,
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
            `${especificacao.titulo} criado com sucesso.`,
          )},

        item,
      });
  } catch (error) {
    return next(
      error,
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
    return next(
      error,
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
          ${JSON.stringify(
            `${especificacao.titulo} excluído com sucesso.`,
          )},
      });
  } catch (error) {
    return next(
      error,
    );
  }
}
`;
}

export function gerarRotasBackend(
  especificacao,
) {
  function perfis(
    lista,
  ) {
    return lista
      .map(
        (
          perfil,
        ) =>
          JSON.stringify(
            perfil,
          ),
      )
      .join(
        ", ",
      );
  }

  return `import {
  Router,
} from "express";

import {
  autenticarUsuario,
  autorizarPerfis,
} from "../middlewares/autenticacao.middleware.js";

import {
  atualizar,
  buscarPorId,
  criar,
  excluir,
  listar,
  opcoesRelacao,
} from "../controllers/${especificacao.rota}.controller.js";
${especificacao.acoes.length > 0 ? `import { executarAcao } from "../controllers/${especificacao.rota}.actions.controller.js";` : ""}

const router =
  Router();

router.use(
  autenticarUsuario,
);

${especificacao.recursos.listagem ? `router.get(
  "/",
  autorizarPerfis(
    ${perfis(
      especificacao
        .permissoes
        .visualizar,
    )}
  ),
  listar,
);` : ""}

router.get(
  "/relacoes/:campo/opcoes",
  autorizarPerfis(
    ${perfis(especificacao.permissoes.visualizar)}
  ),
  opcoesRelacao,
);

${especificacao.acoes.map((acao) => `router.${acao.metodo.toLowerCase()}(
  ${JSON.stringify(`/acoes/${acao.rota}`)},
  autorizarPerfis(${perfis(acao.perfis)}),
  executarAcao(${JSON.stringify(acao.nome)}),
);`).join("\n\n")}

${especificacao.recursos.listagem ? `router.get(
  "/:id",
  autorizarPerfis(
    ${perfis(
      especificacao
        .permissoes
        .visualizar,
    )}
  ),
  buscarPorId,
);` : ""}

${especificacao.recursos.cadastro ? `router.post(
  "/",
  autorizarPerfis(
    ${perfis(
      especificacao
        .permissoes
        .criar,
    )}
  ),
  criar,
);` : ""}

${especificacao.recursos.edicao ? `router.put(
  "/:id",
  autorizarPerfis(
    ${perfis(
      especificacao
        .permissoes
        .editar,
    )}
  ),
  atualizar,
);` : ""}

${especificacao.recursos.exclusao ? `router.delete(
  "/:id",
  autorizarPerfis(
    ${perfis(
      especificacao
        .permissoes
        .excluir,
    )}
  ),
  excluir,
);` : ""}

export default router;
`;
}

function gerarTipoFrontend(
  especificacao,
) {
  const campos =
    especificacao
      .modelo
      .campos
      .filter((campo) => !["createdAt", "updatedAt", "deletedAt"].includes(campo.nome))
      .map(
        (
          campo,
        ) => {
          const aceitaNulo =
            campo.obrigatorio
              ? ""
              : " | null";

          return (
            `  ${campo.nome}: ` +
            `${tipoTypescript(
              campo.tipo,
            )}` +
            `${aceitaNulo};`
          );
        },
      );

  if (
    especificacao
      .recursos
      .exclusaoLogica
  ) {
    campos.push(
      "  deletedAt: string | null;",
    );
  }

  return `export interface ${especificacao.modelo.nome} {
  id: string;
${campos.join("\n")}
  createdAt: string;
  updatedAt: string;
}

export interface RespostaLista${especificacao.nome} {
  itens: ${especificacao.modelo.nome}[];

  paginacao: {
    pagina: number;
    limite: number;
    total: number;
    totalPaginas: number;
  };
}
`;
}

function gerarServicoFrontend(
  especificacao,
) {
  const rotaBase =
    `/${especificacao.rota}`;

  return `import api from "./api";

import type {
  ${especificacao.modelo.nome},
  RespostaLista${especificacao.nome},
} from "../types/${especificacao.rota}";

export async function listar${especificacao.nome}(
  params = {},
) {
  const resposta =
    await api.get<RespostaLista${especificacao.nome}>(
      ${JSON.stringify(
        rotaBase,
      )},
      {
        params,
      },
    );

  return resposta.data;
}

export async function buscar${especificacao.modelo.nome}(
  id: string,
) {
  const resposta =
    await api.get<{
      item:
        ${especificacao.modelo.nome};
    }>(
      ${JSON.stringify(
        `${rotaBase}/`,
      )} + id,
    );

  return resposta
    .data
    .item;
}

export async function criar${especificacao.modelo.nome}(
  dados:
    Partial<${especificacao.modelo.nome}>,
) {
  const resposta =
    await api.post<{
      item:
        ${especificacao.modelo.nome};
    }>(
      ${JSON.stringify(
        rotaBase,
      )},
      dados,
    );

  return resposta
    .data
    .item;
}

export async function atualizar${especificacao.modelo.nome}(
  id: string,
  dados:
    Partial<${especificacao.modelo.nome}>,
) {
  const resposta =
    await api.put<{
      item:
        ${especificacao.modelo.nome};
    }>(
      ${JSON.stringify(
        `${rotaBase}/`,
      )} + id,
      dados,
    );

  return resposta
    .data
    .item;
}

export async function excluir${especificacao.modelo.nome}(
  id: string,
) {
  await api.delete(
    ${JSON.stringify(
      `${rotaBase}/`,
    )} + id,
  );
}
`;
}

export function gerarPaginaFrontend(
  especificacao,
) {
  const configuracao = {
    titulo:
      especificacao.titulo,

    descricao:
      especificacao.descricao,

    rota:
      especificacao.rota,

    secao:
      especificacao
        .menu
        .secao,

    campos:
      especificacao
        .modelo
        .campos,

    permissoes:
      especificacao
        .permissoes,

    recursos:
      especificacao
        .recursos,

    acoes:
      especificacao
        .acoes
        .map(
          (
            acao,
          ) => ({
            nome:
              acao.nome,

            rotulo:
              acao.rotulo,

            metodo:
              acao.metodo,

            rota:
              acao.rota,

            perfis:
              acao.perfis,

            campos:
              acao.campos,

            ...(
              acao.confirmacao
                ? {
                    confirmacao:
                      acao.confirmacao,
                  }
                : {}
            ),

            visivelNoFrontend:
              acao.visivelNoFrontend,
          }),
        ),
  };

  return `import ModuloCrudGenerico from "../../components/ModuloCrudGenerico";

import type {
  ConfiguracaoModuloCrud,
} from "../../components/ModuloCrudGenerico";

const configuracao = ${JSON.stringify(
    configuracao,
    null,
    2,
  )} satisfies ConfiguracaoModuloCrud;

function ${especificacao.nome}() {
  return (
    <ModuloCrudGenerico
      configuracao={
        configuracao
      }
    />
  );
}

export default ${especificacao.nome};
`;
}

function gerarControllerAcoes(especificacao) {
  const acoes = Object.fromEntries(especificacao.acoes.map((acao) => [acao.nome, {
    handler: acao.handler,
    transacional: acao.transacional,
    exigeArea: especificacao.multiArea.modo === "DIRETO",
    campos: acao.campos,
  }]));
  return `import { executarHandlerModulo } from "../modules/construtor-ia/runtime/actions-registry.js";

const acoes = ${JSON.stringify(acoes, null, 2)};

function converterCampo(campo, valor) {
  if (valor === undefined || valor === null || valor === "") return valor;
  if (["inteiro", "decimal", "moeda"].includes(campo.tipo)) {
    const numero = campo.tipo === "inteiro" ? Number.parseInt(String(valor), 10) : Number(String(valor).replace(",", "."));
    if (!Number.isFinite(numero)) throw Object.assign(new Error(\`O campo "\${campo.rotulo}" deve possuir um numero valido.\`), { status: 422, codigo: "campo_action_invalido" });
    return numero;
  }
  if (campo.tipo === "booleano") {
    if ([true, "true", 1, "1"].includes(valor)) return true;
    if ([false, "false", 0, "0"].includes(valor)) return false;
    throw Object.assign(new Error(\`O campo "\${campo.rotulo}" deve ser booleano.\`), { status: 422, codigo: "campo_action_invalido" });
  }
  if (campo.tipo === "selecao" && !campo.opcoes.includes(String(valor))) {
    throw Object.assign(new Error(\`O campo "\${campo.rotulo}" possui uma opcao invalida.\`), { status: 422, codigo: "campo_action_invalido" });
  }
  if (["data", "data_hora"].includes(campo.tipo) && Number.isNaN(new Date(valor).getTime())) {
    throw Object.assign(new Error(\`O campo "\${campo.rotulo}" deve possuir uma data valida.\`), { status: 422, codigo: "campo_action_invalido" });
  }
  return String(valor).trim();
}

export function executarAcao(nome) {
  return async function executar(request, response, next) {
    try {
      const acao = acoes[nome];
      if (!acao) return response.status(404).json({ erro: "Acao nao encontrada." });
      const entrada = {};
      for (const campo of acao.campos) {
        if (campo.obrigatorio && (request.body?.[campo.nome] === undefined || request.body?.[campo.nome] === null || request.body?.[campo.nome] === "")) {
          return response.status(422).json({ erro: \`Informe o campo \"\${campo.rotulo}\".\` });
        }
        if (Object.prototype.hasOwnProperty.call(request.body || {}, campo.nome)) entrada[campo.nome] = converterCampo(campo, request.body[campo.nome]);
      }
      const resultado = await executarHandlerModulo(acao.handler, { entrada, usuario: request.usuario, request }, { transacional: acao.transacional, exigeArea: acao.exigeArea });
      return response.status(200).json({ resultado });
    } catch (error) { return next(error); }
  };
}
`;
}
function montarArquivos(
  especificacao,
) {
  const arquivos = [
    {
      caminho:
        "especificacao.json",

      destinoSugerido:
        `.ai-builder/especificacoes/${especificacao.rota}.json`,

      conteudo:
        `${JSON.stringify(
          especificacao,
          null,
          2,
        )}\n`,
    },

    {
      caminho:
        `prisma/${especificacao.modelo.nome}.prisma`,

      destinoSugerido:
        "backend/prisma/schema.prisma",

      conteudo:
        gerarModeloPrisma(
          especificacao,
        ),
    },

    {
      caminho:
        `backend/src/services/${especificacao.rota}.service.js`,

      destinoSugerido:
        `backend/src/services/${especificacao.rota}.service.js`,

      conteudo:
        gerarServicoBackendCompleto(
          especificacao,
        ),
    },

    {
      caminho:
        `backend/src/controllers/${especificacao.rota}.controller.js`,

      destinoSugerido:
        `backend/src/controllers/${especificacao.rota}.controller.js`,

      conteudo:
        gerarControllerBackendCompleto(
          especificacao,
        ),
    },

    {
      caminho:
        `backend/src/routes/${especificacao.rota}.routes.js`,

      destinoSugerido:
        `backend/src/routes/${especificacao.rota}.routes.js`,

      conteudo:
        gerarRotasBackend(
          especificacao,
        ),
    },

  ];
  if (especificacao.menu) {
    arquivos.push(
      {
        caminho:
          `frontend/src/types/${especificacao.rota}.ts`,

        destinoSugerido:
          `frontend/src/types/${especificacao.rota}.ts`,

        conteudo:
          gerarTipoFrontend(
            especificacao,
          ),
      },

      {
        caminho:
          `frontend/src/services/${especificacao.rota}.ts`,

        destinoSugerido:
          `frontend/src/services/${especificacao.rota}.ts`,

        conteudo:
          gerarServicoFrontend(
            especificacao,
          ),
      },

      {
        caminho:
          `frontend/src/pages/${especificacao.nome}/index.tsx`,

        destinoSugerido:
          `frontend/src/pages/${especificacao.nome}/index.tsx`,

        conteudo:
          gerarPaginaFrontend(
            especificacao,
          ),
      },
    );
  }
  if (especificacao.acoes.length > 0) {
    arquivos.push({
      caminho: `backend/src/controllers/${especificacao.rota}.actions.controller.js`,
      destinoSugerido: `backend/src/controllers/${especificacao.rota}.actions.controller.js`,
      conteudo: gerarControllerAcoes(especificacao),
    });
  }
  return arquivos;
}

function garantirCaminhoInterno(
  diretorioBase,
  caminhoRelativo,
) {
  const base =
    path.resolve(
      diretorioBase,
    );

  const destino =
    path.resolve(
      base,
      caminhoRelativo,
    );

  if (
    destino !==
      base &&
    !destino.startsWith(
      `${base}${path.sep}`,
    )
  ) {
    throw new ErroGeracaoPreview(
      "Foi detectada uma tentativa de gravar fora da pasta de preview.",
      {
        codigo:
          "caminho_inseguro",
      },
    );
  }

  return destino;
}

async function gravarArquivo(
  diretorioBase,
  arquivo,
) {
  const destino =
    garantirCaminhoInterno(
      diretorioBase,
      arquivo.caminho,
    );

  await fs.mkdir(
    path.dirname(
      destino,
    ),
    {
      recursive:
        true,
    },
  );

  await fs.writeFile(
    destino,
    arquivo.conteudo,
    "utf8",
  );
}

async function validarRelacoesExistentes(especificacao) {
  const relacoes = especificacao.modelo.campos.filter((campo) => campo.tipo === "relacao");
  if (relacoes.length === 0) return;
  const schema = await fs.readFile(path.join(raizProjeto, "backend", "prisma", "schema.prisma"), "utf8");
  const detalhes = [];
  for (const campo of relacoes) {
    const inicio = schema.search(new RegExp(`(^|\\n)\\s*model\\s+${campo.relacao.modelo}\\s*\\{`, "m"));
    if (inicio < 0) { detalhes.push({ campo: campo.nome, modelo: campo.relacao.modelo, erro: "modelo_nao_encontrado" }); continue; }
    const bloco = schema.slice(inicio, schema.indexOf("}", inicio));
    for (const nome of [campo.relacao.campoValor, campo.relacao.campoRotulo]) {
      if (!new RegExp(`(^|\\n)\\s*${nome}\\s+`, "m").test(bloco)) detalhes.push({ campo: campo.nome, propriedade: nome, erro: "campo_nao_encontrado" });
    }
  }
  if (detalhes.length > 0) {
    throw new ErroGeracaoPreview("Uma ou mais relacoes referenciam modelos ou campos inexistentes.", { status: 422, codigo: "relacao_destino_invalida", detalhes });
  }
}

export async function gerarPreviewModulo(
  entrada,
  {
    usuario =
      null,
  } = {},
) {
  const configuracao =
    obterConfiguracaoConstrutorIa();

  if (
    !configuracao.ativo
  ) {
    throw new ErroGeracaoPreview(
      "O Construtor IA está desativado.",
      {
        status:
          503,

        codigo:
          "construtor_desativado",
      },
    );
  }

  const validacao =
    validarEspecificacaoModulo(
      entrada,
    );

  if (
    !validacao.valida
  ) {
    throw new ErroGeracaoPreview(
      "A especificação informada não é válida.",
      {
        status:
          422,

        codigo:
          "especificacao_invalida",

        detalhes:
          validacao.erros,
      },
    );
  }

  const especificacao =
    validacao.especificacao;

  await validarRelacoesExistentes(especificacao);

  const arquivos =
    montarArquivos(
      especificacao,
    );

  if (
    arquivos.length +
      1 >
    configuracao
      .maximoArquivos
  ) {
    throw new ErroGeracaoPreview(
      "A quantidade de arquivos ultrapassa o limite configurado.",
      {
        status:
          422,

        codigo:
          "limite_arquivos_excedido",
      },
    );
  }

  const id =
    `${especificacao.rota}-` +
    `${Date.now()}-` +
    `${randomUUID().slice(
      0,
      8,
    )}`;

  const pastaTemporaria =
    path.join(
      raizPreviews,
      `.${id}.tmp`,
    );

  const pastaFinal =
    path.join(
      raizPreviews,
      id,
    );

  const criadoEm =
    new Date()
      .toISOString();

  const resumoArquivos =
    arquivos.map(
      (
        arquivo,
      ) => ({
        caminho:
          arquivo.caminho,

        destinoSugerido:
          arquivo.destinoSugerido,

        tamanhoBytes:
          Buffer.byteLength(
            arquivo.conteudo,
            "utf8",
          ),
      }),
    );

  const manifesto = {
    versao:
      "1.0",

    previewId:
      id,

    criadoEm,

    criadoPor:
      usuario
        ? {
            id:
              usuario.id,

            nome:
              usuario.nome,

            perfil:
              usuario.perfil,
          }
        : null,

    modulo: {
      nome:
        especificacao.nome,

      titulo:
        especificacao.titulo,

      rota:
        especificacao.rota,

      modelo:
        especificacao
          .modelo
          .nome,

      tabela:
        especificacao
          .modelo
          .tabela,
    },

    totalArquivos:
      arquivos.length,

    arquivos:
      resumoArquivos,

    publicado:
      false,
  };

  const arquivoManifesto = {
    caminho:
      "manifest.json",

    destinoSugerido:
      null,

    conteudo:
      `${JSON.stringify(
        manifesto,
        null,
        2,
      )}\n`,
  };

  await fs.mkdir(
    raizPreviews,
    {
      recursive:
        true,
    },
  );

  await fs.rm(
    pastaTemporaria,
    {
      recursive:
        true,

      force:
        true,
    },
  );

  try {
    await fs.mkdir(
      pastaTemporaria,
      {
        recursive:
          true,
      },
    );

    for (
      const arquivo of [
        ...arquivos,
        arquivoManifesto,
      ]
    ) {
      await gravarArquivo(
        pastaTemporaria,
        arquivo,
      );
    }

    await fs.rename(
      pastaTemporaria,
      pastaFinal,
    );
  } catch (error) {
    await fs.rm(
      pastaTemporaria,
      {
        recursive:
          true,

        force:
          true,
      },
    );

    throw error;
  }

  return {
    sucesso:
      true,

    preview: {
      id,

      criadoEm,

      pasta:
        path
          .relative(
            raizProjeto,
            pastaFinal,
          )
          .replaceAll(
            path.sep,
            "/",
          ),

      modulo:
        manifesto.modulo,

      totalArquivos:
        arquivos.length,

      arquivos:
        resumoArquivos,
    },
  };
}
