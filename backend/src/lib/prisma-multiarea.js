import prismaBase from "./prisma.js";

import {
  acessoEntreAreasAtivo,
  obterAreaAtivaContexto,
} from "./contexto-area-requisicao.js";

import {
  obterPrismaTenantAtivo,
} from "./contexto-tenant.js";

const modelosComAreaDireta =
  new Set([
    "anamnese",
    "evolucaoClinica",
    "fotoPaciente",
    "orcamento",
    "contaReceber",
    "agendamento",
    "documentoEmitido",
    "medicamentoCatalogo",
    "prescricaoOdontologica",
    "convenio",
    "procedimento",
    "prontuarioOdontologico",
    "odontograma",
    "odontogramaDente",
    "odontogramaFace",
    "odontogramaHistorico",
    "planoTratamentoOdontologico",
    "planoTratamentoOdontologicoItem",
    "pedidoCompra",
    "recebimentoCompra",
    "contaPagar",
  ]);

/*
 * Modelos com escopo de área (varreduras 3 e 4): `areaSistema`
 * anulável — null = "Ambas" (compartilhado, aparece nas duas áreas),
 * preenchido = só naquela área. Diferente dos modelos de área direta
 * (estritos), aqui a leitura lista área ativa + compartilhados, a
 * criação sem área informada nasce na área ativa (área explícita,
 * inclusive null/Ambas, é respeitada) e a edição sem área informada
 * NÃO move o registro. É a rede de segurança de todas as consultas
 * que alimentam dropdowns; serviços com filtro próprio continuam
 * valendo (o AND abaixo soma, não substitui).
 */
const modelosComEscopoArea =
  new Set([
    "produto",
    "categoriaProduto",
    "fornecedor",
    "salaAtendimento",
    "marcaProduto",
    "unidadeMedida",
    "formaPagamento",
    "equipamento",
    "origemPaciente",
    "tipoDocumento",
    // Modelo de documento "Ambas" de verdade (varredura 12): como o
    // tipo, areaSistema anulável — null aparece nas duas áreas,
    // preenchido só naquela. Antes era área direta estrita e o
    // default HARMONIZACAO escondia o legado na Odontologia.
    "modeloDocumento",
    "categoriaFinanceira",
    "modeloMensagemWhatsApp",
    "bloqueioAgenda",
    // Fechamento de repasse (varredura 5): área própria; legado null
    // continua visível para o fallback de saldo, novo nasce na ativa.
    "fechamentoRepasseProfissional",
  ]);

const modelosFilhosContaReceber =
  new Set([
    "parcelaReceber",
    "pagamentoReceber",
  ]);

const modelosFilhosContaPagar = new Set([
  "parcelaPagar",
  "pagamentoPagar",
]);

const modelosFilhosModeloDocumento =
  new Set([
    "modeloDocumentoVersao",
  ]);

const modelosFilhosPrescricaoOdontologica =
  new Set([
    "prescricaoOdontologicaItem",
  ]);

const operacoesComFiltro =
  new Set([
    "findUnique",
    "findUniqueOrThrow",
    "findFirst",
    "findFirstOrThrow",
    "findMany",
    "count",
    "aggregate",
    "groupBy",
    "update",
    "updateMany",
    "updateManyAndReturn",
    "delete",
    "deleteMany",
  ]);

const operacoesCriacao =
  new Set([
    "create",
    "createMany",
    "createManyAndReturn",
  ]);

const cacheClientes =
  new WeakMap();

export function registrarModeloAreaDireta(
  modelo,
) {
  if (!/^[a-z][A-Za-z0-9]*$/.test(modelo)) {
    throw new TypeError("Nome de delegate Prisma invalido para protecao multi-area.");
  }

  modelosComAreaDireta.add(modelo);
}

function criarErroArea(
  mensagem,
) {
  const erro =
    new Error(
      mensagem,
    );

  erro.statusCode =
    404;

  erro.status =
    404;

  erro.codigo =
    "REGISTRO_FORA_DA_AREA_ATIVA";

  return erro;
}

function adicionarAreaNosDados(
  dados,
  areaSistema,
) {
  if (
    Array.isArray(
      dados,
    )
  ) {
    return dados.map(
      (
        item,
      ) => ({
        ...item,

        areaSistema,
      }),
    );
  }

  return {
    ...(
      dados ||
      {}
    ),

    areaSistema,
  };
}

function adicionarAreaNoWhere(
  where,
  areaSistema,
) {
  return {
    ...(
      where ||
      {}
    ),

    areaSistema,
  };
}

