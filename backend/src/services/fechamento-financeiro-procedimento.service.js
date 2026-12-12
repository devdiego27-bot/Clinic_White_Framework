import prisma from "../lib/prisma-multiarea.js";

const AREA_ODONTOLOGIA =
  "ODONTOLOGIA";

const ORIGEM_ODONTOLOGIA =
  "ODONTOLOGIA_PLANO_ITEM";

const FORMAS_PAGAMENTO =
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

const TIPOS_CUSTO =
  new Set([
    "PROTETICO",
    "LABORATORIO",
    "MATERIAL_ESPECIAL",
    "EXAME_TERCEIRIZADO",
    "OUTRO",
  ]);

function criarErro(
  mensagem,
  statusCode = 422,
  codigo = "ERRO_FECHAMENTO_FINANCEIRO",
) {
  const erro =
    new Error(
      mensagem,
    );

  erro.statusCode =
    statusCode;

  erro.status =
    statusCode;

  erro.codigo =
    codigo;

  return erro;
}

function arredondarMoeda(
  valor,
) {
  return Math.round(
    (
      Number(valor) +
      Number.EPSILON
    ) *
    100,
  ) / 100;
}

function normalizarValor({
  valor,
  campo,
  padrao = 0,
}) {
  if (
    valor === undefined ||
    valor === null ||
    valor === ""
  ) {
    return arredondarMoeda(
      padrao,
    );
  }

  const numero =
    Number(valor);

  if (
    !Number.isFinite(
      numero,
    ) ||
    numero < 0
  ) {
    throw criarErro(
      "O campo " +
        campo +
        " possui valor invalido.",
      422,
      "VALOR_FINANCEIRO_INVALIDO",
    );
  }

  return arredondarMoeda(
    numero,
  );
}

function normalizarInteiro({
  valor,
  campo,
  padrao = 1,
  minimo = 1,
  maximo = 60,
}) {
  const numero =
    valor === undefined ||
    valor === null ||
    valor === ""
      ? padrao
      : Number(valor);

  if (
    !Number.isInteger(
      numero,
    ) ||
    numero < minimo ||
    numero > maximo
  ) {
    throw criarErro(
      "O campo " +
        campo +
        " deve ser um numero inteiro entre " +
        minimo +
        " e " +
        maximo +
        ".",
      422,
      "NUMERO_PARCELAS_INVALIDO",
    );
  }

  return numero;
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
    String(valor)
      .trim();

  return texto ||
    null;
}

function normalizarData(
  valor,
  campo,
  padrao = null,
) {
  if (
    valor === undefined ||
    valor === null ||
    valor === ""
  ) {
    return padrao;
  }

  const data =
    valor instanceof Date
      ? valor
      : new Date(valor);

  if (
    Number.isNaN(
      data.getTime(),
    )
  ) {
    throw criarErro(
      "A data informada em " +
        campo +
        " e invalida.",
      422,
      "DATA_FINANCEIRA_INVALIDA",
    );
  }

  return data;
}

function criarParcelas({
  valorTotal,
  numeroParcelas,
  primeiroVencimento,
}) {
  const totalCentavos =
    Math.round(
      valorTotal *
      100,
    );

  const valorBase =
    Math.floor(
      totalCentavos /
      numeroParcelas,
    );

  const resto =
    totalCentavos %
    numeroParcelas;

  const parcelas =
    [];

  for (
    let indice = 0;
    indice <
      numeroParcelas;
    indice +=
      1
  ) {
    const valorCentavos =
      valorBase +
      (
        indice <
          resto
          ? 1
          : 0
      );

    const vencimento =
      new Date(
        primeiroVencimento,
      );

    vencimento.setMonth(
      vencimento.getMonth() +
        indice,
    );

    parcelas.push({
      numero:
        indice +
        1,

      vencimento,

      valor:
        valorCentavos /
        100,

      valorPago:
        0,

      status:
        "PENDENTE",
    });
  }

  return parcelas;
}

