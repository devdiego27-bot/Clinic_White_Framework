import {
  test,
  expect,
  type Page,
} from "@playwright/test";

type Registro =
  Record<string, unknown>;

type ApiResultado<T> = {
  ok: boolean;
  status: number;
  data: T;
};

const ANO_ATUAL =
  new Date().getFullYear();

const DATA_INICIO =
  `${ANO_ATUAL}-01-01`;

const DATA_FIM =
  `${ANO_ATUAL}-12-31`;

const LIMITE =
  100;

function registro(
  valor: unknown,
): Registro {
  return valor &&
    typeof valor === "object" &&
    !Array.isArray(valor)
    ? valor as Registro
    : {};
}

function lista(
  valor: unknown,
): unknown[] {
  return Array.isArray(valor)
    ? valor
    : [];
}

function texto(
  valor: unknown,
): string {
  return typeof valor === "string"
    ? valor
    : "";
}

function numero(
  valor: unknown,
): number {
  const convertido =
    Number(
      valor ?? 0,
    );

  return Number.isFinite(
    convertido,
  )
    ? convertido
    : 0;
}

function arredondar(
  valor: number,
): number {
  return Number(
    valor.toFixed(
      2,
    ),
  );
}

function raizResposta(
  valor: unknown,
): Registro {
  const raiz =
    registro(
      valor,
    );

  const data =
    registro(
      raiz.data,
    );

  if (
    Object.keys(
      data,
    ).length >
    0
  ) {
    return data;
  }

  return raiz;
}

function obterProducoes(
  valor: unknown,
): Registro[] {
  const raiz =
    registro(
      valor,
    );

  const data =
    registro(
      raiz.data,
    );

  const candidatos = [
    raiz.producoes,
    data.producoes,
    raiz.data,
    valor,
  ];

  for (
    const candidato of
    candidatos
  ) {
    if (
      Array.isArray(
        candidato,
      )
    ) {
      return candidato.map(
        registro,
      );
    }
  }

  return [];
}

async function aguardarAplicacao(
  page: Page,
) {
  await expect(
    page.locator(
      ".app-layout",
    ),
  ).toBeVisible({
    timeout:
      30_000,
  });
}

