import prisma from "../lib/prisma-multiarea.js";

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

function converterDataConsulta(
  valor,
  nomeCampo,
  valorPadrao,
) {
  if (
    valor === undefined ||
    valor === null ||
    valor === ""
  ) {
    return valorPadrao;
  }

  const texto =
    String(valor).trim();

  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(
      texto,
    )
  ) {
    throw criarErroValidacao(
      `${nomeCampo} deve estar no formato AAAA-MM-DD.`,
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
    throw criarErroValidacao(
      `${nomeCampo} inválida.`,
    );
  }

  return data;
}

function adicionarDias(
  dataOriginal,
  quantidade,
) {
  const data =
    new Date(
      dataOriginal,
    );

  data.setUTCDate(
    data.getUTCDate() +
      quantidade,
  );

  return data;
}

function primeiroDiaMes(
  dataOriginal,
) {
  return new Date(
    Date.UTC(
      dataOriginal.getUTCFullYear(),
      dataOriginal.getUTCMonth(),
      1,
    ),
  );
}

function adicionarMeses(
  dataOriginal,
  quantidade,
) {
  return new Date(
    Date.UTC(
      dataOriginal.getUTCFullYear(),
      dataOriginal.getUTCMonth() +
        quantidade,
      1,
    ),
  );
}

function normalizarDia(
  dataOriginal,
) {
  const data =
    new Date(
      dataOriginal,
    );

  return new Date(
    Date.UTC(
      data.getUTCFullYear(),
      data.getUTCMonth(),
      data.getUTCDate(),
    ),
  );
}

function dataParaTexto(
  data,
) {
  return data
    .toISOString()
    .slice(0, 10);
}

function decimalParaCentavos(
  valor,
) {
  return Math.round(
    Number(valor || 0) *
      100,
  );
}

function centavosParaNumero(
  valor,
) {
  return Number(
    (
      valor /
      100
    ).toFixed(2),
  );
}

function obterChaveMes(
  dataOriginal,
) {
  const data =
    new Date(
      dataOriginal,
    );

  return [
    data.getUTCFullYear(),
    String(
      data.getUTCMonth() +
        1,
    ).padStart(
      2,
      "0",
    ),
  ].join("-");
}

function obterNomeMes(
  dataOriginal,
) {
  const texto =
    new Intl.DateTimeFormat(
      "pt-BR",
      {
        month: "short",
        year: "2-digit",
        timeZone: "UTC",
      },
    ).format(
      dataOriginal,
    );

  return texto.replace(
    ".",
    "",
  );
}

function calcularValorPagoParcela(
  parcela,
) {
  return parcela.pagamentos.reduce(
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
}

function calcularSituacaoParcela(
  parcela,
  hoje,
) {
  const valorCentavos =
    decimalParaCentavos(
      parcela.valor,
    );

  const valorPagoCentavos =
    calcularValorPagoParcela(
      parcela,
    );

  const saldoCentavos =
    Math.max(
      0,
      valorCentavos -
        valorPagoCentavos,
    );

  const vencimento =
    normalizarDia(
      parcela.vencimento,
    );

  let status =
    "PENDENTE";

  if (
    parcela.status ===
    "CANCELADA"
  ) {
    status =
      "CANCELADA";
  } else if (
    saldoCentavos ===
    0
  ) {
    status =
      "PAGA";
  } else if (
    vencimento <
    hoje
  ) {
    status =
      "ATRASADA";
  } else if (
    valorPagoCentavos >
    0
  ) {
    status =
      "PARCIAL";
  }

  return {
    valorCentavos,
    valorPagoCentavos,
    saldoCentavos,
    vencimento,
    status,
  };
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
      });
  }

  return response
    .status(500)
    .json({
      erro:
        error.message ||
        "Não foi possível carregar o dashboard financeiro.",
    });
}

