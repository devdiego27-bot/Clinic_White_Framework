import {
  obterDashboardGerencial,
} from "./marketing-dashboard.service.js";

function numero(valor) {
  const n = Number(valor ?? 0);

  return Number.isFinite(n)
    ? n
    : 0;
}

function arredondar(
  valor,
  casas = 2,
) {
  const fator =
    10 ** casas;

  return (
    Math.round(
      numero(valor) *
        fator,
    ) /
    fator
  );
}

function statusAtivo(
  status,
) {
  return (
    String(
      status || "",
    ).toUpperCase() ===
    "ACTIVE"
  );
}

function statusLegivel(
  status,
) {
  const valor =
    String(
      status || "",
    ).toUpperCase();

  const mapa = {
    ACTIVE:
      "Ativo",

    PAUSED:
      "Pausado",

    CAMPAIGN_PAUSED:
      "Campanha pausada",

    ADSET_PAUSED:
      "Conjunto pausado",

    ARCHIVED:
      "Arquivado",

    DELETED:
      "Excluído",

    IN_PROCESS:
      "Em processamento",

    WITH_ISSUES:
      "Com problemas",

    DISAPPROVED:
      "Reprovado",

    PENDING_REVIEW:
      "Em análise",

    PREAPPROVED:
      "Pré-aprovado",

    PENDING_BILLING_INFO:
      "Aguardando pagamento",

    CAMPAIGN_GROUP_PAUSED:
      "Grupo de campanhas pausado",

    COMPLETED:
      "Concluído",
  };

  if (mapa[valor]) return mapa[valor];
  if (!valor) return "Status não informado";
  const limpo = valor.replace(/[_-]+/g, " ").toLowerCase();
  return limpo.charAt(0).toUpperCase() + limpo.slice(1);
}

function percentualTexto(
  valor,
) {
  if (
    valor === null ||
    valor === undefined ||
    !Number.isFinite(
      Number(valor),
    )
  ) {
    return null;
  }

  return arredondar(
    valor,
    1,
  );
}

function extrairVariacao(
  comparacao,
  chave,
) {
  const fontes = [
    comparacao?.[chave],
    comparacao
      ?.variacoes
      ?.[chave],
    comparacao
      ?.percentuais
      ?.[chave],
  ];

  for (
    const fonte
    of fontes
  ) {
    if (
      fonte === null ||
      fonte === undefined ||
      fonte === ""
    ) {
      continue;
    }

    if (
      typeof fonte !==
        "object" &&
      Number.isFinite(
        Number(fonte),
      )
    ) {
      return Number(
        fonte,
      );
    }

    if (
      fonte &&
      typeof fonte ===
        "object"
    ) {
      for (
        const campo
        of [
          "percentual",
          "variacao",
          "variacaoPercentual",
          "percentualVariacao",
        ]
      ) {
        const valor =
          fonte[campo];

        if (
          valor === null ||
          valor === undefined ||
          valor === ""
        ) {
          continue;
        }

        if (
          Number.isFinite(
            Number(valor),
          )
        ) {
          return Number(
            valor,
          );
        }
      }
    }
  }

  return null;
}

function nivelConfianca({
  leads,
  investimento,
  cplConta,
}) {
  if (
    leads >= 5 ||
    (
      cplConta > 0 &&
      investimento >=
        cplConta * 4
    )
  ) {
    return "ALTA";
  }

  if (
    leads >= 2 ||
    (
      cplConta > 0 &&
      investimento >=
        cplConta * 1.5
    )
  ) {
    return "MEDIA";
  }

  return "BAIXA";
}

function prioridadeNumero(
  valor,
) {
  return (
    {
      ALTA: 1,
      MEDIA: 2,
      BAIXA: 3,
    }[valor] ||
    9
  );
}

function criarRecomendacao(
  dados,
) {
  return dados;
}