async function login(
  page: Page,
) {
  const email =
    process.env
      .E2E_ADMIN_EMAIL;

  const senha =
    process.env
      .E2E_ADMIN_SENHA;

  if (
    !email ||
    !senha
  ) {
    throw new Error(
      "Credenciais E2E nao carregadas.",
    );
  }

  await page.goto(
    "/login",
  );

  await page
    .getByRole(
      "textbox",
      {
        name:
          "E-mail",

        exact:
          true,
      },
    )
    .fill(
      email,
    );

  await page
    .getByLabel(
      "Senha",
      {
        exact:
          true,
      },
    )
    .fill(
      senha,
    );

  await page
    .getByRole(
      "button",
      {
        name:
          "Entrar no sistema",

        exact:
          true,
      },
    )
    .click();

  await expect(
    page,
  ).toHaveURL(
    /\/dashboard(?:[/?#]|$)/,
    {
      timeout:
        20_000,
    },
  );

  await aguardarAplicacao(
    page,
  );
}

async function ativarArea(
  page: Page,
  area:
    | "ODONTOLOGIA"
    | "HARMONIZACAO",
) {
  await page.evaluate(
    (areaSelecionada) => {
      localStorage.setItem(
        "@MarcellaERP:area-ativa",
        areaSelecionada,
      );
    },
    area,
  );

  await page.reload({
    waitUntil:
      "domcontentloaded",
  });

  await aguardarAplicacao(
    page,
  );

  const areaAtual =
    await page.evaluate(
      () =>
        localStorage.getItem(
          "@MarcellaERP:area-ativa",
        ),
    );

  expect(
    areaAtual,
  ).toBe(
    area,
  );
}

async function apiJson<T>(
  page: Page,
  method: string,
  path: string,
  area:
    | "ODONTOLOGIA"
    | "HARMONIZACAO",
  body?: unknown,
): Promise<T> {
  const resultado =
    await page.evaluate(
      async ({
        metodo,
        caminho,
        areaSelecionada,
        corpo,
      }) => {
        const chaveToken =
          Object.keys(
            localStorage,
          ).find(
            (chave) =>
              chave
                .toLowerCase()
                .includes(
                  "marcellaerp",
                ) &&
              chave
                .toLowerCase()
                .includes(
                  "token",
                ),
          ) ??
          "@MarcellaERP:token";

        const token =
          localStorage.getItem(
            chaveToken,
          );

        if (!token) {
          throw new Error(
            "Token nao encontrado.",
          );
        }

        const url =
          caminho.startsWith(
            "/api",
          )
            ? `http://localhost:3333${caminho}`
            : caminho;

        const response =
          await fetch(
            url,
            {
              method:
                metodo,

              headers: {
                Authorization:
                  `Bearer ${token}`,

                "X-MarcellaERP-Area":
                  areaSelecionada,

                ...(corpo ===
                undefined
                  ? {}
                  : {
                      "Content-Type":
                        "application/json",
                    }),
              },

              body:
                corpo ===
                undefined
                  ? undefined
                  : JSON.stringify(
                      corpo,
                    ),
            },
          );

        const bruto =
          await response.text();

        let data:
          unknown =
          null;

        if (bruto) {
          try {
            data =
              JSON.parse(
                bruto,
              );
          }
          catch {
            data =
              bruto;
          }
        }

        return {
          ok:
            response.ok,

          status:
            response.status,

          data,
        };
      },
      {
        metodo:
          method,

        caminho:
          path,

        areaSelecionada:
          area,

        corpo:
          body,
      },
    );

  const resposta =
    resultado as
      ApiResultado<T>;

  if (
    !resposta.ok
  ) {
    throw new Error(
      [
        `${method} ${path} -> HTTP ${resposta.status}`,
        JSON.stringify(
          resposta.data,
        ),
      ].join(
        "\n",
      ),
    );
  }

  return resposta.data;
}

async function consultarRelatorio(
  page: Page,
  area:
    | "ODONTOLOGIA"
    | "HARMONIZACAO",
) {
  const parametros =
    new URLSearchParams({
      dataInicio:
        DATA_INICIO,

      dataFim:
        DATA_FIM,

      limite:
        String(
          LIMITE,
        ),
    });

  const resposta =
    await apiJson<unknown>(
      page,
      "GET",
      `/api/relatorios/gerenciais?${parametros.toString()}`,
      area,
    );

  const raiz =
    raizResposta(
      resposta,
    );

  const relatorio =
    registro(
      raiz.producaoRepasses,
    );

  if (
    Object.keys(
      relatorio,
    ).length ===
    0
  ) {
    throw new Error(
      "PRODUCAO_REPASSES_AUSENTE_NO_RELATORIO",
    );
  }

  return relatorio;
}

async function consultarProducoes(
  page: Page,
  area:
    | "ODONTOLOGIA"
    | "HARMONIZACAO",
) {
  const parametros =
    new URLSearchParams({
      dataInicio:
        DATA_INICIO,

      dataFim:
        DATA_FIM,

      pagina:
        "1",

      limite:
        String(
          LIMITE,
        ),
    });

  const resposta =
    await apiJson<unknown>(
      page,
      "GET",
      `/api/producao-profissional?${parametros.toString()}`,
      area,
    );

  return obterProducoes(
    resposta,
  );
}

function validarEstrutura(
  relatorio: Registro,
  area:
    | "ODONTOLOGIA"
    | "HARMONIZACAO",
) {
  expect(
    texto(
      relatorio.areaSistema,
    ),
  ).toBe(
    area,
  );

  const resumo =
    registro(
      relatorio.resumo,
    );

  expect(
    numero(
      resumo.quantidade,
    ),
  ).toBeGreaterThanOrEqual(
    0,
  );

  for (
    const campo of
    [
      "valorCobrado",
      "valorBaseRepasse",
      "valorRepasse",
      "valorCustosProfissionais",
      "valorRepasseLiquido",
      "valorPago",
      "valorPendente",
      "valorCompensado",
      "saldoClinicaAposRepasseLiquido",
    ]
  ) {
    expect(
      Number.isFinite(
        numero(
          resumo[
            campo
          ],
        ),
      ),
    ).toBe(
      true,
    );
  }

  const porStatus =
    registro(
      relatorio.porStatus,
    );

  for (
    const status of
    [
      "PREVISTO",
      "LIBERADO",
      "EM_FECHAMENTO",
      "COMPENSADO",
      "PAGO",
      "CANCELADO",
    ]
  ) {
    const item =
      registro(
        porStatus[
          status
        ],
      );

    expect(
      numero(
        item.quantidade,
      ),
    ).toBeGreaterThanOrEqual(
      0,
    );
  }

  const quantidadeStatus =
    [
      "PREVISTO",
      "LIBERADO",
      "EM_FECHAMENTO",
      "COMPENSADO",
      "PAGO",
      "CANCELADO",
    ].reduce(
      (
        total,
        status,
      ) =>
        total +
        numero(
          registro(
            porStatus[
              status
            ],
          ).quantidade,
        ),
      0,
    );

  expect(
    quantidadeStatus,
  ).toBe(
    numero(
      resumo.quantidade,
    ),
  );

  const producoes =
    lista(
      relatorio.producoes,
    ).map(
      registro,
    );

  for (
    const producao of
    producoes
  ) {
    expect(
      texto(
        producao.areaSistema,
      ),
    ).toBe(
      area,
    );
  }

  const fechamentos =
    registro(
      relatorio.fechamentos,
    );

  expect(
    texto(
      fechamentos.escopo,
    ),
  ).toBe(
    "GLOBAL_PROFISSIONAL",
  );

  const itensFechamento =
    lista(
      fechamentos.itens,
    ).map(
      registro,
    );

  for (
    const fechamento of
    itensFechamento
  ) {
    expect(
      texto(
        fechamento.escopoFinanceiro,
      ),
    ).toBe(
      "GLOBAL_PROFISSIONAL",
    );

    expect(
      lista(
        fechamento.areasProducoes,
      ),
    ).toContain(
      area,
    );

    for (
      const campo of
      [
        "saldoAnterior",
        "saldoFechamento",
        "valorPagar",
        "saldoTransportado",
      ]
    ) {
      expect(
        Number.isFinite(
          numero(
            fechamento[
              campo
            ],
          ),
        ),
      ).toBe(
        true,
      );
    }
  }
}

function validarTotaisDetalhados(
  relatorio: Registro,
) {
  const resumo =
    registro(
      relatorio.resumo,
    );

  const producoes =
    lista(
      relatorio.producoes,
    ).map(
      registro,
    );

  const quantidadeTotal =
    numero(
      resumo.quantidade,
    );

  if (
    quantidadeTotal !==
    producoes.length
  ) {
    // O relatorio pode estar truncado pelo limite.
    // Nesse caso o resumo continua sendo global.
    return;
  }

  const campos = [
    "valorCobrado",
    "valorBaseRepasse",
    "valorRepasse",
    "valorCustosProfissionais",
    "valorRepasseLiquido",
  ];

  for (
    const campo of
    campos
  ) {
    const soma =
      arredondar(
        producoes.reduce(
          (
            total,
            producao,
          ) =>
            total +
            numero(
              producao[
                campo
              ],
            ),
          0,
        ),
      );

    expect(
      soma,
    ).toBeCloseTo(
      numero(
        resumo[
          campo
        ],
      ),
      2,
    );
  }
}

function validarContraApiProducao(
  relatorio: Registro,
  producoesApi: Registro[],
) {
  const mapa =
    new Map(
      producoesApi.map(
        (item) => [
          texto(
            item.id,
          ),
          item,
        ],
      ),
    );

  const producoesRelatorio =
    lista(
      relatorio.producoes,
    ).map(
      registro,
    );

  for (
    const producaoRelatorio of
    producoesRelatorio
  ) {
    const id =
      texto(
        producaoRelatorio.id,
      );

    const producaoApi =
      mapa.get(
        id,
      );

    expect(
      producaoApi,
      `Producao ${id} deve existir na API fonte`,
    ).toBeTruthy();

    if (!producaoApi) {
      continue;
    }

    expect(
      texto(
        producaoRelatorio.statusRepasse,
      ),
    ).toBe(
      texto(
        producaoApi.statusRepasse,
      ),
    );

    for (
      const campo of
      [
        "valorCobrado",
        "valorBaseRepasse",
        "valorRepasse",
        "valorCustosProfissionais",
        "valorRepasseLiquido",
      ]
    ) {
      expect(
        numero(
          producaoRelatorio[
            campo
          ],
        ),
      ).toBeCloseTo(
        numero(
          producaoApi[
            campo
          ],
        ),
        2,
      );
    }
  }
}

test.describe.serial(
  "Relatorios - producao e repasses",
  () => {
    test(
      "consolida valores e respeita ambientes",
      async ({
        page,
      }) => {
        await login(
          page,
        );

        // ====================================================
        // ODONTOLOGIA
        // ====================================================

        await ativarArea(
          page,
          "ODONTOLOGIA",
        );

        const relatorioOdontologia =
          await consultarRelatorio(
            page,
            "ODONTOLOGIA",
          );

        const producoesOdontologia =
          await consultarProducoes(
            page,
            "ODONTOLOGIA",
          );

        validarEstrutura(
          relatorioOdontologia,
          "ODONTOLOGIA",
        );

        validarTotaisDetalhados(
          relatorioOdontologia,
        );

        validarContraApiProducao(
          relatorioOdontologia,
          producoesOdontologia,
        );

        console.log(
          "[OK] Relatorio ODONTOLOGIA",
        );

        console.log(
          JSON.stringify(
            registro(
              relatorioOdontologia.resumo,
            ),
            null,
            2,
          ),
        );

        // ====================================================
        // HARMONIZACAO
        // ====================================================

        await ativarArea(
          page,
          "HARMONIZACAO",
        );

        const relatorioHarmonizacao =
          await consultarRelatorio(
            page,
            "HARMONIZACAO",
          );

        const producoesHarmonizacao =
          await consultarProducoes(
            page,
            "HARMONIZACAO",
          );

        validarEstrutura(
          relatorioHarmonizacao,
          "HARMONIZACAO",
        );

        validarTotaisDetalhados(
          relatorioHarmonizacao,
        );

        validarContraApiProducao(
          relatorioHarmonizacao,
          producoesHarmonizacao,
        );

        console.log(
          "[OK] Relatorio HARMONIZACAO",
        );

        console.log(
          JSON.stringify(
            registro(
              relatorioHarmonizacao.resumo,
            ),
            null,
            2,
          ),
        );

        // ====================================================
        // ISOLAMENTO
        // ====================================================

        const idsOdontologia =
          new Set(
            lista(
              relatorioOdontologia.producoes,
            )
              .map(
                registro,
              )
              .map(
                (item) =>
                  texto(
                    item.id,
                  ),
              )
              .filter(
                Boolean,
              ),
          );

        const idsHarmonizacao =
          lista(
            relatorioHarmonizacao.producoes,
          )
            .map(
              registro,
            )
            .map(
              (item) =>
                texto(
                  item.id,
                ),
            )
            .filter(
              Boolean,
            );

        for (
          const id of
          idsHarmonizacao
        ) {
          expect(
            idsOdontologia.has(
              id,
            ),
          ).toBe(
            false,
          );
        }

        console.log(
          "[OK] Isolamento de ambientes",
        );

        // ====================================================
        // INTERFACE
        // ====================================================

        await page.goto(
          "/relatorios",
        );

        await aguardarAplicacao(
          page,
        );

        const botao =
          page.getByRole(
            "button",
            {
              name:
                /repasses/i,
            },
          );

        await expect(
          botao,
        ).toBeVisible({
          timeout:
            30_000,
        });

        await botao.click();

        await expect(
          page.getByRole(
            "heading",
            {
              name:
                /Resumo de produ.*repasses/i,
            },
          ),
        ).toBeVisible({
          timeout:
            20_000,
        });

        await expect(
          page.getByRole(
            "heading",
            {
              name:
                /Fechamentos de repasse/i,
            },
          ),
        ).toBeVisible();

        console.log(
          "[OK] Nova aba renderizada",
        );
      },
    );
  },
);
