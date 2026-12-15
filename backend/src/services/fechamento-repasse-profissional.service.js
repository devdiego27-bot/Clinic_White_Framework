import prisma from "../lib/prisma.js";
import { paraCentavos } from "../utils/dinheiro.js";
import { obterAreaAtivaContexto } from "../lib/contexto-area-requisicao.js";
import { ROTULO_AREA, areaUnicaProducoes } from "./cobranca-unica.service.js";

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
      "Seu perfil não possui permissão para fechar repasses profissionais.",
      403,
      "PERFIL_SEM_PERMISSAO",
    );
  }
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
          saldo: Number(Math.max(0, valorConta - recebido).toFixed(2)),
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