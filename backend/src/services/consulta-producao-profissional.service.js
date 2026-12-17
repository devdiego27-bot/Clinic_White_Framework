import prisma from "../lib/prisma.js";
import { filtrarPorBuscaSemAcento } from "../utils/normalizacao-texto.js";
import { ehProfissionalDemo, whereProfissionaisDaArea } from "../lib/profissionais-area.js";
import { deCentavos, paraCentavos } from "../utils/dinheiro.js";
import { resolverContasProducoesSemVinculo } from "./gestao-repasse-profissional.service.js";

const STATUS_REPASSE_PERMITIDOS =
  new Set([
    "PREVISTO",
    "LIBERADO",
    "EM_FECHAMENTO",
    "COMPENSADO",
    "PAGO",
    "CANCELADO",
    "CORTESIA",
  ]);

const ORIGENS_PERMITIDAS =
  new Set([
    "HARMONIZACAO_EVOLUCAO",
    "ODONTOLOGIA_EVOLUCAO",
    "ODONTOLOGIA_PLANO_ITEM",
    "MANUAL",
  ]);

// Origens oferecidas por área (varredura 9): Odontologia não oferece
// "Harmonização" e vice-versa; Manual vale nas duas.
export function origensProducaoDaArea(areaSistema) {
  return areaSistema === "ODONTOLOGIA"
    ? ["ODONTOLOGIA_EVOLUCAO", "ODONTOLOGIA_PLANO_ITEM", "MANUAL"]
    : ["HARMONIZACAO_EVOLUCAO", "MANUAL"];
}

// Totais líquidos de produção/repasse (varredura 13): produção
// CANCELADA nunca entra nos totais (quantidade, valor produzido,
// repasse bruto/custos/líquido) — ela é exibida separada e
// rotulada em `cancelados`. Antes o resumo somava tudo: 12
// produções/R$ 6.200 com R$ 960 de repasse cancelado dentro.
// Soma em centavos exatos, conferível à mão.
const CAMPOS_TOTAIS_PRODUCAO = [
  "valorTabela",
  "valorCobrado",
  "valorRepasse",
  "valorCustosProfissionais",
  "valorRepasseLiquido",
];

export function somarProducoesCentavos(producoes = []) {
  const totais = { quantidade: producoes.length };
  for (const campo of CAMPOS_TOTAIS_PRODUCAO) {
    totais[campo] = deCentavos(
      producoes.reduce(
        (soma, item) => soma + (paraCentavos(item?.[campo]) ?? 0),
        0,
      ),
    );
  }
  return totais;
}

export function resumirTotaisProducao(producoes = []) {
  // Dinheiro: só produções com cobrança/repasse. Cancelada (ato
  // cancelado) e cortesia (concluída, valor zero) ficam fora dos
  // totais de dinheiro e separadas; a quantidade conta as
  // concluídas válidas, incluindo cortesia (varredura 18).
  const comDinheiro = producoes.filter(
    (item) => !["CANCELADO", "CORTESIA"].includes(item?.statusRepasse),
  );
  const canceladas = producoes.filter(
    (item) => item?.statusRepasse === "CANCELADO",
  );
  const cortesias = producoes.filter(
    (item) => item?.statusRepasse === "CORTESIA",
  );
  return {
    ...somarProducoesCentavos(comDinheiro),
    quantidade: comDinheiro.length + cortesias.length,
    quantidadeRegistros: producoes.length,
    cancelados: somarProducoesCentavos(canceladas),
    cortesias: somarProducoesCentavos(cortesias),
    definicaoTotais:
      "Totais de dinheiro excluem produções canceladas e cortesias (valor zero, sem repasse); canceladas e cortesias aparecem separadas, e a quantidade inclui as cortesias concluídas.",
  };
}

const AREAS_PERMITIDAS =
  new Set([
    "HARMONIZACAO",
    "ODONTOLOGIA",
  ]);

function criarErro(
  mensagem,
  statusCode = 400,
) {
  const error =
    new Error(
      mensagem,
    );

  error.statusCode =
    statusCode;

  return error;
}

function textoOuNull(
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

  return texto || null;
}