export async function obterDashboardFinanceiro(
  request,
  response,
) {
  try {
    const agora =
      new Date();

    const hoje =
      normalizarDia(
        agora,
      );

    const inicioMesAtual =
      new Date(
        Date.UTC(
          hoje.getUTCFullYear(),
          hoje.getUTCMonth(),
          1,
        ),
      );

    const dataInicio =
      converterDataConsulta(
        request.query
          .dataInicio,
        "Data inicial",
        inicioMesAtual,
      );

    const dataFim =
      converterDataConsulta(
        request.query
          .dataFim,
        "Data final",
        hoje,
      );

    if (
      dataInicio >
      dataFim
    ) {
      throw criarErroValidacao(
        "A data inicial não pode ser maior que a data final.",
      );
    }

    const dataFimExclusiva =
      adicionarDias(
        dataFim,
        1,
      );

    const inicioGrafico =
      adicionarMeses(
        primeiroDiaMes(
          dataFim,
        ),
        -5,
      );

    const [
      contas,
      pagamentosPeriodo,
      pagamentosGrafico,
      pagamentosRecentes,
    ] =
      await Promise.all([
        prisma.contaReceber.findMany({
          where: {
            status: {
              not:
                "CANCELADA",
            },
          },

          include: {
            paciente: {
              select: {
                id: true,
                nome: true,
                cpf: true,
                telefone: true,
                whatsapp: true,
              },
            },

            parcelas: {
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

              orderBy: {
                vencimento:
                  "asc",
              },
            },
          },

          orderBy: {
            dataCompetencia:
              "desc",
          },
        }),

        prisma.pagamentoReceber.findMany({
          where: {
            estornado:
              false,

            dataPagamento: {
              gte:
                dataInicio,

              lt:
                dataFimExclusiva,
            },

            contaReceber: {
              status: {
                not:
                  "CANCELADA",
              },
            },
          },

          select: {
            id: true,
            valor: true,
          },
        }),

        prisma.pagamentoReceber.findMany({
          where: {
            estornado:
              false,

            dataPagamento: {
              gte:
                inicioGrafico,

              lt:
                dataFimExclusiva,
            },

            contaReceber: {
              status: {
                not:
                  "CANCELADA",
              },
            },
          },

          select: {
            id: true,
            valor: true,
            dataPagamento: true,
          },
        }),

        prisma.pagamentoReceber.findMany({
          where: {
            estornado:
              false,

            contaReceber: {
              status: {
                not:
                  "CANCELADA",
              },
            },
          },

          include: {
            contaReceber: {
              select: {
                id: true,
                descricao: true,

                paciente: {
                  select: {
                    id: true,
                    nome: true,
                  },
                },
              },
            },

            parcela: {
              select: {
                id: true,
                numero: true,
                vencimento: true,
              },
            },
          },

          orderBy: [
            {
              dataPagamento:
                "desc",
            },
            {
              createdAt:
                "desc",
            },
          ],

          take: 10,
        }),
      ]);

    const contasPeriodo =
      contas.filter(
        (
          conta,
        ) =>
          conta.dataCompetencia >=
            dataInicio &&
          conta.dataCompetencia <
            dataFimExclusiva,
      );

    const totalContratadoCentavos =
      contasPeriodo.reduce(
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

    const totalRecebidoCentavos =
      pagamentosPeriodo.reduce(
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

    const parcelasDetalhadas =
      contas.flatMap(
        (
          conta,
        ) =>
          conta.parcelas.map(
            (
              parcela,
            ) => {
              const situacao =
                calcularSituacaoParcela(
                  parcela,
                  hoje,
                );

              return {
                id:
                  parcela.id,

                contaId:
                  conta.id,

                paciente:
                  conta.paciente,

                descricao:
                  conta.descricao,

                numero:
                  parcela.numero,

                quantidadeParcelas:
                  conta.numeroParcelas,

                vencimento:
                  parcela.vencimento,

                valor:
                  centavosParaNumero(
                    situacao
                      .valorCentavos,
                  ),

                valorPago:
                  centavosParaNumero(
                    situacao
                      .valorPagoCentavos,
                  ),

                saldo:
                  centavosParaNumero(
                    situacao
                      .saldoCentavos,
                  ),

                saldoCentavos:
                  situacao
                    .saldoCentavos,

                status:
                  situacao.status,
              };
            },
          ),
      );

    const parcelasEmAberto =
      parcelasDetalhadas.filter(
        (
          parcela,
        ) =>
          parcela.status !==
            "PAGA" &&
          parcela.status !==
            "CANCELADA" &&
          parcela.saldoCentavos >
            0,
      );

    const parcelasAtrasadas =
      parcelasEmAberto
        .filter(
          (
            parcela,
          ) =>
            parcela.status ===
            "ATRASADA",
        )
        .sort(
          (
            parcelaA,
            parcelaB,
          ) =>
            new Date(
              parcelaA.vencimento,
            ).getTime() -
            new Date(
              parcelaB.vencimento,
            ).getTime(),
        );

    const proximosVencimentos =
      parcelasEmAberto
        .filter(
          (
            parcela,
          ) =>
            normalizarDia(
              parcela.vencimento,
            ) >= hoje,
        )
        .sort(
          (
            parcelaA,
            parcelaB,
          ) =>
            new Date(
              parcelaA.vencimento,
            ).getTime() -
            new Date(
              parcelaB.vencimento,
            ).getTime(),
        );

    const totalPendenteCentavos =
      parcelasEmAberto.reduce(
        (
          total,
          parcela,
        ) =>
          total +
          parcela.saldoCentavos,
        0,
      );

    const totalAtrasadoCentavos =
      parcelasAtrasadas.reduce(
        (
          total,
          parcela,
        ) =>
          total +
          parcela.saldoCentavos,
        0,
      );

    const contasAbertasIds =
      new Set(
        parcelasEmAberto.map(
          (
            parcela,
          ) =>
            parcela.contaId,
        ),
      );

    const contasAtrasadasIds =
      new Set(
        parcelasAtrasadas.map(
          (
            parcela,
          ) =>
            parcela.contaId,
        ),
      );

    const mesesGrafico =
      Array.from(
        {
          length: 6,
        },
        (
          _,
          index,
        ) => {
          const dataMes =
            adicionarMeses(
              inicioGrafico,
              index,
            );

          return {
            chave:
              obterChaveMes(
                dataMes,
              ),

            mes:
              obterNomeMes(
                dataMes,
              ),

            contratadoCentavos:
              0,

            recebidoCentavos:
              0,
          };
        },
      );

    const mapaMeses =
      new Map(
        mesesGrafico.map(
          (
            mes,
          ) => [
            mes.chave,
            mes,
          ],
        ),
      );

    contas.forEach(
      (
        conta,
      ) => {
        if (
          conta.dataCompetencia <
            inicioGrafico ||
          conta.dataCompetencia >=
            dataFimExclusiva
        ) {
          return;
        }

        const chave =
          obterChaveMes(
            conta.dataCompetencia,
          );

        const mes =
          mapaMeses.get(
            chave,
          );

        if (!mes) {
          return;
        }

        mes.contratadoCentavos +=
          decimalParaCentavos(
            conta.valorTotal,
          );
      },
    );

    pagamentosGrafico.forEach(
      (
        pagamento,
      ) => {
        const chave =
          obterChaveMes(
            pagamento.dataPagamento,
          );

        const mes =
          mapaMeses.get(
            chave,
          );

        if (!mes) {
          return;
        }

        mes.recebidoCentavos +=
          decimalParaCentavos(
            pagamento.valor,
          );
      },
    );

    const graficoMensal =
      mesesGrafico.map(
        (
          mes,
        ) => ({
          chave:
            mes.chave,

          mes:
            mes.mes,

          contratado:
            centavosParaNumero(
              mes.contratadoCentavos,
            ),

          recebido:
            centavosParaNumero(
              mes.recebidoCentavos,
            ),
        }),
      );

    const pagamentosRecentesSerializados =
      pagamentosRecentes.map(
        (
          pagamento,
        ) => ({
          id:
            pagamento.id,

          contaId:
            pagamento
              .contaReceberId,

          parcelaId:
            pagamento
              .parcelaId,

          paciente:
            pagamento
              .contaReceber
              .paciente,

          descricao:
            pagamento
              .contaReceber
              .descricao,

          parcelaNumero:
            pagamento
              .parcela
              ?.numero ||
            null,

          vencimento:
            pagamento
              .parcela
              ?.vencimento ||
            null,

          dataPagamento:
            pagamento
              .dataPagamento,

          valor:
            Number(
              pagamento.valor,
            ),

          formaPagamento:
            pagamento
              .formaPagamento,

          numeroDocumento:
            pagamento
              .numeroDocumento,

          observacoes:
            pagamento
              .observacoes,
        }),
      );

    return response.json({
      periodo: {
        dataInicio:
          dataParaTexto(
            dataInicio,
          ),

        dataFim:
          dataParaTexto(
            dataFim,
          ),
      },

      resumo: {
        totalContratado:
          centavosParaNumero(
            totalContratadoCentavos,
          ),

        totalRecebido:
          centavosParaNumero(
            totalRecebidoCentavos,
          ),

        totalPendente:
          centavosParaNumero(
            totalPendenteCentavos,
          ),

        totalAtrasado:
          centavosParaNumero(
            totalAtrasadoCentavos,
          ),

        contasNovas:
          contasPeriodo.length,

        contasAbertas:
          contasAbertasIds.size,

        contasAtrasadas:
          contasAtrasadasIds.size,

        parcelasAbertas:
          parcelasEmAberto.length,

        parcelasAtrasadas:
          parcelasAtrasadas.length,

        pagamentosRealizados:
          pagamentosPeriodo.length,

        ticketMedioRecebido:
          pagamentosPeriodo.length >
          0
            ? centavosParaNumero(
                Math.round(
                  totalRecebidoCentavos /
                    pagamentosPeriodo.length,
                ),
              )
            : 0,
      },

      graficoMensal,

      proximosVencimentos:
        proximosVencimentos
          .slice(
            0,
            10,
          )
          .map(
            (
              parcela,
            ) => ({
              id:
                parcela.id,

              contaId:
                parcela.contaId,

              paciente:
                parcela.paciente,

              descricao:
                parcela.descricao,

              numero:
                parcela.numero,

              quantidadeParcelas:
                parcela.quantidadeParcelas,

              vencimento:
                parcela.vencimento,

              valor:
                parcela.valor,

              valorPago:
                parcela.valorPago,

              saldo:
                parcela.saldo,

              status:
                parcela.status,
            }),
          ),

      parcelasAtrasadas:
        parcelasAtrasadas
          .slice(
            0,
            10,
          )
          .map(
            (
              parcela,
            ) => ({
              id:
                parcela.id,

              contaId:
                parcela.contaId,

              paciente:
                parcela.paciente,

              descricao:
                parcela.descricao,

              numero:
                parcela.numero,

              quantidadeParcelas:
                parcela.quantidadeParcelas,

              vencimento:
                parcela.vencimento,

              valor:
                parcela.valor,

              valorPago:
                parcela.valorPago,

              saldo:
                parcela.saldo,

              status:
                parcela.status,
            }),
          ),

      pagamentosRecentes:
        pagamentosRecentesSerializados,
    });
  } catch (error) {
    return tratarErro(
      error,
      response,
    );
  }
}