import prisma from "../lib/prisma-multiarea.js";
import { whereProfissionaisDaArea } from "../lib/profissionais-area.js";
import {
  calcularRepasseProcedimento,
} from "./repasse-procedimento.js";
import { avisoReutilizacaoConta, buscarContasManuaisCompativeis } from "./cobranca-unica.service.js";
import {
  formaPagamentoParaEnum,
  validarFormaPagamentoCadastrada,
} from "./orcamento-unificado.service.js";
import { liberarProducoesDaContaQuitada } from "./gestao-repasse-profissional.service.js";
import {
  arredondarCentavos,
  deCentavos,
  multiplicarCentavos,
  paraCentavos,
  percentualCentavos,
  ratearCentavos,
} from "../utils/dinheiro.js";
import { valorEfetivoItemPlanoCentavos } from "./producao-profissional.service.js";
import { valorEfetivoItemCentavos } from "./cobranca-unica.service.js";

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

function arredondarMoeda(valor) {
  return arredondarCentavos(valor ?? 0);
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

              desconto:
                true,

              acrescimo:
                true,

              valorTotal:
                true,

              itens: {
                select: {
                  id: true,
                  status: true,
                  quantidade: true,
                  valorUnitario: true,
                  desconto: true,
                  acrescimo: true,
                  valorTotal: true,
                },
              },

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
      "O procedimento não foi encontrado para este paciente.",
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
      "Selecione o profissional responsável pelo procedimento para fechar financeiramente.",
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

          OR: [
            { areasPermitidas: { has: AREA_ODONTOLOGIA } },
            { areasPermitidas: { isEmpty: true } },
          ],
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
      "O profissional selecionado não está ativo com acesso à Odontologia. Escolha um profissional ativo.",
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
      "O profissional somente pode fechar procedimentos atribuídos a ele.",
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

// Repasse no fechamento: produção PREVISTA usa a regra ATUAL do
// procedimento cadastrado (30% configurado depois da conclusão do
// item não pode continuar "Sem repasse"); produção já liberada
// preserva o snapshot da liberação.
export function calcularRepasseFechamento({
  producao,
  procedimento,
  valorCobrado,
  quantidade,
  valorTabela,
}) {
  if (producao && producao.statusRepasse !== "PREVISTO") {
    // Com desconto, base é o cobrado mesmo no snapshot (varredura
    // 11), e o percentual fecha em centavos exatos, sem float.
    const temDesconto = (paraCentavos(valorCobrado) ?? 0)
      < (paraCentavos(producao.valorTabela) ?? 0);
    const baseCalculo = temDesconto
      ? "VALOR_COBRADO"
      : producao.baseCalculoRepasseAplicada;
    const base = baseCalculo === "VALOR_TABELA"
      ? Number(producao.valorTabela)
      : valorCobrado;
    let valorRepasse = 0;
    if (producao.tipoRepasseAplicado === "PERCENTUAL") {
      valorRepasse = deCentavos(
        percentualCentavos(
          paraCentavos(base) ?? 0,
          producao.percentualRepasseAplicado,
        ) ?? 0,
      );
    }
    if (producao.tipoRepasseAplicado === "VALOR_FIXO") {
      valorRepasse = deCentavos(
        multiplicarCentavos(quantidade, producao.valorFixoRepasseAplicado) ?? 0,
      );
    }
    return {
      tipoRepasseAplicado: producao.tipoRepasseAplicado,
      percentualRepasseAplicado: producao.percentualRepasseAplicado,
      valorFixoRepasseAplicado: producao.valorFixoRepasseAplicado,
      baseCalculoRepasseAplicada: baseCalculo,
      valorBaseRepasse: arredondarMoeda(base),
      valorRepasse: arredondarMoeda(valorRepasse),
    };
  }
  const repasse = calcularRepasseProcedimento({
    procedimento,
    quantidade,
    valorTabela,
    valorCobrado,
  });
  return {
    tipoRepasseAplicado: repasse.tipo,
    percentualRepasseAplicado: repasse.percentual,
    valorFixoRepasseAplicado: repasse.valorFixo,
    baseCalculoRepasseAplicada: repasse.baseCalculo,
    valorBaseRepasse: repasse.valorBase,
    valorRepasse: repasse.valorRepasse,
  };
}

// Varredura 15 (MÉDIA desconto geral não herdado no fechamento):
// plano 500 com desconto geral 50 (total 450) fechava o item
// pedindo redigitar 50 — sem redigitar, cobrava 500 divergente do
// plano/conta; redigitando 500 na cortesia, o item líquido 0 +
// desconto geral 500 fazia a lista exibir -500 (desconto duplo).
// Herança única: a fatia do desconto/acréscimo GERAL do plano é
// rateada pelos itens (peso = líquido do item) e somada ao
// desconto/acréscimo do item no fechamento. O item gravado
// preserva desconto/valorTotal originais (pré-geral), então
// subtotal dos itens - desconto geral + acréscimo geral continua
// sendo o total do plano em lista, detalhe e conta.
export function calcularHerancaFechamentoPlano({ plano, item }) {
  const itens = (plano?.itens || []).filter(
    (atual) => atual && atual.status !== "CANCELADO",
  );
  const pesoItem = (atual) => {
    const gravado = paraCentavos(atual.valorTotal);
    if (gravado !== null) return Math.max(0, gravado);
    return Math.max(
      0,
      (multiplicarCentavos(atual.quantidade ?? 1, atual.valorUnitario ?? 0) ?? 0)
        - (paraCentavos(atual.desconto) ?? 0)
        + (paraCentavos(atual.acrescimo) ?? 0),
    );
  };
  const pesos = itens.map(pesoItem);
  const indice = itens.findIndex((atual) => atual.id === item?.id);
  const descontoGeralCentavos = Math.max(0, paraCentavos(plano?.desconto) ?? 0);
  const acrescimoGeralCentavos = Math.max(0, paraCentavos(plano?.acrescimo) ?? 0);
  const fatiaDescontoGeralCentavos = indice >= 0
    ? (ratearCentavos(descontoGeralCentavos, pesos)[indice] ?? 0)
    : 0;
  const fatiaAcrescimoGeralCentavos = indice >= 0
    ? (ratearCentavos(acrescimoGeralCentavos, pesos)[indice] ?? 0)
    : 0;
  const descontoItemCentavos = Math.max(0, paraCentavos(item?.desconto) ?? 0);
  const acrescimoItemCentavos = Math.max(0, paraCentavos(item?.acrescimo) ?? 0);
  const descontoHerdadoCentavos = descontoItemCentavos + fatiaDescontoGeralCentavos;
  const acrescimoHerdadoCentavos = acrescimoItemCentavos + fatiaAcrescimoGeralCentavos;
  const subtotalCentavos = multiplicarCentavos(
    item?.quantidade ?? 1,
    item?.valorUnitario ?? 0,
  ) ?? 0;
  return {
    descontoGeralCentavos,
    acrescimoGeralCentavos,
    fatiaDescontoGeralCentavos,
    fatiaAcrescimoGeralCentavos,
    descontoItemCentavos,
    acrescimoItemCentavos,
    descontoHerdadoCentavos,
    acrescimoHerdadoCentavos,
    subtotalCentavos,
    valorFinalHerdadoCentavos: subtotalCentavos
      - descontoHerdadoCentavos
      + acrescimoHerdadoCentavos,
    temAjusteGeral: descontoGeralCentavos > 0 || acrescimoGeralCentavos > 0,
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

              desconto:
                true,

              acrescimo:
                true,

              valorTotal:
                true,

              itens: {
                select: {
                  id: true,
                  status: true,
                  quantidade: true,
                  valorUnitario: true,
                  desconto: true,
                  acrescimo: true,
                  valorTotal: true,
                },
              },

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
      where: whereProfissionaisDaArea(AREA_ODONTOLOGIA),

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
        ) => {
          const heranca = calcularHerancaFechamentoPlano({
            plano: item.plano,
            item,
          });
          return {
          ...item,

          // Desconto/acréscimo herdados do plano (varredura 15):
          // a tela pré-preenche o fechamento sem redigitar.
          descontoGeralPlano: deCentavos(heranca.descontoGeralCentavos),
          acrescimoGeralPlano: deCentavos(heranca.acrescimoGeralCentavos),
          fatiaDescontoGeralPlano: deCentavos(heranca.fatiaDescontoGeralCentavos),
          fatiaAcrescimoGeralPlano: deCentavos(heranca.fatiaAcrescimoGeralCentavos),
          descontoHerdadoFechamento: deCentavos(heranca.descontoHerdadoCentavos),
          acrescimoHerdadoFechamento: deCentavos(heranca.acrescimoHerdadoCentavos),
          valorFinalHerdadoFechamento: deCentavos(heranca.valorFinalHerdadoCentavos),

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
          };
        }),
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
      "Usuário autenticado não identificado.",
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
      "Não é possível fechar financeiramente um procedimento cancelado.",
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
      "Este procedimento já possui fechamento financeiro.",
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

  // Herança do desconto/acréscimo geral do plano (varredura 15):
  // padrão do fechamento é o herdado, sem redigitar.
  const heranca = calcularHerancaFechamentoPlano({
    plano: itemInicial.plano,
    item: itemInicial,
  });
  const desconto =
    normalizarValor({
      valor:
        dados.desconto,

      campo:
        "desconto",

      padrao:
        deCentavos(heranca.descontoHerdadoCentavos),
    });

  const acrescimo =
    normalizarValor({
      valor:
        dados.acrescimo,

      campo:
        "acrescimo",

      padrao:
        deCentavos(heranca.acrescimoHerdadoCentavos),
    });

  const justificativaDesconto =
    textoOpcional(
      dados.justificativaDesconto,
    ) || (heranca.fatiaDescontoGeralCentavos > 0
      && (paraCentavos(desconto) ?? 0) === heranca.descontoHerdadoCentavos
      ? `Desconto geral do plano herdado no fechamento (fatia de ${deCentavos(heranca.fatiaDescontoGeralCentavos).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}).`
      : textoOpcional(itemInicial.justificativaDesconto));

  const justificativaAcrescimo =
    textoOpcional(
      dados.justificativaAcrescimo,
    ) || (heranca.fatiaAcrescimoGeralCentavos > 0
      && (paraCentavos(acrescimo) ?? 0) === heranca.acrescimoHerdadoCentavos
      ? `Acréscimo geral do plano herdado no fechamento (fatia de ${deCentavos(heranca.fatiaAcrescimoGeralCentavos).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}).`
      : textoOpcional(itemInicial.justificativaAcrescimo));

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

  // Centavos exatos (varredura 10); desconto maior que o subtotal
  // é erro claro, nunca clamp silencioso para zero.
  const subtotalCentavos = multiplicarCentavos(quantidade, valorUnitario) ?? 0;
  const descontoCentavos = paraCentavos(desconto) ?? 0;
  const acrescimoCentavos = paraCentavos(acrescimo) ?? 0;
  if (descontoCentavos > subtotalCentavos + acrescimoCentavos) {
    throw criarErro(
      "O desconto é maior que o valor do procedimento. Ajuste o desconto.",
      422,
      "DESCONTO_MAIOR_QUE_TOTAL",
    );
  }
  const subtotal = deCentavos(subtotalCentavos);
  const valorFinalCentavos = subtotalCentavos - descontoCentavos + acrescimoCentavos;
  const valorFinal = deCentavos(valorFinalCentavos);
  // Divergência do desconto geral nunca cobra em silêncio: com
  // ajuste geral no plano, o fechamento vale a fatia herdada;
  // mudar o valor exige ajustar o plano antes (orientando).
  if (heranca.temAjusteGeral
    && valorFinalCentavos !== heranca.valorFinalHerdadoCentavos) {
    throw criarErro(
      `O plano já tem desconto/acréscimo geral: este item fecha por ${deCentavos(heranca.valorFinalHerdadoCentavos).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })} (desconto herdado de ${deCentavos(heranca.descontoHerdadoCentavos).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}). Informe o desconto herdado ou ajuste o desconto geral do plano antes de fechar; cobrar ${valorFinal.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })} divergiria do total do plano e da conta.`,
      422,
      "DESCONTO_GERAL_PLANO_NAO_HERDADO",
    );
  }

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

  const formaInformada = textoOpcional(dados.formaPagamento);
  let formaPagamento = null;
  let formaPagamentoNome = null;
  if (valorFinal > 0) {
    if (!formaInformada) {
      throw criarErro(
        "Informe uma forma de pagamento válida.",
        422,
        "FORMA_PAGAMENTO_FECHAMENTO_INVALIDA",
      );
    }
    // Forma cadastrada (nome ou tipo) validada, não só o enum genérico.
    try {
      const forma = await validarFormaPagamentoCadastrada(prisma, formaInformada, {
        areaSistema: AREA_ODONTOLOGIA,
      });
      formaPagamentoNome = forma?.nome || null;
      formaPagamento = formaPagamentoParaEnum(forma?.tipo || forma?.nome || formaInformada);
    } catch (erro) {
      if (erro?.codigo === "FORMA_PAGAMENTO_OUTRA_AREA") {
        throw criarErro(erro.message, 422, erro.codigo);
      }
      if (FORMAS_PAGAMENTO.has(formaInformada.toUpperCase()) && !erro.codigo) {
        formaPagamento = formaInformada.toUpperCase();
      } else {
        throw criarErro(
          erro.message || "Informe uma forma de pagamento válida.",
          422,
          erro.codigo || "FORMA_PAGAMENTO_FECHAMENTO_INVALIDA",
        );
      }
    }
    if (!formaPagamento || !FORMAS_PAGAMENTO.has(formaPagamento)) {
      throw criarErro(
        "Informe uma forma de pagamento válida.",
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
          "O procedimento não foi encontrado durante o fechamento financeiro.",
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

      // Cobrança única (varredura 5): conta do item, do plano
      // aprovado, do orçamento aprovado ou manual compatível já é
      // A cobrança deste procedimento — reutiliza, não duplica.
      const includeParcelas = {
        parcelas: { orderBy: { numero: "asc" } },
        pagamentos: true,
      };
      let contaReutilizada = await cliente.contaReceber.findUnique({
        where: { planoTratamentoOdontologicoItemId: itemId },
        include: includeParcelas,
      });
      let origemContaReutilizada = contaReutilizada ? "ITEM_PLANO" : null;
      if (contaReutilizada?.status === "CANCELADA") {
        throw criarErro(
          "A conta a receber vinculada a este procedimento foi cancelada; reative ou ajuste pelo financeiro do paciente antes de fechar.",
          409,
          "CONTA_PROCEDIMENTO_CANCELADA",
        );
      }
      if (!contaReutilizada && valorFinal > 0) {
        contaReutilizada = await cliente.contaReceber.findFirst({
          where: {
            planoTratamentoOdontologicoId: itemInicial.plano.id,
            status: { not: "CANCELADA" },
          },
          include: includeParcelas,
        }).catch(() => null);
        if (contaReutilizada) origemContaReutilizada = "PLANO_TRATAMENTO";
      }
      if (!contaReutilizada && valorFinal > 0 && cliente.orcamento?.findMany) {
        const orcamentos = await cliente.orcamento.findMany({
          where: {
            pacienteId,
            areaSistema: AREA_ODONTOLOGIA,
            status: { in: ["APROVADO", "CONCLUIDO"] },
          },
          include: { itens: true, contaReceber: { include: includeParcelas } },
          orderBy: [{ aprovadoEm: "desc" }, { createdAt: "desc" }],
        }).catch(() => []);
        const comProcedimento = (orcamentos || []).filter((orcamento) =>
          orcamento.contaReceber &&
          orcamento.contaReceber.status !== "CANCELADA" &&
          (orcamento.itens || []).some((itemOrcamento) =>
            (itemInicial.procedimentoId &&
              itemOrcamento.procedimentoId === itemInicial.procedimentoId) ||
            (!itemOrcamento.procedimentoId &&
              String(itemOrcamento.procedimento || "").trim().toLowerCase() ===
                String(itemAtual.procedimentoNome || "").trim().toLowerCase())));
        if (comProcedimento.length === 1) {
          contaReutilizada = comProcedimento[0].contaReceber;
          origemContaReutilizada = "ORCAMENTO";
        } else if (comProcedimento.length > 1 && dados.confirmarCobrancaDistinta !== true) {
          const erro = criarErro(
            "Existem mais de um orçamento aprovado com conta para este procedimento. Fechar geraria cobrança duplicada: cancele/ajuste a conta duplicada ou confirme explicitamente que é uma cobrança distinta.",
            409,
            "COBRANCA_POSSIVEL_DUPLICADA",
          );
          erro.contasExistentes = comProcedimento.map((orcamento) => ({
            id: orcamento.contaReceber.id,
            descricao: orcamento.contaReceber.descricao,
            valorTotal: Number(orcamento.contaReceber.valorTotal),
            status: orcamento.contaReceber.status,
            origem: "ORCAMENTO",
          }));
          throw erro;
        }
      }
      if (!contaReutilizada && valorFinal > 0) {
        const manuais = await buscarContasManuaisCompativeis(cliente, {
          pacienteId,
          areaSistema: AREA_ODONTOLOGIA,
          procedimentoNome: itemAtual.procedimentoNome,
          valorCentavos: Math.round(valorFinal * 100),
          referenciaEm: agora,
        });
        if (manuais.length > 1 && dados.confirmarCobrancaDistinta !== true) {
          const erro = criarErro(
            "Existem mais de uma conta manual deste paciente com o mesmo procedimento e valor. Fechar geraria outra cobrança duplicada: cancele/ajuste as duplicadas ou confirme explicitamente que é uma cobrança distinta.",
            409,
            "COBRANCA_POSSIVEL_DUPLICADA",
          );
          erro.contasExistentes = manuais.map((conta) => ({
            id: conta.id, descricao: conta.descricao, valorTotal: Number(conta.valorTotal), status: conta.status, origem: "MANUAL",
          }));
          throw erro;
        }
        contaReutilizada = manuais.length === 1 ? manuais[0] : null;
        if (contaReutilizada) origemContaReutilizada = "MANUAL";
      }

      let contaReceber = contaReutilizada;

      if (
        valorFinal >
        0 &&
        !contaReceber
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

                formaPagamento: formaPagamentoNome,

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
        contaReceber &&
        origemContaReutilizada
      ) {
        // Pagamento cai na conta que já existia (orçamento/plano/
        // manual), limitado ao saldo dela; conta já quitada não
        // recebe pagamento duplicado.
        let restanteCentavos = Math.round(valorFinal * 100);
        for (const parcela of contaReceber.parcelas) {
          if (restanteCentavos <= 0) break;
          if (parcela.status === "CANCELADA" || parcela.status === "PAGA") continue;
          const saldoParcelaCentavos = Math.max(
            0,
            Math.round(Number(parcela.valor) * 100) -
              Math.round(Number(parcela.valorPago || 0) * 100),
          );
          if (saldoParcelaCentavos <= 0) continue;
          const valorPagamentoCentavos = Math.min(restanteCentavos, saldoParcelaCentavos);
          await cliente.pagamentoReceber.create({
            data: {
              contaReceberId: contaReceber.id,
              parcelaId: parcela.id,
              dataPagamento: agora,
              valor: valorPagamentoCentavos / 100,
              formaPagamento,
              formaPagamentoNome,
              numeroDocumento: null,
              observacoes:
                "Pagamento registrado no fechamento financeiro do procedimento, na conta já existente.",
              estornado: false,
            },
          });
          const novoValorPagoCentavos =
            Math.round(Number(parcela.valorPago || 0) * 100) + valorPagamentoCentavos;
          await cliente.parcelaReceber.update({
            where: { id: parcela.id },
            data: {
              valorPago: novoValorPagoCentavos / 100,
              status:
                novoValorPagoCentavos >= Math.round(Number(parcela.valor) * 100)
                  ? "PAGA"
                  : "PARCIAL",
              dataQuitacao:
                novoValorPagoCentavos >= Math.round(Number(parcela.valor) * 100)
                  ? agora
                  : null,
            },
          });
          restanteCentavos -= valorPagamentoCentavos;
        }
        const parcelasAtualizadas = await cliente.parcelaReceber.findMany({
          where: { contaReceberId: contaReceber.id },
        });
        const statusConta = parcelasAtualizadas.every((parcela) => parcela.status === "PAGA")
          ? "PAGA"
          : parcelasAtualizadas.some((parcela) => ["PAGA", "PARCIAL"].includes(parcela.status))
            ? "PARCIAL"
            : contaReceber.status;
        await cliente.contaReceber.update({
          where: { id: contaReceber.id },
          data: { status: statusConta },
        });
        contaReceber = await cliente.contaReceber.findUnique({
          where: { id: contaReceber.id },
          include: {
            parcelas: { orderBy: { numero: "asc" } },
            pagamentos: { orderBy: { dataPagamento: "asc" } },
          },
        });
      }

      if (
        recebidoAgora &&
        contaReceber &&
        !origemContaReutilizada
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

                formaPagamentoNome,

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
              // Com ajuste geral herdado, o item preserva
              // desconto/acréscimo/valorTotal pré-geral: gravar o
              // líquido aqui descontava o geral duas vezes na
              // lista (cortesia -500). Sem ajuste geral, o
              // desconto livre do fechamento é do item.
              desconto: heranca.temAjusteGeral
                ? deCentavos(heranca.descontoItemCentavos)
                : desconto,

              acrescimo: heranca.temAjusteGeral
                ? deCentavos(heranca.acrescimoItemCentavos)
                : acrescimo,

              profissionalResponsavelId:
                profissional.id,

              profissionalResponsavelNome:
                profissional.nome,

              valorTotal: heranca.temAjusteGeral
                ? deCentavos(
                  subtotalCentavos
                    - heranca.descontoItemCentavos
                    + heranca.acrescimoItemCentavos,
                )
                : valorFinal,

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

              formaPagamentoNomeFechamento:
                valorFinal > 0 ? formaPagamentoNome : null,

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

      // Total gravado do plano acompanha o fechamento (antes
      // ficava defasado e detalhe divergia de lista/conta).
      if (cliente.planoTratamentoOdontologico?.findFirst
        && cliente.planoTratamentoOdontologico?.update) {
        const planoAtual = await cliente.planoTratamentoOdontologico.findFirst({
          where: { id: itemInicial.plano.id },
          select: {
            desconto: true,
            acrescimo: true,
            itens: {
              select: { status: true, valorTotal: true },
            },
          },
        }).catch(() => null);
        if (planoAtual) {
          const subtotalPlanoCentavos = (planoAtual.itens || [])
            .reduce((total, itemPlano) => total + (paraCentavos(itemPlano.valorTotal) ?? 0), 0);
          const totalPlanoCentavos = subtotalPlanoCentavos
            - (paraCentavos(planoAtual.desconto) ?? 0)
            + (paraCentavos(planoAtual.acrescimo) ?? 0);
          if (totalPlanoCentavos >= 0) {
            await cliente.planoTratamentoOdontologico.update({
              where: { id: itemInicial.plano.id },
              data: { valorTotal: deCentavos(totalPlanoCentavos) },
            });
          }
        }
      }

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
          "O repasse deste procedimento já foi liberado para outro profissional e não pode ser transferido no fechamento.",
          409,
          "REPASSE_JA_LIBERADO_OUTRO_PROFISSIONAL",
        );
      }

      // Procedimento cadastrado (vínculo do item ou pelo nome na
      // área): é dele que sai a regra de repasse atual.
      let procedimentoCadastro = itemInicial.procedimento ?? null;
      if (!procedimentoCadastro && itemAtual.procedimentoNome) {
        procedimentoCadastro = await cliente.procedimento.findFirst({
          where: {
            nome: itemAtual.procedimentoNome,
            areaSistema: AREA_ODONTOLOGIA,
            ativo: true,
            deletedAt: null,
          },
        }).catch(() => null);
      }
      const quantidadeItem = Number(itemAtual.quantidade) || 1;
      const valorTabela = arredondarMoeda(
        (procedimentoCadastro?.valorPadrao != null
          ? Number(procedimentoCadastro.valorPadrao)
          : valorUnitario) * quantidadeItem,
      );

      // Varredura 7: produção Odonto só nasce ao CONCLUIR o item do
      // plano. Fechamento financeiro de item ainda não concluído gera
      // conta/cobrança, mas nenhuma produção/repasse (nem liberado
      // por conta paga); ao concluir, registrarProducaoOdontologia-
      // PlanoItem cria a produção uma única vez com os custos.
      // Varredura 11: produção/repasse sobre o valor efetivamente
      // cobrado com desconto — fatia do item na conta do plano/
      // orçamento aprovado (450), nunca o valorFinal bruto (500)
      // quando o desconto é do plano/orçamento.
      let fatiaEfetivaCentavos = null;
      if (contaReceber?.orcamentoId && cliente.orcamento?.findFirst) {
        const orcamentoConta = await cliente.orcamento.findFirst({
          where: { id: contaReceber.orcamentoId },
          include: { itens: true },
        }).catch(() => null);
        const itemOrcamento = (orcamentoConta?.itens || []).find(
          (item) => (itemInicial.procedimentoId
            && item.procedimentoId === itemInicial.procedimentoId)
            || String(item.procedimento || "").trim().toLowerCase()
              === String(itemAtual.procedimentoNome || "").trim().toLowerCase(),
        );
        if (itemOrcamento) {
          fatiaEfetivaCentavos = valorEfetivoItemCentavos({
            itens: orcamentoConta.itens,
            itemId: itemOrcamento.id,
            totalCentavos: paraCentavos(contaReceber.valorTotal) ?? 0,
          });
        }
      }
      if (fatiaEfetivaCentavos === null) {
        fatiaEfetivaCentavos = await valorEfetivoItemPlanoCentavos(cliente, {
          planoId: itemInicial.plano.id,
          itemId,
          contaPlano: origemContaReutilizada === "PLANO_TRATAMENTO"
            ? contaReceber
            : null,
        }).catch(() => null);
      }
      const valorFinalFechamentoCentavos = paraCentavos(valorFinal) ?? 0;
      const valorCobradoEfetivo = fatiaEfetivaCentavos !== null
        && fatiaEfetivaCentavos < valorFinalFechamentoCentavos
        ? deCentavos(fatiaEfetivaCentavos)
        : valorFinal;

      const itemConcluido = itemAtual.status === "CONCLUIDO";
      // Cortesia no fechamento (valor final zero, sem conta):
      // produção concluída nasce/converte para CORTESIA, nunca
      // prevista sem cobrança nem cancelada (varreduras 15/18).
      const cortesiaFechamento = valorFinalFechamentoCentavos === 0 && !contaReceber;
      if (cortesiaFechamento && producao && itemConcluido
        && (["EM_FECHAMENTO", "COMPENSADO", "PAGO"].includes(producao.statusRepasse)
          || producao.fechamentoRepasseId)) {
        throw criarErro(
          "Não é possível fechar como cortesia: o repasse deste procedimento já está em fechamento ou pago. Desfaça o fechamento de repasse do profissional em Produção/repasse > Fechamentos antes; nada foi alterado.",
          409,
          "REPASSE_FECHADO_OU_PAGO_NAO_CANCELAVEL",
        );
      }
      if (!producao && itemConcluido) {
        const repasseCalculado = calcularRepasseFechamento({
          producao: null,
          procedimento: procedimentoCadastro,
          valorCobrado: valorCobradoEfetivo,
          quantidade: quantidadeItem,
          valorTabela,
        });
        const repasseNovo = cortesiaFechamento
          ? { ...repasseCalculado, valorBaseRepasse: 0, valorRepasse: 0 }
          : repasseCalculado;
        producaoAtualizada = await cliente.producaoProfissional.create({
          data: {
            areaSistema: AREA_ODONTOLOGIA,
            pacienteId,
            pacienteNome: itemInicial.plano.prontuario.paciente.nome,
            profissionalId: profissional.id,
            profissionalNome: profissional.nome,
            procedimentoId: procedimentoCadastro?.id ?? null,
            procedimentoNome: itemAtual.procedimentoNome,
            origem: ORIGEM_ODONTOLOGIA,
            origemRegistroId: itemId,
            contaReceberId: contaReceber?.id ?? null,
            valorTabela,
            valorCobrado: valorCobradoEfetivo,
            ...repasseNovo,
            valorCustosProfissionais: totalCustos,
            valorRepasseLiquido: cortesiaFechamento
              ? 0
              : arredondarMoeda(repasseNovo.valorRepasse - totalCustos),
            statusRepasse: cortesiaFechamento ? "CORTESIA" : "PREVISTO",
            produzidoEm: agora,
            canceladoEm: null,
            observacoes: cortesiaFechamento
              ? "Cortesia (valor zero): nenhuma conta a receber foi gerada e não há repasse."
              : null,
            dadosSnapshot: {
              origem: ORIGEM_ODONTOLOGIA,
              planoId: itemInicial.plano.id,
              itemId,
              cortesia: cortesiaFechamento,
              contaReceberId: contaReceber?.id ?? null,
              pacienteId,
              profissionalId: profissional.id,
              procedimentoId: procedimentoCadastro?.id ?? null,
              procedimentoNome: itemAtual.procedimentoNome,
              quantidade: quantidadeItem,
              valorTabela,
              valorCobrado: valorCobradoEfetivo,
              tipoRepasse: repasseNovo.tipoRepasseAplicado,
              percentualRepasse: repasseNovo.percentualRepasseAplicado,
              valorRepasse: repasseNovo.valorRepasse,
              nascimento: "FECHAMENTO_FINANCEIRO",
            },
          },
        });
        await cliente.custoProfissionalProcedimento.updateMany({
          where: {
            itemPlanoId: itemId,
            status: { not: "CANCELADO" },
          },
          data: { producaoId: producaoAtualizada.id },
        });
      }

      if (producao && itemConcluido) {
        const repasse =
          calcularRepasseFechamento({
            producao,
            procedimento: procedimentoCadastro,
            valorCobrado:
              valorCobradoEfetivo,

            quantidade:
              quantidadeItem,
            valorTabela,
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
                  valorCobradoEfetivo,

                procedimentoId:
                  producao.procedimentoId ?? procedimentoCadastro?.id ?? null,

                valorTabela:
                  producao.statusRepasse === "PREVISTO"
                    ? valorTabela
                    : producao.valorTabela,

                tipoRepasseAplicado:
                  repasse.tipoRepasseAplicado,

                percentualRepasseAplicado:
                  repasse.percentualRepasseAplicado,

                valorFixoRepasseAplicado:
                  repasse.valorFixoRepasseAplicado,

                baseCalculoRepasseAplicada:
                  repasse.baseCalculoRepasseAplicada,

                valorBaseRepasse:
                  repasse
                    .valorBaseRepasse,

                valorRepasse:
                  repasse
                    .valorRepasse,

                valorCustosProfissionais:
                  totalCustos,

                valorRepasseLiquido: cortesiaFechamento
                  && ["PREVISTO", "LIBERADO", "CORTESIA"].includes(producao.statusRepasse)
                  ? 0
                  : valorRepasseLiquido,

                ...(cortesiaFechamento
                  && ["PREVISTO", "LIBERADO", "CORTESIA"].includes(producao.statusRepasse)
                  ? {
                    statusRepasse: "CORTESIA",
                    canceladoEm: null,
                    liberadoEm: null,
                    contaReceberId: null,
                    valorCobrado: 0,
                    valorRepasse: 0,
                    valorBaseRepasse: 0,
                    observacoes:
                      "Cortesia (valor zero): nenhuma conta a receber foi gerada e não há repasse.",
                    dadosSnapshot: {
                      ...(producao.dadosSnapshot || {}),
                      cortesia: true,
                      cortesiaConversao: {
                        convertidoEm: agora.toISOString(),
                        statusRepasseAnterior: producao.statusRepasse,
                        valorCobradoAnterior: Number(producao.valorCobrado ?? 0),
                        valorRepasseAnterior: Number(producao.valorRepasse ?? 0),
                      },
                    },
                  }
                  : {}),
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

      // Produção já existente (conclusão anterior) sem conta passa
      // a apontar para a conta do fechamento/reaproveitada mesmo se
      // o item ainda não está concluído nesta chamada (varredura
      // 14: cobrança existente nunca é "sem conta vinculada").
      if (producao && !itemConcluido && contaReceber
        && !producao.contaReceberId
        && !["CANCELADO", "CORTESIA"].includes(producao.statusRepasse)) {
        producaoAtualizada = await cliente.producaoProfissional.update({
          where: { id: producao.id },
          data: { contaReceberId: contaReceber.id },
        });
      }

      if (contaReceber?.status === "PAGA" && producaoAtualizada && itemConcluido) {
        await liberarProducoesDaContaQuitada(cliente, contaReceber.id);
        producaoAtualizada = await cliente.producaoProfissional.findUnique({
          where: { id: producaoAtualizada.id },
        }).catch(() => producaoAtualizada);
      }

      return {
        cortesia: cortesiaFechamento,
        mensagemConta: contaReceber
          ? null
          : "Fechamento como cortesia (valor zero): nenhuma conta a receber foi gerada.",
        contaReutilizada: Boolean(origemContaReutilizada),
        origemContaReutilizada,
        avisoCobrancaUnica: cortesiaFechamento
          ? "Cortesia (valor zero): nenhuma conta a receber foi gerada."
          : origemContaReutilizada
          ? avisoReutilizacaoConta(origemContaReutilizada)
          : null,

        item:
          itemFechado,

        profissional,

        contaReceber,

        custosProfissionais:
          custosRegistrados,

        producao:
          producaoAtualizada,

        producaoPendenteConclusao: !itemConcluido,
        formaPagamentoNome,
        mensagemProducao: itemConcluido
          ? null
          : "Produção/repasse serão gerados ao concluir o item do plano.",

        resumo: {
          subtotal,

          desconto,

          acrescimo,

          descontoHerdado: deCentavos(heranca.descontoHerdadoCentavos),

          acrescimoHerdado: deCentavos(heranca.acrescimoHerdadoCentavos),

          fatiaDescontoGeralPlano: deCentavos(heranca.fatiaDescontoGeralCentavos),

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
