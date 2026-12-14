import prisma, { registrarModeloAreaDireta } from "../../../lib/prisma-multiarea.js";
import { obterAreaAtivaContexto } from "../../../lib/contexto-area-requisicao.js";
import { converterDataCalendario } from "../../../utils/data-calendario.js";
import { filtrarPorBuscaSemAcento } from "../../../utils/normalizacao-texto.js";
import {
  comSeloEscopoArea,
  deduplicarPorRotulo,
  inferirAreaInequivocaPorTexto,
  registroLegadoDeOutraArea,
  resolverEscopoArea,
  rotuloAreaSistema,
  whereEscopoArea,
} from "../../../lib/escopo-area.js";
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

export class ErroCrudGenerico extends Error {
  constructor(
    mensagem,
    {
      status = 400,
      codigo = "erro_crud_generico",
      detalhes = [],
    } = {},
  ) {
    super(
      mensagem,
    );

    this.name =
      "ErroCrudGenerico";

    this.status =
      status;

    this.codigo =
      codigo;

    this.detalhes =
      detalhes;
  }
}

function textoVazio(
  valor,
) {
  return (
    valor === "" ||
    (
      typeof valor ===
        "string" &&
      !valor.trim()
    )
  );
}

function criarErroCampo(
  campo,
  mensagem,
  codigo,
) {
  return new ErroCrudGenerico(
    mensagem,
    {
      codigo,

      detalhes: [
        {
          campo:
            campo.nome,

          rotulo:
            campo.rotulo,
        },
      ],
    },
  );
}

function converterBooleano(
  campo,
  valor,
) {
  if (
    valor === true ||
    valor === "true" ||
    valor === 1 ||
    valor === "1"
  ) {
    return true;
  }

  if (
    valor === false ||
    valor === "false" ||
    valor === 0 ||
    valor === "0"
  ) {
    return false;
  }

  throw criarErroCampo(
    campo,
    `O campo “${campo.rotulo}” deve possuir um valor válido.`,
    "booleano_inválido",
  );
}

function converterNumero(
  campo,
  valor,
) {
  const texto =
    String(
      valor,
    )
      .trim()
      .replace(
        ",",
        ".",
      );

  if (
    !texto
  ) {
    if (
      campo.obrigatorio
    ) {
      throw criarErroCampo(
        campo,
        `Informe o campo “${campo.rotulo}”.`,
        "campo_obrigatorio",
      );
    }

    return null;
  }

  const numero =
    Number(
      texto,
    );

  if (
    !Number.isFinite(
      numero,
    )
  ) {
    throw criarErroCampo(
      campo,
      `O campo “${campo.rotulo}” deve possuir um número válido.`,
      "numero_inválido",
    );
  }

  if (
    campo.tipo ===
      "inteiro" &&
    !Number.isInteger(
      numero,
    )
  ) {
    throw criarErroCampo(
      campo,
      `O campo “${campo.rotulo}” deve possuir um número inteiro.`,
      "inteiro_inválido",
    );
  }

  return numero;
}

function converterData(
  campo,
  valor,
) {
  const texto =
    String(
      valor,
    ).trim();

  if (
    !texto
  ) {
    if (
      campo.obrigatorio
    ) {
      throw criarErroCampo(
        campo,
        `Informe o campo “${campo.rotulo}”.`,
        "campo_obrigatorio",
      );
    }

    return null;
  }

  // Campo "data" é data pura de calendário (validade, prazo): grava
  // meio-dia UTC para não exibir o dia anterior em America/Sao_Paulo.
  // "data_hora" continua sendo instante.
  let data;
  try {
    data =
      campo.tipo === "data"
        ? converterDataCalendario(texto)
        : new Date(texto);
  } catch {
    data = new Date(Number.NaN);
  }

  if (
    Number.isNaN(
      data.getTime(),
    )
  ) {
    throw criarErroCampo(
      campo,
      `O campo “${campo.rotulo}” possui uma data inválida.`,
      "data_inválida",
    );
  }

  return data;
}