function normalizarCondicoesAnd(
  condicao,
) {
  if (
    condicao ===
      undefined ||
    condicao ===
      null
  ) {
    return [];
  }

  if (
    Array.isArray(
      condicao,
    )
  ) {
    return condicao;
  }

  return [
    condicao,
  ];
}

function adicionarRelacaoNoWhere({
  where,
  nomeRelacao,
  areaSistema,
}) {
  const whereAtual = {
    ...(
      where ||
      {}
    ),
  };

  return {
    ...whereAtual,

    AND: [
      ...normalizarCondicoesAnd(
        whereAtual.AND,
      ),

      {
        [
          nomeRelacao
        ]: {
          areaSistema,
        },
      },
    ],
  };
}

// Relação pai de escopo (null = Ambas): a versão de um modelo
// compartilhado é visível nas duas áreas (varredura 12).
function adicionarRelacaoEscopoNoWhere({
  where,
  nomeRelacao,
  areaSistema,
}) {
  const whereAtual = {
    ...(
      where ||
      {}
    ),
  };

  return {
    ...whereAtual,

    AND: [
      ...normalizarCondicoesAnd(
        whereAtual.AND,
      ),

      {
        [
          nomeRelacao
        ]: {
          OR: [{ areaSistema }, { areaSistema: null }],
        },
      },
    ],
  };
}

function transformarFilhoGenerico({ argumentos, operacao, areaSistema, nomeRelacao }) {
  const parametros = argumentos[0] || {};
  if (!operacoesComFiltro.has(operacao)) return argumentos;
  return [{ ...parametros, where: adicionarRelacaoNoWhere({ where: parametros.where, nomeRelacao, areaSistema }) }, ...argumentos.slice(1)];
}

function extrairIdsRelacao({
  dados,
  campoId,
  campoRelacao,
}) {
  const itens =
    Array.isArray(
      dados,
    )
      ? dados
      : [
          dados,
        ];

  const ids =
    new Set();

  for (
    const item of
    itens
  ) {
    if (
      !item ||
      typeof item !==
        "object"
    ) {
      continue;
    }

    const idDireto =
      item[
        campoId
      ];

    if (
      idDireto
    ) {
      ids.add(
        String(
          idDireto,
        ),
      );
    }

    const idConnect =
      item[
        campoRelacao
      ]
        ?.connect
        ?.id;

    if (
      idConnect
    ) {
      ids.add(
        String(
          idConnect,
        ),
      );
    }
  }

  return [
    ...ids,
  ];
}

async function validarIdsDaArea({
  cliente,
  delegate,
  ids,
  areaSistema,
  mensagem,
  // Registro de escopo (null = Ambas) vale nas duas áreas: é o caso
  // do modelo de documento compartilhado (varredura 12).
  permitirAmbas = false,
}) {
  if (
    ids.length ===
    0
  ) {
    return;
  }

  const quantidade =
    await cliente[
      delegate
    ].count({
      where: {
        id: {
          in:
            ids,
        },

        ...(permitirAmbas
          ? { OR: [{ areaSistema }, { areaSistema: null }] }
          : { areaSistema }),
      },
    });

  if (
    quantidade !==
    ids.length
  ) {
    throw criarErroArea(
      mensagem,
    );
  }
}

async function validarContasReceberDaArea({
  cliente,
  dados,
  areaSistema,
}) {
  const ids =
    extrairIdsRelacao({
      dados,

      campoId:
        "contaReceberId",

      campoRelacao:
        "contaReceber",
    });

  await validarIdsDaArea({
    cliente,

    delegate:
      "contaReceber",

    ids,

    areaSistema,

    mensagem:
      "A conta a receber informada nao pertence ao ambiente ativo.",
  });
}

async function validarModelosDocumentoDaArea({
  cliente,
  dados,
  areaSistema,
  obrigatorio = false,
}) {
  const ids =
    extrairIdsRelacao({
      dados,

      campoId:
        "modeloId",

      campoRelacao:
        "modelo",
    });

  if (
    obrigatorio &&
    ids.length ===
      0
  ) {
    throw criarErroArea(
      "O modelo de documento nao foi informado.",
    );
  }

  await validarIdsDaArea({
    cliente,

    delegate:
      "modeloDocumento",

    ids,

    areaSistema,

    mensagem:
      "O modelo de documento informado nao pertence ao ambiente ativo.",

    permitirAmbas: true,
  });
}

