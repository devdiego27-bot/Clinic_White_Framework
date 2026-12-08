import {
  useEffect,
  useMemo,
  useState,
} from "react";

import type {
  DenteOdontograma,
  FaceDentaria,
  OdontogramaDetalhado,
} from "../../../types/odontologia";

import "./odontograma-anatomico.css";

interface OdontogramaAnatomicoProps {
  odontograma: OdontogramaDetalhado;
  denteSelecionadoId: string | null;
  onSelecionarDente: (
    denteId: string,
  ) => void;
}

type GrupoDentario =
  | "PERMANENTE"
  | "DECIDUO";

type TipoVisualDente =
  | "INCISIVO"
  | "CANINO"
  | "PRE_MOLAR"
  | "MOLAR";

interface DentePosicionado {
  dente: DenteOdontograma;
  x: number;
}

const ordemPermanentesSuperiores = [
  "18",
  "17",
  "16",
  "15",
  "14",
  "13",
  "12",
  "11",
  "21",
  "22",
  "23",
  "24",
  "25",
  "26",
  "27",
  "28",
];

const ordemPermanentesInferiores = [
  "48",
  "47",
  "46",
  "45",
  "44",
  "43",
  "42",
  "41",
  "31",
  "32",
  "33",
  "34",
  "35",
  "36",
  "37",
  "38",
];

const ordemDeciduosSuperiores = [
  "55",
  "54",
  "53",
  "52",
  "51",
  "61",
  "62",
  "63",
  "64",
  "65",
];

const ordemDeciduosInferiores = [
  "85",
  "84",
  "83",
  "82",
  "81",
  "71",
  "72",
  "73",
  "74",
  "75",
];

const posicoesFaces:
  Partial<
    Record<
      FaceDentaria,
      {
        x: number;
        y: number;
      }
    >
  > = {
    VESTIBULAR: {
      x:
        0,

      y:
        7,
    },

    LINGUAL: {
      x:
        0,

      y:
        23,
    },

    PALATINA: {
      x:
        0,

      y:
        23,
    },

    MESIAL: {
      x:
        -11,

      y:
        15,
    },

    DISTAL: {
      x:
        11,

      y:
        15,
    },

    OCLUSAL: {
      x:
        0,

      y:
        15,
    },

    INCISAL: {
      x:
        0,

      y:
        15,
    },

    CERVICAL: {
      x:
        0,

      y:
        27,
    },
  };

function obterPosicaoQuadrante(
  numero: string,
) {
  return Number(
    numero.slice(
      1,
    ),
  );
}

function obterTipoVisual(
  dente: DenteOdontograma,
): TipoVisualDente {
  const posicao =
    obterPosicaoQuadrante(
      dente.numero,
    );

  if (
    posicao <=
    2
  ) {
    return "INCISIVO";
  }

  if (
    posicao ===
    3
  ) {
    return "CANINO";
  }

  if (
    dente.tipoDente ===
      "PERMANENTE" &&
    posicao <=
      5
  ) {
    return "PRE_MOLAR";
  }

  return "MOLAR";
}

function obterEscala(
  dente: DenteOdontograma,
) {
  const tipo =
    obterTipoVisual(
      dente,
    );

  const deciduo =
    dente.tipoDente ===
    "DECIDUO"
      ? 0.88
      : 1;

  if (
    tipo ===
    "INCISIVO"
  ) {
    return (
      0.84 *
      deciduo
    );
  }

  if (
    tipo ===
    "CANINO"
  ) {
    return (
      0.92 *
      deciduo
    );
  }

  if (
    tipo ===
    "PRE_MOLAR"
  ) {
    return (
      1 *
      deciduo
    );
  }

  return (
    1.08 *
    deciduo
  );
}

function normalizarCondicao(
  valor:
    | string
    | null
    | undefined,
) {
  return (
    valor ||
    "SAUDAVEL"
  )
    .trim()
    .toUpperCase();
}

function obterCorCondicao(
  valor:
    | string
    | null
    | undefined,
) {
  const condicao =
    normalizarCondicao(
      valor,
    );

  if (
    condicao ===
    "SAUDAVEL"
  ) {
    return "#ffffff";
  }

  if (
    condicao.includes(
      "CARIE",
    )
  ) {
    return "#dc7373";
  }

  if (
    condicao.includes(
      "RESTAURACAO",
    ) ||
    condicao.includes(
      "COROA",
    ) ||
    condicao.includes(
      "PROTESE",
    )
  ) {
    return "#79aecd";
  }

  if (
    condicao.includes(
      "ENDODONT",
    ) ||
    condicao.includes(
      "TRATAMENTO",
    ) ||
    condicao.includes(
      "IMPLANTE",
    )
  ) {
    return "#d2af55";
  }

  if (
    condicao.includes(
      "FRATURA",
    ) ||
    condicao.includes(
      "DESGASTE",
    )
  ) {
    return "#cb9072";
  }

  if (
    condicao.includes(
      "MANCHA",
    )
  ) {
    return "#a98db9";
  }

  return "#c6a96b";
}