function converterTexto(
  campo,
  valor,
) {
  const texto =
    String(
      valor,
    ).trim();

  if (
    !texto
  ) {
    if (
      campo.obrigatorio
    ) {
      throw criarErroCampo(
        campo,
        `Informe o campo “${campo.rotulo}”.`,
        "campo_obrigatorio",
      );
    }

    return null;
  }

  if (
    campo.tipo ===
      "selecao" &&
    Array.isArray(
      campo.opcoes,
    ) &&
    !campo.opcoes.includes(
      texto,
    )
  ) {
    throw criarErroCampo(
      campo,
      `A opção informada para “${campo.rotulo}” não é válida.`,
      "opcao_selecao_inválida",
    );
  }

  return texto;
}

function converterValor(
  campo,
  valor,
) {
  if (
    valor ===
    undefined
  ) {
    return undefined;
  }

  if (
    valor ===
    null
  ) {
    if (
      campo.obrigatorio &&
      campo.tipo !==
        "booleano"
    ) {
      throw criarErroCampo(
        campo,
        `Informe o campo “${campo.rotulo}”.`,
        "campo_obrigatorio",
      );
    }

    return null;
  }

  if (
    campo.tipo ===
    "booleano"
  ) {
    return converterBooleano(
      campo,
      valor,
    );
  }

  if (
    campo.tipo ===
      "inteiro" ||
    campo.tipo ===
      "decimal" ||
    campo.tipo ===
      "moeda"
  ) {
    return converterNumero(
      campo,
      valor,
    );
  }

  if (
    campo.tipo ===
      "data" ||
    campo.tipo ===
      "data_hora"
  ) {
    return converterData(
      campo,
      valor,
    );
  }

  return converterTexto(
    campo,
    valor,
  );
}

function tratarErroPrisma(
  error,
  titulo,
) {
  if (
    error?.code ===
    "P2002"
  ) {
    throw new ErroCrudGenerico(
      `Já existe um registro de ${titulo.toLowerCase()} com estes dados.`,
      {
        status:
          409,

        codigo:
          "registro_duplicado",
      },
    );
  }

  if (
    error?.code ===
    "P2025"
  ) {
    throw new ErroCrudGenerico(
      "O registro solicitado não foi encontrado.",
      {
        status:
          404,

        codigo:
          "registro_nao_encontrado",
      },
    );
  }

  throw error;
}

function criarFiltroData(
  campo,
  valor,
) {
  const data =
    converterData(
      {
        ...campo,

        obrigatorio:
          true,
      },
      valor,
    );

  if (
    campo.tipo ===
    "data_hora"
  ) {
    return data;
  }

  const inicio =
    new Date(
      data,
    );

  inicio.setUTCHours(
    0,
    0,
    0,
    0,
  );

  const fim =
    new Date(
      inicio,
    );

  fim.setUTCDate(
    fim.getUTCDate() +
      1,
  );

  return {
    gte:
      inicio,

    lt:
      fim,
  };
}

function criarFiltroCampo(
  campo,
  valor,
) {
  if (
    valor ===
      undefined ||
    valor ===
      null ||
    textoVazio(
      valor,
    )
  ) {
    return undefined;
  }

  if (
    campo.tipo ===
    "booleano"
  ) {
    return converterBooleano(
      campo,
      valor,
    );
  }

  if (
    campo.tipo ===
      "inteiro" ||
    campo.tipo ===
      "decimal" ||
    campo.tipo ===
      "moeda"
  ) {
    return converterNumero(
      {
        ...campo,

        obrigatorio:
          true,
      },
      valor,
    );
  }

  if (
    campo.tipo ===
      "data" ||
    campo.tipo ===
      "data_hora"
  ) {
    return criarFiltroData(
      campo,
      valor,
    );
  }

  const texto =
    String(
      valor,
    ).trim();

  if (
    campo.tipo ===
    "selecao"
  ) {
    if (
      Array.isArray(
        campo.opcoes,
      ) &&
      !campo.opcoes.includes(
        texto,
      )
    ) {
      throw criarErroCampo(
        campo,
        `O filtro “${campo.rotulo}” possui uma opção inválida.`,
        "filtro_selecao_inválido",
      );
    }

    return texto;
  }

  return {
    contains:
      texto,

    mode:
      "insensitive",
  };
}