async function validarPrescricoesOdontologicasDaArea({
  cliente,
  dados,
  areaSistema,
  obrigatorio = false,
}) {
  const ids =
    extrairIdsRelacao({
      dados,

      campoId:
        "prescricaoId",

      campoRelacao:
        "prescricao",
    });

  if (
    obrigatorio &&
    ids.length ===
      0
  ) {
    throw criarErroArea(
      "A prescricao odontologica nao foi informada.",
    );
  }

  await validarIdsDaArea({
    cliente,

    delegate:
      "prescricaoOdontologica",

    ids,

    areaSistema,

    mensagem:
      "A prescricao odontologica informada nao pertence ao ambiente ativo.",
  });
}

async function validarMedicamentosCatalogoDaArea({
  cliente,
  dados,
  areaSistema,
}) {
  const ids =
    extrairIdsRelacao({
      dados,

      campoId:
        "medicamentoCatalogoId",

      campoRelacao:
        "medicamentoCatalogo",
    });

  await validarIdsDaArea({
    cliente,

    delegate:
      "medicamentoCatalogo",

    ids,

    areaSistema,

    mensagem:
      "O medicamento informado nao pertence ao ambiente ativo.",
  });
}

function transformarModeloDireto({
  operacao,
  argumentos,
  areaSistema,
}) {
  const parametrosAtuais =
    argumentos[0] ||
    {};

  if (
    operacoesCriacao.has(
      operacao,
    )
  ) {
    return [
      {
        ...parametrosAtuais,

        data:
          adicionarAreaNosDados(
            parametrosAtuais.data,
            areaSistema,
          ),
      },

      ...argumentos.slice(
        1,
      ),
    ];
  }

  if (
    operacao ===
    "upsert"
  ) {
    return [
      {
        ...parametrosAtuais,

        where:
          adicionarAreaNoWhere(
            parametrosAtuais.where,
            areaSistema,
          ),

        create:
          adicionarAreaNosDados(
            parametrosAtuais.create,
            areaSistema,
          ),

        update:
          adicionarAreaNosDados(
            parametrosAtuais.update,
            areaSistema,
          ),
      },

      ...argumentos.slice(
        1,
      ),
    ];
  }

  if (
    operacoesComFiltro.has(
      operacao,
    )
  ) {
    const parametrosNovos = {
      ...parametrosAtuais,

      where:
        adicionarAreaNoWhere(
          parametrosAtuais.where,
          areaSistema,
        ),
    };

    if (
      operacao ===
        "update" ||
      operacao ===
        "updateMany" ||
      operacao ===
        "updateManyAndReturn"
    ) {
      parametrosNovos.data =
        adicionarAreaNosDados(
          parametrosAtuais.data,
          areaSistema,
        );
    }

    return [
      parametrosNovos,

      ...argumentos.slice(
        1,
      ),
    ];
  }

  return argumentos;
}

function adicionarEscopoNoWhere(where, areaSistema) {
  const whereAtual = { ...(where || {}) };
  return {
    ...whereAtual,
    AND: [
      ...normalizarCondicoesAnd(whereAtual.AND),
      { OR: [{ areaSistema }, { areaSistema: null }] },
    ],
  };
}

function dadosCriacaoEscopo(dados, areaSistema) {
  const aplicar = (item) =>
    item &&
    typeof item === "object" &&
    !Object.prototype.hasOwnProperty.call(item, "areaSistema")
      ? { ...item, areaSistema }
      : item;
  return Array.isArray(dados) ? dados.map(aplicar) : aplicar(dados || {});
}

function transformarModeloEscopo({ operacao, argumentos, areaSistema }) {
  const parametrosAtuais = argumentos[0] || {};

  if (operacoesCriacao.has(operacao)) {
    return [
      {
        ...parametrosAtuais,
        data: dadosCriacaoEscopo(parametrosAtuais.data, areaSistema),
      },
      ...argumentos.slice(1),
    ];
  }

  if (operacao === "upsert") {
    return [
      {
        ...parametrosAtuais,
        where: adicionarEscopoNoWhere(parametrosAtuais.where, areaSistema),
        create: dadosCriacaoEscopo(parametrosAtuais.create, areaSistema),
        // update sem areaSistema mantém o escopo atual.
      },
      ...argumentos.slice(1),
    ];
  }

  if (operacoesComFiltro.has(operacao)) {
    return [
      {
        ...parametrosAtuais,
        where: adicionarEscopoNoWhere(parametrosAtuais.where, areaSistema),
      },
      ...argumentos.slice(1),
    ];
  }

  return argumentos;
}