function obterCorDente(
  dente: DenteOdontograma,
) {
  if (
    dente.ausente
  ) {
    return "#e1e3df";
  }

  return obterCorCondicao(
    dente.condicaoGeral,
  );
}

function obterCaminhoCoroa(
  dente: DenteOdontograma,
) {
  const tipo =
    obterTipoVisual(
      dente,
    );

  if (
    tipo ===
    "INCISIVO"
  ) {
    return [
      "M -16 0",
      "Q 0 -6 16 0",
      "L 13 29",
      "Q 0 35 -13 29",
      "Z",
    ].join(
      " ",
    );
  }

  if (
    tipo ===
    "CANINO"
  ) {
    return [
      "M 0 -8",
      "C 11 -3 17 6 16 17",
      "C 15 29 8 35 0 33",
      "C -8 35 -15 29 -16 17",
      "C -17 6 -11 -3 0 -8",
      "Z",
    ].join(
      " ",
    );
  }

  if (
    tipo ===
    "PRE_MOLAR"
  ) {
    return [
      "M 0 -4",
      "C 14 -4 21 5 21 17",
      "C 21 29 14 37 0 37",
      "C -14 37 -21 29 -21 17",
      "C -21 5 -14 -4 0 -4",
      "Z",
    ].join(
      " ",
    );
  }

  return [
    "M -18 -5",
    "Q -8 -9 0 -4",
    "Q 8 -9 18 -5",
    "Q 25 5 21 17",
    "Q 25 29 18 39",
    "Q 8 43 0 38",
    "Q -8 43 -18 39",
    "Q -25 29 -21 17",
    "Q -25 5 -18 -5",
    "Z",
  ].join(
    " ",
  );
}

function RenderizarRaizes({
  dente,
}: {
  dente: DenteOdontograma;
}) {
  const tipo =
    obterTipoVisual(
      dente,
    );

  if (
    tipo ===
      "INCISIVO" ||
    tipo ===
      "CANINO"
  ) {
    return (
      <path
        d="
          M -8 28
          C -8 46 -6 67 0 88
          C 6 67 8 46 8 28
          Z
        "
        className="odontograma-linear-raiz"
      />
    );
  }

  if (
    tipo ===
    "PRE_MOLAR"
  ) {
    return (
      <>
        <path
          d="
            M -12 31
            C -13 48 -14 64 -8 82
            C -2 67 -1 48 0 31
            Z
          "
          className="odontograma-linear-raiz"
        />

        <path
          d="
            M 0 31
            C 1 48 2 67 8 82
            C 14 64 13 48 12 31
            Z
          "
          className="odontograma-linear-raiz"
        />
      </>
    );
  }

  if (
    dente.arcada ===
    "SUPERIOR"
  ) {
    return (
      <>
        <path
          d="
            M -17 34
            C -20 51 -23 65 -17 80
            C -9 67 -7 50 -6 34
            Z
          "
          className="odontograma-linear-raiz"
        />

        <path
          d="
            M -5 34
            C -6 51 -4 69 0 87
            C 4 69 6 51 5 34
            Z
          "
          className="odontograma-linear-raiz"
        />

        <path
          d="
            M 6 34
            C 7 50 9 67 17 80
            C 23 65 20 51 17 34
            Z
          "
          className="odontograma-linear-raiz"
        />
      </>
    );
  }

  return (
    <>
      <path
        d="
          M -16 34
          C -19 51 -21 68 -13 84
          C -5 69 -4 51 -3 34
          Z
        "
        className="odontograma-linear-raiz"
      />

      <path
        d="
          M 3 34
          C 4 51 5 69 13 84
          C 21 68 19 51 16 34
          Z
        "
        className="odontograma-linear-raiz"
      />
    </>
  );
}