function metricasDe(
  item,
) {
  return {
    investimento:
      arredondar(
        item.investimento,
      ),

    leads:
      numero(
        item.leads,
      ),

    cpl:
      item.cpl === null || item.cpl === undefined
        ? null
        : arredondar(item.cpl),

    ctr:
      item.ctr === null || item.ctr === undefined
        ? null
        : arredondar(item.ctr),

    cpc:
      item.cpc === null || item.cpc === undefined
        ? null
        : arredondar(item.cpc),

    frequencia:
      item.frequencia === null || item.frequencia === undefined
        ? null
        : arredondar(item.frequencia),
  };
}

function contextoAnuncio(
  anuncio,
  campanhas,
  conjuntos,
) {
  const campanha =
    campanhas.get(
      anuncio
        .campanhaMetaId,
    );

  const conjunto =
    conjuntos.get(
      anuncio
        .conjuntoMetaId,
    );

  const partes = [];

  if (
    campanha?.nome
  ) {
    partes.push(
      `Campanha: ${campanha.nome}`,
    );
  }

  if (
    conjunto?.nome
  ) {
    partes.push(
      `Conjunto: ${conjunto.nome}`,
    );
  }

  return (
    partes.join(
      " • ",
    ) ||
    `ID Meta: ${anuncio.metaId}`
  );
}

function entidadeAnuncio(
  anuncio,
  campanhas,
  conjuntos,
) {
  const campanha =
    campanhas.get(
      anuncio
        .campanhaMetaId,
    );

  const conjunto =
    conjuntos.get(
      anuncio
        .conjuntoMetaId,
    );

  return {
    nivel:
      "ANUNCIO",

    metaId:
      anuncio.metaId,

    nome:
      anuncio.nome,

    status:
      anuncio.status,

    statusTexto:
      statusLegivel(
        anuncio.status,
      ),

    campanhaMetaId:
      anuncio
        .campanhaMetaId,

    campanhaNome:
      campanha?.nome ||
      null,

    conjuntoMetaId:
      anuncio
        .conjuntoMetaId,

    conjuntoNome:
      conjunto?.nome ||
      null,

    contexto:
      contextoAnuncio(
        anuncio,
        campanhas,
        conjuntos,
      ),
  };
}

function tendenciaTexto(
  valor,
  nome,
  menorMelhor = false,
) {
  if (
    valor === null ||
    valor === undefined
  ) {
    return (
      `${nome}: sem base suficiente para comparação.`
    );
  }

  const abs =
    Math.abs(
      percentualTexto(
        valor,
      ),
    );

  if (
    Math.abs(valor) < 1
  ) {
    return (
      `${nome}: praticamente estável.`
    );
  }

  const melhorou =
    menorMelhor
      ? valor < 0
      : valor > 0;

  return (
    `${nome}: ${
      melhorou
        ? "melhorou"
        : "piorou"
    } ${abs}% em relação aos 7 dias anteriores.`
  );
}