async function buscarItem({
  cliente,
  pacienteId,
  itemId,
}) {
  const item =
    await cliente
      .planoTratamentoOdontologicoItem
      .findFirst({
        where: {
          id:
            itemId,

          areaSistema:
            AREA_ODONTOLOGIA,

          plano: {
            areaSistema:
              AREA_ODONTOLOGIA,

            prontuario: {
              pacienteId,

              areaSistema:
                AREA_ODONTOLOGIA,
            },
          },
        },

        include: {
          procedimento:
            true,

          contaReceber: {
            include: {
              parcelas: {
                orderBy: {
                  numero:
                    "asc",
                },
              },
            },
          },

          custosProfissionais: {
            orderBy: {
              createdAt:
                "asc",
            },
          },

          plano: {
            select: {
              id:
                true,

              titulo:
                true,

              profissionalResponsavelId:
                true,

              profissionalResponsavel: {
                select: {
                  id:
                    true,

                  nome:
                    true,

                  perfil:
                    true,

                  ativo:
                    true,

                  areasPermitidas:
                    true,
                },
              },

              prontuario: {
                select: {
                  paciente: {
                    select: {
                      id:
                        true,

                      nome:
                        true,
                    },
                  },
                },
              },
            },
          },
        },
      });

  if (!item) {
    throw criarErro(
      "O procedimento nao foi encontrado para este paciente.",
      404,
      "PROCEDIMENTO_FINANCEIRO_NAO_ENCONTRADO",
    );
  }

  return item;
}

async function resolverProfissional({
  cliente,
  item,
  profissionalIdInformado = null,
}) {
  /*
   * PROFISSIONAL_ESCOLHIDO_NO_FECHAMENTO
   *
   * O modal de fechar procedimento permite escolher o profissional
   * ATIVO que recebe o repasse. Sem escolha, vale o responsavel do
   * item/plano. A validacao abaixo (ativo e com acesso a
   * Odontologia) vale para os dois caminhos.
   */
  const profissionalId =
    textoOpcional(profissionalIdInformado) ??
    item
      .profissionalResponsavelId ??
    item
      .plano
      .profissionalResponsavelId ??
    null;

  if (!profissionalId) {
    throw criarErro(
      "Selecione o profissional responsavel pelo procedimento para fechar financeiramente.",
      422,
      "PROFISSIONAL_FECHAMENTO_NAO_INFORMADO",
    );
  }

  const profissional =
    await cliente
      .usuario
      .findFirst({
        where: {
          id:
            profissionalId,

          // Quem produz nem sempre tem perfil PROFISSIONAL: a dona
          // da clinica costuma ser ADMIN e tambem recebe repasse
          // (mesma regra das opcoes de Producao e repasses).
          perfil: {
            in: ["PROFISSIONAL", "ADMIN"],
          },

          ativo:
            true,

          areasPermitidas: {
            has:
              AREA_ODONTOLOGIA,
          },
        },

        select: {
          id:
            true,

          nome:
            true,

          perfil:
            true,
        },
      });

  if (!profissional) {
    throw criarErro(
      "O profissional selecionado nao esta ativo com acesso a Odontologia. Escolha um profissional ativo.",
      422,
      "PROFISSIONAL_FECHAMENTO_INVALIDO",
    );
  }

  return profissional;
}

function validarPermissaoProfissional({
  usuario,
  profissional,
}) {
  if (
    usuario
      ?.perfil !==
    "PROFISSIONAL"
  ) {
    return;
  }

  if (
    usuario.id !==
    profissional.id
  ) {
    throw criarErro(
      "O profissional somente pode fechar procedimentos atribuidos a ele.",
      403,
      "PROFISSIONAL_NAO_RESPONSAVEL_PELO_PROCEDIMENTO",
    );
  }
}

