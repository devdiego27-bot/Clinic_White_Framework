import prisma from "../lib/prisma.js";

const UM_DIA =
  24 * 60 * 60 * 1000;

function numero(valor) {
  const n =
    Number(
      valor ?? 0,
    );

  return Number.isFinite(n)
    ? n
    : 0;
}

function inicioDia(valor) {
  const d =
    valor instanceof Date
      ? new Date(valor)
      : new Date(valor);

  d.setUTCHours(
    0,
    0,
    0,
    0,
  );

  return d;
}

function fimDia(valor) {
  const d =
    valor instanceof Date
      ? new Date(valor)
      : new Date(valor);

  d.setUTCHours(
    23,
    59,
    59,
    999,
  );

  return d;
}

function dataValida(valor) {
  if (!valor) {
    return null;
  }

  const d =
    new Date(
      `${String(valor).slice(0, 10)}T00:00:00.000Z`,
    );

  return Number.isNaN(
    d.getTime(),
  )
    ? null
    : d;
}

function resolverPeriodo({
  dias,
  inicio,
  fim,
}) {
  const fimInformado =
    dataValida(fim);

  const inicioInformado =
    dataValida(inicio);

  if (
    inicioInformado &&
    fimInformado &&
    inicioInformado <=
      fimInformado
  ) {
    const diferenca =
      Math.floor(
        (
          fimInformado.getTime() -
          inicioInformado.getTime()
        ) /
          UM_DIA,
      ) + 1;

    if (
      diferenca > 0 &&
      diferenca <= 365
    ) {
      return {
        inicio:
          inicioDia(
            inicioInformado,
          ),

        fim:
          fimDia(
            fimInformado,
          ),

        dias:
          diferenca,
      };
    }
  }

  let quantidade =
    Number(
      dias || 30,
    );

  if (
    ![
      1,
      7,
      30,
      90,
    ].includes(
      quantidade,
    )
  ) {
    quantidade =
      30;
  }

  const fimPeriodo =
    inicioDia(
      new Date(),
    );

  const inicioPeriodo =
    new Date(
      fimPeriodo.getTime() -
      (
        quantidade -
        1
      ) *
        UM_DIA,
    );

  return {
    inicio:
      inicioPeriodo,

    fim:
      fimDia(
        fimPeriodo,
      ),

    dias:
      quantidade,
  };
}

function novoAcumulador() {
  return {
    investimento:
      0,

    leads:
      0,

    mensagens:
      0,

    impressoes:
      0,

    alcance:
      0,

    cliques:
      0,
  };
}

function adicionar(
  acumulador,
  insight,
) {
  acumulador.investimento +=
    numero(
      insight.investimento,
    );

  acumulador.leads +=
    numero(
      insight.leads,
    );

  acumulador.mensagens +=
    numero(
      insight.mensagens,
    );

  acumulador.impressoes +=
    numero(
      insight.impressoes,
    );

  acumulador.alcance +=
    numero(
      insight.alcance,
    );

  acumulador.cliques +=
    numero(
      insight.cliques,
    );

  return acumulador;
}

function finalizar(
  valor,
) {
  const investimento =
    numero(
      valor.investimento,
    );

  const leads =
    numero(
      valor.leads,
    );

  const mensagens =
    numero(
      valor.mensagens,
    );

  const impressoes =
    numero(
      valor.impressoes,
    );

  const alcance =
    numero(
      valor.alcance,
    );

  const cliques =
    numero(
      valor.cliques,
    );

  return {
    investimento,

    leads,

    mensagens,

    impressoes,

    alcance,

    cliques,

    cpl:
      leads > 0
        ? investimento /
          leads
        : 0,

    ctr:
      impressoes > 0
        ? (
            cliques /
            impressoes
          ) *
          100
        : 0,

    cpc:
      cliques > 0
        ? investimento /
          cliques
        : 0,

    cpm:
      impressoes > 0
        ? (
            investimento /
            impressoes
          ) *
          1000
        : 0,

    frequencia:
      alcance > 0
        ? impressoes /
          alcance
        : 0,
  };
}

function percentual(
  atual,
  anterior,
) {
  atual =
    numero(atual);

  anterior =
    numero(anterior);

  if (
    anterior === 0
  ) {
    return atual === 0
      ? 0
      : null;
  }

  return (
    (
      atual -
      anterior
    ) /
    anterior
  ) *
    100;
}