function analisarAnuncios(
  dashboard,
) {
  const recomendacoes = [];

  const campanhas =
    new Map(
      (
        dashboard
          ?.rankings
          ?.campanhas ||
        []
      ).map(
        (item) => [
          item.metaId,
          item,
        ],
      ),
    );

  const conjuntos =
    new Map(
      (
        dashboard
          ?.rankings
          ?.conjuntos ||
        []
      ).map(
        (item) => [
          item.metaId,
          item,
        ],
      ),
    );

  const anuncios =
    dashboard
      ?.rankings
      ?.anuncios ||
    [];

  const cplConta =
    numero(
      dashboard
        ?.indicadores
        ?.cpl,
    );

  const ctrConta =
    numero(
      dashboard
        ?.indicadores
        ?.ctr,
    );

  const gastoMinimo =
    Math.max(
      25,
      cplConta > 0
        ? cplConta * 1.25
        : 25,
    );

  const ativos =
    anuncios.filter(
      (item) =>
        statusAtivo(
          item.status,
        ),
    );

  for (
    const anuncio
    of ativos
  ) {
    const investimento =
      numero(
        anuncio.investimento,
      );

    const leads =
      numero(
        anuncio.leads,
      );

    const impressoes =
      numero(
        anuncio.impressoes,
      );

    const cpl =
      numero(
        anuncio.cpl,
      );

    const ctr =
      numero(
        anuncio.ctr,
      );

    const frequencia =
      numero(
        anuncio.frequencia,
      );

    const confianca =
      nivelConfianca({
        leads,
        investimento,
        cplConta,
      });

    const entidade =
      entidadeAnuncio(
        anuncio,
        campanhas,
        conjuntos,
      );

    const metricas =
      metricasDe(
        anuncio,
      );

    /*
     * ATIVO AINDA SEM DADOS
     */
    if (
      investimento <
        Math.max(
          10,
          cplConta * 0.5,
        ) &&
      impressoes < 500 &&
      leads < 2
    ) {
      recomendacoes.push(
        criarRecomendacao({
          prioridade:
            "BAIXA",

          categoria:
            "MANTER",

          tipo:
            "AGUARDAR_DADOS",

          titulo:
            `Ainda é cedo para decidir — ${anuncio.nome}`,

          descricao:
            `Este anúncio está ativo, mas possui apenas R$ ${arredondar(investimento).toFixed(2)} de investimento, ${impressoes} impressões e ${leads} lead(s). Ainda não existe volume suficiente para classificar o desempenho.`,

          acao:
            "Não faça alterações baseadas nesses números ainda. Deixe o anúncio acumular dados antes de aumentar orçamento, trocar criativo ou pausar.",

          impacto:
            "Evitar decisões precipitadas causadas por uma amostra pequena.",

          confianca:
            "BAIXA",

          entidade,

          metricas,
        }),
      );

      continue;
    }

    /*
     * ESCALAR - SOMENTE ACTIVE
     */
    if (
      leads >= 2 &&
      cplConta > 0 &&
      cpl > 0 &&
      cpl <=
        cplConta * 0.85
    ) {
      recomendacoes.push(
        criarRecomendacao({
          prioridade:
            leads >= 4
              ? "ALTA"
              : "MEDIA",

          categoria:
            "ESCALAR",

          tipo:
            "CPL_VENCEDOR",

          titulo:
            `Oportunidade de escala — ${anuncio.nome}`,

          descricao:
            `Este anúncio está ATIVO e apresenta CPL de R$ ${arredondar(cpl).toFixed(2)}, abaixo da média da conta de R$ ${arredondar(cplConta).toFixed(2)}, com ${leads} leads no período.`,

          acao:
            "Considerar aumento gradual de orçamento entre 10% e 20% por ajuste. Acompanhar o CPL por 3 a 5 dias antes de uma nova alteração.",

          impacto:
            "Aumentar o volume de leads aproveitando um anúncio ativo mais eficiente que a média da conta.",

          confianca,

          entidade,

          metricas,
        }),
      );
    }

    /*
     * GASTO SEM LEAD - SOMENTE ACTIVE
     */
    if (
      leads === 0 &&
      investimento >=
        gastoMinimo
    ) {
      recomendacoes.push(
        criarRecomendacao({
          prioridade:
            investimento >=
              gastoMinimo * 2
              ? "ALTA"
              : "MEDIA",

          categoria:
            "REVISAR",

          tipo:
            "GASTO_SEM_LEAD",

          titulo:
            `Gasto sem geração de leads — ${anuncio.nome}`,

          descricao:
            `O anúncio está ATIVO e consumiu R$ ${arredondar(investimento).toFixed(2)} sem registrar leads no período analisado.`,

          acao:
            "Não aumentar orçamento. Revisar criativo, oferta, texto e segmentação. Se continuar gastando sem conversão após novo teste controlado, considerar pausa.",

          impacto:
            "Reduzir desperdício e direcionar verba para estruturas que geram resultado.",

          confianca:
            investimento >=
              gastoMinimo * 2
              ? "ALTA"
              : "MEDIA",

          entidade,

          metricas,
        }),
      );
    }

    /*
     * CPL ALTO - SOMENTE ACTIVE
     */
    if (
      leads >= 2 &&
      cplConta > 0 &&
      cpl >
        cplConta * 1.35
    ) {
      recomendacoes.push(
        criarRecomendacao({
          prioridade:
            cpl >
              cplConta * 1.7
              ? "ALTA"
              : "MEDIA",

          categoria:
            "OTIMIZAR",

          tipo:
            "CPL_ALTO",

          titulo:
            `CPL acima da média — ${anuncio.nome}`,

          descricao:
            `O anúncio está ativo com CPL de R$ ${arredondar(cpl).toFixed(2)}, acima da média da conta de R$ ${arredondar(cplConta).toFixed(2)}.`,

          acao:
            "Evitar escalar agora. Testar uma nova variação de criativo ou copy mantendo as demais variáveis estáveis.",

          impacto:
            "Reduzir o custo de aquisição antes de aumentar o investimento.",

          confianca,

          entidade,

          metricas,
        }),
      );
    }

    /*
     * CTR BAIXO
     */
    if (
      investimento >= 20 &&
      ctrConta > 0 &&
      ctr <
        ctrConta * 0.7
    ) {
      recomendacoes.push(
        criarRecomendacao({
          prioridade:
            leads === 0
              ? "ALTA"
              : "MEDIA",

          categoria:
            "OTIMIZAR",

          tipo:
            "CTR_BAIXO",

          titulo:
            `Criativo com baixa atração — ${anuncio.nome}`,

          descricao:
            `O CTR de ${arredondar(ctr).toFixed(2)}% está abaixo da média da conta de ${arredondar(ctrConta).toFixed(2)}%.`,

          acao:
            "Priorizar teste de nova imagem/vídeo, primeira frase, título ou chamada para ação.",

          impacto:
            "Gerar mais cliques com as mesmas impressões e aumentar a oportunidade de novos leads.",

          confianca,

          entidade,

          metricas,
        }),
      );
    }

    /*
     * SATURACAO
     */
    if (
      frequencia >= 2.5 &&
      investimento >= 20
    ) {
      recomendacoes.push(
        criarRecomendacao({
          prioridade:
            frequencia >= 3.5
              ? "ALTA"
              : "MEDIA",

          categoria:
            "OTIMIZAR",

          tipo:
            "SATURACAO",

          titulo:
            `Possível saturação — ${anuncio.nome}`,

          descricao:
            `A frequência do anúncio ativo chegou a ${arredondar(frequencia).toFixed(2)} exibições por pessoa.`,

          acao:
            "Preparar nova variação de criativo e acompanhar CTR e CPL. Se frequência subir enquanto o desempenho cai, renovar o anúncio.",

          impacto:
            "Evitar fadiga do público e perda de eficiência.",

          confianca,

          entidade,

          metricas,
        }),
      );
    }
  }

  /*
   * REFERENCIAS HISTORICAS
   *
   * Um anuncio pausado NUNCA recebe recomendacao
   * de escala. Pode apenas servir como referencia.
   */
  const historicos =
    anuncios
      .filter(
        (item) =>
          !statusAtivo(
            item.status,
          ) &&
          numero(
            item.leads,
          ) >= 2 &&
          numero(
            item.cpl,
          ) > 0 &&
          (
            cplConta <= 0 ||
            numero(
              item.cpl,
            ) <=
              cplConta * 0.9
          ),
      )
      .sort(
        (
          a,
          b,
        ) => {
          const cplA =
            numero(
              a.cpl,
            );

          const cplB =
            numero(
              b.cpl,
            );

          if (
            cplA !== cplB
          ) {
            return (
              cplA -
              cplB
            );
          }

          return (
            numero(
              b.leads,
            ) -
            numero(
              a.leads,
            )
          );
        },
      )
      .slice(
        0,
        2,
      );

  for (
    const anuncio
    of historicos
  ) {
    recomendacoes.push(
      criarRecomendacao({
        prioridade:
          "MEDIA",

        categoria:
          "MANTER",

        tipo:
          "REFERENCIA_HISTORICA",

        titulo:
          `Referência histórica — ${anuncio.nome}`,

        descricao:
          `Este anúncio não está ativo atualmente, mas anteriormente gerou ${numero(anuncio.leads)} leads com CPL de R$ ${arredondar(anuncio.cpl).toFixed(2)}.`,

        acao:
          "Não aumentar orçamento porque o anúncio está pausado. Use o criativo, oferta e estrutura como referência para um novo teste controlado ou uma eventual reativação acompanhada de perto.",

        impacto:
          "Reaproveitar aprendizados de uma estrutura que já demonstrou eficiência, sem confundir desempenho histórico com desempenho atual.",

        confianca:
          nivelConfianca({
            leads:
              numero(
                anuncio.leads,
              ),

            investimento:
              numero(
                anuncio.investimento,
              ),

            cplConta,
          }),

        entidade:
          entidadeAnuncio(
            anuncio,
            campanhas,
            conjuntos,
          ),

        metricas:
          metricasDe(
            anuncio,
          ),
      }),
    );
  }

  return recomendacoes;
}

