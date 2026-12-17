import {
  Prisma,
} from "@prisma/client";
import { filtrarPorBuscaSemAcento } from "../utils/normalizacao-texto.js";

import prisma from "../lib/prisma-multiarea.js";
import {
  calcularResumoContasReceberGestao,
} from "../services/resumo-financeiro-gestao.service.js";
import {
  formaPagamentoParaEnum,
  validarFormaPagamentoCadastrada,
} from "../services/orcamento-unificado.service.js";
import {
  AVISO_POSSIVEL_DUPLICADA,
  avisoReutilizacaoConta,
  contasParecemDuplicadas,
  limparTextoFinanceiroVisivel,
  mapearPossiveisDuplicadas,
  origemContaReceber,
} from "../services/cobranca-unica.service.js";
import {
  garantirEstornoSemRepasseFechado,
  liberarProducoesDaContaQuitada,
  reverterLiberacaoProducoesDaConta,
  reverterProducoesAoCancelarConta,
} from "../services/gestao-repasse-profissional.service.js";
import {
  deCentavos,
  numeroMonetario,
  paraCentavos,
  previsaoParcelas,
} from "../utils/dinheiro.js";
import {
  avaliarRecebimentoConta,
  saldoContaCentavos,
} from "../services/cobranca-unica.service.js";
import { totalOrcamentoCentavos } from "../services/orcamento-unificado.service.js";

const formasPagamentoPermitidas =
  new Set([
    "DINHEIRO",
    "PIX",
    "CARTAO_CREDITO",
    "CARTAO_DEBITO",
    "BOLETO",
    "TRANSFERENCIA",
    "CHEQUE",
    "MISTO",
    "OUTRO",
  ]);

const includeContaReceber = {
  paciente: {
    select: {
      id: true,
      nome: true,
      cpf: true,
      telefone: true,
      whatsapp: true,
      email: true,
    },
  },

  orcamento: {
    select: {
      id: true,
      titulo: true,
      data: true,
      status: true,
    },
  },

  parcelas: {
    orderBy: {
      numero: "asc",
    },

    include: {
      pagamentos: {
        orderBy: [
          {
            dataPagamento: "desc",
          },
          {
            createdAt: "desc",
          },
        ],
      },
    },
  },

  pagamentos: {
    orderBy: [
      {
        dataPagamento: "desc",
      },
      {
        createdAt: "desc",
      },
    ],
  },
};

function criarErroValidacao(
  mensagem,
  statusCode = 400,
) {
  const error = new Error(
    mensagem,
  );

  error.statusCode =
    statusCode;

  return error;
}

function propriedadeExiste(
  objeto,
  propriedade,
) {
  return Object.prototype
    .hasOwnProperty.call(
      objeto,
      propriedade,
    );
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
    String(valor).trim();

  return texto || null;
}

function converterData(
  valor,
  nomeCampo,
  valorPadrao = null,
) {
  if (
    valor === undefined ||
    valor === null ||
    valor === ""
  ) {
    return valorPadrao;
  }

  let data;

  if (
    typeof valor ===
      "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(
      valor,
    )
  ) {
    data = new Date(
      `${valor}T12:00:00.000Z`,
    );
  } else {
    data = new Date(
      valor,
    );
  }

  if (
    Number.isNaN(
      data.getTime(),
    )
  ) {
    throw criarErroValidacao(
      `${nomeCampo} inválida.`,
    );
  }

  return data;
}

function converterNumero(
  valor,
  nomeCampo,
  {
    valorPadrao = null,
    minimo = null,
    maximo = null,
  } = {},
) {
  if (
    valor === undefined ||
    valor === null ||
    valor === ""
  ) {
    return valorPadrao;
  }

  const numero =
    Number(valor);

  if (
    !Number.isFinite(
      numero,
    )
  ) {
    throw criarErroValidacao(
      `${nomeCampo} deve ser um número válido.`,
    );
  }

  if (
    minimo !== null &&
    numero < minimo
  ) {
    throw criarErroValidacao(
      `${nomeCampo} deve ser igual ou maior que ${minimo}.`,
    );
  }

  if (
    maximo !== null &&
    numero > maximo
  ) {
    throw criarErroValidacao(
      `${nomeCampo} deve ser igual ou menor que ${maximo}.`,
    );
  }

  return numero;
}

function converterInteiroPositivo(
  valor,
  nomeCampo,
  valorPadrao = 1,
) {
  if (
    valor === undefined ||
    valor === null ||
    valor === ""
  ) {
    return valorPadrao;
  }

  const numero =
    Number(valor);

  if (
    !Number.isInteger(
      numero,
    ) ||
    numero <= 0
  ) {
    throw criarErroValidacao(
      `${nomeCampo} deve ser um número inteiro maior que zero.`,
    );
  }

  return numero;
}

function valorParaCentavos(
  valor,
  nomeCampo,
  {
    valorPadrao = null,
    minimo = 0,
  } = {},
) {
  if (valor === undefined || valor === null || valor === "") {
    return valorPadrao === null ? null : paraCentavos(valorPadrao);
  }
  const centavos = paraCentavos(valor);
  if (centavos === null) {
    throw criarErroValidacao(`${nomeCampo} deve ser um número válido.`);
  }
  if (minimo !== null && centavos < (paraCentavos(minimo) ?? 0)) {
    throw criarErroValidacao(
      `${nomeCampo} deve ser igual ou maior que ${minimo}.`,
    );
  }
  return centavos;
}

function decimalParaCentavos(
  valor,
) {
  return paraCentavos(valor) ?? 0;
}

function centavosParaDecimal(
  centavos,
) {
  return new Prisma.Decimal(
    (
      centavos /
      100
    ).toFixed(2),
  );
}

function centavosParaNumero(
  centavos,
) {
  return deCentavos(centavos);
}

function normalizarFormaPagamento(
  valor,
) {
  const formaPagamento =
    String(valor || "")
      .trim()
      .toUpperCase();

  if (
    !formasPagamentoPermitidas.has(
      formaPagamento,
    )
  ) {
    throw criarErroValidacao(
      "Forma de pagamento inválida.",
    );
  }

  return formaPagamento;
}

function normalizarDia(
  valor,
) {
  const data =
    new Date(valor);

  data.setHours(
    0,
    0,
    0,
    0,
  );

  return data;
}

function estaVencida(
  vencimento,
) {
  const dataVencimento =
    normalizarDia(
      vencimento,
    );

  const hoje =
    normalizarDia(
      new Date(),
    );

  return (
    dataVencimento <
    hoje
  );
}

function adicionarMeses(
  dataOriginal,
  quantidade,
) {
  const data =
    new Date(
      dataOriginal,
    );

  const diaOriginal =
    data.getUTCDate();

  data.setUTCDate(1);

  data.setUTCMonth(
    data.getUTCMonth() +
      quantidade,
  );

  const ultimoDiaMes =
    new Date(
      Date.UTC(
        data.getUTCFullYear(),
        data.getUTCMonth() + 1,
        0,
      ),
    ).getUTCDate();

  data.setUTCDate(
    Math.min(
      diaOriginal,
      ultimoDiaMes,
    ),
  );

  return data;
}