function chaveData(
  data,
) {
  return new Date(data)
    .toISOString()
    .slice(
      0,
      10,
    );
}

function serieDiaria(
  insights,
  periodo,
) {
  const mapa =
    new Map();

  for (
    const insight
    of insights
  ) {
    const chave =
      chaveData(
        insight.data,
      );

    if (
      !mapa.has(chave)
    ) {
      mapa.set(
        chave,
        novoAcumulador(),
      );
    }

    adicionar(
      mapa.get(chave),
      insight,
    );
  }

  const resultado =
    [];

  let cursor =
    inicioDia(
      periodo.inicio,
    );

  const fim =
    inicioDia(
      periodo.fim,
    );

  while (
    cursor <= fim
  ) {
    const data =
      chaveData(
        cursor,
      );

    resultado.push({
      data,
      ...finalizar(
        mapa.get(data) ||
        novoAcumulador(),
      ),
    });

    cursor =
      new Date(
        cursor.getTime() +
        UM_DIA,
      );
  }

  return resultado;
}

function ordenarRanking(
  itens,
) {
  return itens.sort(
    (
      a,
      b,
    ) => {
      if (
        b.investimento !==
        a.investimento
      ) {
        return (
          b.investimento -
          a.investimento
        );
      }

      return (
        b.leads -
        a.leads
      );
    },
  );
}

async function carregarEstrutura() {
  const [
    campanhas,
    conjuntos,
    anuncios,
  ] =
    await Promise.all([
      prisma
        .marketingCampanha
        .findMany({
          orderBy: {
            nome:
              "asc",
          },

          select: {
            id:
              true,

            metaId:
              true,

            nome:
              true,

            objetivo:
              true,

            status:
              true,

            statusEfetivo:
              true,
          },
        }),

      prisma
        .marketingConjuntoAnuncio
        .findMany({
          orderBy: {
            nome:
              "asc",
          },

          select: {
            id:
              true,

            metaId:
              true,

            campanhaId:
              true,

            nome:
              true,

            status:
              true,

            statusEfetivo:
              true,

            objetivoOtimizacao:
              true,
          },
        }),

      prisma
        .marketingAnuncio
        .findMany({
          orderBy: {
            nome:
              "asc",
          },

          select: {
            id:
              true,

            metaId:
              true,

            campanhaId:
              true,

            conjuntoId:
              true,

            nome:
              true,

            status:
              true,

            statusEfetivo:
              true,

            criadoMetaEm:
              true,

            atualizadoMetaEm:
              true,
          },
        }),
    ]);

  return {
    campanhas,
    conjuntos,
    anuncios,
  };
}

function aplicarFiltros({
  estrutura,
  campanhaId,
  conjuntoId,
  anuncioId,
  status,
  objetivo,
}) {
  const campanhasInternas =
    new Map(
      estrutura
        .campanhas
        .map(
          (item) => [
            item.id,
            item,
          ],
        ),
    );

  const conjuntosInternos =
    new Map(
      estrutura
        .conjuntos
        .map(
          (item) => [
            item.id,
            item,
          ],
        ),
    );

  let anuncios =
    [...estrutura.anuncios];

  if (campanhaId) {
    const campanha =
      estrutura
        .campanhas
        .find(
          (item) =>
            item.metaId ===
            campanhaId,
        );

    anuncios =
      campanha
        ? anuncios.filter(
            (item) =>
              item.campanhaId ===
              campanha.id,
          )
        : [];
  }

  if (conjuntoId) {
    const conjunto =
      estrutura
        .conjuntos
        .find(
          (item) =>
            item.metaId ===
            conjuntoId,
        );

    anuncios =
      conjunto
        ? anuncios.filter(
            (item) =>
              item.conjuntoId ===
              conjunto.id,
          )
        : [];
  }

  if (anuncioId) {
    anuncios =
      anuncios.filter(
        (item) =>
          item.metaId ===
          anuncioId,
      );
  }

  if (
    status &&
    status !==
      "TODOS"
  ) {
    anuncios =
      anuncios.filter(
        (item) =>
          item.status ===
            status ||
          item.statusEfetivo ===
            status,
      );
  }

  if (objetivo) {
    anuncios =
      anuncios.filter(
        (item) => {
          const campanha =
            campanhasInternas.get(
              item.campanhaId,
            );

          return (
            campanha
              ?.objetivo ===
            objetivo
          );
        },
      );
  }

  return {
    anuncios,

    campanhasInternas,

    conjuntosInternos,
  };
}

