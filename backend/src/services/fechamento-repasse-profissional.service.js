import prisma from "../lib/prisma.js";
import { deCentavos, paraCentavos } from "../utils/dinheiro.js";
import { obterAreaAtivaContexto } from "../lib/contexto-area-requisicao.js";
import { ROTULO_AREA, areaUnicaProducoes } from "./cobranca-unica.service.js";
import { resolverContaDaProducao } from "./gestao-repasse-profissional.service.js";

// Varredura 5: fechamento é POR ÁREA. Antes as produções não eram
// filtradas por área e a ContaPagar nascia sem areaSistema (default
// ODONTOLOGIA do schema / área ativa da tela), então repasse de
// Harmonização caía em Odontologia e misturava o DRE. Agora: área
// obrigatória (parâmetro ou ambiente ativo), produções/saldo/número
// só daquela área e conta gerada na área das produções.
export function resolverAreaFechamentoRepasse(areaInformada) {
  const informada = String(areaInformada ?? "").trim().toUpperCase() || null;
  const ativa = obterAreaAtivaContexto();
  const area = informada || ativa;
  if (area !== "HARMONIZACAO" && area !== "ODONTOLOGIA") {
    throw criarErro(
      "Informe a área do fechamento de repasse (Odontologia ou Harmonização).",
      422,
      "AREA_FECHAMENTO_REPASSE_OBRIGATORIA",
    );
  }
  if (ativa && area !== ativa) {
    throw criarErro(
      `O fechamento de ${ROTULO_AREA[area]} precisa ser feito com o ambiente de ${ROTULO_AREA[area]} ativo, para a conta a pagar nascer na área certa.`,
      422,
      "AREA_FECHAMENTO_DIFERENTE_DA_ATIVA",
    );
  }
  return area;
}


// Categoria financeira do repasse (varredura 6): conta a pagar do
// fechamento nasce categorizada, nunca "Sem categoria" no DRE.
// Reaproveita categoria de repasse existente (qualquer área/Ambas);
// cria compartilhada se não houver. Exportada para teste.
export const NOME_CATEGORIA_REPASSE = "Repasse profissional";
export async function garantirCategoriaRepasse(tx) {
  if (!tx?.categoriaFinanceira?.findFirst) return null;
  const existente = await tx.categoriaFinanceira.findFirst({
    where: {
      nome: { contains: "repasse", mode: "insensitive" },
      tipo: "DESPESA",
    },
    orderBy: [{ areaSistema: "asc" }, { createdAt: "asc" }],
    select: { id: true, ativa: true },
  }).catch(() => null);
  if (existente) {
    if (!existente.ativa && tx.categoriaFinanceira.update) {
      await tx.categoriaFinanceira.update({
        where: { id: existente.id },
        data: { ativa: true },
      }).catch(() => null);
    }
    return existente.id;
  }
  const criada = await tx.categoriaFinanceira.create({
    data: {
      nome: NOME_CATEGORIA_REPASSE,
      descricao: "Repasses a profissionais gerados automaticamente pelo fechamento de repasse.",
      tipo: "DESPESA",
      natureza: "FOLHA",
      ativa: true,
      areaSistema: null,
    },
    select: { id: true },
  });
  return criada.id;
}

const PERFIS_GESTAO_REPASSE =
  new Set([
    "ADMIN",
    "FINANCEIRO",
  ]);

function criarErro(
  mensagem,
  statusCode = 400,
  codigo = null,
) {
  const error =
    new Error(
      mensagem,
    );

  error.statusCode =
    statusCode;

  error.codigo =
    codigo;

  return error;
}

function exigirPermissao(
  usuario,
  acao = "fechar repasses profissionais",
) {
  const perfil =
    String(
      usuario?.perfil ??
      "",
    ).toUpperCase();

  if (
    !PERFIS_GESTAO_REPASSE.has(
      perfil,
    )
  ) {
    throw criarErro(
      `Seu perfil não possui permissão para ${acao}.`,
      403,
      "PERFIL_SEM_PERMISSAO",
    );
  }
}

