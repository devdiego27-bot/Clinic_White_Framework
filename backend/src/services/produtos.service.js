import prisma from "../lib/prisma.js";
import { obterAreaAtivaContexto } from "../lib/contexto-area-requisicao.js";
import { registrarEntradaEstoqueComMetadados } from "../modules/estoque/handlers-movimentacao-estoque.js";
import { converterDataCalendario } from "../utils/data-calendario.js";
import { filtrarPorBuscaSemAcento } from "../utils/normalizacao-texto.js";
import {
  areaDoGrupoCategoria,
  escopoVisivelNaArea,
  resolverEscopoArea,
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
    select: { areaSistema: true, saldoAtual: true },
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
    select: {
      id: true,
      nome: true,
      fabricante: true,
      ativo: true,
    },
  },

  fornecedorCadastro: {
    select: {
      id: true,
      nomeFantasia: true,
      razaoSocial: true,
      ativo: true,
    },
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
  return {
    ...produtoSemContagem,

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
  };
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
    areaSistema: resolverEscopoArea({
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
    }),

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
      orderBy: { nome: "asc" },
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
    total = filtrados.length;
    itens = filtrados.slice(
      (paginaNormalizada - 1) * limiteNormalizado,
      paginaNormalizada * limiteNormalizado,
    );
  } else {
    [itens, total] = await Promise.all([
      prisma.produto.findMany({
        where,
        include: includeProduto,
        orderBy: { nome: "asc" },
        skip: (paginaNormalizada - 1) * limiteNormalizado,
        take: limiteNormalizado,
      }),
      prisma.produto.count({ where }),
    ]);
  }

  return {
    itens:
      itens.map(
        serializarProduto,
      ),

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

  return serializarProduto(
    produto,
  );
}

// Cadastro de produto. Quando o "estoque atual" informado é maior que
// zero, o saldo inicial entra de verdade no estoque operacional: na
// mesma transação, gera a movimentação SALDO_INICIAL e o saldo por área
// (ProdutoEstoque) na área ativa da requisição — o mesmo caminho da
// entrada manual. Antes, o valor ficava só no campo legado
// `produto.estoqueAtual` e a primeira saída falhava com "Não existe
// saldo operacional para este produto na área ativa.".
//
// Escolha documentada: o saldo automático é gerado SOMENTE na criação.
// Editar o produto depois não gera movimentação (nem por delta), porque
// o campo legado não acompanha entradas/saídas manuais e um delta sobre
// ele duplicaria ou desfaria movimentações reais; ajuste de saldo é
// papel da entrada/saída/ajuste de inventário do módulo de estoque.
//
// `contexto` = { areaSistema, usuario } da requisição (área ativa e
// usuário autenticado), obrigatório quando há estoque inicial.
// `cliente` é injetável para testes; em produção é o Prisma do tenant.
export async function criarProduto(
  entrada,
  contexto = {},
  cliente = prisma,
) {
  try {
    const dados =
      await prepararDados(
        cliente,
        entrada,
      );

    const estoqueInicial =
      Number(
        dados.estoqueAtual,
      );

    if (
      !(
        estoqueInicial >
        0
      )
    ) {
      const produto =
        await cliente.produto.create({
          data:
            dados,

          include:
            includeProduto,
        });

      return serializarProduto(
        produto,
      );
    }

    const {
      areaSistema,
      usuario,
    } =
      contexto || {};

    if (
      !areaSistema ||
      !usuario?.id
    ) {
      throw new ErroCrudGenerico(
        "Para cadastrar o produto já com estoque, é preciso estar em um ambiente (área) ativo e autenticado. Informe o estoque como zero ou entre novamente e tente de novo.",
        {
          status:
            422,

          codigo:
            "estoque_inicial_sem_contexto",
        },
      );
    }

    if (!dados.ativo) {
      throw new ErroCrudGenerico(
        "Produto inativo não pode nascer com estoque. Ative o produto ou informe o estoque atual como zero.",
        {
          status:
            422,

          codigo:
            "estoque_inicial_produto_inativo",
        },
      );
    }

    const categoria =
      await cliente.categoriaProduto.findFirst({
        where: {
          id:
            dados.categoriaId,

          deletedAt:
            null,
        },

        select: {
          controlaLote:
            true,

          controlaValidade:
            true,
        },
      });

    const controlaValidade =
      Boolean(
        dados.controlaValidade ||
        categoria?.controlaValidade,
      );

    const controlaLote =
      Boolean(
        categoria?.controlaLote ||
        controlaValidade,
      );

    if (
      controlaLote &&
      !dados.lote
    ) {
      throw new ErroCrudGenerico(
        "Informe o lote atual para cadastrar o produto já com estoque: a categoria controla lote/validade e o saldo inicial precisa entrar em um lote.",
        {
          status:
            422,

          codigo:
            "estoque_inicial_sem_lote",
        },
      );
    }

    if (
      controlaValidade &&
      !dados.dataValidade
    ) {
      throw new ErroCrudGenerico(
        "Informe a data de validade para cadastrar o produto já com estoque: a categoria controla validade e o saldo inicial precisa entrar com validade.",
        {
          status:
            422,

          codigo:
            "estoque_inicial_sem_validade",
        },
      );
    }

    const produto =
      await cliente.$transaction(
        async (
          tx,
        ) => {
          const criado =
            await tx.produto.create({
              data:
                dados,

              include:
                includeProduto,
            });

          await registrarEntradaEstoqueComMetadados(
            {
              prisma:
                tx,

              areaSistema,

              usuario,

              entrada: {
                produtoId:
                  criado.id,

                quantidade:
                  estoqueInicial,

                custoUnitario:
                  dados.custoUnitario,

                numeroLote:
                  dados.lote,

                dataValidade:
                  dados.dataValidade,

                observacao:
                  "Saldo inicial informado no cadastro do produto.",
              },
            },
            {
              origem:
                "SALDO_INICIAL",

              tipoMovimentacao:
                "SALDO_INICIAL",
            },
          );

          return criado;
        },
      );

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

export async function atualizarProduto(
  id,
  entrada,
) {
  try {
    const produtoAtual =
      await prisma.produto.findFirst({
        where: {
          id,

          deletedAt:
            null,
        },
      });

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
        prisma,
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
      const movimentacoes = await prisma.movimentacaoEstoque.count({
        where: { produtoId: id },
      });
      if (movimentacoes > 0) {
        throw new ErroCrudGenerico(
          "A unidade de medida não pode ser alterada: este produto já tem movimentações de estoque. Cadastre um novo produto se a unidade mudou.",
          { status: 422, codigo: "unidade_travada_movimentacao" },
        );
      }
    }

    const produto =
      await prisma.produto.update({
        where: {
          id,
        },

        data:
          dados,

        include:
          includeProduto,
      });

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

          deletedAt:
            null,
        },

        select: {
          id:
            true,
        },
      });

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