async function carregarInsights({
  ids,
  inicio,
  fim,
}) {
  if (
    ids.length === 0
  ) {
    return [];
  }

  return prisma
    .marketingInsight
    .findMany({
      where: {
        integracaoId:
          "principal",

        hora:
          null,

        objetoMetaId: {
          in:
            ids,
        },

        data: {
          gte:
            inicioDia(inicio),

          lte:
            fimDia(fim),
        },
      },

      orderBy: {
        data:
          "asc",
      },

      select: {
        objetoMetaId:
          true,

        data:
          true,

        investimento:
          true,

        leads:
          true,

        mensagens:
          true,

        impressoes:
          true,

        alcance:
          true,

        cliques:
          true,
      },
    });
}

function construirRankings({
  insights,
  anunciosFiltrados,
  campanhasInternas,
  conjuntosInternos,
}) {
  const anuncioPorMetaId =
    new Map(
      anunciosFiltrados.map(
        (item) => [
          item.metaId,
          item,
        ],
      ),
    );

  const campanhas =
    new Map();

  const conjuntos =
    new Map();

  const anuncios =
    new Map();

  for (
    const anuncio
    of anunciosFiltrados
  ) {
    const campanha =
      campanhasInternas.get(
        anuncio.campanhaId,
      );

    const conjunto =
      conjuntosInternos.get(
        anuncio.conjuntoId,
      );

    if (
      campanha &&
      !campanhas.has(
        campanha.id,
      )
    ) {
      campanhas.set(
        campanha.id,
        {
          metaId:
            campanha.metaId,

          nome:
            campanha.nome,

          status:
            campanha.statusEfetivo ||
            campanha.status,

          objetivo:
            campanha.objetivo,

          metricas:
            novoAcumulador(),
        },
      );
    }

    if (
      conjunto &&
      !conjuntos.has(
        conjunto.id,
      )
    ) {
      conjuntos.set(
        conjunto.id,
        {
          metaId:
            conjunto.metaId,

          campanhaMetaId:
            campanha?.metaId ||
            null,

          nome:
            conjunto.nome,

          status:
            conjunto.statusEfetivo ||
            conjunto.status,

          objetivoOtimizacao:
            conjunto.objetivoOtimizacao,

          metricas:
            novoAcumulador(),
        },
      );
    }

    anuncios.set(
      anuncio.id,
      {
        metaId:
          anuncio.metaId,

        campanhaMetaId:
          campanha?.metaId ||
          null,

        conjuntoMetaId:
          conjunto?.metaId ||
          null,

        nome:
          anuncio.nome,

        status:
          anuncio.statusEfetivo ||
          anuncio.status,

        criadoMetaEm:
          anuncio.criadoMetaEm,

        atualizadoMetaEm:
          anuncio.atualizadoMetaEm,

        metricas:
          novoAcumulador(),
      },
    );
  }

  for (
    const insight
    of insights
  ) {
    const anuncio =
      anuncioPorMetaId.get(
        insight.objetoMetaId,
      );

    if (!anuncio) {
      continue;
    }

    const campanha =
      campanhas.get(
        anuncio.campanhaId,
      );

    const conjunto =
      conjuntos.get(
        anuncio.conjuntoId,
      );

    const anuncioGrupo =
      anuncios.get(
        anuncio.id,
      );

    if (campanha) {
      adicionar(
        campanha.metricas,
        insight,
      );
    }

    if (conjunto) {
      adicionar(
        conjunto.metricas,
        insight,
      );
    }

    if (anuncioGrupo) {
      adicionar(
        anuncioGrupo.metricas,
        insight,
      );
    }
  }

  const finalizarMapa =
    (mapa) =>
      ordenarRanking(
        [
          ...mapa.values(),
        ].map(
          (item) => ({
            ...item,
            ...finalizar(
              item.metricas,
            ),
            metricas:
              undefined,
          }),
        ),
      );

  return {
    campanhas:
      finalizarMapa(
        campanhas,
      ),

    conjuntos:
      finalizarMapa(
        conjuntos,
      ),

    anuncios:
      finalizarMapa(
        anuncios,
      ),
  };
}