function formatarBRLCentavos(centavos) {
  return deCentavos(centavos).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

function textoOpcional(
  valor,
) {
  const texto =
    String(
      valor ??
      "",
    ).trim();

  return texto ||
    null;
}

function decimalParaCentavos(valor) {
  return paraCentavos(valor ?? 0) ?? 0;
}

function centavosParaNumero(
  valor,
) {
  return (
    Number(
      valor ??
      0,
    ) /
    100
  );
}

function converterDataPeriodo(
  valor,
  campo,
  finalDoDia,
) {
  const texto =
    textoOpcional(
      valor,
    );

  if (!texto) {
    throw criarErro(
      `${campo} é obrigatória.`,
      400,
      "PERIODO_OBRIGATORIO",
    );
  }

  let data;

  if (
    /^\d{4}-\d{2}-\d{2}$/.test(
      texto,
    )
  ) {
    data =
      new Date(
        `${texto}T${
          finalDoDia
            ? "23:59:59.999"
            : "00:00:00.000"
        }Z`,
      );
  }
  else {
    data =
      new Date(
        texto,
      );
  }

  if (
    Number.isNaN(
      data.getTime(),
    )
  ) {
    throw criarErro(
      `${campo} é inválida.`,
      400,
      "PERIODO_INVALIDO",
    );
  }

  return data;
}

function normalizarPeriodo({
  dataInicio,
  dataFim,
}) {
  const inicio =
    converterDataPeriodo(
      dataInicio,
      "A data inicial",
      false,
    );

  const fim =
    converterDataPeriodo(
      dataFim,
      "A data final",
      true,
    );

  if (
    inicio.getTime() >
    fim.getTime()
  ) {
    throw criarErro(
      "A data inicial não pode ser posterior à data final.",
      400,
      "PERIODO_INVALIDO",
    );
  }

  return {
    inicio,
    fim,
  };
}

/*
 * VENCIMENTO_CONTA_PAGAR_REPASSE
 *
 * O vencimento somente e obrigatorio quando o fechamento
 * resultar em valor efetivamente devido ao profissional.
 */
function converterVencimentoRepasse(
  valor,
) {
  const texto =
    textoOpcional(
      valor,
    );

  if (!texto) {
    throw criarErro(
      "Informe o vencimento do repasse profissional.",
      400,
      "VENCIMENTO_REPASSE_OBRIGATORIO",
    );
  }

  let data;

  if (
    /^\d{4}-\d{2}-\d{2}$/.test(
      texto,
    )
  ) {
    /*
     * Meio-dia UTC evita que o calendario visual recue
     * um dia em fusos brasileiros.
     */
    data =
      new Date(
        `${texto}T12:00:00.000Z`,
      );
  }
  else {
    data =
      new Date(
        texto,
      );
  }

  if (
    Number.isNaN(
      data.getTime(),
    )
  ) {
    throw criarErro(
      "O vencimento do repasse e invalido.",
      400,
      "VENCIMENTO_REPASSE_INVALIDO",
    );
  }

  return data;
}

function valorRecebidoConta(producao) {
  return (producao.contaReceber?.pagamentos ?? [])
    .filter((pagamento) => !pagamento.estornado)
    .reduce((total, pagamento) => total + Number(pagamento.valor ?? 0), 0);
}

function serializarProducao(
  producao,
) {
  const recebido = valorRecebidoConta(producao);
  const valorConta = Number(producao.contaReceber?.valorTotal ?? 0);
  return {
    id:
      producao.id,

    pacienteId:
      producao.pacienteId,

    pacienteNome:
      producao.pacienteNome,

    procedimentoId:
      producao.procedimentoId,

    procedimentoNome:
      producao.procedimentoNome,

    produzidoEm:
      producao.produzidoEm,

    liberadoEm:
      producao.liberadoEm,

    valorCobrado:
      Number(
        producao.valorCobrado ??
        0,
      ),

    valorRepasse:
      Number(
        producao.valorRepasse ??
        0,
      ),

    valorCustosProfissionais:
      Number(
        producao.valorCustosProfissionais ??
        0,
      ),

    valorRepasseLiquido:
      Number(
        producao.valorRepasseLiquido ??
        0,
      ),

    // Rastreio item a item: evolucao/item do plano -> conta a
    // receber do paciente -> producao/repasse.
    origem: producao.origem ?? null,
    origemRegistroId: producao.origemRegistroId ?? null,
    areaSistema: producao.areaSistema ?? null,
    statusRepasse: producao.statusRepasse ?? null,
    fechamentoRepasseId: producao.fechamentoRepasseId ?? null,
    valorTabela: Number(producao.valorTabela ?? 0),
    tipoRepasseAplicado: producao.tipoRepasseAplicado ?? null,
    percentualRepasseAplicado:
      producao.percentualRepasseAplicado == null
        ? null
        : Number(producao.percentualRepasseAplicado),
    valorFixoRepasseAplicado:
      producao.valorFixoRepasseAplicado == null
        ? null
        : Number(producao.valorFixoRepasseAplicado),
    baseCalculoRepasseAplicada:
      producao.baseCalculoRepasseAplicada ?? null,
    valorBaseRepasse: Number(producao.valorBaseRepasse ?? 0),
    contaReceber: producao.contaReceber
      ? {
          id: producao.contaReceber.id,
          status: producao.contaReceber.status,
          valorTotal: valorConta,
          valorRecebido: Number(recebido.toFixed(2)),
          // Conta cancelada: saldo aberto 0 (varredura 17).
          saldo: producao.contaReceber.status === "CANCELADA"
            ? 0
            : Number(Math.max(0, valorConta - recebido).toFixed(2)),
          quitada:
            producao.contaReceber.status === "PAGA" ||
            (valorConta > 0 && recebido >= valorConta),
        }
      : null,
  };
}

/*
 * MOTIVO_EXCLUSAO_REPASSE
 *
 * Por que uma producao do periodo NAO entra neste fechamento.
 * Exportado para teste; a tela mostra o motivo item a item.
 */
export function motivoExclusaoRepasse(producao, { inicio, fim }) {
  const liberadoEm = producao.liberadoEm
    ? new Date(producao.liberadoEm)
    : null;
  const liberadoNoPeriodo =
    liberadoEm && liberadoEm >= inicio && liberadoEm <= fim;
  const conta = producao.contaReceber;
  const recebido = valorRecebidoConta(producao);
  const valorConta = Number(conta?.valorTotal ?? 0);
  const quitada =
    conta &&
    (conta.status === "PAGA" ||
      (valorConta > 0 && recebido >= valorConta));

  if (producao.statusRepasse === "CANCELADO") {
    return {
      codigo: "CANCELADO",
      motivo: "Produção cancelada; não gera repasse.",
    };
  }
  if (producao.statusRepasse === "CORTESIA") {
    return {
      codigo: "CORTESIA",
      motivo: "Cortesia (valor zero, sem conta a receber); não gera repasse.",
    };
  }
  if (producao.statusRepasse === "PAGO") {
    return {
      codigo: "JA_PAGO",
      motivo: "Repasse já pago em fechamento anterior.",
    };
  }
  if (
    producao.statusRepasse === "EM_FECHAMENTO" ||
    producao.statusRepasse === "COMPENSADO" ||
    producao.fechamentoRepasseId
  ) {
    return {
      codigo: "JA_EM_FECHAMENTO",
      motivo: "Já entrou em outro fechamento de repasse.",
    };
  }
  if (producao.statusRepasse === "LIBERADO" && !liberadoNoPeriodo) {
    return {
      codigo: "LIBERADO_FORA_DO_PERIODO",
      motivo:
        "Liberado fora do período escolhido; entra no fechamento do período da liberação.",
    };
  }
  if (producao.statusRepasse === "PREVISTO" && !conta) {
    return {
      codigo: "SEM_CONTA_RECEBER",
      motivo:
        "Sem conta a receber vinculada; feche o procedimento financeiramente para gerar a cobrança.",
    };
  }
  if (producao.statusRepasse === "PREVISTO" && !quitada) {
    return {
      codigo: "PACIENTE_NAO_QUITOU",
      motivo: `Paciente ainda não quitou a conta (recebido ${recebido.toFixed(2)} de ${valorConta.toFixed(2)}); o repasse só libera após a quitação integral.`,
    };
  }
  if (producao.statusRepasse === "PREVISTO" && quitada) {
    return {
      codigo: "AGUARDANDO_LIBERACAO",
      motivo:
        "Conta do paciente quitada, mas o repasse ainda não foi liberado na lista de produções.",
    };
  }
  return {
    codigo: "NAO_ELEGIVEL",
    motivo: `Status ${producao.statusRepasse} não entra neste fechamento.`,
  };
}

async function buscarProfissional(
  cliente,
  profissionalId,
) {
  const id =
    textoOpcional(
      profissionalId,
    );

  if (!id) {
    throw criarErro(
      "O profissional é obrigatório.",
      400,
      "PROFISSIONAL_OBRIGATORIO",
    );
  }

  const profissional =
    await cliente.usuario.findFirst({
      where: {
        id,

        // Quem produz nem sempre é PROFISSIONAL: ADMIN (dona da
        // clínica) também produz, libera e fecha repasse. Exigir só
        // PROFISSIONAL fazia a simulação responder "Profissional
        // ativo não encontrado" para profissional ativo de verdade.
        perfil: {
          in: ["PROFISSIONAL", "ADMIN"],
        },

        ativo:
          true,
      },

      select: {
        id:
          true,

        nome:
          true,

        email:
          true,

        profissao:
          true,
      },
    });

  if (!profissional) {
    throw criarErro(
      "Profissional ativo não encontrado. Confira se o profissional está ativo no cadastro da equipe.",
      404,
      "PROFISSIONAL_NAO_ENCONTRADO",
    );
  }

  return profissional;
}

async function buscarSaldoAnterior(
  cliente,
  profissionalId,
  areaSistema,
) {
  const anterior =
    await cliente
      .fechamentoRepasseProfissional
      .findFirst({
        where: {
          profissionalId,

          // Saldo transportado é da área: negativo de Harmonização
          // não abate repasse de Odontologia (e vice-versa).
          // Legado sem área (pré-varredura 5) entra como candidato e
          // só é usado se as produções dele forem todas desta área.
          OR: [{ areaSistema }, { areaSistema: null }],

          status: {
            not:
              "CANCELADO",
          },
        },

        orderBy: {
          numero:
            "desc",
        },

        select: {
          id:
            true,

          numero:
            true,

          status:
            true,

          saldoTransportado:
            true,

          fechadoEm:
            true,

          areaSistema: true,

          producoes: { select: { areaSistema: true } },
        },
      });

  const areaAnterior = anterior
    ? anterior.areaSistema ??
      (() => {
        try {
          return areaUnicaProducoes(anterior.producoes || []);
        } catch {
          return null; // legado misto: saldo não é alocado a nenhuma área
        }
      })()
    : null;
  const anteriorDaArea =
    anterior && areaAnterior === areaSistema ? anterior : null;

  return {
    fechamentoAnterior:
      anteriorDaArea,

    saldoAnteriorCentavos:
      anteriorDaArea
        ? decimalParaCentavos(
            anteriorDaArea
              .saldoTransportado,
          )
        : 0,
  };
}

const SELECT_PRODUCAO_REPASSE = {
  id: true,
  pacienteId: true,
  pacienteNome: true,
  procedimentoId: true,
  procedimentoNome: true,
  produzidoEm: true,
  liberadoEm: true,
  valorCobrado: true,
  valorRepasse: true,
  valorCustosProfissionais: true,
  valorRepasseLiquido: true,
  statusRepasse: true,
  fechamentoRepasseId: true,
  origem: true,
  origemRegistroId: true,
  areaSistema: true,
  valorTabela: true,
  tipoRepasseAplicado: true,
  percentualRepasseAplicado: true,
  valorFixoRepasseAplicado: true,
  baseCalculoRepasseAplicada: true,
  valorBaseRepasse: true,
  contaReceber: {
    select: {
      id: true,
      status: true,
      valorTotal: true,
      pagamentos: {
        select: { valor: true, estornado: true },
      },
    },
  },
};

async function buscarProducoesDoPeriodo(
  cliente,
  {
    profissionalId,
    inicio,
    fim,
    areaSistema,
  },
) {
  /*
   * Candidatas do fechamento: produzidas no periodo OU liberadas
   * no periodo. As elegiveis (LIBERADO, sem fechamento, liberadas
   * no periodo) entram; as demais sao listadas como excluidas com
   * o motivo, em vez de simplesmente sumirem da simulacao.
   */
  const candidatas = await cliente.producaoProfissional.findMany({
    where: {
      profissionalId,
      areaSistema,
      OR: [
        { produzidoEm: { gte: inicio, lte: fim } },
        { liberadoEm: { gte: inicio, lte: fim } },
      ],
    },
    orderBy: [
      { liberadoEm: "asc" },
      { produzidoEm: "asc" },
      { id: "asc" },
    ],
    select: SELECT_PRODUCAO_REPASSE,
  });

  const elegiveis = candidatas.filter(
    (producao) =>
      producao.statusRepasse === "LIBERADO" &&
      !producao.fechamentoRepasseId &&
      producao.liberadoEm &&
      new Date(producao.liberadoEm) >= inicio &&
      new Date(producao.liberadoEm) <= fim,
  );
  const idsElegiveis = new Set(elegiveis.map((producao) => producao.id));
  const excluidas = candidatas.filter(
    (producao) => !idsElegiveis.has(producao.id),
  );

  return { elegiveis, excluidas };
}

function calcularProducoes(
  producoes,
) {
  let brutoCentavos =
    0;

  let custosCentavos =
    0;

  let liquidoCentavos =
    0;

  for (
    const producao of
    producoes
  ) {
    brutoCentavos +=
      decimalParaCentavos(
        producao.valorRepasse,
      );

    custosCentavos +=
      decimalParaCentavos(
        producao
          .valorCustosProfissionais,
      );

    liquidoCentavos +=
      decimalParaCentavos(
        producao
          .valorRepasseLiquido,
      );
  }

  return {
    brutoCentavos,
    custosCentavos,
    liquidoCentavos,
  };
}

async function montarSimulacao(
  cliente,
  {
    profissionalId,
    dataInicio,
    dataFim,
    areaSistema,
  },
) {
  const profissional =
    await buscarProfissional(
      cliente,
      profissionalId,
    );

  const {
    inicio,
    fim,
  } =
    normalizarPeriodo({
      dataInicio,
      dataFim,
    });

  const [
    producoesDoPeriodo,
    saldo,
  ] =
    await Promise.all([
      buscarProducoesDoPeriodo(
        cliente,
        {
          profissionalId:
            profissional.id,

          inicio,
          fim,
          areaSistema,
        },
      ),

      buscarSaldoAnterior(
        cliente,
        profissional.id,
        areaSistema,
      ),
    ]);

  const producoes =
    producoesDoPeriodo.elegiveis;

  const valores =
    calcularProducoes(
      producoes,
    );

  const saldoFechamentoCentavos =
    saldo
      .saldoAnteriorCentavos +
    valores
      .liquidoCentavos;

  const valorPagarCentavos =
    Math.max(
      saldoFechamentoCentavos,
      0,
    );

  const saldoTransportadoCentavos =
    Math.min(
      saldoFechamentoCentavos,
      0,
    );

  return {
    profissional: {
      id:
        profissional.id,

      nome:
        profissional.nome,

      email:
        profissional.email,

      profissao:
        profissional.profissao,
    },

    areaSistema,

    periodo: {
      inicio,
      fim,
    },

    fechamentoAnterior:
      saldo
        .fechamentoAnterior
        ? {
            id:
              saldo
                .fechamentoAnterior
                .id,

            numero:
              saldo
                .fechamentoAnterior
                .numero,

            status:
              saldo
                .fechamentoAnterior
                .status,

            fechadoEm:
              saldo
                .fechamentoAnterior
                .fechadoEm,
          }
        : null,

    quantidadeProducoes:
      producoes.length,

    valorRepasseBruto:
      centavosParaNumero(
        valores.brutoCentavos,
      ),

    valorCustosProfissionais:
      centavosParaNumero(
        valores.custosCentavos,
      ),

    valorLiquidoPeriodo:
      centavosParaNumero(
        valores.liquidoCentavos,
      ),

    saldoAnterior:
      centavosParaNumero(
        saldo
          .saldoAnteriorCentavos,
      ),

    saldoFechamento:
      centavosParaNumero(
        saldoFechamentoCentavos,
      ),

    valorPagar:
      centavosParaNumero(
        valorPagarCentavos,
      ),

    saldoTransportado:
      centavosParaNumero(
        saldoTransportadoCentavos,
      ),

    geraContaPagar:
      valorPagarCentavos >
      0,

    podeFechar:
      producoes.length >
      0,

    producoes:
      producoes.map(
        serializarProducao,
      ),

    quantidadeExcluidas:
      producoesDoPeriodo.excluidas.length,

    producoesExcluidas:
      producoesDoPeriodo.excluidas.map(
        (producao) => ({
          ...serializarProducao(producao),
          ...motivoExclusaoRepasse(producao, { inicio, fim }),
        }),
      ),

    _interno: {
      idsProducoes:
        producoes.map(
          (
            producao,
          ) =>
            producao.id,
        ),

      valorPagarCentavos,
    },
  };
}

function retirarInterno(
  simulacao,
) {
  const {
    _interno,
    ...resultado
  } =
    simulacao;

  return resultado;
}

/*
 * SIMULACAO_FECHAMENTO_REPASSE
 *
 * Operacao somente leitura.
 */
export async function simularFechamentoRepasseProfissional({
  profissionalId,
  dataInicio,
  dataFim,
  areaSistema = null,
  usuario,
  cliente = prisma,
}) {
  exigirPermissao(
    usuario,
  );

  const simulacao =
    await montarSimulacao(
      cliente,
      {
        profissionalId,
        dataInicio,
        dataFim,
        areaSistema: resolverAreaFechamentoRepasse(areaSistema),
      },
    );

  return retirarInterno(
    simulacao,
  );
}

/*
 * FECHAMENTO_REPASSE_ATOMICO
 *
 * Somente producoes LIBERADO e ainda sem fechamento.
 *
 * CONTA_PAGAR_REPASSE_PROFISSIONAL
 *
 * Fechamento positivo:
 * - producoes -> EM_FECHAMENTO;
 * - cria exatamente uma ContaPagar;
 * - cria exatamente uma ParcelaPagar;
 * - origem REPASSE_PROFISSIONAL;
 * - permanece aguardando pagamento.
 *
 * Fechamento zero ou negativo:
 * - producoes -> COMPENSADO;
 * - nao cria ContaPagar;
 * - saldo negativo e transportado.
 *
 * Nenhum PagamentoPagar e criado aqui.
 * PAGO somente sera aplicado depois da quitacao da conta.
 */
export async function fecharRepasseProfissional({
  profissionalId,
  dataInicio,
  dataFim,
  areaSistema = null,
  vencimento = null,
  observacoes = null,
  usuario,
  cliente = prisma,
}) {
  exigirPermissao(
    usuario,
  );

  try {
    return await cliente.$transaction(
      async (
        transaction,
      ) => {
        const simulacao =
          await montarSimulacao(
            transaction,
            {
              profissionalId,
              dataInicio,
              dataFim,
              areaSistema: resolverAreaFechamentoRepasse(areaSistema),
            },
          );

        if (
          !simulacao.podeFechar
        ) {
          throw criarErro(
            "Não existem produções liberadas e disponíveis para este profissional no período informado.",
            409,
            "SEM_PRODUCOES_LIBERADAS",
          );
        }

        const vencimentoContaPagar =
          simulacao
            ._interno
            .valorPagarCentavos >
          0
            ? converterVencimentoRepasse(
                vencimento,
              )
            : null;

        const maiorNumero =
          await transaction
            .fechamentoRepasseProfissional
            .aggregate({
              where: {
                profissionalId:
                  simulacao
                    .profissional
                    .id,
                areaSistema: simulacao.areaSistema,
              },

              _max: {
                numero:
                  true,
              },
            });

        const numero =
          Number(
            maiorNumero
              ?._max
              ?.numero ??
            0,
          ) +
          1;

        const agora =
          new Date();

        const status =
          simulacao
            ._interno
            .valorPagarCentavos >
          0
            ? "AGUARDANDO_PAGAMENTO"
            : "LIQUIDADO";

        /*
         * CICLO_VIDA_FECHAMENTO_REPASSE
         *
         * Fechamento positivo:
         * LIBERADO -> EM_FECHAMENTO
         *
         * Fechamento zero ou negativo:
         * LIBERADO -> COMPENSADO
         *
         * PAGO somente sera aplicado quando a futura
         * ContaPagar do fechamento positivo estiver quitada.
         */
        const statusProducaoFechamento =
          status ===
          "AGUARDANDO_PAGAMENTO"
            ? "EM_FECHAMENTO"
            : "COMPENSADO";

        const itensSnapshot =
          simulacao
            .producoes
            .map(
              (
                producao,
              ) => ({
                producaoId:
                  producao.id,

                pacienteId:
                  producao.pacienteId,

                pacienteNome:
                  producao.pacienteNome,

                procedimentoId:
                  producao.procedimentoId,

                procedimentoNome:
                  producao.procedimentoNome,

                produzidoEm:
                  producao.produzidoEm,

                liberadoEm:
                  producao.liberadoEm,

                valorCobrado:
                  producao.valorCobrado,

                valorRepasse:
                  producao.valorRepasse,

                valorCustosProfissionais:
                  producao
                    .valorCustosProfissionais,

                valorRepasseLiquido:
                  producao
                    .valorRepasseLiquido,

                origem:
                  producao.origem,

                origemRegistroId:
                  producao.origemRegistroId,

                areaSistema:
                  producao.areaSistema,

                tipoRepasseAplicado:
                  producao.tipoRepasseAplicado,

                percentualRepasseAplicado:
                  producao.percentualRepasseAplicado,

                valorFixoRepasseAplicado:
                  producao.valorFixoRepasseAplicado,

                baseCalculoRepasseAplicada:
                  producao.baseCalculoRepasseAplicada,

                valorBaseRepasse:
                  producao.valorBaseRepasse,

                contaReceber:
                  producao.contaReceber,
              }),
            );

        const fechamento =
          await transaction
            .fechamentoRepasseProfissional
            .create({
              data: {
                numero,

                areaSistema: simulacao.areaSistema,

                profissionalId:
                  simulacao
                    .profissional
                    .id,

                profissionalNome:
                  simulacao
                    .profissional
                    .nome,

                periodoInicio:
                  simulacao
                    .periodo
                    .inicio,

                periodoFim:
                  simulacao
                    .periodo
                    .fim,

                quantidadeProducoes:
                  simulacao
                    .quantidadeProducoes,

                valorRepasseBruto:
                  simulacao
                    .valorRepasseBruto,

                valorCustosProfissionais:
                  simulacao
                    .valorCustosProfissionais,

                valorLiquidoPeriodo:
                  simulacao
                    .valorLiquidoPeriodo,

                saldoAnterior:
                  simulacao
                    .saldoAnterior,

                saldoFechamento:
                  simulacao
                    .saldoFechamento,

                valorPagar:
                  simulacao
                    .valorPagar,

                saldoTransportado:
                  simulacao
                    .saldoTransportado,

                status,

                fechadoEm:
                  agora,

                liquidadoEm:
                  status ===
                  "LIQUIDADO"
                    ? agora
                    : null,

                fechadoPorId:
                  textoOpcional(
                    usuario?.id,
                  ),

                fechadoPorNome:
                  textoOpcional(
                    usuario?.nome,
                  ),

                observacoes:
                  textoOpcional(
                    observacoes,
                  ),

                itensSnapshot,
              },
            });

        const vinculacao =
          await transaction
            .producaoProfissional
            .updateMany({
              where: {
                id: {
                  in:
                    simulacao
                      ._interno
                      .idsProducoes,
                },

                profissionalId:
                  simulacao
                    .profissional
                    .id,

                statusRepasse:
                  "LIBERADO",

                fechamentoRepasseId:
                  null,
              },

              data: {
                statusRepasse:
                  statusProducaoFechamento,

                fechamentoRepasseId:
                  fechamento.id,

                pagoEm:
                  null,

                canceladoEm:
                  null,
              },
            });

        if (
          vinculacao.count !==
          simulacao
            .quantidadeProducoes
        ) {
          throw criarErro(
            "Uma ou mais producoes foram utilizadas por outro fechamento durante a operacao.",
            409,
            "CONCORRENCIA_FECHAMENTO_REPASSE",
          );
        }

        /*
         * CONTA_PAGAR_REPASSE_PROFISSIONAL
         *
         * A conta nasce dentro da mesma transacao do
         * fechamento. Portanto nunca existira fechamento
         * positivo confirmado sem a respectiva ContaPagar.
         */
        let contaPagarCriada =
          null;

        if (
          status ===
          "AGUARDANDO_PAGAMENTO"
        ) {
          const descricaoConta =
            "Repasse profissional (" +
            ROTULO_AREA[simulacao.areaSistema] +
            ") - " +
            simulacao
              .profissional
              .nome +
            " - fechamento #" +
            numero;

          const numeroDocumento =
            "REP-" +
            String(
              numero,
            ).padStart(
              4,
              "0",
            ) +
            "-" +
            (simulacao.areaSistema === "HARMONIZACAO" ? "HAR" : "ODO");

          const observacoesConta =
            [
              "Conta gerada automaticamente pelo fechamento de repasse profissional.",
              "Fechamento #" +
                numero +
                ".",
              "Profissional: " +
                simulacao
                  .profissional
                  .nome +
                ".",
              observacoes
                ? "Observacoes do fechamento: " +
                  String(
                    observacoes,
                  ).trim()
                : null,
            ]
              .filter(
                Boolean,
              )
              .join(
                "\n",
              );

          const categoriaRepasseId = await garantirCategoriaRepasse(transaction);
          contaPagarCriada =
            await transaction
              .contaPagar
              .create({
                data: {
                  // Área das produções do fechamento, nunca o
                  // default do schema nem a área da tela.
                  areaSistema: simulacao.areaSistema,

                  categoriaId: categoriaRepasseId,

                  descricao:
                    descricaoConta,

                  dataCompetencia:
                    simulacao
                      .periodo
                      .fim,

                  dataEmissao:
                    agora,

                  valorTotal:
                    simulacao
                      .valorPagar,

                  numeroParcelas:
                    1,

                  status:
                    "PENDENTE",

                  origem:
                    "REPASSE_PROFISSIONAL",

                  periodicidade:
                    "NAO_RECORRENTE",

                  numeroDocumento,

                  observacoes:
                    observacoesConta,

                  parcelas: {
                    create: {
                      numero:
                        1,

                      vencimento:
                        vencimentoContaPagar,

                      valor:
                        simulacao
                          .valorPagar,

                      valorPago:
                        0,

                      status:
                        "PENDENTE",

                      observacoes:
                        "Parcela unica do fechamento de repasse profissional #" +
                        numero +
                        ".",
                    },
                  },
                },

                include: {
                  parcelas: {
                    orderBy: {
                      numero:
                        "asc",
                    },
                  },
                },
              });

          await transaction
            .fechamentoRepasseProfissional
            .update({
              where: {
                id:
                  fechamento.id,
              },

              data: {
                contaPagarId:
                  contaPagarCriada.id,
              },
            });
        }

        const resultado =
          await transaction
            .fechamentoRepasseProfissional
            .findUnique({
              where: {
                id:
                  fechamento.id,
              },

              include: {
                producoes: {
                  orderBy: [
                    {
                      liberadoEm:
                        "asc",
                    },
                    {
                      produzidoEm:
                        "asc",
                    },
                  ],
                },

                contaPagar: {
                  include: {
                    parcelas: {
                      orderBy: {
                        numero:
                          "asc",
                      },
                    },
                  },
                },
              },
            });

        return {
          nomeRegistro:
            "Fechamento #" + resultado.numero + " - " + resultado.profissionalNome,

          fechamento: {
            id:
              resultado.id,

            numero:
              resultado.numero,

            areaSistema:
              resultado.areaSistema ?? simulacao.areaSistema,

            profissionalId:
              resultado
                .profissionalId,

            profissionalNome:
              resultado
                .profissionalNome,

            periodoInicio:
              resultado
                .periodoInicio,

            periodoFim:
              resultado
                .periodoFim,

            quantidadeProducoes:
              resultado
                .quantidadeProducoes,

            valorRepasseBruto:
              Number(
                resultado
                  .valorRepasseBruto,
              ),

            valorCustosProfissionais:
              Number(
                resultado
                  .valorCustosProfissionais,
              ),

            valorLiquidoPeriodo:
              Number(
                resultado
                  .valorLiquidoPeriodo,
              ),

            saldoAnterior:
              Number(
                resultado
                  .saldoAnterior,
              ),

            saldoFechamento:
              Number(
                resultado
                  .saldoFechamento,
              ),

            valorPagar:
              Number(
                resultado
                  .valorPagar,
              ),

            saldoTransportado:
              Number(
                resultado
                  .saldoTransportado,
              ),

            status:
              resultado.status,

            fechadoEm:
              resultado.fechadoEm,

            liquidadoEm:
              resultado.liquidadoEm,

            contaPagarId:
              resultado
                .contaPagarId,

            observacoes:
              resultado
                .observacoes,

            producoes:
              resultado
                .producoes
                .map(
                  serializarProducao,
                ),
          },

          contaPagarCriada:
            Boolean(
              resultado
                .contaPagarId,
            ),

          contaPagar:
            resultado
              .contaPagar
              ? {
                  id:
                    resultado
                      .contaPagar
                      .id,

                  areaSistema:
                    resultado.contaPagar.areaSistema,

                  descricao:
                    resultado
                      .contaPagar
                      .descricao,

                  valorTotal:
                    Number(
                      resultado
                        .contaPagar
                        .valorTotal,
                    ),

                  status:
                    resultado
                      .contaPagar
                      .status,

                  origem:
                    resultado
                      .contaPagar
                      .origem,

                  dataCompetencia:
                    resultado
                      .contaPagar
                      .dataCompetencia,

                  dataEmissao:
                    resultado
                      .contaPagar
                      .dataEmissao,

                  numeroDocumento:
                    resultado
                      .contaPagar
                      .numeroDocumento,

                  parcelas:
                    resultado
                      .contaPagar
                      .parcelas
                      .map(
                        (
                          parcela,
                        ) => ({
                          id:
                            parcela.id,

                          numero:
                            parcela.numero,

                          vencimento:
                            parcela.vencimento,

                          valor:
                            Number(
                              parcela.valor,
                            ),

                          valorPago:
                            Number(
                              parcela.valorPago,
                            ),

                          status:
                            parcela.status,
                        }),
                      ),
                }
              : null,

          pagamentoCriado:
            false,
        };
      },
      {
        isolationLevel:
          "Serializable",

        maxWait:
          15000,

        timeout:
          60000,
      },
    );
  }
  catch (
    error
  ) {
    if (
      error?.code ===
      "P2034"
    ) {
      throw criarErro(
        "O fechamento sofreu concorrencia com outra operacao. Atualize os dados e tente novamente.",
        409,
        "CONCORRENCIA_FECHAMENTO_REPASSE",
      );
    }

    if (
      error?.code ===
      "P2002"
    ) {
      throw criarErro(
        "Outro fechamento deste profissional foi criado simultaneamente. Atualize e tente novamente.",
        409,
        "CONCORRENCIA_NUMERO_FECHAMENTO",
      );
    }

    throw error;
  }
}
/*
 * DESFAZER_FECHAMENTO_REPASSE (varredura 16, ALTA 1)
 *
 * Até a varredura 15 o fechamento aguardando pagamento não tinha
 * saída: a conta a pagar é somente leitura (remete ao fechamento),
 * pagar + estornar o repasse voltava ao mesmo estado, e isso
 * travava o estorno do pagamento do paciente e o cancelamento da
 * conta dele. Desfazer é a saída completa e auditada, numa
 * transação única:
 * - fechamento -> CANCELADO (canceladoEm/por/motivo gravados;
 *   valores e snapshot preservados como histórico);
 * - produções vinculadas voltam conforme o estado da conta do
 *   paciente: conta quitada -> LIBERADO (liberadoEm original),
 *   conta em aberto/cancelada/sem conta -> PREVISTO;
 * - conta a pagar do fechamento -> CANCELADA com parcelas
 *   canceladas (sem órfã, fora dos totais; pagamentos estornados
 *   ficam como histórico nela);
 * - depois disso estorno do paciente e cancelar a conta dele
 *   voltam a funcionar e revertem produção/repasse (450/180).
 *
 * Travas (nada muda quando bloqueia):
 * - fechamento já pago (LIQUIDADO com valor, conta PAGA ou
 *   pagamento ativo, parcial inclusive): orienta estornar o
 *   pagamento do repasse antes — dinheiro pago nunca some;
 * - fechamento mais recente do mesmo profissional/área ainda
 *   válido: orienta desfazer o mais recente primeiro (o saldo
 *   transportado dele já entrou no fechamento seguinte);
 * - conta vinculada de origem/valor incompatível: inconsistência
 *   nomeada, sem cancelar conta manual por engano.
 * Idempotente: desfazer de novo devolve o fechamento já cancelado
 * com idempotente=true, sem duplicar efeito nem auditoria.
 */
export function avaliarDesfazimentoFechamentoRepasse(fechamento) {
  if (!fechamento) {
    return { podeDesfazer: false, motivoBloqueio: "Fechamento não encontrado." };
  }
  if (fechamento.status === "CANCELADO") {
    return {
      podeDesfazer: false,
      jaDesfeito: true,
      motivoBloqueio: "Fechamento já desfeito (cancelado).",
    };
  }
  const valorPagarCentavos = decimalParaCentavos(fechamento.valorPagar);
  const conta = fechamento.contaPagar || null;
  const pagamentoAtivoCentavos = (conta?.pagamentos || [])
    .filter((pagamento) => !pagamento.estornado)
    .reduce(
      (total, pagamento) => total + decimalParaCentavos(pagamento.valor),
      0,
    );
  const pago = pagamentoAtivoCentavos > 0
    || conta?.status === "PAGA"
    || (fechamento.status === "LIQUIDADO" && valorPagarCentavos > 0);
  if (pago) {
    return {
      podeDesfazer: false,
      jaPago: true,
      valorPagoCentavos: pagamentoAtivoCentavos,
      motivoBloqueio:
        `Não é possível desfazer: o repasse deste fechamento já foi pago`
        + (pagamentoAtivoCentavos > 0
          ? ` (${formatarBRLCentavos(pagamentoAtivoCentavos)})`
          : "")
        + `. Estorne o pagamento do repasse na conta a pagar antes de desfazer o fechamento; nada foi alterado.`,
    };
  }
  if (fechamento.status !== "AGUARDANDO_PAGAMENTO"
    && fechamento.status !== "LIQUIDADO") {
    return {
      podeDesfazer: false,
      motivoBloqueio: `Fechamento com status ${fechamento.status} não pode ser desfeito.`,
    };
  }
  return { podeDesfazer: true, motivoBloqueio: null };
}

function contaPacienteQuitadaCentavos(conta) {
  if (!conta || conta.status === "CANCELADA") return false;
  const totalCentavos = decimalParaCentavos(conta.valorTotal);
  if (conta.status === "PAGA") return totalCentavos > 0;
  if (totalCentavos <= 0) return false;
  const recebidoCentavos = (conta.pagamentos || [])
    .filter((pagamento) => !pagamento.estornado)
    .reduce(
      (total, pagamento) => total + decimalParaCentavos(pagamento.valor),
      0,
    );
  return recebidoCentavos >= totalCentavos;
}

export async function desfazerFechamentoRepasseProfissional({
  fechamentoId,
  motivo = null,
  usuario,
  cliente = prisma,
} = {}) {
  exigirPermissao(usuario, "desfazer fechamentos de repasse");
  const id = textoOpcional(fechamentoId);
  if (!id) {
    throw criarErro(
      "Informe o fechamento de repasse a desfazer.",
      400,
      "FECHAMENTO_REPASSE_OBRIGATORIO",
    );
  }
  // Motivo opcional informado (varredura 17): validado e auditado
  // como informado; sem ele, grava o texto genérico de sempre mas
  // sinaliza motivoInformado=false para a auditoria não rotular o
  // genérico como motivo do usuário.
  if (motivo !== null && motivo !== undefined && typeof motivo !== "string") {
    throw criarErro(
      "Informe o motivo do desfazimento em texto.",
      400,
      "MOTIVO_DESFAZIMENTO_INVALIDO",
    );
  }
  const motivoInformadoTexto = textoOpcional(motivo);
  if (motivoInformadoTexto && motivoInformadoTexto.length > 500) {
    throw criarErro(
      "O motivo do desfazimento deve ter no máximo 500 caracteres.",
      400,
      "MOTIVO_DESFAZIMENTO_INVALIDO",
    );
  }
  const motivoTexto = motivoInformadoTexto
    || "Fechamento de repasse desfeito pela gestão de produção/repasse.";

  try {
    return await cliente.$transaction(async (transaction) => {
      const fechamento = await transaction.fechamentoRepasseProfissional
        .findUnique({
          where: { id },
          include: {
            contaPagar: {
              include: { parcelas: true, pagamentos: true },
            },
            producoes: {
              include: {
                contaReceber: {
                  select: {
                    id: true,
                    status: true,
                    valorTotal: true,
                    pagamentos: {
                      select: { valor: true, estornado: true },
                    },
                  },
                },
              },
              orderBy: [{ produzidoEm: "asc" }, { id: "asc" }],
            },
          },
        });
      if (!fechamento) {
        throw criarErro(
          "Fechamento de repasse não encontrado.",
          404,
          "FECHAMENTO_REPASSE_NAO_ENCONTRADO",
        );
      }

      const areaFechamento = fechamento.areaSistema
        || fechamento.contaPagar?.areaSistema
        || (() => {
          try {
            return areaUnicaProducoes(fechamento.producoes || []);
          } catch {
            return null;
          }
        })();
      const areaAtiva = obterAreaAtivaContexto();
      if (areaAtiva && areaFechamento && areaAtiva !== areaFechamento) {
        throw criarErro(
          `O fechamento é de ${ROTULO_AREA[areaFechamento]}; desfaça com o ambiente de ${ROTULO_AREA[areaFechamento]} ativo.`,
          422,
          "AREA_FECHAMENTO_DIFERENTE_DA_ATIVA",
        );
      }

      // Já desfeito: produções desvinculadas, totais vêm do
      // snapshot do fechamento (resposta idempotente igual).
      const itensTotais = (fechamento.producoes || []).length
        ? fechamento.producoes
        : (Array.isArray(fechamento.itensSnapshot)
          ? fechamento.itensSnapshot
          : []);
      const totaisProducoes = itensTotais.reduce(
        (totais, producao) => ({
          valorProducaoCentavos: totais.valorProducaoCentavos
            + decimalParaCentavos(producao.valorCobrado),
          valorRepasseCentavos: totais.valorRepasseCentavos
            + decimalParaCentavos(producao.valorRepasse),
          valorRepasseLiquidoCentavos: totais.valorRepasseLiquidoCentavos
            + decimalParaCentavos(producao.valorRepasseLiquido),
        }),
        {
          valorProducaoCentavos: 0,
          valorRepasseCentavos: 0,
          valorRepasseLiquidoCentavos: 0,
        },
      );
      const valorPagarCentavos = decimalParaCentavos(fechamento.valorPagar);
      const montarResultado = ({
        idempotente,
        statusFechamento,
        producoesResultado,
        contaPagarResultado,
      }) => {
        const desfazimento = {
          fechamentoNumero: fechamento.numero,
          profissionalNome: fechamento.profissionalNome,
          areaSistema: areaFechamento,
          quantidadeProducoes: producoesResultado.length,
          valorProducao: deCentavos(totaisProducoes.valorProducaoCentavos),
          valorProducaoCentavos: totaisProducoes.valorProducaoCentavos,
          valorRepasse: deCentavos(totaisProducoes.valorRepasseCentavos),
          valorRepasseCentavos: totaisProducoes.valorRepasseCentavos,
          valorRepasseLiquido: deCentavos(
            totaisProducoes.valorRepasseLiquidoCentavos,
          ),
          valorPagar: deCentavos(valorPagarCentavos),
          valorPagarCentavos,
          valorContaPagarCancelada: contaPagarResultado
            ? contaPagarResultado.valorTotal
            : 0,
          // Idempotente devolve o motivo ORIGINAL gravado, nunca
          // o da repetição (varredura 17).
          motivo: idempotente
            ? (fechamento.motivoCancelamento || motivoTexto)
            : motivoTexto,
          motivoInformado: idempotente
            ? Boolean(fechamento.motivoCancelamento)
              && !/^Fechamento de repasse desfeito pela gestão/i
                .test(fechamento.motivoCancelamento)
            : Boolean(motivoInformadoTexto),
        };
        return {
          mensagem: idempotente
            ? "Fechamento de repasse já estava desfeito; nada foi alterado de novo."
            : "Fechamento de repasse desfeito: produções liberadas do fechamento e conta a pagar cancelada.",
          idempotente,
          nomeRegistro:
            `Fechamento #${fechamento.numero} - ${fechamento.profissionalNome}`,
          fechamento: {
            id: fechamento.id,
            numero: fechamento.numero,
            areaSistema: areaFechamento,
            profissionalId: fechamento.profissionalId,
            profissionalNome: fechamento.profissionalNome,
            periodoInicio: fechamento.periodoInicio,
            periodoFim: fechamento.periodoFim,
            quantidadeProducoes: fechamento.quantidadeProducoes,
            valorRepasseBruto: deCentavos(
              decimalParaCentavos(fechamento.valorRepasseBruto),
            ),
            valorCustosProfissionais: deCentavos(
              decimalParaCentavos(fechamento.valorCustosProfissionais),
            ),
            valorLiquidoPeriodo: deCentavos(
              decimalParaCentavos(fechamento.valorLiquidoPeriodo),
            ),
            saldoAnterior: deCentavos(
              decimalParaCentavos(fechamento.saldoAnterior),
            ),
            saldoFechamento: deCentavos(
              decimalParaCentavos(fechamento.saldoFechamento),
            ),
            valorPagar: deCentavos(valorPagarCentavos),
            saldoTransportado: deCentavos(
              decimalParaCentavos(fechamento.saldoTransportado),
            ),
            status: statusFechamento,
            contaPagarId: fechamento.contaPagarId,
            motivoCancelamento: idempotente
              ? fechamento.motivoCancelamento
              : motivoTexto,
          },
          contaPagarCancelada: contaPagarResultado,
          producoes: producoesResultado,
          totais: {
            quantidadeProducoes: producoesResultado.length,
            ...desfazimento,
          },
          desfazimentoFechamentoRepasse: desfazimento,
        };
      };

      // Idempotente: já cancelado devolve o estado, sem novo efeito.
      if (fechamento.status === "CANCELADO") {
        return montarResultado({
          idempotente: true,
          statusFechamento: "CANCELADO",
          producoesResultado: itensTotais.map((producao) => ({
            id: producao.id || producao.producaoId,
            pacienteNome: producao.pacienteNome,
            procedimentoNome: producao.procedimentoNome,
            valorCobrado: deCentavos(decimalParaCentavos(producao.valorCobrado)),
            valorRepasse: deCentavos(decimalParaCentavos(producao.valorRepasse)),
            statusRepasseAnterior: producao.statusRepasse || "EM_FECHAMENTO",
            statusRepasse: producao.statusRepasse || "LIBERADO",
            contaReceberId: producao.contaReceberId
              || producao.contaReceber?.id
              || null,
          })),
          contaPagarResultado: fechamento.contaPagar
            ? {
              id: fechamento.contaPagar.id,
              descricao: fechamento.contaPagar.descricao,
              valorTotal: deCentavos(
                decimalParaCentavos(fechamento.contaPagar.valorTotal),
              ),
              status: fechamento.contaPagar.status,
              origem: fechamento.contaPagar.origem,
            }
            : null,
        });
      }

      const avaliacao = avaliarDesfazimentoFechamentoRepasse(fechamento);
      if (!avaliacao.podeDesfazer) {
        throw criarErro(
          avaliacao.motivoBloqueio,
          409,
          avaliacao.jaPago
            ? "FECHAMENTO_REPASSE_JA_PAGO"
            : "FECHAMENTO_REPASSE_NAO_DESFAZIVEL",
        );
      }

      // Cadeia de saldo: fechamento posterior válido já consumiu o
      // saldo transportado deste; desfazer fora de ordem quebraria
      // o saldo seguinte em silêncio.
      const posterior = await transaction.fechamentoRepasseProfissional
        .findFirst({
          where: {
            profissionalId: fechamento.profissionalId,
            ...(areaFechamento ? { areaSistema: areaFechamento } : {}),
            numero: { gt: fechamento.numero },
            status: { not: "CANCELADO" },
          },
          orderBy: { numero: "asc" },
          select: { id: true, numero: true, status: true },
        });
      if (posterior) {
        throw criarErro(
          `Não é possível desfazer o fechamento #${fechamento.numero}: já existe o fechamento #${posterior.numero} deste profissional nesta área usando o saldo dele. Desfaça o fechamento mais recente primeiro; nada foi alterado.`,
          409,
          "FECHAMENTO_REPASSE_POSTERIOR_EXISTENTE",
        );
      }

      const contaPagar = fechamento.contaPagar || null;
      if (contaPagar) {
        if (contaPagar.origem !== "REPASSE_PROFISSIONAL") {
          throw criarErro(
            "A conta a pagar vinculada a este fechamento não é a conta automática de repasse; desfazer foi bloqueado para não cancelar conta manual. Confira o vínculo antes.",
            409,
            "CONTA_REPASSE_INCONSISTENTE",
          );
        }
        const valorContaCentavos = decimalParaCentavos(contaPagar.valorTotal);
        if (valorContaCentavos !== valorPagarCentavos) {
          throw criarErro(
            `A conta a pagar do fechamento (${formatarBRLCentavos(valorContaCentavos)}) difere do valor a pagar do fechamento (${formatarBRLCentavos(valorPagarCentavos)}); desfazer foi bloqueado sem alterar nada.`,
            409,
            "CONTA_REPASSE_INCONSISTENTE",
          );
        }
      } else if (valorPagarCentavos > 0
        && fechamento.status === "AGUARDANDO_PAGAMENTO") {
        // Legado/inconsistência sem conta: desfazer continua sendo a
        // saída das produções; não há conta para cancelar nem órfã.
      }

      const producoes = fechamento.producoes || [];
      const pagas = producoes.filter(
        (producao) => producao.statusRepasse === "PAGO",
      );
      if (pagas.length) {
        throw criarErro(
          `Não é possível desfazer: ${pagas.length} produção(ões) deste fechamento já está(ão) com repasse pago. Estorne o pagamento do repasse antes de desfazer; nada foi alterado.`,
          409,
          "FECHAMENTO_REPASSE_JA_PAGO",
        );
      }
      const inesperadas = producoes.filter(
        (producao) => !["EM_FECHAMENTO", "COMPENSADO", "CANCELADO"]
          .includes(producao.statusRepasse),
      );
      if (inesperadas.length) {
        throw criarErro(
          `Existem produções vinculadas com status incompatível (${[...new Set(inesperadas.map((p) => p.statusRepasse))].join(", ")}); desfazer foi bloqueado sem alterar nada.`,
          409,
          "STATUS_PRODUCAO_FECHAMENTO_INCONSISTENTE",
        );
      }

      const agora = new Date();
      const producoesResultado = [];
      for (const producao of producoes) {
        // Conta real do paciente: vínculo direto ou legado pelo
        // snapshot (mesma resolução da liberação/estorno).
        let contaReceber = producao.contaReceber || null;
        if (!contaReceber) {
          contaReceber = await resolverContaDaProducao(transaction, producao);
        }
        const quitada = contaPacienteQuitadaCentavos(contaReceber);
        const statusDestino = producao.statusRepasse === "CANCELADO"
          ? "CANCELADO"
          : quitada
            ? "LIBERADO"
            : "PREVISTO";
        const alteracao = await transaction.producaoProfissional.updateMany({
          where: {
            id: producao.id,
            fechamentoRepasseId: fechamento.id,
            statusRepasse: producao.statusRepasse,
          },
          data: {
            statusRepasse: statusDestino,
            fechamentoRepasseId: null,
            liberadoEm: statusDestino === "LIBERADO"
              ? producao.liberadoEm || agora
              : null,
            pagoEm: null,
            canceladoEm: statusDestino === "CANCELADO"
              ? producao.canceladoEm
              : null,
            ...(contaReceber?.id && !producao.contaReceberId
              ? { contaReceberId: contaReceber.id }
              : {}),
          },
        });
        if (alteracao.count !== 1) {
          throw criarErro(
            "Uma produção do fechamento mudou durante o desfazer. Atualize os dados e tente novamente; nada foi alterado.",
            409,
            "CONCORRENCIA_DESFAZER_FECHAMENTO_REPASSE",
          );
        }
        producoesResultado.push({
          id: producao.id,
          pacienteNome: producao.pacienteNome,
          procedimentoNome: producao.procedimentoNome,
          valorCobrado: deCentavos(decimalParaCentavos(producao.valorCobrado)),
          valorRepasse: deCentavos(decimalParaCentavos(producao.valorRepasse)),
          valorRepasseLiquido: deCentavos(
            decimalParaCentavos(producao.valorRepasseLiquido),
          ),
          statusRepasseAnterior: producao.statusRepasse,
          statusRepasse: statusDestino,
          contaReceberId: producao.contaReceberId || contaReceber?.id || null,
          contaPacienteQuitada: quitada,
        });
      }

      let contaPagarResultado = null;
      if (contaPagar && contaPagar.status !== "CANCELADA") {
        await transaction.parcelaPagar.updateMany({
          where: { contaPagarId: contaPagar.id },
          data: { status: "CANCELADA", valorPago: 0, dataQuitacao: null },
        });
        const contaCancelada = await transaction.contaPagar.update({
          where: { id: contaPagar.id },
          data: {
            status: "CANCELADA",
            observacoes: [
              contaPagar.observacoes,
              `Conta cancelada ao desfazer o fechamento de repasse #${fechamento.numero}. Motivo: ${motivoTexto}`,
            ].filter(Boolean).join("\n"),
          },
        });
        contaPagarResultado = {
          id: contaCancelada.id,
          descricao: contaCancelada.descricao,
          valorTotal: deCentavos(decimalParaCentavos(contaCancelada.valorTotal)),
          status: contaCancelada.status,
          origem: contaCancelada.origem,
          areaSistema: contaCancelada.areaSistema,
        };
      } else if (contaPagar) {
        contaPagarResultado = {
          id: contaPagar.id,
          descricao: contaPagar.descricao,
          valorTotal: deCentavos(decimalParaCentavos(contaPagar.valorTotal)),
          status: contaPagar.status,
          origem: contaPagar.origem,
          areaSistema: contaPagar.areaSistema,
        };
      }

      const fechamentoAtualizado = await transaction
        .fechamentoRepasseProfissional.updateMany({
          where: {
            id: fechamento.id,
            status: fechamento.status,
          },
          data: {
            status: "CANCELADO",
            canceladoEm: agora,
            canceladoPorId: textoOpcional(usuario?.id),
            canceladoPorNome: textoOpcional(usuario?.nome),
            motivoCancelamento: motivoTexto,
            liquidadoEm: null,
          },
        });
      if (fechamentoAtualizado.count !== 1) {
        throw criarErro(
          "O fechamento mudou durante o desfazer. Atualize os dados e tente novamente; nada foi alterado.",
          409,
          "CONCORRENCIA_DESFAZER_FECHAMENTO_REPASSE",
        );
      }

      return montarResultado({
        idempotente: false,
        statusFechamento: "CANCELADO",
        producoesResultado,
        contaPagarResultado,
      });
    }, {
      isolationLevel: "Serializable",
      maxWait: 15000,
      timeout: 60000,
    });
  } catch (error) {
    if (error?.code === "P2034") {
      throw criarErro(
        "O desfazer do fechamento sofreu concorrência com outra operação. Atualize os dados e tente novamente.",
        409,
        "CONCORRENCIA_DESFAZER_FECHAMENTO_REPASSE",
      );
    }
    throw error;
  }
}