function analisarCampanhas(
  dashboard,
) {
  const recomendacoes = [];

  const campanhas =
    dashboard
      ?.rankings
      ?.campanhas ||
    [];

  const cplConta =
    numero(
      dashboard
        ?.indicadores
        ?.cpl,
    );

  for (
    const campanha
    of campanhas
  ) {
    if (
      !statusAtivo(
        campanha.status,
      )
    ) {
      continue;
    }

    const investimento =
      numero(
        campanha.investimento,
      );

    const leads =
      numero(
        campanha.leads,
      );

    const cpl =
      numero(
        campanha.cpl,
      );

    if (
      leads >= 3 &&
      cplConta > 0 &&
      cpl > 0 &&
      cpl <=
        cplConta * 0.8
    ) {
      recomendacoes.push(
        criarRecomendacao({
          prioridade:
            leads >= 5
              ? "ALTA"
              : "MEDIA",

          categoria:
            "ESCALAR",

          tipo:
            "CAMPANHA_EFICIENTE",

          titulo:
            `Campanha ativa eficiente — ${campanha.nome}`,

          descricao:
            `A campanha está ativa e gerou ${leads} leads com CPL de R$ ${arredondar(cpl).toFixed(2)}, abaixo da média da conta.`,

          acao:
            "Pode receber atenção na distribuição de verba, desde que não exista um anúncio específico dentro dela já identificado como melhor oportunidade de escala.",

          impacto:
            "Concentrar verba em uma estrutura ativa com eficiência comprovada.",

          confianca:
            nivelConfianca({
              leads,
              investimento,
              cplConta,
            }),

          entidade: {
            nivel:
              "CAMPANHA",

            metaId:
              campanha.metaId,

            nome:
              campanha.nome,

            status:
              campanha.status,

            statusTexto:
              statusLegivel(
                campanha.status,
              ),

            contexto:
              `Campanha: ${campanha.nome}`,
          },

          metricas:
            metricasDe(
              campanha,
            ),
        }),
      );
    }
  }

  return recomendacoes;
}