function RenderizarSulcos({
  dente,
}: {
  dente: DenteOdontograma;
}) {
  const tipo =
    obterTipoVisual(
      dente,
    );

  if (
    tipo ===
    "INCISIVO"
  ) {
    return (
      <path
        d="M -8 18 Q 0 23 8 18"
        className="odontograma-linear-sulco"
      />
    );
  }

  if (
    tipo ===
    "CANINO"
  ) {
    return (
      <path
        d="M -7 20 L 0 12 L 7 20"
        className="odontograma-linear-sulco"
      />
    );
  }

  if (
    tipo ===
    "PRE_MOLAR"
  ) {
    return (
      <>
        <path
          d="M -10 17 L 10 17"
          className="odontograma-linear-sulco"
        />

        <path
          d="M 0 7 L 0 27"
          className="odontograma-linear-sulco"
        />
      </>
    );
  }

  return (
    <>
      <path
        d="M -13 7 L -5 14 M 13 7 L 5 14"
        className="odontograma-linear-sulco"
      />

      <path
        d="M -13 29 L -5 21 M 13 29 L 5 21"
        className="odontograma-linear-sulco"
      />

      <path
        d="M -8 18 L 8 18 M 0 9 L 0 27"
        className="odontograma-linear-sulco"
      />
    </>
  );
}

function RenderizarFaces({
  dente,
}: {
  dente: DenteOdontograma;
}) {
  return (
    <>
      {dente.faces.map(
        (
          face,
        ) => {
          const posicao =
            posicoesFaces[
              face.face
            ];

          if (
            !posicao
          ) {
            return null;
          }

          return (
            <circle
              key={face.id}
              cx={posicao.x}
              cy={posicao.y}
              r="3.5"
              fill={
                obterCorCondicao(
                  face.condicao,
                )
              }
              stroke="#ffffff"
              strokeWidth="1.2"
              className="odontograma-linear-face"
            >
              <title>
                {`${face.face}: ${face.condicao}`}
              </title>
            </circle>
          );
        },
      )}
    </>
  );
}

function criarPosicoes({
  dentes,
  ordem,
}: {
  dentes: DenteOdontograma[];
  ordem: string[];
}): DentePosicionado[] {
  const mapa =
    new Map(
      dentes.map(
        (
          dente,
        ) => [
          dente.numero,
          dente,
        ],
      ),
    );

  const dentesOrdenados =
    ordem
      .map(
        (
          numero,
        ) =>
          mapa.get(
            numero,
          ),
      )
      .filter(
        (
          dente,
        ):
          dente is DenteOdontograma =>
          Boolean(
            dente,
          ),
      );

  const quantidade =
    dentesOrdenados.length;

  const larguraDisponivel =
    quantidade ===
    16
      ? 980
      : 650;

  const xInicial =
    (
      1200 -
      larguraDisponivel
    ) /
    2;

  const intervalo =
    quantidade <=
    1
      ? 0
      : larguraDisponivel /
        (
          quantidade -
          1
        );

  return dentesOrdenados.map(
    (
      dente,
      indice,
    ) => ({
      dente,

      x:
        xInicial +
        indice *
        intervalo,
    }),
  );
}