function inteligencia(
  rankings,
  serie,
) {
  const comLead =
    rankings
      .anuncios
      .filter(
        (item) =>
          item.leads > 0 &&
          item.investimento >
            0,
      );

  const melhorAnuncio =
    [...comLead]
      .sort(
        (
          a,
          b,
        ) =>
          b.leads -
            a.leads ||
          a.cpl -
            b.cpl,
      )[0] ||
    null;

  const menorCpl =
    [...comLead]
      .sort(
        (
          a,
          b,
        ) =>
          a.cpl -
          b.cpl,
      )[0] ||
    null;

  const gastoSemLead =
    rankings
      .anuncios
      .filter(
        (item) =>
          item.investimento >
            0 &&
          item.leads === 0,
      )
      .sort(
        (
          a,
          b,
        ) =>
          b.investimento -
          a.investimento,
      )[0] ||
    null;

  const melhorCampanha =
    rankings
      .campanhas
      .filter(
        (item) =>
          item.leads > 0,
      )
      .sort(
        (
          a,
          b,
        ) =>
          b.leads -
            a.leads ||
          a.cpl -
            b.cpl,
      )[0] ||
    null;

  const melhorDia =
    serie
      .filter(
        (item) =>
          item.leads > 0 &&
          item.investimento >
            0,
      )
      .sort(
        (
          a,
          b,
        ) =>
          a.cpl -
          b.cpl,
      )[0] ||
    null;

  return {
    melhorAnuncio,

    menorCpl,

    gastoSemLead,

    melhorCampanha,

    melhorDia,
  };
}

export async function obterDashboardGerencial({
  dias,
  inicio,
  fim,
  campanhaId,
  conjuntoId,
  anuncioId,
  status,
  objetivo,
} = {}) {
  const periodo =
    resolverPeriodo({
      dias,
      inicio,
      fim,
    });

  const estrutura =
    await carregarEstrutura();

  const filtrado =
    aplicarFiltros({
      estrutura,
      campanhaId,
      conjuntoId,
      anuncioId,
      status,
      objetivo,
    });

  const ids =
    filtrado
      .anuncios
      .map(
        (item) =>
          item.metaId,
      );

  const insights =
    await carregarInsights({
      ids,
      inicio:
        periodo.inicio,
      fim:
        periodo.fim,
    });

  const duracao =
    periodo.dias *
    UM_DIA;

  const fimAnterior =
    new Date(
      inicioDia(
        periodo.inicio,
      ).getTime() -
      UM_DIA,
    );

  const inicioAnterior =
    new Date(
      fimAnterior.getTime() -
      duracao +
      UM_DIA,
    );

  const insightsAnteriores =
    await carregarInsights({
      ids,
      inicio:
        inicioAnterior,
      fim:
        fimAnterior,
    });

  const atual =
    insights.reduce(
      adicionar,
      novoAcumulador(),
    );

  const anterior =
    insightsAnteriores.reduce(
      adicionar,
      novoAcumulador(),
    );

  const metricas =
    finalizar(atual);

  const metricasAnteriores =
    finalizar(anterior);

  const serie =
    serieDiaria(
      insights,
      periodo,
    );

  const rankings =
    construirRankings({
      insights,

      anunciosFiltrados:
        filtrado.anuncios,

      campanhasInternas:
        filtrado
          .campanhasInternas,

      conjuntosInternos:
        filtrado
          .conjuntosInternos,
    });

  const campanhasMap =
    new Map(
      estrutura
        .campanhas
        .map(
          (item) => [
            item.id,
            item,
          ],
        ),
    );

  const conjuntosMap =
    new Map(
      estrutura
        .conjuntos
        .map(
          (item) => [
            item.id,
            item,
          ],
        ),
    );

  const objetivos =
    [
      ...new Set(
        estrutura
          .campanhas
          .map(
            (item) =>
              item.objetivo,
          )
          .filter(Boolean),
      ),
    ].sort();

  return {
    periodo: {
      inicio:
        chaveData(
          periodo.inicio,
        ),

      fim:
        chaveData(
          periodo.fim,
        ),

      dias:
        periodo.dias,
    },

    indicadores: {
      ...metricas,

      anuncios:
        filtrado
          .anuncios
          .length,

      anunciosAtivos:
        filtrado
          .anuncios
          .filter(
            (item) =>
              (
                item
                  .statusEfetivo ||
                item
                  .status
              ) ===
              "ACTIVE",
          )
          .length,

      campanhas:
        new Set(
          filtrado
            .anuncios
            .map(
              (item) =>
                item.campanhaId,
            ),
        ).size,

      campanhasAtivas:
        new Set(
          filtrado
            .anuncios
            .filter(
              (item) => {
                const campanha =
                  filtrado
                    .campanhasInternas
                    .get(
                      item.campanhaId,
                    );

                return (
                  campanha
                    ?.statusEfetivo ||
                  campanha
                    ?.status
                ) ===
                  "ACTIVE";
              },
            )
            .map(
              (item) =>
                item.campanhaId,
            ),
        ).size,
    },

    comparacao: {
      investimento:
        percentual(
          metricas
            .investimento,
          metricasAnteriores
            .investimento,
        ),

      leads:
        percentual(
          metricas.leads,
          metricasAnteriores
            .leads,
        ),

      mensagens:
        percentual(
          metricas
            .mensagens,
          metricasAnteriores
            .mensagens,
        ),

      cliques:
        percentual(
          metricas.cliques,
          metricasAnteriores
            .cliques,
        ),

      ctr:
        percentual(
          metricas.ctr,
          metricasAnteriores
            .ctr,
        ),

      cpl:
        percentual(
          metricas.cpl,
          metricasAnteriores
            .cpl,
        ),
    },

    serieDiaria:
      serie,

    rankings,

    inteligencia:
      inteligencia(
        rankings,
        serie,
      ),

    filtros: {
      campanhas:
        estrutura
          .campanhas
          .map(
            (item) => ({
              metaId:
                item.metaId,

              nome:
                item.nome,

              status:
                item.statusEfetivo ||
                item.status,

              objetivo:
                item.objetivo,
            }),
          ),

      conjuntos:
        estrutura
          .conjuntos
          .map(
            (item) => {
              const campanha =
                campanhasMap.get(
                  item.campanhaId,
                );

              return {
                metaId:
                  item.metaId,

                campanhaMetaId:
                  campanha?.metaId ||
                  null,

                nome:
                  item.nome,

                status:
                  item.statusEfetivo ||
                  item.status,
              };
            },
          ),

      anuncios:
        estrutura
          .anuncios
          .map(
            (item) => {
              const campanha =
                campanhasMap.get(
                  item.campanhaId,
                );

              const conjunto =
                conjuntosMap.get(
                  item.conjuntoId,
                );

              return {
                metaId:
                  item.metaId,

                campanhaMetaId:
                  campanha?.metaId ||
                  null,

                conjuntoMetaId:
                  conjunto?.metaId ||
                  null,

                nome:
                  item.nome,

                status:
                  item.statusEfetivo ||
                  item.status,
              };
            },
          ),

      objetivos,
    },
  };
}