function numeroOuNull(
  valor,
) {
  if (
    valor === undefined ||
    valor === null ||
    valor === ""
  ) {
    return null;
  }

  const numero =
    Number(
      valor,
    );

  return Number.isFinite(
    numero,
  )
    ? numero
    : null;
}

function normalizarInteiro(
  valor,
  {
    nome,
    padrao,
    minimo,
    maximo,
  },
) {
  if (
    valor === undefined ||
    valor === null ||
    valor === ""
  ) {
    return padrao;
  }

  const numero =
    Number(
      valor,
    );

  if (
    !Number.isInteger(
      numero,
    ) ||
    numero < minimo ||
    numero > maximo
  ) {
    throw criarErro(
      `${nome} deve ser um numero inteiro entre ${minimo} e ${maximo}.`,
    );
  }

  return numero;
}

function normalizarStatus(
  valor,
) {
  const texto =
    textoOuNull(
      valor,
    );

  if (!texto) {
    return null;
  }

  const status =
    texto.toUpperCase();

  if (
    !STATUS_REPASSE_PERMITIDOS.has(
      status,
    )
  ) {
    throw criarErro(
      "Status de repasse invalido.",
    );
  }

  return status;
}

function normalizarOrigem(
  valor,
  areaSistema = null,
) {
  const texto =
    textoOuNull(
      valor,
    );

  if (!texto) {
    return null;
  }

  const origem =
    texto.toUpperCase();

  if (
    !ORIGENS_PERMITIDAS.has(
      origem,
    )
  ) {
    throw criarErro(
      "Origem da producao invalida.",
    );
  }

  if (
    areaSistema &&
    !origensProducaoDaArea(areaSistema).includes(origem)
  ) {
    throw criarErro(
      "Origem da producao pertence a outra area.",
      422,
    );
  }

  return origem;
}

function normalizarArea(
  valor,
) {
  const area =
    String(
      valor ||
      "",
    )
      .trim()
      .toUpperCase();

  if (
    !AREAS_PERMITIDAS.has(
      area,
    )
  ) {
    throw criarErro(
      "Area clinica ativa invalida.",
    );
  }

  return area;
}

function converterDataInicio(
  valor,
) {
  const texto =
    textoOuNull(
      valor,
    );

  if (!texto) {
    return null;
  }

  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(
      texto,
    )
  ) {
    throw criarErro(
      "Data inicial deve estar no formato AAAA-MM-DD.",
    );
  }

  const data =
    new Date(
      `${texto}T00:00:00.000Z`,
    );

  if (
    Number.isNaN(
      data.getTime(),
    )
  ) {
    throw criarErro(
      "Data inicial invalida.",
    );
  }

  return data;
}

function converterDataFimExclusiva(
  valor,
) {
  const texto =
    textoOuNull(
      valor,
    );

  if (!texto) {
    return null;
  }

  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(
      texto,
    )
  ) {
    throw criarErro(
      "Data final deve estar no formato AAAA-MM-DD.",
    );
  }

  const data =
    new Date(
      `${texto}T00:00:00.000Z`,
    );

  if (
    Number.isNaN(
      data.getTime(),
    )
  ) {
    throw criarErro(
      "Data final invalida.",
    );
  }

  data.setUTCDate(
    data.getUTCDate() +
      1,
  );

  return data;
}

function obterProfissionalEfetivo({
  usuario,
  profissionalIdInformado,
}) {
  const informado =
    textoOuNull(
      profissionalIdInformado,
    );

  if (
    usuario.perfil ===
    "PROFISSIONAL"
  ) {
    if (
      informado &&
      informado !==
        usuario.id
    ) {
      throw criarErro(
        "Profissionais podem consultar somente a propria producao.",
        403,
      );
    }

    return usuario.id;
  }

  return informado;
}

function obterSnapshot(
  producao,
) {
  const snapshot =
    producao
      .dadosSnapshot;

  if (
    !snapshot ||
    typeof snapshot !==
      "object" ||
    Array.isArray(
      snapshot,
    )
  ) {
    return {};
  }

  return snapshot;
}

/*
 * ELEGIBILIDADE_LIBERACAO_REPASSE
 *
 * Esta informacao e apenas de leitura.
 * A regra definitiva continua protegida no endpoint
 * PATCH /producao-profissional/:id/liberar.
 */