function OdontogramaAnatomico({
  odontograma,
  denteSelecionadoId,
  onSelecionarDente,
}: OdontogramaAnatomicoProps) {
  const possuiPermanentes =
    odontograma.dentes.some(
      (
        dente,
      ) =>
        dente.tipoDente ===
        "PERMANENTE",
    );

  const possuiDeciduos =
    odontograma.dentes.some(
      (
        dente,
      ) =>
        dente.tipoDente ===
        "DECIDUO",
    );

  const [
    grupoVisual,
    setGrupoVisual,
  ] =
    useState<GrupoDentario>(
      possuiPermanentes
        ? "PERMANENTE"
        : "DECIDUO",
    );

  useEffect(
    () => {
      setGrupoVisual(
        possuiPermanentes
          ? "PERMANENTE"
          : "DECIDUO",
      );
    },
    [
      odontograma.id,
      possuiPermanentes,
    ],
  );

  const dentesVisiveis =
    useMemo(
      () =>
        odontograma.dentes.filter(
          (
            dente,
          ) =>
            dente.tipoDente ===
            grupoVisual,
        ),
      [
        odontograma.dentes,
        grupoVisual,
      ],
    );

  const ordemSuperior =
    grupoVisual ===
    "PERMANENTE"
      ? ordemPermanentesSuperiores
      : ordemDeciduosSuperiores;

  const ordemInferior =
    grupoVisual ===
    "PERMANENTE"
      ? ordemPermanentesInferiores
      : ordemDeciduosInferiores;

  const dentesSuperiores =
    useMemo(
      () =>
        criarPosicoes({
          dentes:
            dentesVisiveis.filter(
              (
                dente,
              ) =>
                dente.arcada ===
                "SUPERIOR",
            ),

          ordem:
            ordemSuperior,
        }),
      [
        dentesVisiveis,
        ordemSuperior,
      ],
    );

  const dentesInferiores =
    useMemo(
      () =>
        criarPosicoes({
          dentes:
            dentesVisiveis.filter(
              (
                dente,
              ) =>
                dente.arcada ===
                "INFERIOR",
            ),

          ordem:
            ordemInferior,
        }),
      [
        dentesVisiveis,
        ordemInferior,
      ],
    );

  return (
    <section className="odontograma-linear">
      <header className="odontograma-linear-cabecalho">
        <div>
          <span>
            Odontograma clínico
          </span>

          <strong>
            Visão completa das arcadas
          </strong>

          <small>
            Clique no dente para registrar diagnóstico, tratamento e faces.
          </small>
        </div>

        {possuiPermanentes &&
          possuiDeciduos && (
          <div className="odontograma-linear-seletor">
            <button
              type="button"
              className={
                grupoVisual ===
                "PERMANENTE"
                  ? "ativo"
                  : ""
              }
              onClick={
                () =>
                  setGrupoVisual(
                    "PERMANENTE",
                  )
              }
            >
              Permanentes
            </button>

            <button
              type="button"
              className={
                grupoVisual ===
                "DECIDUO"
                  ? "ativo"
                  : ""
              }
              onClick={
                () =>
                  setGrupoVisual(
                    "DECIDUO",
                  )
              }
            >
              Decíduos
            </button>
          </div>
        )}
      </header>

      <div className="odontograma-linear-area">
        <svg
          viewBox="0 0 1200 520"
          role="img"
          aria-label="Odontograma clínico linear interativo"
        >
          <rect
            x="12"
            y="12"
            width="1176"
            height="496"
            rx="24"
            className="odontograma-linear-fundo"
          />

          <text
            x="43"
            y="105"
            className="odontograma-linear-arcada"
          >
            ARCADA SUPERIOR
          </text>

          <text
            x="43"
            y="424"
            className="odontograma-linear-arcada"
          >
            ARCADA INFERIOR
          </text>

          <text
            x="42"
            y="264"
            className="odontograma-linear-lado"
          >
            DIREITO
          </text>

          <text
            x="1158"
            y="264"
            textAnchor="end"
            className="odontograma-linear-lado"
          >
            ESQUERDO
          </text>

          <line
            x1="85"
            y1="260"
            x2="1115"
            y2="260"
            className="odontograma-linear-divisao"
          />

          <line
            x1="600"
            y1="36"
            x2="600"
            y2="484"
            className="odontograma-linear-centro"
          />

          {dentesSuperiores.map(
            (
              item,
            ) => {
              const selecionado =
                item.dente.id ===
                denteSelecionadoId;

              return (
                <g
                  key={item.dente.id}
                  className={[
                    "odontograma-linear-dente",
                    selecionado
                      ? "odontograma-linear-dente--selecionado"
                      : "",
                    item.dente.ausente
                      ? "odontograma-linear-dente--ausente"
                      : "",
                  ]
                    .filter(
                      Boolean,
                    )
                    .join(
                      " ",
                    )}
                  role="button"
                  tabIndex={0}
                  aria-label={
                    `Selecionar dente ${item.dente.numero}`
                  }
                  onClick={
                    () =>
                      onSelecionarDente(
                        item.dente.id,
                      )
                  }
                  onKeyDown={
                    (
                      event,
                    ) => {
                      if (
                        event.key ===
                          "Enter" ||
                        event.key ===
                          " "
                      ) {
                        event.preventDefault();

                        onSelecionarDente(
                          item.dente.id,
                        );
                      }
                    }
                  }
                >
                  <title>
                    {`Dente ${item.dente.numero} — ${
                      item.dente.nome ||
                      ""
                    }`}
                  </title>

                  <rect
                    x={item.x - 31}
                    y="72"
                    width="62"
                    height="142"
                    rx="12"
                    className="odontograma-linear-clique"
                  />

                  <g
                    transform={
                      `translate(${item.x} 205) ` +
                      `scale(${obterEscala(
                        item.dente,
                      )} -${obterEscala(
                        item.dente,
                      )})`
                    }
                  >
                    <RenderizarRaizes
                      dente={
                        item.dente
                      }
                    />

                    <path
                      d={
                        obterCaminhoCoroa(
                          item.dente,
                        )
                      }
                      fill={
                        obterCorDente(
                          item.dente,
                        )
                      }
                      strokeDasharray={
                        item.dente.ausente
                          ? "5 4"
                          : undefined
                      }
                      className="odontograma-linear-coroa"
                    />

                    {!item.dente.ausente && (
                      <>
                        <RenderizarSulcos
                          dente={
                            item.dente
                          }
                        />

                        <RenderizarFaces
                          dente={
                            item.dente
                          }
                        />
                      </>
                    )}

                    {item.dente.ausente && (
                      <>
                        <line
                          x1="-14"
                          y1="2"
                          x2="14"
                          y2="31"
                          className="odontograma-linear-ausente"
                        />

                        <line
                          x1="14"
                          y1="2"
                          x2="-14"
                          y2="31"
                          className="odontograma-linear-ausente"
                        />
                      </>
                    )}
                  </g>

                  <text
                    x={item.x}
                    y="235"
                    textAnchor="middle"
                    className="odontograma-linear-numero"
                  >
                    {item.dente.numero}
                  </text>
                </g>
              );
            },
          )}

          {dentesInferiores.map(
            (
              item,
            ) => {
              const selecionado =
                item.dente.id ===
                denteSelecionadoId;

              return (
                <g
                  key={item.dente.id}
                  className={[
                    "odontograma-linear-dente",
                    selecionado
                      ? "odontograma-linear-dente--selecionado"
                      : "",
                    item.dente.ausente
                      ? "odontograma-linear-dente--ausente"
                      : "",
                  ]
                    .filter(
                      Boolean,
                    )
                    .join(
                      " ",
                    )}
                  role="button"
                  tabIndex={0}
                  aria-label={
                    `Selecionar dente ${item.dente.numero}`
                  }
                  onClick={
                    () =>
                      onSelecionarDente(
                        item.dente.id,
                      )
                  }
                  onKeyDown={
                    (
                      event,
                    ) => {
                      if (
                        event.key ===
                          "Enter" ||
                        event.key ===
                          " "
                      ) {
                        event.preventDefault();

                        onSelecionarDente(
                          item.dente.id,
                        );
                      }
                    }
                  }
                >
                  <title>
                    {`Dente ${item.dente.numero} — ${
                      item.dente.nome ||
                      ""
                    }`}
                  </title>

                  <rect
                    x={item.x - 31}
                    y="303"
                    width="62"
                    height="142"
                    rx="12"
                    className="odontograma-linear-clique"
                  />

                  <text
                    x={item.x}
                    y="292"
                    textAnchor="middle"
                    className="odontograma-linear-numero"
                  >
                    {item.dente.numero}
                  </text>

                  <g
                    transform={
                      `translate(${item.x} 315) ` +
                      `scale(${obterEscala(
                        item.dente,
                      )})`
                    }
                  >
                    <RenderizarRaizes
                      dente={
                        item.dente
                      }
                    />

                    <path
                      d={
                        obterCaminhoCoroa(
                          item.dente,
                        )
                      }
                      fill={
                        obterCorDente(
                          item.dente,
                        )
                      }
                      strokeDasharray={
                        item.dente.ausente
                          ? "5 4"
                          : undefined
                      }
                      className="odontograma-linear-coroa"
                    />

                    {!item.dente.ausente && (
                      <>
                        <RenderizarSulcos
                          dente={
                            item.dente
                          }
                        />

                        <RenderizarFaces
                          dente={
                            item.dente
                          }
                        />
                      </>
                    )}

                    {item.dente.ausente && (
                      <>
                        <line
                          x1="-14"
                          y1="2"
                          x2="14"
                          y2="31"
                          className="odontograma-linear-ausente"
                        />

                        <line
                          x1="14"
                          y1="2"
                          x2="-14"
                          y2="31"
                          className="odontograma-linear-ausente"
                        />
                      </>
                    )}
                  </g>
                </g>
              );
            },
          )}
        </svg>
      </div>

      <footer className="odontograma-linear-legenda">
        <span>
          <i className="odontograma-linear-cor odontograma-linear-cor--saudavel" />
          Saudável
        </span>

        <span>
          <i className="odontograma-linear-cor odontograma-linear-cor--carie" />
          Cárie
        </span>

        <span>
          <i className="odontograma-linear-cor odontograma-linear-cor--restauracao" />
          Restauração
        </span>

        <span>
          <i className="odontograma-linear-cor odontograma-linear-cor--tratamento" />
          Tratamento
        </span>

        <span>
          <i className="odontograma-linear-cor odontograma-linear-cor--ausente" />
          Ausente
        </span>

        <small>
          Direito e esquerdo correspondem aos lados do paciente.
        </small>
      </footer>
    </section>
  );
}

export default OdontogramaAnatomico;