export function calcularTotalOrcamento(
  orcamento,
) {
  // Centavos exatos e desconto maior que o total é erro claro
  // (varredura 11): antes quantidade em centavos x valor em float
  // com clamp para zero escondia desconto errado e centavo torto.
  return totalOrcamentoCentavos({
    itens: orcamento.itens || [],
    desconto: orcamento.desconto,
    acrescimo: orcamento.acrescimo,
  });
}

function prepararParcelas(
  body,
  valorTotalCentavos,
  {
    numeroParcelasPadrao = 1,
    primeiroVencimentoPadrao = null,
  } = {},
) {
  if (
    Array.isArray(
      body.parcelas,
    )
  ) {
    if (
      body.parcelas
        .length === 0
    ) {
      throw criarErroValidacao(
        "Adicione pelo menos uma parcela.",
      );
    }

    const numerosUtilizados =
      new Set();

    const parcelas =
      body.parcelas.map(
        (
          parcela,
          index,
        ) => {
          const numero =
            converterInteiroPositivo(
              parcela.numero,
              `Número da parcela ${index + 1}`,
              index + 1,
            );

          if (
            numerosUtilizados.has(
              numero,
            )
          ) {
            throw criarErroValidacao(
              `O número ${numero} foi utilizado em mais de uma parcela.`,
            );
          }

          numerosUtilizados.add(
            numero,
          );

          const valorCentavos =
            valorParaCentavos(
              parcela.valor,
              `Valor da parcela ${numero}`,
              {
                minimo: 0.01,
              },
            );

          return {
            numero,

            vencimento:
              converterData(
                parcela.vencimento,
                `Vencimento da parcela ${numero}`,
              ),

            valor:
              centavosParaDecimal(
                valorCentavos,
              ),

            valorPago:
              centavosParaDecimal(
                0,
              ),

            status:
              "PENDENTE",

            dataQuitacao:
              null,

            observacoes:
              textoOuNull(
                parcela.observacoes,
              ),
          };
        },
      );

    const totalParcelas =
      parcelas.reduce(
        (
          total,
          parcela,
        ) =>
          total +
          decimalParaCentavos(
            parcela.valor,
          ),
        0,
      );

    if (
      totalParcelas !==
      valorTotalCentavos
    ) {
      throw criarErroValidacao(
        "A soma das parcelas deve ser igual ao valor total da conta.",
      );
    }

    return parcelas.sort(
      (
        parcelaA,
        parcelaB,
      ) =>
        parcelaA.numero -
        parcelaB.numero,
    );
  }

  const numeroParcelas =
    converterInteiroPositivo(
      body.numeroParcelas,
      "Quantidade de parcelas",
      numeroParcelasPadrao,
    );

  if (
    valorTotalCentavos <
    numeroParcelas
  ) {
    throw criarErroValidacao(
      "O valor total é muito baixo para a quantidade de parcelas informada.",
    );
  }

  const primeiroVencimento =
    converterData(
      body.primeiroVencimento,
      "Primeiro vencimento",
      primeiroVencimentoPadrao ||
        converterData(
          body.dataCompetencia,
          "Data de competência",
          new Date(),
        ),
    );

  const valorBase =
    Math.floor(
      valorTotalCentavos /
        numeroParcelas,
    );

  const centavosRestantes =
    valorTotalCentavos -
    valorBase *
      numeroParcelas;

  return Array.from(
    {
      length:
        numeroParcelas,
    },
    (
      _,
      index,
    ) => {
      const valorParcela =
        valorBase +
        (
          index <
          centavosRestantes
            ? 1
            : 0
        );

      return {
        numero:
          index + 1,

        vencimento:
          adicionarMeses(
            primeiroVencimento,
            index,
          ),

        valor:
          centavosParaDecimal(
            valorParcela,
          ),

        valorPago:
          centavosParaDecimal(
            0,
          ),

        status:
          "PENDENTE",

        dataQuitacao:
          null,

        observacoes:
          null,
      };
    },
  );
}

export function serializarPagamento(
  pagamento,
) {
  return {
    ...pagamento,

    valor: numeroMonetario(pagamento.valor),
  };
}

export function serializarParcela(
  parcela,
  formaPagamentoCombinada = null,
) {
  const valorCentavos = paraCentavos(parcela.valor) ?? 0;
  const valorPagoCentavos = paraCentavos(parcela.valorPago) ?? 0;
  const valor = deCentavos(valorCentavos);
  const valorPago = deCentavos(valorPagoCentavos);

  return {
    ...parcela,

    // Forma combinada da conta/orçamento exposta na parcela para a
    // tela de recebimento pré-selecionar (varredura 10).
    formaPagamentoCombinada:
      parcela.formaPagamentoCombinada || formaPagamentoCombinada || null,

    valor,
    valorPago,

    // Parcela cancelada: saldo aberto 0 (varredura 17).
    saldo: deCentavos(
      String(parcela.status || "").toUpperCase().startsWith("CANCELAD")
        ? 0
        : Math.max(0, valorCentavos - valorPagoCentavos),
    ),
    saldoCentavos: String(parcela.status || "").toUpperCase().startsWith("CANCELAD")
      ? 0
      : Math.max(0, valorCentavos - valorPagoCentavos),

    pagamentos:
      (
        parcela.pagamentos ||
        []
      ).map(
        serializarPagamento,
      ),
  };
}

export function serializarConta(
  conta,
  duplicadasDaConta = null,
) {
  const valorTotalCentavos = paraCentavos(conta.valorTotal) ?? 0;
  const valorTotal = deCentavos(valorTotalCentavos);

  const pagamentos =
    (
      conta.pagamentos ||
      []
    ).map(
      serializarPagamento,
    );

  // Recebido/saldo em centavos (pagamento ativo e valorPago da
  // parcela são o mesmo dinheiro: vale o maior lado, sem somar).
  const recebimento = avaliarRecebimentoConta(conta);
  const valorPagoCentavos = recebimento.recebidoCentavos;
  const valorPago = deCentavos(valorPagoCentavos);

  const { origem, vinculos } = origemContaReceber(conta);
  const possiveisDuplicadas = duplicadasDaConta || [];
  return {
    ...conta,

    // Origem/vínculos explícitos para a tela mostrar de onde veio a
    // cobrança (orçamento/evolução/fechamento/manual) sem ID no título.
    // Selo "Cobrança única" só sem duplicada suspeita (varredura 6):
    // com duplicada, cobrancaUnica=false + aviso para a tela alertar.
    origem,
    vinculos,
    evolucaoId: vinculos.evolucaoClinicaId,
    fechamentoId: vinculos.planoTratamentoOdontologicoItemId,
    planoTratamentoId: vinculos.planoTratamentoOdontologicoId,
    cobrancaUnica: possiveisDuplicadas.length === 0,
    possivelDuplicada: possiveisDuplicadas.length > 0,
    contasPossivelmenteDuplicadas: possiveisDuplicadas,
    avisoCobranca: possiveisDuplicadas.length ? AVISO_POSSIVEL_DUPLICADA : null,
    descricao:
      limparTextoFinanceiroVisivel(conta.descricao) || conta.descricao,
    observacoes: limparTextoFinanceiroVisivel(conta.observacoes),

    valorTotal,

    valorPago,
    recebido: valorPago,
    recebidoCentavos: valorPagoCentavos,

    saldo: deCentavos(saldoContaCentavos(conta)),
    saldoCentavos: saldoContaCentavos(conta),
    previsaoParcelas: previsaoParcelas(
      valorTotalCentavos,
      conta.numeroParcelas || (conta.parcelas || []).length || 1,
    ),

    formaPagamentoCombinada: conta.formaPagamento || null,

    parcelas:
      (
        conta.parcelas ||
        []
      ).map((parcela) =>
        serializarParcela(parcela, conta.formaPagamento || null),
      ),

    pagamentos,
  };
}