function calcularValorRecebidoConta(
  conta,
) {
  return (
    conta?.pagamentos ??
    []
  )
    .filter(
      (
        pagamento,
      ) =>
        !pagamento.estornado,
    )
    .reduce(
      (
        total,
        pagamento,
      ) =>
        total +
        Number(
          pagamento.valor ??
          0,
        ),
      0,
    );
}

function obterElegibilidadeLiberacaoRepasse(
  producao,
) {
  const conta =
    producao.contaReceber;

  if (!conta) {
    return {
      contaReceberId:
        null,

      statusContaReceber:
        null,

      valorContaReceber:
        0,

      valorRecebido:
        0,

      contaQuitada:
        false,

      podeLiberar:
        false,

      bloqueio:
        producao.statusRepasse === "CORTESIA"
          ? "CORTESIA_SEM_REPASSE"
          : producao.statusRepasse === "PREVISTO"
            ? "SEM_CONTA_RECEBER"
            : "STATUS_NAO_PREVISTO",
    };
  }

  const valorContaReceber =
    Number(
      conta.valorTotal ??
      0,
    );

  const valorRecebido =
    calcularValorRecebidoConta(
      conta,
    );

  const contaQuitada =
    conta.status ===
      "PAGA" ||
    (
      valorContaReceber >
        0 &&
      valorRecebido >=
        valorContaReceber
    );

  let bloqueio =
    null;

  if (producao.statusRepasse === "CORTESIA") {
    bloqueio = "CORTESIA_SEM_REPASSE";
  }
  else if (
    producao.statusRepasse !==
    "PREVISTO"
  ) {
    bloqueio =
      "STATUS_NAO_PREVISTO";
  }
  else if (
    !contaQuitada
  ) {
    bloqueio =
      "PACIENTE_NAO_QUITOU";
  }

  return {
    contaReceberId:
      conta.id,

    statusContaReceber:
      conta.status,

    valorContaReceber,

    valorRecebido,

    contaQuitada,

    podeLiberar:
      producao.statusRepasse ===
        "PREVISTO" &&
      contaQuitada,

    bloqueio,
  };
}
function serializarProducao(
  producao,
) {
  const snapshot =
    obterSnapshot(
      producao,
    );

  return {
    id:
      producao.id,

    areaSistema:
      producao.areaSistema,

    pacienteId:
      producao.pacienteId,

    pacienteNome:
      producao.pacienteNome,

    profissionalId:
      producao.profissionalId,

    profissionalNome:
      producao.profissionalNome,

    procedimentoId:
      producao.procedimentoId,

    procedimentoNome:
      producao.procedimentoNome,

    origem:
      producao.origem,

    origemRegistroId:
      producao.origemRegistroId,

    quantidade:
      numeroOuNull(
        snapshot.quantidade,
      ),

    valorUnitario:
      numeroOuNull(
        snapshot.valorUnitario,
      ),

    valorTabelaUnitario:
      numeroOuNull(
        snapshot.valorTabelaUnitario,
      ),

    descontoItem:
      numeroOuNull(
        snapshot.descontoItem,
      ),

    acrescimoItem:
      numeroOuNull(
        snapshot.acrescimoItem,
      ),

    denteNumero:
      textoOuNull(
        snapshot.denteNumero,
      ),

    faceDentaria:
      textoOuNull(
        snapshot.faceDentaria,
      ),

    valorTabela:
      Number(
        producao.valorTabela,
      ),

    valorCobrado:
      Number(
        producao.valorCobrado,
      ),

    tipoRepasseAplicado:
      producao
        .tipoRepasseAplicado,

    percentualRepasseAplicado:
      producao
        .percentualRepasseAplicado ===
        null
        ? null
        : Number(
            producao
              .percentualRepasseAplicado,
          ),

    valorFixoRepasseAplicado:
      producao
        .valorFixoRepasseAplicado ===
        null
        ? null
        : Number(
            producao
              .valorFixoRepasseAplicado,
          ),

    baseCalculoRepasseAplicada:
      producao
        .baseCalculoRepasseAplicada,

    valorBaseRepasse:
      Number(
        producao.valorBaseRepasse,
      ),

    valorRepasse:
      Number(
        producao.valorRepasse,
      ),

    /* PRODUCAO_SERIALIZADA_COM_CUSTOS_E_LIQUIDO */
    valorCustosProfissionais:
      Number(
        producao
          .valorCustosProfissionais ??
        0,
      ),

    valorRepasseLiquido:
      Number(
        producao
          .valorRepasseLiquido ??
        producao.valorRepasse ??
        0,
      ),

    statusRepasse:
      producao.statusRepasse,

    cortesia:
      producao.statusRepasse === "CORTESIA",

    liberacaoRepasse:
      obterElegibilidadeLiberacaoRepasse(
        producao,
      ),

    produzidoEm:
      producao.produzidoEm,

    liberadoEm:
      producao.liberadoEm,

    pagoEm:
      producao.pagoEm,

    canceladoEm:
      producao.canceladoEm,

    observacoes:
      producao.observacoes,

    createdAt:
      producao.createdAt,

    updatedAt:
      producao.updatedAt,
  };
}