function removerDuplicadas(
  itens,
) {
  const vistos =
    new Set();

  return itens.filter(
    (item) => {
      const chave =
        [
          item.tipo,
          item.entidade
            ?.nivel,
          item.entidade
            ?.metaId,
        ].join(":");

      if (
        vistos.has(chave)
      ) {
        return false;
      }

      vistos.add(chave);

      return true;
    },
  );
}

function removerEscalaCampanhaRedundante(
  anuncios,
  campanhas,
) {
  const campanhasComAnuncioEscalavel =
    new Set(
      anuncios
        .filter(
          (item) =>
            item.categoria ===
              "ESCALAR" &&
            item.entidade
              ?.nivel ===
              "ANUNCIO" &&
            item.entidade
              ?.campanhaMetaId,
        )
        .map(
          (item) =>
            item.entidade
              .campanhaMetaId,
        ),
    );

  return campanhas.filter(
    (item) =>
      !(
        item.categoria ===
          "ESCALAR" &&
        campanhasComAnuncioEscalavel.has(
          item.entidade
            ?.metaId,
        )
      ),
  );
}

function ordenar(
  itens,
) {
  const categoriaPeso = {
    REVISAR: 1,
    ESCALAR: 2,
    OTIMIZAR: 3,
    MANTER: 4,
  };

  return itens.sort(
    (
      a,
      b,
    ) => {
      const prioridade =
        prioridadeNumero(
          a.prioridade,
        ) -
        prioridadeNumero(
          b.prioridade,
        );

      if (
        prioridade !== 0
      ) {
        return prioridade;
      }

      const categoria =
        (
          categoriaPeso[
            a.categoria
          ] || 9
        ) -
        (
          categoriaPeso[
            b.categoria
          ] || 9
        );

      if (
        categoria !== 0
      ) {
        return categoria;
      }

      return (
        numero(
          b.metricas
            ?.investimento,
        ) -
        numero(
          a.metricas
            ?.investimento,
        )
      );
    },
  );
}