export async function obterDetalheAnuncio({
  metaId,
  dias,
  inicio,
  fim,
}) {
  const anuncio =
    await prisma
      .marketingAnuncio
      .findUnique({
        where: {
          metaId,
        },

        include: {
          campanha: {
            select: {
              metaId:
                true,

              nome:
                true,

              objetivo:
                true,

              status:
                true,

              statusEfetivo:
                true,
            },
          },

          conjunto: {
            select: {
              metaId:
                true,

              nome:
                true,

              objetivoOtimizacao:
                true,

              status:
                true,

              statusEfetivo:
                true,
            },
          },
        },
      });

  if (!anuncio) {
    const erro =
      new Error(
        "Anuncio nao encontrado.",
      );

    erro.status =
      404;

    throw erro;
  }

  const periodo =
    resolverPeriodo({
      dias,
      inicio,
      fim,
    });

  const insights =
    await carregarInsights({
      ids: [
        metaId,
      ],

      inicio:
        periodo.inicio,

      fim:
        periodo.fim,
    });

  const metricas =
    finalizar(
      insights.reduce(
        adicionar,
        novoAcumulador(),
      ),
    );

  return {
    anuncio: {
      metaId:
        anuncio.metaId,

      nome:
        anuncio.nome,

      status:
        anuncio.statusEfetivo ||
        anuncio.status,

      criadoMetaEm:
        anuncio.criadoMetaEm,

      atualizadoMetaEm:
        anuncio.atualizadoMetaEm,

      campanha:
        anuncio.campanha,

      conjunto:
        anuncio.conjunto,
    },

    periodo: {
      inicio:
        chaveData(
          periodo.inicio,
        ),

      fim:
        chaveData(
          periodo.fim,
        ),
    },

    metricas,

    serieDiaria:
      serieDiaria(
        insights,
        periodo,
      ),
  };
}