function normalizarCustos({
  custos,
  profissional,
  usuario,
}) {
  if (
    custos === undefined ||
    custos === null
  ) {
    return [];
  }

  if (
    !Array.isArray(
      custos,
    )
  ) {
    throw criarErro(
      "Os custos profissionais devem ser enviados como uma lista.",
      422,
      "CUSTOS_PROFISSIONAIS_INVALIDOS",
    );
  }

  return custos.map(
    (
      custo,
      indice,
    ) => {
      const tipo =
        textoOpcional(
          custo?.tipo,
        ) ??
        "OUTRO";

      if (
        !TIPOS_CUSTO.has(
          tipo,
        )
      ) {
        throw criarErro(
          "O tipo do custo profissional " +
            (indice + 1) +
            " e invalido.",
          422,
          "TIPO_CUSTO_PROFISSIONAL_INVALIDO",
        );
      }

      const valor =
        normalizarValor({
          valor:
            custo?.valor,

          campo:
            "valor do custo profissional",
        });

      if (
        valor <= 0
      ) {
        throw criarErro(
          "O custo profissional deve ser maior que zero.",
          422,
          "VALOR_CUSTO_PROFISSIONAL_INVALIDO",
        );
      }

      const descricao =
        textoOpcional(
          custo?.descricao,
        ) ??
        (
          tipo ===
            "PROTETICO"
            ? "Custo com protetico"
            : "Custo do profissional"
        );

      return {
        areaSistema:
          AREA_ODONTOLOGIA,

        profissionalId:
          profissional.id,

        profissionalNome:
          profissional.nome,

        tipo,

        descricao,

        fornecedorNome:
          textoOpcional(
            custo?.fornecedorNome,
          ),

        valor,

        status:
          "PREVISTO",

        vencimento:
          normalizarData(
            custo?.vencimento,
            "vencimento do custo",
            null,
          ),

        observacoes:
          textoOpcional(
            custo?.observacoes,
          ),

        criadoPorId:
          usuario?.id ??
          null,

        criadoPorNome:
          usuario?.nome ??
          null,
      };
    },
  );
}

function calcularRepasseExistente({
  producao,
  valorCobrado,
  quantidade,
}) {
  const base =
    producao
      .baseCalculoRepasseAplicada ===
    "VALOR_TABELA"
      ? Number(
          producao.valorTabela,
        )
      : valorCobrado;

  let valorRepasse =
    0;

  if (
    producao
      .tipoRepasseAplicado ===
    "PERCENTUAL"
  ) {
    valorRepasse =
      base *
      (
        Number(
          producao
            .percentualRepasseAplicado,
        ) /
        100
      );
  }

  if (
    producao
      .tipoRepasseAplicado ===
    "VALOR_FIXO"
  ) {
    valorRepasse =
      Number(
        producao
          .valorFixoRepasseAplicado,
      ) *
      quantidade;
  }

  return {
    valorBaseRepasse:
      arredondarMoeda(
        base,
      ),

    valorRepasse:
      arredondarMoeda(
        valorRepasse,
      ),
  };
}

export async function listarFechamentosProcedimentos({
  pacienteId,
}) {
  const itens =
    await prisma
      .planoTratamentoOdontologicoItem
      .findMany({
        where: {
          areaSistema:
            AREA_ODONTOLOGIA,

          status: {
            not:
              "CANCELADO",
          },

          plano: {
            areaSistema:
              AREA_ODONTOLOGIA,

            prontuario: {
              pacienteId,

              areaSistema:
                AREA_ODONTOLOGIA,
            },
          },
        },

        include: {
          contaReceber: {
            include: {
              parcelas: {
                orderBy: {
                  numero:
                    "asc",
                },
              },
            },
          },

          custosProfissionais: {
            orderBy: {
              createdAt:
                "asc",
            },
          },

          plano: {
            select: {
              id:
                true,

              titulo:
                true,

              status:
                true,

              profissionalResponsavelId:
                true,


              profissionalResponsavel: {

                select: {

                  id:

                    true,


                  nome:

                    true,

                },

              },
            },
          },
        },

        orderBy: [
          {
            planoId:
              "asc",
          },
          {
            etapa:
              "asc",
          },
          {
            ordem:
              "asc",
          },
        ],
      });

  const ids =
    itens.map(
      (
        item,
      ) =>
        item.id,
    );

  const producoes =
    ids.length >
      0
      ? await prisma
          .producaoProfissional
          .findMany({
            where: {
              areaSistema:
                AREA_ODONTOLOGIA,

              pacienteId,

              origem:
                ORIGEM_ODONTOLOGIA,

              origemRegistroId: {
                in:
                  ids,
              },
            },
          })
      : [];

  const producaoPorItem =
    new Map(
      producoes.map(
        (
          producao,
        ) => [
          producao
            .origemRegistroId,
          producao,
        ],
      ),
    );

  const profissionaisAtivos =
    await prisma.usuario.findMany({
      where: {
        perfil: {
          in: ["PROFISSIONAL", "ADMIN"],
        },
        ativo: true,
        areasPermitidas: {
          has: AREA_ODONTOLOGIA,
        },
      },

      select: {
        id: true,
        nome: true,
        profissao: true,
      },

      orderBy: {
        nome: "asc",
      },
    });

  return {
    profissionaisAtivos,

    itens:
      itens.map(
        (
          item,
        ) => ({
          ...item,

          profissionalResponsavelNome:
            item.profissionalResponsavelNome ??
            item.plano
              .profissionalResponsavel
              ?.nome ??
            null,

          profissionalEfetivoId:
            item.profissionalResponsavelId ??
            item.plano.profissionalResponsavelId ??
            null,

          producao:
            producaoPorItem.get(
              item.id,
            ) ??
            null,
        }),
      ),
  };
}