function calcularSaude({
  seteDias,
  recomendacoes,
}) {
  let score = 70;

  const fatores = [
    {
      rotulo:
        "Base operacional",

      impacto:
        70,

      detalhe:
        "Pontuação neutra inicial do motor analítico.",
    },
  ];

  const indicadores =
    seteDias
      ?.indicadores ||
    {};

  const comparacao =
    seteDias
      ?.comparacao ||
    {};

  const investimento =
    numero(
      indicadores.investimento,
    );

  const leads =
    numero(
      indicadores.leads,
    );

  const variacaoLeads =
    extrairVariacao(
      comparacao,
      "leads",
    );

  const variacaoCpl =
    extrairVariacao(
      comparacao,
      "cpl",
    );

  if (
    leads > 0
  ) {
    score += 8;

    fatores.push({
      rotulo:
        "Geração recente de leads",

      impacto:
        8,

      detalhe:
        `${leads} leads registrados nos últimos 7 dias.`,
    });
  } else if (
    investimento > 0
  ) {
    score -= 20;

    fatores.push({
      rotulo:
        "Investimento sem leads",

      impacto:
        -20,

      detalhe:
        "Houve investimento nos últimos 7 dias sem geração de leads.",
    });
  }

  if (
    variacaoLeads !== null
  ) {
    if (
      variacaoLeads >= 10
    ) {
      score += 7;

      fatores.push({
        rotulo:
          "Crescimento de leads",

        impacto:
          7,

        detalhe:
          `Volume de leads cresceu ${arredondar(variacaoLeads, 1)}%.`,
      });
    } else if (
      variacaoLeads <= -20
    ) {
      score -= 7;

      fatores.push({
        rotulo:
          "Queda de leads",

        impacto:
          -7,

        detalhe:
          `Volume de leads caiu ${Math.abs(arredondar(variacaoLeads, 1))}%.`,
      });
    }
  }

  if (
    variacaoCpl !== null
  ) {
    if (
      variacaoCpl <= -10
    ) {
      score += 7;

      fatores.push({
        rotulo:
          "CPL melhorando",

        impacto:
          7,

        detalhe:
          `CPL reduziu ${Math.abs(arredondar(variacaoCpl, 1))}%.`,
      });
    } else if (
      variacaoCpl >= 20
    ) {
      score -= 10;

      fatores.push({
        rotulo:
          "CPL piorando",

        impacto:
          -10,

        detalhe:
          `CPL aumentou ${arredondar(variacaoCpl, 1)}%.`,
      });
    }
  }

  const desperdiciosAtivos =
    recomendacoes.filter(
      (item) =>
        item.tipo ===
        "GASTO_SEM_LEAD",
    ).length;

  if (
    desperdiciosAtivos > 0
  ) {
    const perda =
      Math.min(
        desperdiciosAtivos *
          7,
        21,
      );

    score -= perda;

    fatores.push({
      rotulo:
        "Desperdício ativo",

      impacto:
        -perda,

      detalhe:
        `${desperdiciosAtivos} anúncio(s) ativo(s) com gasto relevante sem leads.`,
    });
  }

  const aguardandoDados =
    recomendacoes.filter(
      (item) =>
        item.tipo ===
        "AGUARDAR_DADOS",
    ).length;

  if (
    aguardandoDados > 0
  ) {
    score -= 7;

    fatores.push({
      rotulo:
        "Poucos dados atuais",

      impacto:
        -7,

      detalhe:
        `${aguardandoDados} anúncio(s) ativo(s) ainda sem amostra suficiente para decisão.`,
    });
  }

  score =
    Math.max(
      0,
      Math.min(
        100,
        score,
      ),
    );

  return {
    score,

    status:
      score >= 80
        ? "SAUDAVEL"
        : score >= 55
          ? "ATENCAO"
          : "CRITICO",

    fatores,
  };
}