async function sincronizarParcela(
  client,
  parcelaId,
) {
  const parcela =
    await client.parcelaReceber.findUnique({
      where: {
        id: parcelaId,
      },

      include: {
        pagamentos: {
          where: {
            estornado:
              false,
          },

          orderBy: {
            dataPagamento:
              "asc",
          },
        },
      },
    });

  if (!parcela) {
    throw criarErroValidacao(
      "Parcela não encontrada.",
      404,
    );
  }

  if (
    parcela.status ===
    "CANCELADA"
  ) {
    return parcela;
  }

  const valorCentavos =
    decimalParaCentavos(
      parcela.valor,
    );

  const valorPagoCentavos =
    parcela.pagamentos.reduce(
      (
        total,
        pagamento,
      ) =>
        total +
        decimalParaCentavos(
          pagamento.valor,
        ),
      0,
    );

  let status =
    "PENDENTE";

  let dataQuitacao =
    null;

  if (
    valorPagoCentavos >=
    valorCentavos
  ) {
    status = "PAGA";

    const ultimoPagamento =
      parcela.pagamentos[
        parcela.pagamentos
          .length - 1
      ];

    dataQuitacao =
      ultimoPagamento
        ?.dataPagamento ||
      new Date();
  } else if (
    valorPagoCentavos >
    0
  ) {
    status = "PARCIAL";
  } else if (
    estaVencida(
      parcela.vencimento,
    )
  ) {
    status = "ATRASADA";
  }

  return client.parcelaReceber.update({
    where: {
      id: parcela.id,
    },

    data: {
      valorPago:
        centavosParaDecimal(
          valorPagoCentavos,
        ),

      status,

      dataQuitacao,
    },
  });
}

async function sincronizarConta(
  client,
  contaReceberId,
) {
  const conta =
    await client.contaReceber.findUnique({
      where: {
        id:
          contaReceberId,
      },

      include: {
        parcelas: true,
      },
    });

  if (!conta) {
    throw criarErroValidacao(
      "Conta a receber não encontrada.",
      404,
    );
  }

  if (
    conta.status ===
    "CANCELADA"
  ) {
    return conta;
  }

  for (
    const parcela of
    conta.parcelas
  ) {
    await sincronizarParcela(
      client,
      parcela.id,
    );
  }

  const parcelasAtualizadas =
    await client.parcelaReceber.findMany({
      where: {
        contaReceberId,
      },
    });

  let status =
    "PENDENTE";

  if (
    parcelasAtualizadas.length >
      0 &&
    parcelasAtualizadas.every(
      (
        parcela,
      ) =>
        parcela.status ===
        "PAGA",
    )
  ) {
    status = "PAGA";
  } else if (
    parcelasAtualizadas.some(
      (
        parcela,
      ) =>
        parcela.status ===
        "ATRASADA",
    )
  ) {
    status = "ATRASADA";
  } else if (
    parcelasAtualizadas.some(
      (
        parcela,
      ) =>
        parcela.status ===
          "PARCIAL" ||
        parcela.status ===
          "PAGA",
    )
  ) {
    status = "PARCIAL";
  }

  return client.contaReceber.update({
    where: {
      id:
        contaReceberId,
    },

    data: {
      status,
    },
  });
}

async function sincronizarContas(
  ids,
) {
  if (
    ids.length === 0
  ) {
    return;
  }

  /* SINCRONIZACAO_LEITURA_SEM_TRANSACAO_INTERATIVA */
  for (
    const id of ids
  ) {
    await sincronizarConta(
      prisma,
      id,
    );
  }
}

async function buscarContaCompleta(
  client,
  id,
) {
  return client.contaReceber.findUnique({
    where: {
      id,
    },

    include:
      includeContaReceber,
  });
}

function tratarErro(
  error,
  response,
) {
  console.error(
    error,
  );

  if (
    error.statusCode
  ) {
    return response
      .status(
        error.statusCode,
      )
      .json({
        erro:
          error.message,
        ...(error.codigo ? { codigo: error.codigo } : {}),
        ...(error.producoesFechadasOuPagas
          ? { producoesFechadasOuPagas: error.producoesFechadasOuPagas }
          : {}),
      });
  }

  if (
    error.code ===
    "P2025"
  ) {
    return response
      .status(404)
      .json({
        erro:
          "Registro financeiro não encontrado.",
      });
  }

  if (
    error.code ===
    "P2002"
  ) {
    return response
      .status(400)
      .json({
        erro:
          "Este orçamento já possui uma conta a receber vinculada.",
      });
  }

  if (
    error.code ===
    "P2003"
  ) {
    return response
      .status(400)
      .json({
        erro:
          "Paciente, orçamento, conta ou parcela inválida.",
      });
  }

  if (
    error instanceof
    Prisma.PrismaClientValidationError
  ) {
    return response
      .status(400)
      .json({
        erro:
          "Os dados financeiros enviados são inválidos.",
      });
  }

  return response
    .status(500)
    .json({
      erro:
        error.message ||
        "Erro interno do servidor.",
    });
}

/*
 * STATUS_FINANCEIRO_DINAMICO_LEITURA
 *
 * A data pode tornar uma parcela atrasada sem que seja
 * necessario atualizar o banco durante uma requisicao GET.
 *
 * O status persistido continua sendo sincronizado nas
 * operacoes de escrita ja existentes.
 */