export async function fecharFinanceiroProcedimento({
  pacienteId,
  itemId,
  dados = {},
  usuario,
}) {
  if (!usuario?.id) {
    throw criarErro(
      "Usuario autenticado nao identificado.",
      401,
      "USUARIO_FECHAMENTO_NAO_IDENTIFICADO",
    );
  }

  const itemInicial =
    await buscarItem({
      cliente:
        prisma,

      pacienteId,

      itemId,
    });

  if (
    itemInicial.status ===
    "CANCELADO"
  ) {
    throw criarErro(
      "Nao e possivel fechar financeiramente um procedimento cancelado.",
      409,
      "PROCEDIMENTO_CANCELADO",
    );
  }

  if (
    itemInicial
      .statusFechamentoFinanceiro ===
    "FECHADO"
  ) {
    throw criarErro(
      "Este procedimento ja possui fechamento financeiro.",
      409,
      "PROCEDIMENTO_FINANCEIRO_JA_FECHADO",
    );
  }

  const profissional =
    await resolverProfissional({
      cliente:
        prisma,

      item:
        itemInicial,

      profissionalIdInformado:
        dados.profissionalId,
    });

  validarPermissaoProfissional({
    usuario,
    profissional,
  });

  const desconto =
    normalizarValor({
      valor:
        dados.desconto,

      campo:
        "desconto",

      padrao:
        Number(
          itemInicial.desconto,
        ),
    });

  const acrescimo =
    normalizarValor({
      valor:
        dados.acrescimo,

      campo:
        "acrescimo",

      padrao:
        Number(
          itemInicial.acrescimo,
        ),
    });

  const justificativaDesconto =
    textoOpcional(
      dados.justificativaDesconto,
    );

  const justificativaAcrescimo =
    textoOpcional(
      dados.justificativaAcrescimo,
    );

  if (
    desconto >
      0 &&
    !justificativaDesconto
  ) {
    throw criarErro(
      "Informe a justificativa do desconto.",
      422,
      "JUSTIFICATIVA_DESCONTO_OBRIGATORIA",
    );
  }

  if (
    acrescimo >
      0 &&
    !justificativaAcrescimo
  ) {
    throw criarErro(
      "Informe a justificativa do acrescimo.",
      422,
      "JUSTIFICATIVA_ACRESCIMO_OBRIGATORIA",
    );
  }

  const quantidade =
    Number(
      itemInicial.quantidade,
    );

  const valorUnitario =
    Number(
      itemInicial.valorUnitario,
    );

  const subtotal =
    arredondarMoeda(
      quantidade *
      valorUnitario,
    );

  const valorFinal =
    arredondarMoeda(
      Math.max(
        0,
        subtotal -
          desconto +
          acrescimo,
      ),
    );

  const numeroParcelas =
    normalizarInteiro({
      valor:
        dados.numeroParcelas,

      campo:
        "numero de parcelas",

      padrao:
        1,
    });

  const primeiroVencimento =
    normalizarData(
      dados.primeiroVencimento,
      "primeiro vencimento",
      new Date(),
    );

  const formaPagamento =
    textoOpcional(
      dados.formaPagamento,
    );

  if (
    valorFinal >
      0
  ) {
    if (
      !formaPagamento ||
      !FORMAS_PAGAMENTO.has(
        formaPagamento,
      )
    ) {
      throw criarErro(
        "Informe uma forma de pagamento valida.",
        422,
        "FORMA_PAGAMENTO_FECHAMENTO_INVALIDA",
      );
    }
  }

  /* PAGAMENTO_RECEBIDO_NO_FECHAMENTO */
  const recebidoAgora =
    valorFinal >
      0 &&
    dados.recebidoAgora ===
      true;

  const custos =
    normalizarCustos({
      custos:
        dados.custosProfissionais,

      profissional,

      usuario,
    });

  const agora =
    new Date();

  return prisma.$transaction(
    async (
      cliente,
    ) => {
      /* TRANSACTION_FECHAMENTO_OTIMIZADA */
      const itemAtual =
        await cliente
          .planoTratamentoOdontologicoItem
          .findFirst({
            where: {
              id:
                itemId,

              areaSistema:
                AREA_ODONTOLOGIA,

              plano: {
                areaSistema:
                  AREA_ODONTOLOGIA,

                prontuario: {
                  pacienteId,

                  areaSistema:
                    AREA_ODONTOLOGIA,
                },
              },
            },

            select: {
              id:
                true,

              status:
                true,

              statusFechamentoFinanceiro:
                true,

              procedimentoNome:
                true,

              quantidade:
                true,
            },
          });

      if (!itemAtual) {
        throw criarErro(
          "O procedimento nao foi encontrado durante o fechamento financeiro.",
          404,
          "PROCEDIMENTO_FINANCEIRO_NAO_ENCONTRADO",
        );
      }
      if (
        itemAtual
          .statusFechamentoFinanceiro ===
        "FECHADO"
      ) {
        throw criarErro(
          "O procedimento foi fechado financeiramente por outro usuario.",
          409,
          "PROCEDIMENTO_FINANCEIRO_JA_FECHADO",
        );
      }

      const contaExistente =
        await cliente
          .contaReceber
          .findUnique({
            where: {
              planoTratamentoOdontologicoItemId:
                itemId,
            },
          });

      if (contaExistente) {
        throw criarErro(
          "Ja existe uma conta a receber vinculada a este procedimento.",
          409,
          "CONTA_PROCEDIMENTO_JA_EXISTENTE",
        );
      }

      let contaReceber =
        null;

      if (
        valorFinal >
        0
      ) {
        const parcelas =
          criarParcelas({
            valorTotal:
              valorFinal,

            numeroParcelas,

            primeiroVencimento,
          });

        contaReceber =
          await cliente
            .contaReceber
            .create({
              data: {
                areaSistema:
                  AREA_ODONTOLOGIA,

                pacienteId,

                planoTratamentoOdontologicoItemId:
                  itemId,

                descricao:
                  itemAtual
                    .procedimentoNome,

                dataCompetencia:
                  agora,

                valorTotal:
                  valorFinal,

                numeroParcelas,

                status:
                  "PENDENTE",

                observacoes:
                  textoOpcional(
                    dados.observacoes,
                  ),

                parcelas: {
                  create:
                    parcelas,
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
      }

      if (
        recebidoAgora &&
        contaReceber
      ) {
        for (
          const parcela
          of contaReceber.parcelas
        ) {
          await cliente
            .pagamentoReceber
            .create({
              data: {
                contaReceberId:
                  contaReceber.id,

                parcelaId:
                  parcela.id,

                dataPagamento:
                  agora,

                valor:
                  parcela.valor,

                formaPagamento,

                numeroDocumento:
                  null,

                observacoes:
                  "Pagamento registrado automaticamente no fechamento financeiro do procedimento.",

                estornado:
                  false,
              },
            });

          await cliente
            .parcelaReceber
            .update({
              where: {
                id:
                  parcela.id,
              },

              data: {
                valorPago:
                  parcela.valor,

                status:
                  "PAGA",

                dataQuitacao:
                  agora,
              },
            });
        }

        await cliente
          .contaReceber
          .update({
            where: {
              id:
                contaReceber.id,
            },

            data: {
              status:
                "PAGA",
            },
          });

        contaReceber =
          await cliente
            .contaReceber
            .findUnique({
              where: {
                id:
                  contaReceber.id,
              },

              include: {
                parcelas: {
                  orderBy: {
                    numero:
                      "asc",
                  },
                },

                pagamentos: {
                  orderBy: {
                    dataPagamento:
                      "asc",
                  },
                },
              },
            });
      }

      const itemFechado =
        await cliente
          .planoTratamentoOdontologicoItem
          .update({
            where: {
              id:
                itemId,
            },

            data: {
              desconto,

              acrescimo,

              profissionalResponsavelId:
                profissional.id,

              profissionalResponsavelNome:
                profissional.nome,

              valorTotal:
                valorFinal,

              justificativaDesconto,

              justificativaAcrescimo,

              statusFechamentoFinanceiro:
                "FECHADO",

              fechadoFinanceiroEm:
                agora,

              fechadoFinanceiroPorId:
                usuario.id,

              fechadoFinanceiroPorNome:
                usuario.nome ??
                null,

              formaPagamentoFechamento:
                valorFinal >
                  0
                  ? formaPagamento
                  : null,

              numeroParcelasFechamento:
                valorFinal >
                  0
                  ? numeroParcelas
                  : null,

              primeiroVencimentoEm:
                valorFinal >
                  0
                  ? primeiroVencimento
                  : null,

              observacoesFechamentoFinanceiro:
                textoOpcional(
                  dados.observacoes,
                ),
            },
          });

      if (
        custos.length >
        0
      ) {
        await cliente
          .custoProfissionalProcedimento
          .createMany({
            data:
              custos.map(
                (
                  custo,
                ) => ({
                  ...custo,

                  itemPlanoId:
                    itemId,
                }),
              ),
          });
      }

      const custosRegistrados =
        await cliente
          .custoProfissionalProcedimento
          .findMany({
            where: {
              itemPlanoId:
                itemId,

              status: {
                not:
                  "CANCELADO",
              },
            },

            orderBy: {
              createdAt:
                "asc",
            },
          });

      const totalCustos =
        arredondarMoeda(
          custosRegistrados.reduce(
            (
              total,
              custo,
            ) =>
              total +
              Number(
                custo.valor,
              ),
            0,
          ),
        );

      const producao =
        await cliente
          .producaoProfissional
          .findUnique({
            where: {
              origem_origemRegistroId: {
                origem:
                  ORIGEM_ODONTOLOGIA,

                origemRegistroId:
                  itemId,
              },
            },
          });

      let producaoAtualizada =
        producao;

      if (
        producao &&
        producao.profissionalId !== profissional.id &&
        producao.statusRepasse !== "PREVISTO"
      ) {
        throw criarErro(
          "O repasse deste procedimento ja foi liberado para outro profissional e nao pode ser transferido no fechamento.",
          409,
          "REPASSE_JA_LIBERADO_OUTRO_PROFISSIONAL",
        );
      }

      if (producao) {
        const repasse =
          calcularRepasseExistente({
            producao,

            valorCobrado:
              valorFinal,

            quantidade:
              Number(
                itemAtual.quantidade,
              ),
          });

        const valorRepasseLiquido =
          arredondarMoeda(
            repasse
              .valorRepasse -
            totalCustos,
          );

        producaoAtualizada =
          await cliente
            .producaoProfissional
            .update({
              where: {
                id:
                  producao.id,
              },

              data: {
                profissionalId:
                  profissional.id,

                profissionalNome:
                  profissional.nome,

                contaReceberId:
                  contaReceber
                    ?.id ??
                  producao
                    .contaReceberId,

                valorCobrado:
                  valorFinal,

                valorBaseRepasse:
                  repasse
                    .valorBaseRepasse,

                valorRepasse:
                  repasse
                    .valorRepasse,

                valorCustosProfissionais:
                  totalCustos,

                valorRepasseLiquido,
              },
            });

        await cliente
          .custoProfissionalProcedimento
          .updateMany({
            where: {
              itemPlanoId:
                itemId,

              status: {
                not:
                  "CANCELADO",
              },
            },

            data: {
              producaoId:
                producao.id,
            },
          });
      }

      return {
        item:
          itemFechado,

        profissional,

        contaReceber,

        custosProfissionais:
          custosRegistrados,

        producao:
          producaoAtualizada,

        resumo: {
          subtotal,

          desconto,

          acrescimo,

          valorFinal,

          recebidoAgora,

          valorRecebido:
            recebidoAgora
              ? valorFinal
              : 0,

          totalCustosProfissionais:
            totalCustos,

          repasseBruto:
            producaoAtualizada
              ? Number(
                  producaoAtualizada
                    .valorRepasse,
                )
              : null,

          repasseLiquido:
            producaoAtualizada
              ? Number(
                  producaoAtualizada
                    .valorRepasseLiquido,
                )
              : null,
        },
      };
    },
    {
      maxWait:
        15000,

      timeout:
        30000,
    },
  );
}