function validarUsuario(
  usuario,
) {
  if (
    !usuario ||
    !usuario.id ||
    !usuario.perfil
  ) {
    throw criarErro(
      "Usuario autenticado invalido.",
      401,
    );
  }

  if (
    ![
      "ADMIN",
      "FINANCEIRO",
      "PROFISSIONAL",
    ].includes(
      usuario.perfil,
    )
  ) {
    throw criarErro(
      "Seu perfil nao possui acesso a producao profissional.",
      403,
    );
  }
}

export async function listarProducoesProfissionais({
  usuario,
  areaAtiva,
  filtros = {},
}) {
  validarUsuario(
    usuario,
  );

  const areaSistema =
    normalizarArea(
      areaAtiva,
    );

  const pagina =
    normalizarInteiro(
      filtros.pagina,
      {
        nome:
          "Pagina",

        padrao:
          1,

        minimo:
          1,

        maximo:
          100000,
      },
    );

  const limite =
    normalizarInteiro(
      filtros.limite,
      {
        nome:
          "Limite",

        padrao:
          30,

        minimo:
          1,

        maximo:
          100,
      },
    );

  const status =
    normalizarStatus(
      filtros.status,
    );

  const origem =
    normalizarOrigem(
      filtros.origem,
      areaSistema,
    );

  const busca =
    textoOuNull(
      filtros.busca,
    );

  const dataInicio =
    converterDataInicio(
      filtros.dataInicio,
    );

  const dataFimExclusiva =
    converterDataFimExclusiva(
      filtros.dataFim,
    );

  if (
    dataInicio &&
    dataFimExclusiva &&
    dataInicio >=
      dataFimExclusiva
  ) {
    throw criarErro(
      "A data inicial nao pode ser maior que a data final.",
    );
  }

  const profissionalId =
    obterProfissionalEfetivo({
      usuario,

      profissionalIdInformado:
        filtros.profissionalId,
    });

  const where = {
    areaSistema,
  };

  if (
    profissionalId
  ) {
    where.profissionalId =
      profissionalId;
  }

  if (
    status
  ) {
    where.statusRepasse =
      status;
  }

  if (
    origem
  ) {
    where.origem =
      origem;
  }

  if (
    dataInicio ||
    dataFimExclusiva
  ) {
    where.produzidoEm = {};

    if (
      dataInicio
    ) {
      where.produzidoEm.gte =
        dataInicio;
    }

    if (
      dataFimExclusiva
    ) {
      where.produzidoEm.lt =
        dataFimExclusiva;
    }
  }

  // Busca sem acento em memória (varredura 10), abaixo.
  const skip =
    (
      pagina -
      1
    ) *
    limite;

  let total;
  let producoes;
  let totais;
  let totaisPorStatus;
  if (busca) {
    const encontradas = await prisma.producaoProfissional.findMany({
      where,
      include: { contaReceber: { include: { pagamentos: true } } },
      orderBy: [{ produzidoEm: "desc" }, { createdAt: "desc" }],
    });
    const filtradas = filtrarPorBuscaSemAcento(encontradas, busca, [
      "pacienteNome", "profissionalNome", "procedimentoNome",
    ]);
    total = filtradas.length;
    producoes = filtradas.slice(skip, skip + limite);
    // Totais líquidos sem canceladas (varredura 13), centavos exatos.
    const resumoBusca = resumirTotaisProducao(filtradas);
    totais = { _sum: resumoBusca };
    const grupos = new Map();
    for (const item of filtradas) {
      const grupo = grupos.get(item.statusRepasse) || {
        statusRepasse: item.statusRepasse,
        _count: { _all: 0 },
        _sum: {
          valorTabela: 0, valorCobrado: 0, valorRepasse: 0,
          valorCustosProfissionais: 0, valorRepasseLiquido: 0,
        },
      };
      grupo._count._all += 1;
      for (const campo of CAMPOS_TOTAIS_PRODUCAO) {
        grupo._sum[campo] = deCentavos(
          (paraCentavos(grupo._sum[campo]) ?? 0) + (paraCentavos(item[campo]) ?? 0),
        );
      }
      grupos.set(item.statusRepasse, grupo);
    }
    totaisPorStatus = [...grupos.values()];
  } else {
  [
    total,
    producoes,
    totais,
    totaisPorStatus,
  ] =
    await prisma.$transaction([
      prisma.producaoProfissional.count({
        where,
      }),

      prisma.producaoProfissional.findMany({
        where,

        include: {
          contaReceber: {
            include: {
              pagamentos:
                true,
            },
          },
        },

        orderBy: [
          {
            produzidoEm:
              "desc",
          },
          {
            createdAt:
              "desc",
          },
        ],

        skip,

        take:
          limite,
      }),

      prisma.producaoProfissional.aggregate({
        // Totais de dinheiro excluem CANCELADO e CORTESIA
        // (varreduras 13/18); a lista e a paginação continuam
        // mostrando todos os registros do filtro, e canceladas/
        // cortesias vêm separadas no groupBy abaixo. Se o filtro
        // já é um status, ele manda (where.statusRepasse).
        where: where.statusRepasse
          ? where
          : { ...where, statusRepasse: { notIn: ["CANCELADO", "CORTESIA"] } },

        _sum: {
          valorTabela:
            true,

          valorCobrado:
            true,

          valorRepasse:
            true,

          valorCustosProfissionais:
            true,

          valorRepasseLiquido:
            true,
        },
      }),

      prisma.producaoProfissional.groupBy({
        by: [
          "statusRepasse",
        ],

        where,

        _count: {
          _all:
            true,
        },

        _sum: {
          valorTabela:
            true,

          valorCobrado:
            true,

          valorRepasse:
            true,

          valorCustosProfissionais:
            true,

          valorRepasseLiquido:
            true,
        },
      }),
    ]);
  }

  // Legado reaproveitado orçamento/plano+evolução sem
  // contaReceberId: a tela mostra a conta real resolvida pelo
  // snapshot, nunca "Sem conta vinculada" com cobrança existente.
  producoes = await resolverContasProducoesSemVinculo(prisma, producoes);

  const porStatus = Object.fromEntries(
    [...STATUS_REPASSE_PERMITIDOS].map((statusRepasse) => [
      statusRepasse,
      {
        quantidade: 0,
        valorTabela: 0,
        valorCobrado: 0,
        valorRepasse: 0,
        valorCustosProfissionais: 0,
        valorRepasseLiquido: 0,
      },
    ]),
  );
  for (const grupo of totaisPorStatus) {
    if (!porStatus[grupo.statusRepasse]) continue;
    porStatus[grupo.statusRepasse] = {
      quantidade: grupo._count._all,
      ...Object.fromEntries(
        CAMPOS_TOTAIS_PRODUCAO.map((campo) => [
          campo,
          deCentavos(paraCentavos(grupo._sum[campo]) ?? 0),
        ]),
      ),
    };
  }
  const cancelados = porStatus.CANCELADO;
  const cortesias = porStatus.CORTESIA;

  return {
    filtrosAplicados: {
      areaSistema,

      profissionalId:
        profissionalId ||
        null,

      status:
        status ||
        null,

      origem:
        origem ||
        null,

      busca:
        busca ||
        null,

      dataInicio:
        filtros.dataInicio ||
        null,

      dataFim:
        filtros.dataFim ||
        null,
    },

    resumo: {
      // Quantidade: concluídas válidas, incluindo cortesia;
      // dinheiro: sem canceladas nem cortesias (varreduras 13/18).
      // Com filtro de status, quantidade é a do filtro.
      quantidade: status
        ? total
        : total - cancelados.quantidade,

      quantidadeRegistros:
        total,

      cancelados,

      cortesias,

      definicaoTotais:
        "Totais de dinheiro excluem produções canceladas e cortesias (valor zero, sem repasse); canceladas e cortesias aparecem separadas, e a quantidade inclui as cortesias concluídas.",

      valorTabela:
        Number(
          totais
            ._sum
            .valorTabela ||
          0,
        ),

      valorCobrado:
        Number(
          totais
            ._sum
            .valorCobrado ||
          0,
        ),

      valorRepasse:
        Number(
          totais
            ._sum
            .valorRepasse ||
          0,
        ),

      /* RESUMO_PRODUCAO_COM_CUSTOS_E_LIQUIDO */
      valorCustosProfissionais:
        Number(
          totais
            ._sum
            .valorCustosProfissionais ||
          0,
        ),

      valorRepasseLiquido:
        Number(
          totais
            ._sum
            .valorRepasseLiquido ||
          0,
        ),

      porStatus,

      // Total "em fechamento" (varredura 7): pendente de liberação
      // (PREVISTO) + liberado para fechar (LIBERADO). Ex.: 330+400=730.
      // EM_FECHAMENTO já está num fechamento e vai separado.
      emFechamento: {
        quantidade:
          porStatus.PREVISTO.quantidade + porStatus.LIBERADO.quantidade,
        valorRepasse:
          porStatus.PREVISTO.valorRepasse + porStatus.LIBERADO.valorRepasse,
        valorRepasseLiquido:
          porStatus.PREVISTO.valorRepasseLiquido +
          porStatus.LIBERADO.valorRepasseLiquido,
        pendenteLiberacao: porStatus.PREVISTO,
        liberadoParaFechamento: porStatus.LIBERADO,
        jaEmFechamento: porStatus.EM_FECHAMENTO,
        definicao:
          "Em fechamento = pendente de liberação (PREVISTO) + liberado para fechar (LIBERADO).",
      },
    },

    paginacao: {
      pagina,

      limite,

      total,

      totalPaginas:
        total ===
        0
          ? 0
          : Math.ceil(
              total /
              limite,
            ),
    },

    producoes:
      producoes.map(
        serializarProducao,
      ),
  };
}