async function transformarFilhoContaReceber({
  cliente,
  operacao,
  argumentos,
  areaSistema,
}) {
  const parametrosAtuais =
    argumentos[0] ||
    {};

  if (
    operacoesCriacao.has(
      operacao,
    )
  ) {
    await validarContasReceberDaArea({
      cliente,

      dados:
        parametrosAtuais.data,

      areaSistema,
    });

    return argumentos;
  }

  if (
    operacao ===
    "upsert"
  ) {
    await validarContasReceberDaArea({
      cliente,

      dados: [
        parametrosAtuais.create,
        parametrosAtuais.update,
      ],

      areaSistema,
    });

    return [
      {
        ...parametrosAtuais,

        where:
          adicionarRelacaoNoWhere({
            where:
              parametrosAtuais.where,

            nomeRelacao:
              "contaReceber",

            areaSistema,
          }),
      },

      ...argumentos.slice(
        1,
      ),
    ];
  }

  if (
    operacoesComFiltro.has(
      operacao,
    )
  ) {
    if (
      operacao ===
        "update" ||
      operacao ===
        "updateMany" ||
      operacao ===
        "updateManyAndReturn"
    ) {
      await validarContasReceberDaArea({
        cliente,

        dados:
          parametrosAtuais.data,

        areaSistema,
      });
    }

    return [
      {
        ...parametrosAtuais,

        where:
          adicionarRelacaoNoWhere({
            where:
              parametrosAtuais.where,

            nomeRelacao:
              "contaReceber",

            areaSistema,
          }),
      },

      ...argumentos.slice(
        1,
      ),
    ];
  }

  return argumentos;
}

async function transformarFilhoModeloDocumento({
  cliente,
  operacao,
  argumentos,
  areaSistema,
}) {
  const parametrosAtuais =
    argumentos[0] ||
    {};

  if (
    operacoesCriacao.has(
      operacao,
    )
  ) {
    await validarModelosDocumentoDaArea({
      cliente,

      dados:
        parametrosAtuais.data,

      areaSistema,

      obrigatorio:
        true,
    });

    return argumentos;
  }

  if (
    operacao ===
    "upsert"
  ) {
    await validarModelosDocumentoDaArea({
      cliente,

      dados: [
        parametrosAtuais.create,
        parametrosAtuais.update,
      ],

      areaSistema,
    });

    return [
      {
        ...parametrosAtuais,

        where:
          adicionarRelacaoEscopoNoWhere({
            where:
              parametrosAtuais.where,

            nomeRelacao:
              "modelo",

            areaSistema,
          }),
      },

      ...argumentos.slice(
        1,
      ),
    ];
  }

  if (
    operacoesComFiltro.has(
      operacao,
    )
  ) {
    if (
      operacao ===
        "update" ||
      operacao ===
        "updateMany" ||
      operacao ===
        "updateManyAndReturn"
    ) {
      await validarModelosDocumentoDaArea({
        cliente,

        dados:
          parametrosAtuais.data,

        areaSistema,
      });
    }

    return [
      {
        ...parametrosAtuais,

        where:
          adicionarRelacaoEscopoNoWhere({
            where:
              parametrosAtuais.where,

            nomeRelacao:
              "modelo",

            areaSistema,
          }),
      },

      ...argumentos.slice(
        1,
      ),
    ];
  }

  return argumentos;
}

async function transformarFilhoPrescricaoOdontologica({
  cliente,
  operacao,
  argumentos,
  areaSistema,
}) {
  const parametrosAtuais =
    argumentos[0] ||
    {};

  if (
    operacoesCriacao.has(
      operacao,
    )
  ) {
    await validarPrescricoesOdontologicasDaArea({
      cliente,

      dados:
        parametrosAtuais.data,

      areaSistema,

      obrigatorio:
        true,
    });

    await validarMedicamentosCatalogoDaArea({
      cliente,

      dados:
        parametrosAtuais.data,

      areaSistema,
    });

    return argumentos;
  }

  if (
    operacao ===
    "upsert"
  ) {
    await validarPrescricoesOdontologicasDaArea({
      cliente,

      dados: [
        parametrosAtuais.create,
        parametrosAtuais.update,
      ],

      areaSistema,
    });

    await validarMedicamentosCatalogoDaArea({
      cliente,

      dados: [
        parametrosAtuais.create,
        parametrosAtuais.update,
      ],

      areaSistema,
    });

    return [
      {
        ...parametrosAtuais,

        where:
          adicionarRelacaoNoWhere({
            where:
              parametrosAtuais.where,

            nomeRelacao:
              "prescricao",

            areaSistema,
          }),
      },

      ...argumentos.slice(
        1,
      ),
    ];
  }

  if (
    operacoesComFiltro.has(
      operacao,
    )
  ) {
    if (
      operacao ===
        "update" ||
      operacao ===
        "updateMany" ||
      operacao ===
        "updateManyAndReturn"
    ) {
      await validarPrescricoesOdontologicasDaArea({
        cliente,

        dados:
          parametrosAtuais.data,

        areaSistema,
      });

      await validarMedicamentosCatalogoDaArea({
        cliente,

        dados:
          parametrosAtuais.data,

        areaSistema,
      });
    }

    return [
      {
        ...parametrosAtuais,

        where:
          adicionarRelacaoNoWhere({
            where:
              parametrosAtuais.where,

            nomeRelacao:
              "prescricao",

            areaSistema,
          }),
      },

      ...argumentos.slice(
        1,
      ),
    ];
  }

  return argumentos;
}