function gerarResumoExecutivo(
  seteDias,
  recomendacoes,
) {
  const indicadores =
    seteDias
      ?.indicadores ||
    {};

  const comparacao =
    seteDias
      ?.comparacao ||
    {};

  const variacaoLeads =
    extrairVariacao(
      comparacao,
      "leads",
    );

  const variacaoCpl =
    extrairVariacao(
      comparacao,
      "cpl",
    );

  const escalar =
    recomendacoes.filter(
      (item) =>
        item.categoria ===
        "ESCALAR",
    ).length;

  const revisar =
    recomendacoes.filter(
      (item) =>
        item.categoria ===
          "REVISAR" &&
        item.prioridade ===
          "ALTA",
    ).length;

  const historicos =
    recomendacoes.filter(
      (item) =>
        item.tipo ===
        "REFERENCIA_HISTORICA",
    ).length;

  const aguardando =
    recomendacoes.filter(
      (item) =>
        item.tipo ===
        "AGUARDAR_DADOS",
    ).length;

  const frases = [
    `Nos últimos 7 dias foram gerados ${numero(indicadores.leads)} leads com investimento de R$ ${arredondar(indicadores.investimento).toFixed(2)} ${indicadores.cpl === null || indicadores.cpl === undefined ? "sem CPL no período (sem leads)" : `e CPL médio de R$ ${arredondar(indicadores.cpl).toFixed(2)}`}.`,

    tendenciaTexto(
      variacaoLeads,
      "Volume de leads",
    ),

    tendenciaTexto(
      variacaoCpl,
      "Custo por lead",
      true,
    ),
  ];

  if (
    escalar > 0
  ) {
    frases.push(
      `${escalar} oportunidade(s) de escala em estruturas atualmente ATIVAS.`,
    );
  }

  if (
    revisar > 0
  ) {
    frases.push(
      `${revisar} ponto(s) ativo(s) de desperdício exigem atenção prioritária.`,
    );
  }

  if (
    aguardando > 0
  ) {
    frases.push(
      `${aguardando} anúncio(s) ativo(s) ainda precisam acumular mais dados antes de uma decisão.`,
    );
  }

  if (
    historicos > 0
  ) {
    frases.push(
      `${historicos} anúncio(s) pausado(s) foram preservados apenas como referência histórica de bom desempenho.`,
    );
  }

  frases.push(
    "O ERP somente recomenda aumento de orçamento para campanhas ou anúncios com status ACTIVE.",
  );

  return frases;
}