function aplicarStatusFinanceiroLeitura(
  conta,
) {
  if (!conta) {
    return conta;
  }

  const parcelas =
    Array.isArray(
      conta.parcelas,
    )
      ? conta.parcelas.map(
          (
            parcela,
          ) => {
            if (
              parcela.status ===
                "PAGA" ||
              parcela.status ===
                "CANCELADA"
            ) {
              return parcela;
            }

            const valorCentavos =
              decimalParaCentavos(
                parcela.valor,
              );

            const valorPagoCentavos =
              decimalParaCentavos(
                parcela.valorPago,
              );

            const saldoCentavos =
              Math.max(
                0,
                valorCentavos -
                  valorPagoCentavos,
              );

            if (
              saldoCentavos ===
              0
            ) {
              return {
                ...parcela,

                status:
                  "PAGA",
              };
            }

            if (
              estaVencida(
                parcela.vencimento,
              )
            ) {
              return {
                ...parcela,

                status:
                  "ATRASADA",
              };
            }

            if (
              valorPagoCentavos >
              0
            ) {
              return {
                ...parcela,

                status:
                  "PARCIAL",
              };
            }

            return {
              ...parcela,

              status:
                "PENDENTE",
            };
          },
        )
      : [];

  if (
    conta.status ===
    "CANCELADA"
  ) {
    return {
      ...conta,

      parcelas,
    };
  }

  let status =
    conta.status;

  if (
    parcelas.length >
      0 &&
    parcelas.every(
      (
        parcela,
      ) =>
        parcela.status ===
        "PAGA",
    )
  ) {
    status =
      "PAGA";
  }
  else if (
    parcelas.some(
      (
        parcela,
      ) =>
        parcela.status ===
        "ATRASADA",
    )
  ) {
    status =
      "ATRASADA";
  }
  else if (
    parcelas.some(
      (
        parcela,
      ) =>
        parcela.status ===
          "PARCIAL" ||
        parcela.status ===
          "PAGA",
    )
  ) {
    status =
      "PARCIAL";
  }
  else if (
    parcelas.length >
    0
  ) {
    status =
      "PENDENTE";
  }

  return {
    ...conta,

    status,

    parcelas,
  };
}
export async function listarContasPaciente(
  request,
  response,
) {
  try {
    const pacienteId =
      request.params
        .pacienteId;

    /*
     * GET_FINANCEIRO_SEM_ESCRITA_LISTA
     *
     * Consultas GET nao alteram parcelas nem contas.
     */
    const contas =
      await prisma.contaReceber.findMany({
        where: {
          pacienteId,
        },

        include:
          includeContaReceber,

        orderBy: [
          {
            dataCompetencia:
              "desc",
          },
          {
            createdAt:
              "desc",
          },
        ],
      });

    const mapaDuplicadas = mapearPossiveisDuplicadas(contas);
    return response.json(
      contas.map((conta) =>
        serializarConta(aplicarStatusFinanceiroLeitura(conta), mapaDuplicadas.get(conta.id) || []),
      ),
    );
  } catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}

export async function buscarContaReceber(
  request,
  response,
) {
  try {
    /* GET_FINANCEIRO_SEM_ESCRITA_CONTA */
    const conta =
      await buscarContaCompleta(
        prisma,
        request.params.id,
      );

    if (!conta) {
      return response
        .status(404)
        .json({
          erro:
            "Conta a receber não encontrada.",
        });
    }

    return response.json(
      serializarConta(
        aplicarStatusFinanceiroLeitura(
          conta,
        ),
      ),
    );
  } catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}

export async function criarContaReceber(
  request,
  response,
) {
  try {
    const pacienteId =
      request.params
        .pacienteId;

    const paciente =
      await prisma.paciente.findUnique({
        where: {
          id:
            pacienteId,
        },

        select: {
          id: true,
        },
      });

    if (!paciente) {
      throw criarErroValidacao(
        "Paciente não encontrado.",
        404,
      );
    }

    const orcamentoId =
      textoOuNull(
        request.body
          .orcamentoId,
      );

    let orcamento =
      null;

    if (
      orcamentoId
    ) {
      orcamento =
        await prisma.orcamento.findFirst({
          where: {
            id:
              orcamentoId,

            pacienteId,
          },

          include: {
            itens: true,
          },
        });

      if (!orcamento) {
        throw criarErroValidacao(
          "Orçamento não encontrado para este paciente.",
          404,
        );
      }
    }

    let valorTotalCentavos =
      valorParaCentavos(
        request.body
          .valorTotal,
        "Valor total",
        {
          valorPadrao:
            null,
          minimo:
            0.01,
        },
      );

    if (
      valorTotalCentavos ===
        null &&
      orcamento
    ) {
      valorTotalCentavos =
        calcularTotalOrcamento(
          orcamento,
        );
    }

    if (
      valorTotalCentavos ===
        null ||
      valorTotalCentavos <=
        0
    ) {
      throw criarErroValidacao(
        "Informe um valor total maior que zero.",
      );
    }

    const descricao =
      textoOuNull(
        request.body
          .descricao,
      ) ||
      textoOuNull(
        orcamento?.titulo,
      ) ||
      "Tratamento odontológico ou estético";

    const dataCompetencia =
      converterData(
        request.body
          .dataCompetencia,
        "Data de competência",
        new Date(),
      );

    const parcelas =
      prepararParcelas(
        request.body,
        valorTotalCentavos,
        {
          numeroParcelasPadrao:
            converterInteiroPositivo(
              request.body
                .numeroParcelas,
              "Quantidade de parcelas",
              orcamento
                ?.parcelas ||
                1,
            ),

          primeiroVencimentoPadrao:
            dataCompetencia,
        },
      );

    if (orcamentoId) {
      const contaDoOrcamento = await prisma.contaReceber.findFirst({
        where: { orcamentoId, status: { not: "CANCELADA" } },
        include: includeContaReceber,
      });
      if (contaDoOrcamento) {
        return response.status(200).json({
          ...serializarConta(contaDoOrcamento),
          contaExistente: true,
          contaReutilizada: true,
          origemContaReutilizada: "ORCAMENTO",
          avisoCobrancaUnica: avisoReutilizacaoConta("ORCAMENTO"),
          idempotente: true,
        });
      }
    } else if (request.body.confirmarCobrancaDistinta !== true) {
      // Manual x evolução/fechamento/orçamento: mesma descrição+valor
      // do paciente/área nos últimos 90 dias provavelmente é a mesma
      // cobrança. Não junta sozinho nem duplica em silêncio: devolve a
      // existente e só cria outra com confirmarCobrancaDistinta=true.
      const areaAtiva = request.areaAtiva || request.usuario?.areaAtiva || null;
      const inicioJanela = new Date(Date.now() - 90 * 86400000);
      const candidatas = await prisma.contaReceber.findMany({
        where: {
          pacienteId,
          ...(areaAtiva ? { areaSistema: areaAtiva } : {}),
          status: { not: "CANCELADA" },
          dataCompetencia: { gte: inicioJanela },
        },
        include: includeContaReceber,
        orderBy: { dataCompetencia: "desc" },
      }).catch(() => []);
      const contaNovaSuspeita = {
        id: "__nova__",
        pacienteId,
        areaSistema: areaAtiva,
        status: "PENDENTE",
        descricao,
        valorTotal: valorTotalCentavos / 100,
        dataCompetencia,
      };
      const duplicada = (candidatas || []).find((candidata) => {
        if (contasParecemDuplicadas(contaNovaSuspeita, candidata)) return true;
        // Conta já vinculada (evolução/orçamento/plano/fechamento) com
        // mesmo valor na janela: manual nova provavelmente duplica a
        // cobrança clínica mesmo com descrição diferente.
        const vinculada = Boolean(
          candidata.evolucaoClinicaId || candidata.orcamentoId ||
          candidata.planoTratamentoOdontologicoId ||
          candidata.planoTratamentoOdontologicoItemId,
        );
        return vinculada && decimalParaCentavos(candidata.valorTotal) === valorTotalCentavos;
      });
      if (duplicada) {
        const { origem } = origemContaReceber(duplicada);
        return response.status(409).json({
          erro:
            "Já existe uma conta a receber deste paciente nesta área com o mesmo valor" +
            (origem !== "MANUAL" ? " vinculada à cobrança clínica (evolução/orçamento/fechamento)" : " e descrição equivalente") +
            ". Use a conta existente ou confirme explicitamente que é uma cobrança distinta para criar outra.",
          codigo: "CONTA_POSSIVEL_DUPLICADA",
          requerConfirmacaoCobrancaDistinta: true,
          avisoCobranca: AVISO_POSSIVEL_DUPLICADA,
          contaExistente: serializarConta(duplicada),
        });
      }
    }

    const conta =
      await prisma.contaReceber.create({
        data: {
          pacienteId,

          orcamentoId,

          descricao,

          dataCompetencia,

          valorTotal:
            centavosParaDecimal(
              valorTotalCentavos,
            ),

          numeroParcelas:
            parcelas.length,

          status:
            "PENDENTE",

          observacoes:
            textoOuNull(
              request.body
                .observacoes,
            ),

          parcelas: {
            create:
              parcelas,
          },
        },

        include:
          includeContaReceber,
      });

    return response
      .status(201)
      .json(
        serializarConta(
          conta,
        ),
      );
  } catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}