export function prepararDados(
  campos,
  entrada,
  {
    criacao =
      false,
  } = {},
) {
  const mapaCampos =
    new Map(
      campos.map(
        (
          campo,
        ) => [
          campo.nome,
          campo,
        ],
      ),
    );

  const dados = {};

  for (
    const [
      nome,
      valor,
    ] of Object.entries(
      entrada ||
      {},
    )
  ) {
    const campo =
      mapaCampos.get(
        nome,
      );

    if (
      !campo
    ) {
      continue;
    }

    if (campo.somenteLeitura === true) {
      continue;
    }

    dados[
      nome
    ] =
      converterValor(
        campo,
        valor,
      );
  }

  if (
    criacao
  ) {
    for (
      const campo of
      campos
    ) {
      if (
        campo.obrigatorio &&
        campo.somenteLeitura !== true &&
        campo.tipo !==
          "booleano" &&
        (
          !Object.prototype
            .hasOwnProperty
            .call(
              dados,
              campo.nome,
            ) ||
          dados[
            campo.nome
          ] ===
            null
        )
      ) {
        throw criarErroCampo(
          campo,
          `Informe o campo “${campo.rotulo}”.`,
          "campo_obrigatorio",
        );
      }
    }

    const campoAtivo =
      mapaCampos.get(
        "ativo",
      );

    if (
      campoAtivo &&
      !Object.prototype
        .hasOwnProperty
        .call(
          dados,
          "ativo",
        )
    ) {
      dados.ativo =
        true;
    }
  }

  return dados;
}