export async function listarOpcoesProducoesProfissionais({
  usuario,
  areaAtiva,
}) {
  validarUsuario(
    usuario,
  );

  const areaSistema =
    normalizarArea(
      areaAtiva,
    );

  const status = [
    "PREVISTO",
    "LIBERADO",
    "EM_FECHAMENTO",
    "COMPENSADO",
    "PAGO",
    "CANCELADO",
    "CORTESIA",
  ];

  const origens = origensProducaoDaArea(areaSistema);

  if (
    usuario.perfil ===
    "PROFISSIONAL"
  ) {
    return {
      profissionais: [
        {
          id:
            usuario.id,

          nome:
            usuario.nome,
        },
      ],

      status,

      origens,
    };
  }

  const profissionais =
    await prisma.usuario.findMany({
      // Quem produz nem sempre tem perfil PROFISSIONAL: a dona da
      // clínica costuma ser ADMIN e também produz/recebe repasse.
      // Regra única (varredura 8): ativo + ADMIN/PROFISSIONAL + área
      // ou legado sem áreas; sem login também produz/seleciona.
      where: whereProfissionaisDaArea(areaSistema),

      select: {
        id: true,
        nome: true,
        email: true,
        profissao: true,
        acessoSistema: true,
      },

      orderBy: {
        nome:
          "asc",
      },
    });

  // Demo/teste nunca é o primeiro destaque do seletor do fechamento
  // (varredura 9: parecia pré-selecionado); continua selecionável.
  const profissionaisOrdenados = [...profissionais]
    .map((profissional) => ({
      ...profissional,
      ehDemo: ehProfissionalDemo(profissional),
      semLogin: profissional.acessoSistema === false,
    }))
    .sort((a, b) =>
      a.ehDemo === b.ehDemo
        ? a.nome.localeCompare(b.nome, "pt-BR")
        : a.ehDemo
          ? 1
          : -1,
    );

  return {
    profissionais: profissionaisOrdenados,

    status,

    origens,
  };
}