export async function atualizarContaReceber(
  request,
  response,
) {
  try {
    const id =
      request.params.id;

    const contaAtual =
      await prisma.contaReceber.findUnique({
        where: {
          id,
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

    if (!contaAtual) {
      throw criarErroValidacao(
        "Conta a receber não encontrada.",
        404,
      );
    }

    if (
      contaAtual.status ===
      "CANCELADA"
    ) {
      throw criarErroValidacao(
        "Uma conta cancelada não pode ser alterada.",
      );
    }

    const alterarParcelas = [
      "valorTotal",
      "numeroParcelas",
      "primeiroVencimento",
      "parcelas",
    ].some(
      (
        propriedade,
      ) =>
        propriedadeExiste(
          request.body,
          propriedade,
        ),
    );

    const dadosAtualizacao =
      {};

    if (
      propriedadeExiste(
        request.body,
        "descricao",
      )
    ) {
      const descricao =
        textoOuNull(
          request.body
            .descricao,
        );

      if (!descricao) {
        throw criarErroValidacao(
          "Informe a descrição da conta.",
        );
      }

      dadosAtualizacao
        .descricao =
        descricao;
    }

    if (
      propriedadeExiste(
        request.body,
        "dataCompetencia",
      )
    ) {
      dadosAtualizacao
        .dataCompetencia =
        converterData(
          request.body
            .dataCompetencia,
          "Data de competência",
        );
    }

    if (
      propriedadeExiste(
        request.body,
        "observacoes",
      )
    ) {
      dadosAtualizacao
        .observacoes =
        textoOuNull(
          request.body
            .observacoes,
        );
    }

    if (
      propriedadeExiste(
        request.body,
        "orcamentoId",
      )
    ) {
      const orcamentoId =
        textoOuNull(
          request.body
            .orcamentoId,
        );

      if (
        orcamentoId
      ) {
        const orcamento =
          await prisma.orcamento.findFirst({
            where: {
              id:
                orcamentoId,

              pacienteId:
                contaAtual.pacienteId,
            },

            select: {
              id: true,
            },
          });

        if (!orcamento) {
          throw criarErroValidacao(
            "Orçamento não encontrado para este paciente.",
            404,
          );
        }
      }

      dadosAtualizacao
        .orcamentoId =
        orcamentoId;
    }

    if (
      alterarParcelas
    ) {
      const pagamentosAtivos =
        await prisma.pagamentoReceber.count({
          where: {
            contaReceberId:
              id,

            estornado:
              false,
          },
        });

      if (
        pagamentosAtivos >
        0
      ) {
        throw criarErroValidacao(
          "Não é possível alterar valor ou parcelas porque esta conta possui pagamentos ativos. Estorne os pagamentos antes da alteração.",
        );
      }

      const valorTotalCentavos =
        propriedadeExiste(
          request.body,
          "valorTotal",
        )
          ? valorParaCentavos(
              request.body
                .valorTotal,
              "Valor total",
              {
                minimo:
                  0.01,
              },
            )
          : decimalParaCentavos(
              contaAtual
                .valorTotal,
            );

      const primeiroVencimentoAtual =
        contaAtual
          .parcelas[0]
          ?.vencimento ||
        contaAtual
          .dataCompetencia;

      const parcelas =
        prepararParcelas(
          request.body,
          valorTotalCentavos,
          {
            numeroParcelasPadrao:
              contaAtual
                .numeroParcelas,

            primeiroVencimentoPadrao:
              primeiroVencimentoAtual,
          },
        );

      dadosAtualizacao
        .valorTotal =
        centavosParaDecimal(
          valorTotalCentavos,
        );

      dadosAtualizacao
        .numeroParcelas =
        parcelas.length;

      dadosAtualizacao
        .status =
        "PENDENTE";

      dadosAtualizacao
        .parcelas = {
        deleteMany: {},

        create:
          parcelas,
      };
    }

    await prisma.contaReceber.update({
      where: {
        id,
      },

      data:
        dadosAtualizacao,
    });

    await prisma.$transaction(
      async (
        transaction,
      ) => {
        await sincronizarConta(
          transaction,
          id,
        );
      },
    );

    const conta =
      await buscarContaCompleta(
        prisma,
        id,
      );

    return response.json(
      serializarConta(
        conta,
      ),
    );
  } catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}

export async function cancelarContaReceber(
  request,
  response,
) {
  try {
    const id =
      request.params.id;

    const motivo = propriedadeExiste(request.body, "motivo")
      ? textoOuNull(request.body.motivo)
      : null;

    // Transação única (varredura 14): cancelar a conta — avulsa,
    // de orçamento, de plano, de item, de evolução ou manual
    // adotada, inclusive após estorno do parcial — reverte
    // produção/repasse vinculados junto. Antes só conta/parcelas
    // cancelavam e produção R$ 450 / repasse R$ 180 ficavam
    // fantasmas nos totais. Repasse em fechamento/pago bloqueia
    // 409 dentro da transação: nada cancela pela metade.
    const producoesRevertidas = await prisma.$transaction(
      async (transaction) => {
        const conta =
          await transaction.contaReceber.findUnique({
            where: { id },
            select: {
              id: true,
              status: true,
              orcamentoId: true,
              planoTratamentoOdontologicoId: true,
              planoTratamentoOdontologicoItemId: true,
              evolucaoClinicaId: true,
              pacienteId: true,
              areaSistema: true,
            },
          });

        if (!conta) {
          throw criarErroValidacao(
            "Conta a receber não encontrada.",
            404,
          );
        }

        if (conta.status === "CANCELADA") {
          throw criarErroValidacao(
            "Esta conta já está cancelada.",
          );
        }

        const pagamentosAtivos =
          await transaction.pagamentoReceber.count({
            where: {
              contaReceberId: id,
              estornado: false,
            },
          });

        if (pagamentosAtivos > 0) {
          throw criarErroValidacao(
            "A conta possui pagamentos ativos. Estorne os pagamentos antes de cancelar.",
          );
        }

        const revertidas = await reverterProducoesAoCancelarConta(
          transaction,
          conta,
          {
            motivo: motivo
              ? `Produção/repasse cancelados pelo cancelamento da conta a receber: ${motivo}`
              : undefined,
          },
        );

        await transaction.parcelaReceber.updateMany({
          where: {
            contaReceberId: id,
          },

          data: {
            status: "CANCELADA",
            dataQuitacao: null,
          },
        });

        await transaction.contaReceber.update({
          where: { id },

          data: {
            status: "CANCELADA",
            observacoes: motivo ?? undefined,
          },
        });

        return revertidas;
      },
    );

    const contaAtualizada =
      await buscarContaCompleta(
        prisma,
        id,
      );

    return response.json({
      ...serializarConta(contaAtualizada),
      // Resumo da reversão na própria resposta: a auditoria geral
      // grava UMA entrada nomeando produção/repasse revertidos.
      producoesRevertidas,
    });
  } catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}

export async function excluirContaReceber(
  request,
  response,
) {
  try {
    const id =
      request.params.id;

    const quantidadePagamentos =
      await prisma.pagamentoReceber.count({
        where: {
          contaReceberId:
            id,
        },
      });

    if (
      quantidadePagamentos >
      0
    ) {
      throw criarErroValidacao(
        "Esta conta possui histórico de pagamentos e não pode ser excluída. Utilize o cancelamento.",
      );
    }

    // Excluir conta com produção vinculada deixaria a produção
    // órfã ("sem conta") e o repasse fantasma nos totais
    // (varredura 14): o caminho auditado é cancelar a conta, que
    // reverte produção/repasse junto.
    const producoesVinculadas = prisma.producaoProfissional?.count
      ? await prisma.producaoProfissional.count({
        where: {
          contaReceberId: id,
          statusRepasse: { notIn: ["CANCELADO", "CORTESIA"] },
        },
      }).catch(() => 0)
      : 0;
    if (producoesVinculadas > 0) {
      const erro = criarErroValidacao(
        "Esta conta possui produção/repasse vinculado e não pode ser excluída. Cancele a conta: o cancelamento reverte a produção e o repasse junto, com auditoria.",
        409,
      );
      erro.codigo = "CONTA_COM_PRODUCAO_VINCULADA";
      throw erro;
    }

    await prisma.contaReceber.delete({
      where: {
        id,
      },
    });

    return response
      .status(204)
      .send();
  } catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}

export async function registrarPagamento(
  request,
  response,
) {
  try {
    const parcelaId =
      request.params
        .parcelaId;

    const parcela =
      await prisma.parcelaReceber.findUnique({
        where: {
          id:
            parcelaId,
        },

        include: {
          contaReceber: true,

          pagamentos: {
            where: {
              estornado:
                false,
            },
          },
        },
      });

    if (!parcela) {
      throw criarErroValidacao(
        "Parcela não encontrada.",
        404,
      );
    }

    if (
      parcela.status ===
        "CANCELADA" ||
      parcela.contaReceber
        .status ===
        "CANCELADA"
    ) {
      throw criarErroValidacao(
        "Não é possível registrar pagamento em uma conta cancelada.",
      );
    }

    const valorParcelaCentavos =
      decimalParaCentavos(
        parcela.valor,
      );

    const valorPagoCentavos =
      parcela.pagamentos.reduce(
        (
          total,
          pagamento,
        ) =>
          total +
          decimalParaCentavos(
            pagamento.valor,
          ),
        0,
      );

    const saldoCentavos =
      Math.max(
        0,
        valorParcelaCentavos -
          valorPagoCentavos,
      );

    if (
      saldoCentavos ===
      0
    ) {
      throw criarErroValidacao(
        "Esta parcela já está totalmente paga.",
      );
    }

    const valorPagamentoCentavos =
      valorParaCentavos(
        request.body.valor,
        "Valor do pagamento",
        {
          minimo:
            0.01,
        },
      );

    if (
      valorPagamentoCentavos >
      saldoCentavos
    ) {
      throw criarErroValidacao(
        `O pagamento não pode ser maior que o saldo da parcela de R$ ${centavosParaNumero(
          saldoCentavos,
        ).toFixed(2)}.`,
      );
    }

    let formaPagamento;
    let formaPagamentoNome = null;
    const formaInformada = textoOuNull(request.body.formaPagamento) || textoOuNull(request.body.formaPagamentoNome);
    if (!formaInformada) {
      // Sem forma no corpo, vale a combinada na conta (aprovação do
      // orçamento); sem nenhuma, o erro continua claro.
      formaPagamento = formaPagamentoParaEnum(parcela.contaReceber.formaPagamento);
      formaPagamentoNome = parcela.contaReceber.formaPagamento || null;
      if (!formaPagamento) {
        throw criarErroValidacao("Informe a forma de pagamento.");
      }
    } else {
      // Nome cadastrado (dropdown varredura 6) ou tipo: valida contra
      // o cadastro das duas áreas e grava enum + nome escolhido.
      // Tipo puro sem cadastro continua aceito (legado/API).
      try {
        const formaCadastrada = await validarFormaPagamentoCadastrada(prisma, formaInformada, {
          areaSistema: parcela.contaReceber.areaSistema,
        });
        formaPagamento = formaPagamentoParaEnum(formaCadastrada.tipo || formaCadastrada.nome);
        formaPagamentoNome = formaCadastrada.nome;
      } catch (erroForma) {
        // Tipo puro legado só quando não há forma cadastrada daquele
        // tipo/nome; forma somente da outra área nunca entra pelo
        // fallback (varredura 7) e o nome não vira "Outro".
        if (
          erroForma?.codigo !== "FORMA_PAGAMENTO_OUTRA_AREA" &&
          formasPagamentoPermitidas.has(formaInformada.toUpperCase())
        ) {
          formaPagamento = normalizarFormaPagamento(formaInformada);
          formaPagamentoNome = formaPagamentoNome || null;
        } else {
          throw erroForma;
        }
      }
    }

    const resultado =
      await prisma.$transaction(
        async (
          transaction,
        ) => {
          // Corrida: dois pagamentos simultâneos na mesma parcela não
          // podem passar os dois pelo saldo lido fora da transação.
          if (transaction.$executeRaw) {
            await transaction.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`parcela-receber:${parcela.id}`}, 0))`;
            const totalAtivo = await transaction.pagamentoReceber.aggregate({
              where: { parcelaId: parcela.id, estornado: false },
              _sum: { valor: true },
            });
            if (decimalParaCentavos(totalAtivo._sum.valor || 0) + valorPagamentoCentavos > valorParcelaCentavos) {
              throw criarErroValidacao("O pagamento excede o saldo atual da parcela.", 409);
            }
          }
          const pagamento =
            await transaction.pagamentoReceber.create({
              data: {
                contaReceberId:
                  parcela
                    .contaReceberId,

                parcelaId:
                  parcela.id,

                dataPagamento:
                  converterData(
                    request.body
                      .dataPagamento,
                    "Data do pagamento",
                    new Date(),
                  ),

                valor:
                  centavosParaDecimal(
                    valorPagamentoCentavos,
                  ),

                formaPagamento,

                formaPagamentoNome,

                numeroDocumento:
                  textoOuNull(
                    request.body
                      .numeroDocumento,
                  ),

                observacoes:
                  textoOuNull(
                    request.body
                      .observacoes,
                  ),

                estornado:
                  false,
              },
            });

          await sincronizarParcela(
            transaction,
            parcela.id,
          );

          const contaSincronizada = await sincronizarConta(
            transaction,
            parcela
              .contaReceberId,
          );

          // Quitação (inclusive conta do orçamento) libera o repasse.
          let producoesLiberadas = 0;
          if (contaSincronizada?.status === "PAGA") {
            producoesLiberadas = await liberarProducoesDaContaQuitada(
              transaction,
              parcela.contaReceberId,
            );
          }

          return { ...pagamento, producoesLiberadas };
        },
      );

    const contaAtualizada =
      await buscarContaCompleta(
        prisma,
        parcela
          .contaReceberId,
      );

    return response
      .status(201)
      .json({
        pagamento:
          serializarPagamento(
            resultado,
          ),

        conta:
          serializarConta(
            contaAtualizada,
          ),
      });
  } catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}

export async function estornarPagamento(
  request,
  response,
) {
  try {
    const id =
      request.params.id;

    const pagamento =
      await prisma.pagamentoReceber.findUnique({
        where: {
          id,
        },
      });

    if (!pagamento) {
      throw criarErroValidacao(
        "Pagamento não encontrado.",
        404,
      );
    }

    if (
      pagamento.estornado
    ) {
      throw criarErroValidacao(
        "Este pagamento já foi estornado.",
      );
    }

    const reciboAtivo =
      await prisma.reciboPagamento.findFirst({
        where: {
          pagamentoReceberId:
            pagamento.id,

          status: {
            not:
              "CANCELADO",
          },
        },

        select: {
          id: true,
          numero: true,
          status: true,
        },
      });

    if (reciboAtivo) {
      const error =
        criarErroValidacao(
          reciboAtivo.numero
            ? `O pagamento possui o recibo ${reciboAtivo.numero}. Cancele o recibo antes de estornar o pagamento.`
            : "O pagamento possui um recibo em rascunho. Cancele o recibo antes de estornar o pagamento.",
          409,
        );

      error.codigo =
        "PAGAMENTO_COM_RECIBO_ATIVO";

      throw error;
    }

    const motivoEstorno =
      textoOuNull(
        request.body
          .motivoEstorno,
      );

    if (!motivoEstorno) {
      throw criarErroValidacao(
        "Informe o motivo do estorno.",
      );
    }

    await prisma.$transaction(
      async (
        transaction,
      ) => {
        // Varredura 15: repasse em fechamento/pago bloqueia o
        // estorno que desquita a conta, antes de qualquer escrita
        // (nada pela metade, nada muda no bloqueio).
        await garantirEstornoSemRepasseFechado(transaction, {
          contaReceberId: pagamento.contaReceberId,
          valorEstornoCentavos: paraCentavos(pagamento.valor) ?? 0,
        });

        await transaction.pagamentoReceber.update({
          where: {
            id,
          },

          data: {
            estornado:
              true,

            dataEstorno:
              new Date(),

            motivoEstorno,
          },
        });

        if (
          pagamento.parcelaId
        ) {
          await sincronizarParcela(
            transaction,
            pagamento
              .parcelaId,
          );
        }

        const contaSincronizada = await sincronizarConta(
          transaction,
          pagamento
            .contaReceberId,
        );

        if (contaSincronizada?.status !== "PAGA") {
          await reverterLiberacaoProducoesDaConta(
            transaction,
            pagamento.contaReceberId,
          );
        }
      },
    );

    const pagamentoAtualizado =
      await prisma.pagamentoReceber.findUnique({
        where: {
          id,
        },
      });

    const contaAtualizada =
      await buscarContaCompleta(
        prisma,
        pagamento
          .contaReceberId,
      );

    return response.json({
      pagamento:
        serializarPagamento(
          pagamentoAtualizado,
        ),

      conta:
        serializarConta(
          contaAtualizada,
        ),
    });
  } catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}


// Próximo vencimento da agenda financeira do paciente (varredura 12):
// "saldo restante" é o saldo REAL DA CONTA (total - recebido, via
// saldoContaCentavos), nunca só o resto da parcela exibida. Conta de
// 450 com 150 recebido e próxima parcela de 150: saldo 300, não 150.
// Conta de 333,33 com 111,11 recebido: saldo 222,22. O resto da
// parcela vai em saldoParcela, sem se passar pelo saldo da conta.
// Vale para as duas áreas: o resumo é o mesmo da ficha Odontologia e
// Harmonização (FinanceiroPaciente compartilhado).
export function montarProximoVencimentoResumo(contasValidas, hoje = new Date()) {
  const diaHoje = normalizarDia(hoje);
  const candidatas = (contasValidas || [])
    .flatMap((conta) =>
      (conta.parcelas || []).map((parcela) => ({ conta, parcela })),
    )
    .filter(({ parcela }) =>
      ["PENDENTE", "PARCIAL", "ATRASADA"].includes(parcela.status),
    )
    .sort(
      (a, b) =>
        new Date(a.parcela.vencimento).getTime() -
        new Date(b.parcela.vencimento).getTime(),
    );
  const proxima = candidatas.find(
    ({ parcela }) => normalizarDia(parcela.vencimento) >= diaHoje,
  );
  if (!proxima) return null;
  const { conta, parcela } = proxima;
  const saldoParcelaCentavos = Math.max(
    0,
    decimalParaCentavos(parcela.valor) -
      decimalParaCentavos(parcela.valorPago),
  );
  return {
    id: parcela.id,
    contaId: conta.id,
    descricaoConta: conta.descricao ?? null,
    numero: parcela.numero,
    vencimento: parcela.vencimento,
    valor: centavosParaNumero(decimalParaCentavos(parcela.valor)),
    valorPago: centavosParaNumero(decimalParaCentavos(parcela.valorPago)),
    saldoParcela: centavosParaNumero(saldoParcelaCentavos),
    saldo: centavosParaNumero(saldoContaCentavos(conta)),
    saldoCentavos: saldoContaCentavos(conta),
  };
}

export async function resumoFinanceiroPaciente(
  request,
  response,
) {
  try {
    const pacienteId =
      request.params
        .pacienteId;

    const paciente =
      await prisma.paciente.findUnique({
        where: {
          id:
            pacienteId,
        },

        select: {
          id: true,
          nome: true,
        },
      });

    if (!paciente) {
      throw criarErroValidacao(
        "Paciente não encontrado.",
        404,
      );
    }

    /*
     * GET_FINANCEIRO_SEM_ESCRITA_RESUMO
     *
     * O resumo apenas consulta os dados existentes.
     */
    const contasPersistidas =
      await prisma.contaReceber.findMany({
        where: {
          pacienteId,
        },

        include: {
          parcelas: true,
          pagamentos: true,
        },
      });

    const contas =
      contasPersistidas.map(
        (
          conta,
        ) =>
          aplicarStatusFinanceiroLeitura(
            conta,
          ),
      );

    const contasValidas =
      contas.filter(
        (
          conta,
        ) =>
          conta.status !==
          "CANCELADA",
      );

    const totalContratadoCentavos =
      contasValidas.reduce(
        (
          total,
          conta,
        ) =>
          total +
          decimalParaCentavos(
            conta.valorTotal,
          ),
        0,
      );

    const totalPagoCentavos =
      contasValidas.reduce(
        (
          total,
          conta,
        ) =>
          total +
          conta.pagamentos
            .filter(
              (
                pagamento,
              ) =>
                !pagamento.estornado,
            )
            .reduce(
              (
                subtotal,
                pagamento,
              ) =>
                subtotal +
                decimalParaCentavos(
                  pagamento.valor,
                ),
              0,
            ),
        0,
      );

    const parcelas =
      contasValidas.flatMap(
        (
          conta,
        ) =>
          conta.parcelas,
      );

    const totalAtrasadoCentavos =
      parcelas
        .filter(
          (
            parcela,
          ) =>
            parcela.status ===
            "ATRASADA",
        )
        .reduce(
          (
            total,
            parcela,
          ) =>
            total +
            Math.max(
              0,
              decimalParaCentavos(
                parcela.valor,
              ) -
                decimalParaCentavos(
                  parcela.valorPago,
                ),
            ),
          0,
        );

    const proximoVencimento =
      montarProximoVencimentoResumo(
        contasValidas,
      );

    return response.json({
      paciente,

      totalContratado:
        centavosParaNumero(
          totalContratadoCentavos,
        ),

      totalPago:
        centavosParaNumero(
          totalPagoCentavos,
        ),

      totalPendente:
        centavosParaNumero(
          Math.max(
            0,
            totalContratadoCentavos -
              totalPagoCentavos,
          ),
        ),

      totalAtrasado:
        centavosParaNumero(
          totalAtrasadoCentavos,
        ),

      quantidadeContas:
        contas.length,

      contasAbertas:
        contas.filter(
          (
            conta,
          ) =>
            conta.status ===
              "PENDENTE" ||
            conta.status ===
              "PARCIAL" ||
            conta.status ===
              "ATRASADA",
        ).length,

      contasPagas:
        contas.filter(
          (
            conta,
          ) =>
            conta.status ===
            "PAGA",
        ).length,

      contasCanceladas:
        contas.filter(
          (
            conta,
          ) =>
            conta.status ===
            "CANCELADA",
        ).length,

      parcelasVencidas:
        parcelas.filter(
          (
            parcela,
          ) =>
            parcela.status ===
            "ATRASADA",
        ).length,

      proximoVencimento,
    });
  } catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}

/*
 * Gestão Financeira — contas a RECEBER (2026-12-12).
 * Mesmos dados da aba Financeiro do paciente, com filtros por paciente,
 * vencimento (da parcela) e status (dinâmico: atrasada pelo calendário).
 * A baixa usa o mesmo registrarPagamento das parcelas do paciente,
 * montado também em POST /financeiro/parcelas-receber/:parcelaId/pagamentos.
 */
export async function listarContasReceberGestao(request, response) {
  try {
    const pacienteId = textoOuNull(request.query.pacienteId);
    const busca = textoOuNull(request.query.busca);
    const statusFiltro = String(request.query.status || "").trim().toUpperCase();
    const statusValidos = new Set(["PENDENTE", "PARCIAL", "PAGA", "ATRASADA", "CANCELADA"]);
    if (statusFiltro && !statusValidos.has(statusFiltro)) {
      throw criarErroValidacao("Status da conta a receber inválido.");
    }
    const vencimentoDe = converterData(request.query.vencimentoDe, "Vencimento inicial", null);
    const vencimentoAte = converterData(request.query.vencimentoAte, "Vencimento final", null);
    const pagina = Math.max(1, Number(request.query.pagina) || 1);
    const limite = Math.min(100, Math.max(1, Number(request.query.limite) || 20));

    const where = {};
    if (pacienteId) where.pacienteId = pacienteId;
    // Busca sem acento em memória (varredura 10).
    if (vencimentoDe || vencimentoAte) {
      where.parcelas = {
        some: {
          vencimento: {
            ...(vencimentoDe ? { gte: vencimentoDe } : {}),
            ...(vencimentoAte ? { lte: vencimentoAte } : {}),
          },
        },
      };
    }

    const encontradas = await prisma.contaReceber.findMany({
      where,
      include: includeContaReceber,
      orderBy: [{ dataCompetencia: "desc" }, { createdAt: "desc" }],
    });
    const contas = filtrarPorBuscaSemAcento(encontradas, busca, [
      "descricao",
      (conta) => conta.paciente?.nome,
    ]);

    const mapaDuplicadasGestao = mapearPossiveisDuplicadas(contas);
    const serializadas = contas
      .map((conta) => serializarConta(aplicarStatusFinanceiroLeitura(conta), mapaDuplicadasGestao.get(conta.id) || []))
      .filter((conta) => !statusFiltro || conta.status === statusFiltro);

    // Cards da aba Receber: resumo do conjunto filtrado inteiro
    // (nao so da pagina), sem conta cancelada no total/saldo/atraso
    // e com o historico de recebimentos nao estornados.
    const resumo = calcularResumoContasReceberGestao(serializadas, {
      filtroCanceladas: statusFiltro === "CANCELADA",
    });

    const total = serializadas.length;
    return response.json({
      itens: serializadas.slice((pagina - 1) * limite, pagina * limite),
      paginacao: { pagina, limite, total, totalPaginas: Math.max(1, Math.ceil(total / limite)) },
      resumo,
    });
  } catch (error) {
    return tratarErro(error, response);
  }
}