async function validarRelacaoDocumentoEmitido({
  cliente,
  operacao,
  argumentos,
  areaSistema,
}) {
  const parametrosAtuais =
    argumentos[0] ||
    {};

  if (
    operacoesCriacao.has(
      operacao,
    )
  ) {
    await validarModelosDocumentoDaArea({
      cliente,

      dados:
        parametrosAtuais.data,

      areaSistema,
    });

    return;
  }

  if (
    operacao ===
    "upsert"
  ) {
    await validarModelosDocumentoDaArea({
      cliente,

      dados: [
        parametrosAtuais.create,
        parametrosAtuais.update,
      ],

      areaSistema,
    });

    return;
  }

  if (
    operacao ===
      "update" ||
    operacao ===
      "updateMany" ||
    operacao ===
      "updateManyAndReturn"
  ) {
    await validarModelosDocumentoDaArea({
      cliente,

      dados:
        parametrosAtuais.data,

      areaSistema,
    });
  }
}

function resolverMetodoExecucao({
  alvo,
  modelo,
  operacao,
  valorOriginal,
}) {
  const modeloFilho =
    modelosFilhosContaReceber.has(
      modelo,
    ) ||
    modelosFilhosContaPagar.has(modelo) ||
    modelosFilhosModeloDocumento.has(
      modelo,
    ) ||
    modelosFilhosPrescricaoOdontologica.has(
      modelo,
    );

  if (
    modeloFilho &&
    operacao ===
      "findUnique"
  ) {
    return alvo.findFirst;
  }

  if (
    modeloFilho &&
    operacao ===
      "findUniqueOrThrow"
  ) {
    return alvo.findFirstOrThrow;
  }

  return valorOriginal;
}

function criarProxyDelegate({
  delegate,
  cliente,
  modelo,
}) {
  return new Proxy(
    delegate,
    {
      get(
        alvo,
        propriedade,
        receptor,
      ) {
        const valor =
          Reflect.get(
            alvo,
            propriedade,
            receptor,
          );

        if (
          typeof valor !==
          "function"
        ) {
          return valor;
        }

        const operacao =
          String(
            propriedade,
          );

        return async (
          ...argumentos
        ) => {
          const areaSistema =
            obterAreaAtivaContexto();

          // Transferência de estoque entre áreas (interno): a área de
          // cada operação vem explícita na consulta, sem filtro forçado.
          if (
            !areaSistema ||
            acessoEntreAreasAtivo()
          ) {
            return Reflect.apply(
              valor,
              alvo,
              argumentos,
            );
          }

          if (
            modelo ===
            "documentoEmitido"
          ) {
            await validarRelacaoDocumentoEmitido({
              cliente,
              operacao,
              argumentos,
              areaSistema,
            });
          }

          let argumentosFinais =
            argumentos;

          if (
            modelosComAreaDireta.has(
              modelo,
            )
          ) {
            argumentosFinais =
              transformarModeloDireto({
                operacao,
                argumentos,
                areaSistema,
              });
          }
          else if (modelosComEscopoArea.has(modelo)) {
            argumentosFinais = transformarModeloEscopo({
              operacao,
              argumentos,
              areaSistema,
            });
          }
          else if (
            modelosFilhosContaReceber.has(
              modelo,
            )
          ) {
            argumentosFinais =
              await transformarFilhoContaReceber({
                cliente,
                operacao,
                argumentos,
                areaSistema,
              });
          }
          else if (modelosFilhosContaPagar.has(modelo)) {
            argumentosFinais = transformarFilhoGenerico({ argumentos, operacao, areaSistema, nomeRelacao: "contaPagar" });
          }
          else if (
            modelosFilhosModeloDocumento.has(
              modelo,
            )
          ) {
            argumentosFinais =
              await transformarFilhoModeloDocumento({
                cliente,
                operacao,
                argumentos,
                areaSistema,
              });
          }
          else if (
            modelosFilhosPrescricaoOdontologica.has(
              modelo,
            )
          ) {
            argumentosFinais =
              await transformarFilhoPrescricaoOdontologica({
                cliente,
                operacao,
                argumentos,
                areaSistema,
              });
          }

          const metodoExecucao =
            resolverMetodoExecucao({
              alvo,
              modelo,
              operacao,
              valorOriginal:
                valor,
            });

          return Reflect.apply(
            metodoExecucao,
            alvo,
            argumentosFinais,
          );
        };
      },
    },
  );
}