export function criarCrudGenerico(
  configuracao,
) {
  const {
    titulo,
    clientePrisma,
    campos,
    camposPesquisa = [],
    camposFiltro = [],
    exclusaoLogica = true,
    campoOrdenacao = null,
    multiArea = { modo: "GLOBAL" },
    camposRelacaoAcoes = [],
  } =
    configuracao;

  if (multiArea.modo === "DIRETO") {
    registrarModeloAreaDireta(clientePrisma);
  }

  /*
   * Resolve o delegate Prisma apenas quando uma operacao CRUD
   * realmente for executada.
   *
   * Durante a preparacao de um modulo do Construtor IA, o schema
   * pode conter um novo model antes da regeneracao do Prisma Client.
   * O carregamento tardio impede que isso derrube o backend.
   */
  const repositorio =
    new Proxy(
      {},
      {
        get(
          _alvo,
          propriedade,
        ) {
          const repositorioAtual =
            prisma[
              clientePrisma
            ];

          if (
            !repositorioAtual
          ) {
            throw new Error(
              `O modelo Prisma "${clientePrisma}" n\u00e3o foi encontrado no Prisma Client.`,
            );
          }

          const valor =
            repositorioAtual[
              propriedade
            ];

          if (
            typeof valor ===
            "function"
          ) {
            return valor.bind(
              repositorioAtual,
            );
          }

          return valor;
        },
      },
    );

  const mapaCampos =
    new Map(
      campos.map(
        (
          campo,
        ) => [
          campo.nome,
          campo,
        ],
      ),
    );

  const camposRelacaoModelo = campos.filter((campo) => campo.tipo === "relacao" && campo.relacao);
  const camposRelacao = [
    ...camposRelacaoModelo,
    ...camposRelacaoAcoes.filter((campoAcao) =>
      !campos.some((campo) => campo.nome === campoAcao.nome && campo.tipo === "relacao")
    ),
  ];
  const include = camposRelacaoModelo.length > 0
    ? Object.fromEntries(camposRelacaoModelo.map((campo) => [
        campo.nome.endsWith("Id") ? campo.nome.slice(0, -2) : `${campo.nome}Relacao`,
        { select: { [campo.relacao.campoValor]: true, [campo.relacao.campoRotulo]: true } },
      ]))
    : undefined;

  const camposPesquisaValidos =
    camposPesquisa.filter(
      (
        nome,
      ) => {
        const campo =
          mapaCampos.get(
            nome,
          );

        return (
          campo &&
          (tiposTexto.has(
            campo.tipo,
          ) ||
            // Relação pesquisa pelo rótulo do registro ligado (ex.:
            // nome do produto no Estoque por Área), não pelo id.
            (campo.tipo === "relacao" && campo.relacao))
        );
      },
    );

  const camposFiltroValidos =
    camposFiltro.filter(
      (
        nome,
      ) =>
        mapaCampos.has(
          nome,
        ),
    );

  function whereRegistroAtivo(
    id,
  ) {
    return {
      id,

      ...(multiArea.modo === "DIRETO" && obterAreaAtivaContexto()
        ? { areaSistema: obterAreaAtivaContexto() }
        : {}),

      // ESCOPO: registro da área ativa ou compartilhado (null).
      ...(multiArea.modo === "ESCOPO"
        ? whereEscopoArea(obterAreaAtivaContexto())
        : {}),

      ...(exclusaoLogica
        ? {
            deletedAt:
              null,
          }
        : {}),
    };
  }

  async function listar({
    pagina = 1,
    limite = 20,
    busca = "",
    filtros = {},
  } = {}) {
    const paginaSegura =
      Math.max(
        1,
        Number(
          pagina,
        ) ||
        1,
      );

    const limiteSeguro =
      Math.min(
        100,
        Math.max(
          1,
          Number(
            limite,
          ) ||
          20,
        ),
      );

    const termo =
      String(
        busca ||
        "",
      ).trim();

    const where = {
      ...(exclusaoLogica
        ? {
            deletedAt:
              null,
          }
        : {}),
      ...(multiArea.modo === "DIRETO" && obterAreaAtivaContexto()
        ? { areaSistema: obterAreaAtivaContexto() }
        : {}),
      ...(multiArea.modo === "ESCOPO"
        ? whereEscopoArea(obterAreaAtivaContexto())
        : {}),
    };

    // Busca sem acento dos dois lados: o contains do Postgres não
    // ignora acentos, então o termo NÃO entra no where; ele filtra em
    // memória os registros já restritos por área/filtros (abaixo).
    const pesquisarEmMemoria =
      Boolean(termo) && camposPesquisaValidos.length > 0;

    for (
      const nome of
      camposFiltroValidos
    ) {
      const campo =
        mapaCampos.get(
          nome,
        );

      const filtro =
        criarFiltroCampo(
          campo,
          filtros[
            nome
          ],
        );

      if (
        filtro !==
        undefined
      ) {
        where[
          nome
        ] =
          filtro;
      }
    }

    // Ordem (varredura 6, revendo a 5): cadastro é alfabético pelo
    // campo de ordenação (Procedimentos/categorias/marcas fora de
    // ordem confundiam); só movimentação/estoque operacional é
    // recente primeiro. Desempate estável por createdAt.
    const modelosEstoque = new Set([
      "movimentacaoEstoque", "produtoEstoque", "produtoLote",
      "movimentacaoEstoqueLote", "procedimentoInsumo",
      "consumoEstoqueProcedimento",
    ]);
    const recentesPrimeiro = modelosEstoque.has(clientePrisma);
    const orderBy = [];
    if (recentesPrimeiro) {
      orderBy.push({ createdAt: "desc" }, { updatedAt: "desc" });
    }
    if (campoOrdenacao && mapaCampos.has(campoOrdenacao)) {
      orderBy.push({ [campoOrdenacao]: "asc" });
    }
    if (!recentesPrimeiro && mapaCampos.has("ativo")) {
      // Ativos antes dos inativos dentro do mesmo nome/ordem.
      orderBy.push({ ativo: "desc" });
    }
    orderBy.push({ createdAt: "desc" });

    let itens;
    let total;
    // ESCOPO: busca tudo para filtrar o legado Ambas inequívoco da
    // outra área e contar/selar corretamente (cadastros são pequenos;
    // a paginação é aplicada depois do filtro, sem total mentiroso).
    const filtrarEscopoEmMemoria = multiArea.modo === "ESCOPO";
    if (filtrarEscopoEmMemoria && !pesquisarEmMemoria) {
      const todos = await repositorio.findMany({ where, orderBy, include });
      const areaAtiva = obterAreaAtivaContexto();
      const visiveis = todos.filter(
        (item) => !registroLegadoDeOutraArea(item, areaAtiva),
      );
      total = visiveis.length;
      itens = visiveis.slice(
        (paginaSegura - 1) * limiteSeguro,
        paginaSegura * limiteSeguro,
      );
      return {
        itens: itens.map((item) => comSeloEscopoArea(item, areaAtiva)),
        paginacao: {
          pagina: paginaSegura,
          limite: limiteSeguro,
          total,
          totalPaginas: Math.max(1, Math.ceil(total / limiteSeguro)),
        },
        contadores: [
          {
            chave: "total",
            rotulo: `Total visível em ${rotuloAreaSistema(areaAtiva)} (inclui Ambas)`,
            valor: total,
          },
          {
            chave: "ambas",
            rotulo: "Compartilhados (Ambas/legado)",
            valor: visiveis.filter((item) => !item.areaSistema).length,
          },
          {
            chave: "areaAtiva",
            rotulo: `Somente ${rotuloAreaSistema(areaAtiva)}`,
            valor: visiveis.filter((item) => item.areaSistema === areaAtiva).length,
          },
        ],
      };
    }
    if (pesquisarEmMemoria) {
      const todos = await repositorio.findMany({ where, orderBy, include });
      const camposBusca = camposPesquisaValidos.map((nome) => {
        const campo = mapaCampos.get(nome);
        if (campo.tipo === "relacao" && campo.relacao) {
          const nomeRelacao = nome.endsWith("Id")
            ? nome.slice(0, -2)
            : `${nome}Relacao`;
          return (registro) => registro?.[nomeRelacao]?.[campo.relacao.campoRotulo];
        }
        return nome;
      });
      let filtrados = filtrarPorBuscaSemAcento(todos, termo, camposBusca);
      if (multiArea.modo === "ESCOPO") {
        filtrados = filtrados.filter(
          (item) => !registroLegadoDeOutraArea(item, obterAreaAtivaContexto()),
        );
      }
      total = filtrados.length;
      itens = filtrados.slice(
        (paginaSegura - 1) * limiteSeguro,
        paginaSegura * limiteSeguro,
      );
    } else {
      [itens, total] = await Promise.all([
        repositorio.findMany({
          where,
          orderBy,
          include,
          skip: (paginaSegura - 1) * limiteSeguro,
          take: limiteSeguro,
        }),
        repositorio.count({ where }),
      ]);
    }

    const semIdInterno = (item) =>
      item && typeof item.responsavel === "string"
        ? { ...item, responsavel: item.responsavel.replace(/\s*\([a-z0-9_-]{8,}\)$/i, "") }
        : item;
    return {
      itens: (multiArea.modo === "ESCOPO"
        ? itens.map((item) => comSeloEscopoArea(item, obterAreaAtivaContexto()))
        : itens
      ).map(semIdInterno),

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

  async function buscarPorId(
    id,
  ) {
    const item = await repositorio.findFirst({
      where:
        whereRegistroAtivo(
          id,
        ),
      include,
    });
    if (!item) return item;
    if (multiArea.modo === "ESCOPO") {
      if (registroLegadoDeOutraArea(item, obterAreaAtivaContexto())) return null;
      return comSeloEscopoArea(item, obterAreaAtivaContexto());
    }
    return item;
  }

  // RESTAURACAO_AUTOMATICA_EXCLUSAO_LOGICA_V1
  async function criar(
    entrada,
  ) {
    const dados =
      prepararDados(
        campos,
        entrada,
        {
          criacao:
            true,
        },
      );
    if (multiArea.modo === "DIRETO" && obterAreaAtivaContexto()) {
      dados.areaSistema = obterAreaAtivaContexto();
    }
    if (multiArea.modo === "ESCOPO") {
      dados.areaSistema = resolverEscopoArea({
        entrada,
        areaAtiva: obterAreaAtivaContexto(),
        criacao: true,
      });
      // Nome/código inequívoco manda no escopo: "Receituário
      // Odontológico" não nasce Ambas nem na Harmonização; "Termo de
      // Harmonização" não nasce na Odontologia.
      const inferida = inferirAreaInequivocaPorTexto(dados.nome, dados.codigo);
      if (inferida && dados.areaSistema === null) {
        dados.areaSistema = inferida;
      } else if (inferida && dados.areaSistema !== inferida) {
        throw new ErroCrudGenerico(
          `Este cadastro é de ${rotuloAreaSistema(inferida)} pelo nome/código e não pode ser criado neste ambiente.`,
          { status: 422, codigo: "cadastro_outra_area_pelo_nome" },
        );
      }
    }

    try {
      return await repositorio.create({
        data:
          dados,
        include,
      });
    } catch (error) {
      if (
        error?.code ===
          "P2002" &&
        exclusaoLogica
      ) {
        const filtrosUnicos =
          campos
            .filter(
              (
                campo,
              ) =>
                campo.unico ===
                  true &&
                dados[
                  campo.nome
                ] !==
                  undefined &&
                dados[
                  campo.nome
                ] !==
                  null &&
                String(
                  dados[
                    campo.nome
                  ],
                ).trim() !==
                  "",
            )
            .map(
              (
                campo,
              ) => ({
                [campo.nome]:
                  dados[
                    campo.nome
                  ],
              }),
            );

        if (
          filtrosUnicos.length >
          0
        ) {
          const registroExcluido =
            await repositorio.findFirst({
              where: {
                deletedAt: {
                  not:
                    null,
                },

                OR:
                  filtrosUnicos,
              },

              orderBy: {
                updatedAt:
                  "desc",
              },
            });

          if (
            registroExcluido
          ) {
            const dadosRestauracao = {
              ...dados,

              deletedAt:
                null,
            };

            if (
              campos.some(
                (
                  campo,
                ) =>
                  campo.nome ===
                  "ativo",
              )
            ) {
              dadosRestauracao.ativo =
                true;
            }

            if (
              campos.some(
                (
                  campo,
                ) =>
                  campo.nome ===
                  "ativa",
              )
            ) {
              dadosRestauracao.ativa =
                true;
            }

            try {
              return await repositorio.update({
                where: {
                  id:
                    registroExcluido.id,
                },

                data:
                  dadosRestauracao,
              });
            } catch (
              erroRestauracao
            ) {
              tratarErroPrisma(
                erroRestauracao,
                titulo,
              );
            }
          }
        }
      }

      tratarErroPrisma(
        error,
        titulo,
      );
    }
  }

  async function atualizar(
    id,
    entrada,
  ) {
    const existente =
      await buscarPorId(
        id,
      );

    if (
      !existente
    ) {
      throw new ErroCrudGenerico(
        "O registro solicitado não foi encontrado.",
        {
          status:
            404,

          codigo:
            "registro_nao_encontrado",
        },
      );
    }

    const dados =
      prepararDados(
        campos,
        entrada,
      );

    if (
      multiArea.modo === "ESCOPO" &&
      entrada &&
      Object.prototype.hasOwnProperty.call(entrada, "areaSistema")
    ) {
      dados.areaSistema = resolverEscopoArea({
        entrada,
        areaAtiva: obterAreaAtivaContexto(),
        escopoAtual: existente.areaSistema ?? null,
        criacao: false,
      });
    }
    if (multiArea.modo === "ESCOPO") {
      const inferida = inferirAreaInequivocaPorTexto(
        dados.nome ?? existente.nome,
        dados.codigo ?? existente.codigo,
      );
      const escopoFinal = Object.prototype.hasOwnProperty.call(dados, "areaSistema")
        ? dados.areaSistema
        : existente.areaSistema ?? null;
      if (inferida && escopoFinal === null) {
        dados.areaSistema = inferida;
      } else if (inferida && escopoFinal !== inferida) {
        throw new ErroCrudGenerico(
          `Este cadastro é de ${rotuloAreaSistema(inferida)} pelo nome/código e não pode ficar neste ambiente.`,
          { status: 422, codigo: "cadastro_outra_area_pelo_nome" },
        );
      }
    }

    if (
      Object.keys(
        dados,
      ).length ===
      0
    ) {
      throw new ErroCrudGenerico(
        "Nenhum campo válido foi informado para atualização.",
        {
          codigo:
            "nenhum_campo_atualizacao",
        },
      );
    }

    try {
      return await repositorio.update({
        where: {
          id,
        },

        data:
          dados,
        include,
      });
    } catch (error) {
      tratarErroPrisma(
        error,
        titulo,
      );
    }
  }

  async function excluir(
    id,
  ) {
    const existente =
      await buscarPorId(
        id,
      );

    if (
      !existente
    ) {
      throw new ErroCrudGenerico(
        "O registro solicitado não foi encontrado.",
        {
          status:
            404,

          codigo:
            "registro_nao_encontrado",
        },
      );
    }

    try {
      if (
        exclusaoLogica
      ) {
        return await repositorio.update({
          where: {
            id,
          },

          data: {
            deletedAt:
              new Date(),
          },
        });
      }

      return await repositorio.delete({
        where: {
          id,
        },
      });
    } catch (error) {
      tratarErroPrisma(
        error,
        titulo,
      );
    }
  }

  async function listarOpcoesRelacao(nomeCampo, busca = "", limite = 20) {
    const campo = camposRelacao.find((item) => item.nome === nomeCampo);
    if (!campo) {
      throw new ErroCrudGenerico("Relação não configurada.", { status: 404, codigo: "relacao_nao_encontrada" });
    }
    const cliente = `${campo.relacao.modelo.charAt(0).toLowerCase()}${campo.relacao.modelo.slice(1)}`;
    const destino = prisma[cliente];
    if (!destino) {
      throw new ErroCrudGenerico("Modelo relacionado não encontrado.", { status: 500, codigo: "modelo_relacionado_nao_encontrado" });
    }
    const termo = String(busca || "").trim();
    const limiteSeguro = Math.min(50, Math.max(1, Number(limite) || 20));
    // Selects não vazam entre áreas: relação marcada com escopoArea
    // só lista registros da área ativa ou compartilhados, sem
    // excluídos/inativos quando o destino tem esses campos.
    const whereRelacao = {
      ...(campo.relacao.escopoArea
        ? whereEscopoArea(obterAreaAtivaContexto())
        : {}),
      ...(campo.relacao.somenteAtivos ? { ativo: true } : {}),
      ...(campo.relacao.exclusaoLogica ? { deletedAt: null } : {}),
    };
    const todos = await destino.findMany({
      where: whereRelacao,
      select: {
        [campo.relacao.campoValor]: true,
        [campo.relacao.campoRotulo]: true,
        ...(campo.relacao.escopoArea ? { areaSistema: true } : {}),
      },
      orderBy: { [campo.relacao.campoRotulo]: "asc" },
    });
    // Sem acento dos dois lados, como na listagem. Dropdown sem
    // duplicados e sem legado inequívoco da outra área; cada opção
    // leva o selo de escopo (área ativa x Ambas).
    const areaAtiva = obterAreaAtivaContexto();
    const filtrados = filtrarPorBuscaSemAcento(todos, termo, [campo.relacao.campoRotulo])
      .filter((item) => !registroLegadoDeOutraArea(
        { nome: item[campo.relacao.campoRotulo], areaSistema: item.areaSistema },
        areaAtiva,
      ));
    const itens = deduplicarPorRotulo(filtrados, {
      chave: (item) => item[campo.relacao.campoRotulo],
      areaAtiva,
    }).slice(0, limiteSeguro);
    return itens.map((item) => ({
      valor: item[campo.relacao.campoValor],
      rotulo: item[campo.relacao.campoRotulo],
      ...(campo.relacao.escopoArea
        ? comSeloEscopoArea({ areaSistema: item.areaSistema ?? null }, areaAtiva)
        : {}),
    }));
  }

  return {
    listar,
    buscarPorId,
    criar,
    atualizar,
    excluir,
    listarOpcoesRelacao,
  };
}
