import prisma from "../lib/prisma.js";
import { obterAreaAtivaContexto } from "../lib/contexto-area-requisicao.js";
import { converterDataCalendario } from "../utils/data-calendario.js";
import { filtrarPorBuscaSemAcento } from "../utils/normalizacao-texto.js";
import {
  areaDoGrupoCategoria,
  comSeloEscopoArea,
  inferirAreaInequivocaPorTexto,
  registroLegadoDeOutraArea,
  escopoVisivelNaArea,
  resolverEscopoArea,
  rotuloAreaSistema,
  whereEscopoArea,
} from "../lib/escopo-area.js";

export class ErroCrudGenerico extends Error {
  constructor(
    mensagem,
    {
      status = 400,
      codigo = "erro_produtos",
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

const includeProduto = {
  // Saldo operacional por área: é ele que as movimentações alimentam.
  construtorIaProdutoEstoqueProdutoId: {
    where: { deletedAt: null },
    select: { areaSistema: true, saldoAtual: true, estoqueMinimo: true },
  },

  categoriaCadastro: {
    select: {
      id: true,
      nome: true,
      codigo: true,
      grupo: true,
      controlaLote: true,
      controlaValidade: true,
      permiteEstoqueNegativo: true,
      ativo: true,
      areaSistema: true,
    },
  },

  _count: {
    select: { construtorIaMovimentacaoEstoqueProdutoId: true },
  },

  marcaCadastro: {
    select: { id: true, nome: true, fabricante: true, ativo: true, areaSistema: true },
  },

  fornecedorCadastro: {
    select: { id: true, nomeFantasia: true, razaoSocial: true, ativo: true, areaSistema: true },
  },

  unidadeCadastro: {
    select: {
      id: true,
      nome: true,
      sigla: true,
      tipo: true,
      permiteFracionamento: true,
      casasDecimais: true,
      ativo: true,
      areaSistema: true,
    },
  },
};

function propriedadeExiste(
  objeto,
  propriedade,
) {
  return Object.prototype.hasOwnProperty.call(
    objeto,
    propriedade,
  );
}

function textoOpcional(
  valor,
) {
  if (
    valor === undefined ||
    valor === null
  ) {
    return null;
  }

  const texto =
    String(
      valor,
    ).trim();

  return texto ||
    null;
}

function textoObrigatorio(
  valor,
  mensagem,
) {
  const texto =
    textoOpcional(
      valor,
    );

  if (!texto) {
    throw new ErroCrudGenerico(
      mensagem,
      {
        status:
          422,

        codigo:
          "campo_obrigatorio",
      },
    );
  }

  return texto;
}

function converterNumero(
  valor,
) {
  if (
    typeof valor ===
    "number"
  ) {
    return valor;
  }

  let texto =
    String(
      valor ?? "",
    )
      .trim()
      .replace(
        /R\$/gi,
        "",
      )
      .replace(
        /\s/g,
        "",
      );

  if (
    texto.includes(
      ",",
    )
  ) {
    texto =
      texto
        .replace(
          /\./g,
          "",
        )
        .replace(
          ",",
          ".",
        );
  }

  return Number(
    texto,
  );
}

function decimalNaoNegativo(
  valor,
  nomeCampo,
) {
  const numero =
    converterNumero(
      valor,
    );

  if (
    !Number.isFinite(
      numero,
    ) ||
    numero <
      0
  ) {
    throw new ErroCrudGenerico(
      `${nomeCampo} deve ser um número maior ou igual a zero.`,
      {
        status:
          422,

        codigo:
          "numero_invalido",
      },
    );
  }

  return numero;
}

function converterBooleano(
  valor,
  padrao,
) {
  if (
    valor === undefined ||
    valor === null ||
    valor === ""
  ) {
    return padrao;
  }

  if (
    typeof valor ===
    "boolean"
  ) {
    return valor;
  }

  const texto =
    String(
      valor,
    )
      .trim()
      .toLowerCase();

  if (
    [
      "true",
      "1",
      "sim",
    ].includes(
      texto,
    )
  ) {
    return true;
  }

  if (
    [
      "false",
      "0",
      "nao",
      "não",
    ].includes(
      texto,
    )
  ) {
    return false;
  }

  throw new ErroCrudGenerico(
    "O valor booleano informado é inválido.",
    {
      status:
        422,

      codigo:
        "booleano_invalido",
    },
  );
}

function converterData(
  valor,
) {
  if (
    valor === undefined
  ) {
    return undefined;
  }

  try {
    // Data pura (validade): meio-dia UTC, sem -1 dia em São Paulo.
    return converterDataCalendario(valor);
  } catch {
    throw new ErroCrudGenerico(
      "A data de validade informada é inválida.",
      {
        status:
          422,

        codigo:
          "data_invalida",
      },
    );
  }
}

function serializarProduto(
  produto,
) {
  if (!produto) {
    return produto;
  }

  const saldosPorArea = Array.isArray(produto.construtorIaProdutoEstoqueProdutoId)
    ? produto.construtorIaProdutoEstoqueProdutoId.map((estoque) => ({
        areaSistema: estoque.areaSistema,
        saldoAtual: Number(estoque.saldoAtual),
        // Mínimo refletido da fonte única (Produto.estoqueMinimo):
        // a edição em Produtos propaga para cá (varredura 12).
        estoqueMinimo: Number(estoque.estoqueMinimo ?? produto.estoqueMinimo ?? 0),
      }))
    : [];
  // O campo legado `estoqueAtual` não acompanha entradas/saídas: quem
  // manda é o saldo operacional (ProdutoEstoque). Mostrar o legado fazia
  // a tela de Produtos divergir do histórico de movimentações. Sem
  // saldo operacional (produto antigo nunca movimentado), mantém o legado.
  // Escopo de área consistente: com área ativa, o saldo exibido é só
  // o daquela área (nunca a soma das duas, que misturava Odontologia
  // com Harmonização nas seleções). Sem área no contexto (scripts),
  // mantém a soma operacional.
  const areaAtiva = obterAreaAtivaContexto();
  const saldoAreaAtiva = areaAtiva
    ? saldosPorArea.find((estoque) => estoque.areaSistema === areaAtiva)
    : null;
  const saldoOperacional = areaAtiva
    ? (saldoAreaAtiva ? saldoAreaAtiva.saldoAtual : 0)
    : saldosPorArea.length
      ? saldosPorArea.reduce((total, estoque) => total + estoque.saldoAtual, 0)
      : null;

  const { _count, ...produtoSemContagem } = produto;
  const selarRelacao = (relacao) =>
    relacao ? comSeloEscopoArea(relacao, areaAtiva) : relacao;
  return comSeloEscopoArea({
    ...produtoSemContagem,
    categoriaCadastro: selarRelacao(produto.categoriaCadastro),
    marcaCadastro: selarRelacao(produto.marcaCadastro),
    fornecedorCadastro: selarRelacao(produto.fornecedorCadastro),
    unidadeCadastro: selarRelacao(produto.unidadeCadastro),
    contadores: [
      {
        chave: "saldoAreaAtiva",
        rotulo: areaAtiva
          ? `Saldo em ${rotuloAreaSistema(areaAtiva)}`
          : "Saldo operacional",
        valor: saldoOperacional ?? Number(produto.estoqueAtual || 0),
      },
    ],

    saldosPorArea,

    // Escopo do cadastro (null = compartilhado). Antes este campo
    // devolvia a área ativa, escondendo o escopo real do produto.
    areaSistema: produto.areaSistema ?? null,

    temMovimentacaoEstoque:
      Number(produto._count?.construtorIaMovimentacaoEstoqueProdutoId || 0) > 0,

    saldoAreaAtiva: areaAtiva ? saldoOperacional : null,

    // Status sempre explícito para a tela não precisar inferir.
    status: produto.ativo ? "ATIVO" : "INATIVO",

    // Unidade escolhida trava no cadastro (nome + sigla), mesmo se o
    // campo legado tiver sido gravado com outro texto.
    unidadeMedida: produto.unidadeCadastro
      ? `${produto.unidadeCadastro.nome} (${produto.unidadeCadastro.sigla})`
      : produto.unidadeMedida,

    custoUnitario:
      Number(
        produto.custoUnitario,
      ),

    estoqueAtual:
      saldoOperacional ??
      Number(
        produto.estoqueAtual,
      ),

    estoqueMinimo:
      Number(
        produto.estoqueMinimo,
      ),
  }, areaAtiva);
}

function normalizarErroPrisma(
  error,
) {
  if (
    error instanceof
    ErroCrudGenerico
  ) {
    return error;
  }

  if (
    error?.code ===
    "P2002"
  ) {
    return new ErroCrudGenerico(
      "Já existe outro produto com o mesmo nome ou código interno.",
      {
        status:
          409,

        codigo:
          "produto_duplicado",

        detalhes:
          error.meta?.target ||
          [],
      },
    );
  }

  if (
    error?.code ===
    "P2025"
  ) {
    return new ErroCrudGenerico(
      "Produto não encontrado.",
      {
        status:
          404,

        codigo:
          "produto_nao_encontrado",
      },
    );
  }

  return error;
}

async function buscarRelacionamentos(
  cliente,
  {
    categoriaId,
    marcaId,
    fornecedorId,
    unidadeMedidaId,
  },
  produtoAtual = null,
) {
  // Marca/fornecedor/categoria/unidade já vinculados continuam
  // valendo mesmo se forem inativados depois: editar o produto não
  // pode apagar nem travar o vínculo existente (persistência).
  const jaVinculado = (campo, id) =>
    Boolean(produtoAtual && id && produtoAtual[campo] === id);
  const [
    categoria,
    marca,
    fornecedor,
    unidade,
  ] =
    await Promise.all([
      categoriaId
        ? cliente.categoriaProduto.findFirst({
            where: {
              id:
                categoriaId,

              deletedAt:
                null,
            },
          })
        : Promise.resolve(
            null,
          ),

      marcaId
        ? cliente.marcaProduto.findFirst({
            where: {
              id:
                marcaId,

              deletedAt:
                null,
            },
          })
        : Promise.resolve(
            null,
          ),

      fornecedorId
        ? cliente.fornecedor.findUnique({
            where: {
              id:
                fornecedorId,
            },
          })
        : Promise.resolve(
            null,
          ),

      unidadeMedidaId
        ? cliente.unidadeMedida.findFirst({
            where: {
              id:
                unidadeMedidaId,

              deletedAt:
                null,
            },
          })
        : Promise.resolve(
            null,
          ),
    ]);

  if (!categoria) {
    throw new ErroCrudGenerico(
      "Selecione uma categoria válida.",
      {
        status:
          422,

        codigo:
          "categoria_invalida",
      },
    );
  }

  if (!categoria.ativo && !jaVinculado("categoriaId", categoriaId)) {
    throw new ErroCrudGenerico(
      "A categoria selecionada está inativa.",
      {
        status:
          422,

        codigo:
          "categoria_inativa",
      },
    );
  }

  if (!unidade) {
    throw new ErroCrudGenerico(
      "Selecione uma unidade de medida válida.",
      {
        status:
          422,

        codigo:
          "unidade_invalida",
      },
    );
  }

  if (!unidade.ativo && !jaVinculado("unidadeMedidaId", unidadeMedidaId)) {
    throw new ErroCrudGenerico(
      "A unidade de medida selecionada está inativa.",
      {
        status:
          422,

        codigo:
          "unidade_inativa",
      },
    );
  }

  if (
    marcaId &&
    !marca
  ) {
    throw new ErroCrudGenerico(
      "A marca selecionada não foi encontrada.",
      {
        status:
          422,

        codigo:
          "marca_invalida",
      },
    );
  }

  if (
    marca &&
    !marca.ativo &&
    !jaVinculado("marcaId", marcaId)
  ) {
    throw new ErroCrudGenerico(
      "A marca selecionada está inativa.",
      {
        status:
          422,

        codigo:
          "marca_inativa",
      },
    );
  }

  if (
    fornecedorId &&
    !fornecedor
  ) {
    throw new ErroCrudGenerico(
      "O fornecedor selecionado não foi encontrado.",
      {
        status:
          422,

        codigo:
          "fornecedor_invalido",
      },
    );
  }

  if (
    fornecedor &&
    !fornecedor.ativo &&
    !jaVinculado("fornecedorId", fornecedorId)
  ) {
    throw new ErroCrudGenerico(
      "O fornecedor selecionado está inativo.",
      {
        status:
          422,

        codigo:
          "fornecedor_inativo",
      },
    );
  }

  return {
    categoria,
    marca,
    fornecedor,
    unidade,
  };
}

async function prepararDados(
  cliente,
  entrada,
  produtoAtual = null,
) {
  const categoriaId =
    propriedadeExiste(
      entrada,
      "categoriaId",
    )
      ? textoObrigatorio(
          entrada.categoriaId,
          "Selecione a categoria do produto.",
        )
      : produtoAtual
          ?.categoriaId;

  const unidadeMedidaId =
    propriedadeExiste(
      entrada,
      "unidadeMedidaId",
    )
      ? textoObrigatorio(
          entrada.unidadeMedidaId,
          "Selecione a unidade de medida.",
        )
      : produtoAtual
          ?.unidadeMedidaId;

  const marcaId =
    propriedadeExiste(
      entrada,
      "marcaId",
    )
      ? textoOpcional(
          entrada.marcaId,
        )
      : produtoAtual
          ?.marcaId ||
        null;

  const fornecedorId =
    propriedadeExiste(
      entrada,
      "fornecedorId",
    )
      ? textoOpcional(
          entrada.fornecedorId,
        )
      : produtoAtual
          ?.fornecedorId ||
        null;

  if (
    !categoriaId ||
    !unidadeMedidaId
  ) {
    throw new ErroCrudGenerico(
      "Categoria e unidade de medida são obrigatórias.",
      {
        status:
          422,

        codigo:
          "relacionamentos_obrigatorios",
      },
    );
  }

  const relacionamentos =
    await buscarRelacionamentos(
      cliente,
      {
        categoriaId,
        marcaId,
        fornecedorId,
        unidadeMedidaId,
      },
      produtoAtual,
    );

  // Categoria/fornecedor de outra área não entram neste produto.
  const areaAtivaRelacionamentos = obterAreaAtivaContexto();
  if (
    areaAtivaRelacionamentos &&
    !escopoVisivelNaArea(
      relacionamentos.categoria.areaSistema ??
        areaDoGrupoCategoria(relacionamentos.categoria.grupo),
      areaAtivaRelacionamentos,
    ) &&
    !(produtoAtual && produtoAtual.categoriaId === categoriaId)
  ) {
    throw new ErroCrudGenerico(
      "A categoria selecionada pertence à outra área.",
      { status: 422, codigo: "categoria_outra_area" },
    );
  }
  if (
    areaAtivaRelacionamentos &&
    relacionamentos.marca &&
    !escopoVisivelNaArea(
      relacionamentos.marca.areaSistema,
      areaAtivaRelacionamentos,
    ) &&
    !(produtoAtual && produtoAtual.marcaId === marcaId)
  ) {
    throw new ErroCrudGenerico(
      "A marca selecionada pertence à outra área.",
      { status: 422, codigo: "marca_outra_area" },
    );
  }
  if (
    areaAtivaRelacionamentos &&
    relacionamentos.unidade &&
    !escopoVisivelNaArea(
      relacionamentos.unidade.areaSistema,
      areaAtivaRelacionamentos,
    ) &&
    !(produtoAtual && produtoAtual.unidadeMedidaId === unidadeMedidaId)
  ) {
    throw new ErroCrudGenerico(
      "A unidade de medida selecionada pertence à outra área.",
      { status: 422, codigo: "unidade_outra_area" },
    );
  }
  if (
    areaAtivaRelacionamentos &&
    relacionamentos.fornecedor &&
    !escopoVisivelNaArea(
      relacionamentos.fornecedor.areaSistema,
      areaAtivaRelacionamentos,
    ) &&
    !(produtoAtual && produtoAtual.fornecedorId === fornecedorId)
  ) {
    throw new ErroCrudGenerico(
      "O fornecedor selecionado pertence à outra área.",
      { status: 422, codigo: "fornecedor_outra_area" },
    );
  }

  // Legado Ambas com nome inequívoco da outra área também não entra
  // (marca/unidade/fornecedor de harmonização em produto odontológico).
  for (const [rotulo, relacao, campoId, id] of [
    ["A marca", relacionamentos.marca, "marcaId", marcaId],
    ["A unidade de medida", relacionamentos.unidade, "unidadeMedidaId", unidadeMedidaId],
    ["O fornecedor", relacionamentos.fornecedor, "fornecedorId", fornecedorId],
  ]) {
    if (
      areaAtivaRelacionamentos &&
      relacao &&
      registroLegadoDeOutraArea(
        { nome: relacao.nome || relacao.nomeFantasia, areaSistema: relacao.areaSistema },
        areaAtivaRelacionamentos,
      ) &&
      !(produtoAtual && produtoAtual[campoId] === id)
    ) {
      throw new ErroCrudGenerico(
        `${rotulo} selecionado pertence à outra área.`,
        { status: 422, codigo: "relacionamento_outra_area" },
      );
    }
  }

  const nome =
    propriedadeExiste(
      entrada,
      "nome",
    )
      ? textoObrigatorio(
          entrada.nome,
          "Informe o nome do produto.",
        )
      : produtoAtual
          ?.nome;

  const codigoInterno =
    propriedadeExiste(
      entrada,
      "codigoInterno",
    )
      ? textoOpcional(
          entrada.codigoInterno,
        )
      : produtoAtual
          ?.codigoInterno ||
        null;

  const custoUnitario =
    propriedadeExiste(
      entrada,
      "custoUnitario",
    )
      ? decimalNaoNegativo(
          entrada.custoUnitario,
          "O custo unitário",
        )
      : Number(
          produtoAtual
            ?.custoUnitario ||
          0,
        );

  const estoqueAtual =
    propriedadeExiste(
      entrada,
      "estoqueAtual",
    )
      ? decimalNaoNegativo(
          entrada.estoqueAtual,
          "O estoque atual",
        )
      : Number(
          produtoAtual
            ?.estoqueAtual ||
          0,
        );

  const estoqueMinimo =
    propriedadeExiste(
      entrada,
      "estoqueMinimo",
    )
      ? decimalNaoNegativo(
          entrada.estoqueMinimo,
          "O estoque mínimo",
        )
      : Number(
          produtoAtual
            ?.estoqueMinimo ||
          0,
        );

  const dataValidadeInformada =
    propriedadeExiste(
      entrada,
      "dataValidade",
    )
      ? converterData(
          entrada.dataValidade,
        )
      : produtoAtual
          ?.dataValidade;

  const controlaValidade =
    propriedadeExiste(
      entrada,
      "controlaValidade",
    )
      ? converterBooleano(
          entrada.controlaValidade,
          relacionamentos
            .categoria
            .controlaValidade,
        )
      : produtoAtual
          ? produtoAtual
              .controlaValidade
          : relacionamentos
              .categoria
              .controlaValidade;

  const ativo =
    propriedadeExiste(
      entrada,
      "ativo",
    )
      ? converterBooleano(
          entrada.ativo,
          true,
        )
      : produtoAtual
          ?.ativo ??
        true;

  return {
    nome,
    codigoInterno,

    // Escopo: criação nasce na área ativa (ou na categoria, se ela
    // for de uma área só); edição mantém, salvo escolha explícita.
    areaSistema: (() => {
      const resolvido = resolverEscopoArea({
        entrada: Object.prototype.hasOwnProperty.call(entrada, "areaSistema")
          ? entrada
          : produtoAtual
            ? {}
            : {
                areaSistema:
                  relacionamentos.categoria.areaSistema ??
                  areaDoGrupoCategoria(relacionamentos.categoria.grupo) ??
                  obterAreaAtivaContexto(),
              },
        areaAtiva: obterAreaAtivaContexto(),
        escopoAtual: produtoAtual?.areaSistema ?? null,
        criacao: !produtoAtual,
      });
      const inferida = inferirAreaInequivocaPorTexto(nome, relacionamentos.categoria.nome);
      if (inferida && resolvido === null) return inferida;
      if (inferida && resolvido !== inferida) {
        throw new ErroCrudGenerico(
          `Este produto é de ${rotuloAreaSistema(inferida)} pelo nome/categoria e não pode ser cadastrado neste ambiente.`,
          { status: 422, codigo: "produto_outra_area_pelo_nome" },
        );
      }
      return resolvido;
    })(),

    categoriaId,
    categoria:
      relacionamentos
        .categoria
        .nome,

    marcaId,
    fabricante:
      relacionamentos
        .marca
        ?.nome ||
      null,

    fornecedorId,
    fornecedor:
      relacionamentos
        .fornecedor
        ?.nomeFantasia ||
      null,

    unidadeMedidaId,
    unidadeMedida:
      relacionamentos
        .unidade
        .nome,

    lote:
      propriedadeExiste(
        entrada,
        "lote",
      )
        ? textoOpcional(
            entrada.lote,
          )
        : produtoAtual
            ?.lote ||
          null,

    dataValidade:
      controlaValidade
        ? dataValidadeInformada ||
          null
        : null,

    custoUnitario:
      custoUnitario.toFixed(
        2,
      ),

    estoqueAtual:
      estoqueAtual.toFixed(
        3,
      ),

    estoqueMinimo:
      estoqueMinimo.toFixed(
        3,
      ),

    localizacao:
      propriedadeExiste(
        entrada,
        "localizacao",
      )
        ? textoOpcional(
            entrada.localizacao,
          )
        : produtoAtual
            ?.localizacao ||
          null,

    controlaValidade,

    ativo,

    observacoes:
      propriedadeExiste(
        entrada,
        "observacoes",
      )
        ? textoOpcional(
            entrada.observacoes,
          )
        : produtoAtual
            ?.observacoes ||
          null,
  };
}

export async function listarProdutos({
  pagina = 1,
  limite = 20,
  busca = "",
  filtros = {},
} = {}) {
  const paginaNormalizada =
    Math.max(
      Number.parseInt(
        String(
          pagina,
        ),
        10,
      ) ||
      1,
      1,
    );

  const limiteNormalizado =
    Math.min(
      Math.max(
        Number.parseInt(
          String(
            limite,
          ),
          10,
        ) ||
        20,
        1,
      ),
      100,
    );

  const where = {
    deletedAt:
      null,

    // Sem vazar entre áreas: produto da área ativa ou compartilhado.
    ...whereEscopoArea(obterAreaAtivaContexto()),
  };

  const buscaNormalizada =
    textoOpcional(
      busca,
    );

  // Busca sem acento dos dois lados filtra em memória (abaixo): o
  // contains do Postgres não ignora acentos ("resina" x "Résina").
  for (
    const campoId of [
      "categoriaId",
      "marcaId",
      "fornecedorId",
      "unidadeMedidaId",
    ]
  ) {
    const valor =
      textoOpcional(
        filtros[
          campoId
        ],
      );

    if (valor) {
      where[
        campoId
      ] =
        valor;
    }
  }

  if (
    filtros.ativo !==
      undefined &&
    filtros.ativo !==
      ""
  ) {
    where.ativo =
      converterBooleano(
        filtros.ativo,
        true,
      );
  }

  if (
    filtros.controlaValidade !==
      undefined &&
    filtros.controlaValidade !==
      ""
  ) {
    where.controlaValidade =
      converterBooleano(
        filtros
          .controlaValidade,
        false,
      );
  }

  let itens;
  let total;
  if (buscaNormalizada) {
    const todos = await prisma.produto.findMany({
      where,
      include: includeProduto,
      orderBy: [{ nome: "asc" }, { createdAt: "desc" }],
    });
    const filtrados = filtrarPorBuscaSemAcento(todos, buscaNormalizada, [
      "nome",
      "codigoInterno",
      "categoria",
      "fabricante",
      "fornecedor",
      "lote",
      "localizacao",
      (produto) => produto.categoriaCadastro?.nome,
      (produto) => produto.marcaCadastro?.nome,
      (produto) => produto.fornecedorCadastro?.nomeFantasia,
      (produto) => produto.unidadeCadastro?.nome,
      (produto) => produto.unidadeCadastro?.sigla,
    ]);
    const visiveis = filtrados.filter(
      (produto) => !registroLegadoDeOutraArea(produto, obterAreaAtivaContexto()),
    );
    total = visiveis.length;
    itens = visiveis.slice(
      (paginaNormalizada - 1) * limiteNormalizado,
      paginaNormalizada * limiteNormalizado,
    );
  } else {
    // Mesmo caminho da busca: filtra o legado de outra área ANTES
    // de paginar/contar, senão o total e a página divergiam.
    const todos = await prisma.produto.findMany({
      where,
      include: includeProduto,
      orderBy: [{ nome: "asc" }, { createdAt: "desc" }],
    });
    const visiveis = todos.filter(
      (produto) => !registroLegadoDeOutraArea(produto, obterAreaAtivaContexto()),
    );
    total = visiveis.length;
    itens = visiveis.slice(
      (paginaNormalizada - 1) * limiteNormalizado,
      paginaNormalizada * limiteNormalizado,
    );
  }

  const itensVisiveis = itens.filter(
    (produto) => !registroLegadoDeOutraArea(produto, obterAreaAtivaContexto()),
  );
  return {
    itens: itensVisiveis.map(serializarProduto),
    contadores: [
      {
        chave: "total",
        rotulo: `Produtos visíveis em ${rotuloAreaSistema(obterAreaAtivaContexto())} (inclui Ambas)`,
        valor: total,
      },
    ],

    paginacao: {
      pagina:
        paginaNormalizada,

      limite:
        limiteNormalizado,

      total,

      totalPaginas:
        Math.max(
          Math.ceil(
            total /
            limiteNormalizado,
          ),
          1,
        ),
    },
  };
}

export async function buscarProdutoPorId(
  id,
) {
  const produto =
    await prisma.produto.findFirst({
      where: {
        id,

        deletedAt:
          null,

        ...whereEscopoArea(obterAreaAtivaContexto()),
      },

      include:
        includeProduto,
    });

  if (registroLegadoDeOutraArea(produto, obterAreaAtivaContexto())) return null;
  return serializarProduto(produto);
}

// Cadastro de produto (varredura 5): produto nasce SEM estoque.
// Saldo só entra por movimentação (entrada manual, recebimento de
// compra ou ajuste de inventário com lote/validade), nunca por campo
// "estoque inicial" do cadastro — era saldo sem origem auditável e
// divergia dos lotes. Legado: produtos antigos mantêm o campo
// `estoqueAtual` e o saldo operacional existente; nada é apagado.
// `cliente` é injetável para testes; em produção é o Prisma do tenant.
export async function criarProduto(
  entrada,
  contexto = {},
  cliente = prisma,
) {
  try {
    const dados = await prepararDados(cliente, entrada);
    const estoqueInformado = Number(dados.estoqueAtual || 0);
    if (estoqueInformado > 0) {
      throw new ErroCrudGenerico(
        "Produto novo nasce sem estoque: cadastre o produto e registre a entrada pelo módulo de Estoque (entrada ou ajuste de inventário com lote e validade).",
        { status: 422, codigo: "estoque_inicial_manual_nao_permitido" },
      );
    }
    const produto = await cliente.produto.create({
      data: { ...dados, estoqueAtual: "0.000" },
      include: includeProduto,
    });
    return serializarProduto(produto);
  } catch (error) {
    throw normalizarErroPrisma(error);
  }
}

// Estoque mínimo com fonte única (varredura 12, duplicidade 3.6):
// o mínimo só é editável em Produtos (Produto.estoqueMinimo); a tela
// Estoque por Área é somente leitura. Editar aqui propaga, na mesma
// transação, para ProdutoEstoque de TODAS as áreas do produto — é
// ProdutoEstoque.estoqueMinimo que alertas de estoque baixo e
// sugestão de compra leem. Antes a cópia só nascia na criação do
// saldo e editar o mínimo em Produtos não mudava o alerta.
// `cliente` injetável para testes, como em criarProduto.
export async function atualizarProduto(
  id,
  entrada,
  cliente = prisma,
) {
  try {
    const produtoAtual =
      await cliente.produto.findFirst({
        where: {
          id,
          deletedAt: null,
          ...whereEscopoArea(obterAreaAtivaContexto()),
        },
      });
    if (registroLegadoDeOutraArea(produtoAtual, obterAreaAtivaContexto())) {
      throw new ErroCrudGenerico("Produto não encontrado.", {
        status: 404,
        codigo: "produto_nao_encontrado",
      });
    }

    if (!produtoAtual) {
      throw new ErroCrudGenerico(
        "Produto não encontrado.",
        {
          status:
            404,

          codigo:
            "produto_nao_encontrado",
        },
      );
    }

    const dados =
      await prepararDados(
        cliente,
        entrada,
        produtoAtual,
      );

    // Estoque atual não se edita direto no cadastro: saldo só muda
    // por movimentação/ajuste de inventário (a tela explica). O
    // valor enviado na edição é ignorado para não divergir do saldo
    // operacional por área.
    dados.estoqueAtual = Number(produtoAtual.estoqueAtual || 0).toFixed(3);

    // Unidade travada após a primeira movimentação: trocar a unidade
    // reescreveria o significado de todo o histórico de saldos.
    if (
      dados.unidadeMedidaId !== produtoAtual.unidadeMedidaId
    ) {
      const movimentacoes = await cliente.movimentacaoEstoque.count({
        where: { produtoId: id },
      });
      if (movimentacoes > 0) {
        throw new ErroCrudGenerico(
          "A unidade de medida não pode ser alterada: este produto já tem movimentações de estoque. Cadastre um novo produto se a unidade mudou.",
          { status: 422, codigo: "unidade_travada_movimentacao" },
        );
      }
    }

    const gravar = async (tx) => {
      // Propagação do mínimo (fonte única) para o saldo operacional
      // das áreas: sem isto o alerta continuava lendo o mínimo velho.
      // Antes do update com include, para a resposta já refletir o
      // mínimo novo em saldosPorArea; a transação desfaz os dois
      // juntos se algo falhar.
      if (tx.produtoEstoque?.updateMany) {
        await tx.produtoEstoque.updateMany({
          where: { produtoId: id, deletedAt: null },
          data: { estoqueMinimo: dados.estoqueMinimo },
        });
      }
      return tx.produto.update({
        where: { id },
        data: dados,
        include: includeProduto,
      });
    };
    const produto = cliente.$transaction
      ? await cliente.$transaction(gravar)
      : await gravar(cliente);

    return serializarProduto(
      produto,
    );
  } catch (
    error
  ) {
    throw normalizarErroPrisma(
      error,
    );
  }
}

export async function excluirProduto(
  id,
) {
  try {
    const produto =
      await prisma.produto.findFirst({
        where: {
          id,
          deletedAt: null,
          ...whereEscopoArea(obterAreaAtivaContexto()),
        },
        select: { id: true, nome: true, areaSistema: true },
      });
    if (registroLegadoDeOutraArea(produto, obterAreaAtivaContexto())) {
      throw new ErroCrudGenerico("Produto não encontrado.", {
        status: 404,
        codigo: "produto_nao_encontrado",
      });
    }

    if (!produto) {
      throw new ErroCrudGenerico(
        "Produto não encontrado.",
        {
          status:
            404,

          codigo:
            "produto_nao_encontrado",
        },
      );
    }

    await prisma.produto.update({
      where: {
        id,
      },

      data: {
        deletedAt:
          new Date(),

        ativo:
          false,
      },
    });
  } catch (
    error
  ) {
    throw normalizarErroPrisma(
      error,
    );
  }
}