export function criarClienteMultiarea(
  cliente,
) {
  const existente =
    cacheClientes.get(
      cliente,
    );

  if (
    existente
  ) {
    return existente;
  }

  const cacheDelegates =
    new Map();

  const proxy =
    new Proxy(
      cliente,
      {
        get(
          alvo,
          propriedade,
          receptor,
        ) {
          const nomePropriedade =
            String(
              propriedade,
            );

          if (
            nomePropriedade ===
            "$transaction"
          ) {
            return (
              primeiraEntrada,
              opcoes,
            ) => {
              if (
                typeof primeiraEntrada ===
                "function"
              ) {
                return alvo.$transaction(
                  async (
                    transaction,
                  ) =>
                    primeiraEntrada(
                      criarClienteMultiarea(
                        transaction,
                      ),
                    ),
                  opcoes,
                );
              }

              return alvo.$transaction(
                primeiraEntrada,
                opcoes,
              );
            };
          }

          const valor =
            Reflect.get(
              alvo,
              propriedade,
              receptor,
            );

          const modeloProtegido =
            modelosComAreaDireta.has(
              nomePropriedade,
            ) ||
            modelosComEscopoArea.has(nomePropriedade) ||
            modelosFilhosContaReceber.has(
              nomePropriedade,
            ) ||
            modelosFilhosContaPagar.has(nomePropriedade) ||
            modelosFilhosModeloDocumento.has(
              nomePropriedade,
            ) ||
            modelosFilhosPrescricaoOdontologica.has(
              nomePropriedade,
            );

          if (
            modeloProtegido &&
            valor
          ) {
            // Com tenant ativo, o delegate pertence ao banco da clínica
            // da requisição: nunca reutilizar o delegate em cache de
            // outra clínica. Sem tenant (single-tenant), o cache é seguro
            // porque o cliente efetivo é sempre o singleton.
            const clienteTenantAtivo =
              obterPrismaTenantAtivo();

            if (clienteTenantAtivo) {
              return criarProxyDelegate({
                delegate: valor,

                // O cliente das validações de área precisa ser o próprio
                // proxy multi-área (e não o cliente bruto do tenant):
                // dentro de uma transação, a contagem de
                // `validarIdsDaArea` tem que enxergar as linhas criadas
                // na mesma transação (ex.: criar modelo de documento e,
                // em seguida, sua primeira versão). Com o cliente bruto,
                // a contagem rodava fora da transação, não via a linha
                // recém-criada e a criação falhava com 404
                // "não pertence ao ambiente ativo".
                cliente: proxy,

                modelo: nomePropriedade,
              });
            }

            if (
              !cacheDelegates.has(
                nomePropriedade,
              )
            ) {
              cacheDelegates.set(
                nomePropriedade,
                criarProxyDelegate({
                  delegate:
                    valor,

                  // Mesmo motivo do ramo com tenant ativo: as validações
                  // de área contam através deste cliente, que precisa
                  // enxergar a transação corrente.
                  cliente:
                    proxy,

                  modelo:
                    nomePropriedade,
                }),
              );
            }

            return cacheDelegates.get(
              nomePropriedade,
            );
          }

          if (
            typeof valor ===
            "function"
          ) {
            return valor.bind(
              alvo,
            );
          }

          return valor;
        },
      },
    );

  cacheClientes.set(
    cliente,
    proxy,
  );

  return proxy;
}

const prismaMultiarea =
  criarClienteMultiarea(
    prismaBase,
  );

export default prismaMultiarea;