function gerarPlano(
  recomendacoes,
) {
  return recomendacoes
    .slice(
      0,
      7,
    )
    .map(
      (
        item,
        indice,
      ) => ({
        ordem:
          indice + 1,

        prioridade:
          item.prioridade,

        categoria:
          item.categoria,

        titulo:
          item.titulo,

        acao:
          item.acao,

        entidade:
          item.entidade,

        reavaliarEm:
          item.tipo ===
            "AGUARDAR_DADOS"
            ? "Após acumular dados suficientes"
            : item.tipo ===
                "REFERENCIA_HISTORICA"
              ? "Ao planejar o próximo teste"
              : item.categoria ===
                  "ESCALAR"
                ? "3 a 5 dias"
                : item.categoria ===
                    "REVISAR"
                  ? "24 a 72 horas"
                  : "3 a 7 dias",
      }),
    );
}

export async function obterRelatorioInteligenciaMarketing(
  filtros = {},
) {
  const filtrosBase = {
    campanhaId:
      filtros.campanhaId,

    conjuntoId:
      filtros.conjuntoId,

    anuncioId:
      filtros.anuncioId,

    status:
      filtros.status,

    objetivo:
      filtros.objetivo,
  };

  const [
    seteDias,
    trintaDias,
  ] =
    await Promise.all([
      obterDashboardGerencial({
        ...filtrosBase,
        dias: 7,
      }),

      obterDashboardGerencial({
        ...filtrosBase,
        dias: 30,
      }),
    ]);

  const recomendacoesAnuncios =
    analisarAnuncios(
      trintaDias,
    );

  const recomendacoesCampanhas =
    removerEscalaCampanhaRedundante(
      recomendacoesAnuncios,
      analisarCampanhas(
        trintaDias,
      ),
    );

  const recomendacoes =
    ordenar(
      removerDuplicadas([
        ...recomendacoesAnuncios,
        ...recomendacoesCampanhas,
      ]),
    );

  const saude =
    calcularSaude({
      seteDias,
      recomendacoes,
    });

  const porCategoria = {
    ESCALAR:
      recomendacoes.filter(
        (item) =>
          item.categoria ===
          "ESCALAR",
      ),

    OTIMIZAR:
      recomendacoes.filter(
        (item) =>
          item.categoria ===
          "OTIMIZAR",
      ),

    REVISAR:
      recomendacoes.filter(
        (item) =>
          item.categoria ===
          "REVISAR",
      ),

    MANTER:
      recomendacoes.filter(
        (item) =>
          item.categoria ===
          "MANTER",
      ),
  };

  return {
    geradoEm:
      new Date()
        .toISOString(),

    saude,

    resumoExecutivo:
      gerarResumoExecutivo(
        seteDias,
        recomendacoes,
      ),

    ultimos7Dias: {
      indicadores:
        seteDias.indicadores,

      comparacao: {
        investimento:
          percentualTexto(
            extrairVariacao(
              seteDias.comparacao,
              "investimento",
            ),
          ),

        leads:
          percentualTexto(
            extrairVariacao(
              seteDias.comparacao,
              "leads",
            ),
          ),

        cpl:
          percentualTexto(
            extrairVariacao(
              seteDias.comparacao,
              "cpl",
            ),
          ),

        ctr:
          percentualTexto(
            extrairVariacao(
              seteDias.comparacao,
              "ctr",
            ),
          ),

        cliques:
          percentualTexto(
            extrairVariacao(
              seteDias.comparacao,
              "cliques",
            ),
          ),
      },
    },

    ultimos30Dias: {
      indicadores:
        trintaDias.indicadores,

      melhorAnuncio:
        trintaDias
          ?.inteligencia
          ?.melhorAnuncio ||
        null,

      melhorCampanha:
        trintaDias
          ?.inteligencia
          ?.melhorCampanha ||
        null,
    },

    recomendacoes,

    porCategoria,

    planoAcao:
      gerarPlano(
        recomendacoes,
      ),

    totais: {
      recomendacoes:
        recomendacoes.length,

      escalar:
        porCategoria
          .ESCALAR
          .length,

      otimizar:
        porCategoria
          .OTIMIZAR
          .length,

      revisar:
        porCategoria
          .REVISAR
          .length,

      manter:
        porCategoria
          .MANTER
          .length,
    },
  };
}
