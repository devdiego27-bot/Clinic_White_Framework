import {
  expect,
  test,
} from "@playwright/test";

import type {
  Locator,
  Page,
} from "@playwright/test";

async function aguardarAplicacao(
  page: Page,
) {
  await expect(
    page.locator(".app-layout"),
  ).toBeVisible({
    timeout: 30_000,
  });

  await expect(
    page.getByText(
      "Validando sua sessão...",
      {
        exact: false,
      },
    ),
  ).toHaveCount(
    0,
    {
      timeout: 30_000,
    },
  );
}

async function login(
  page: Page,
) {
  const email =
    process.env.E2E_ADMIN_EMAIL;

  const senha =
    process.env.E2E_ADMIN_SENHA;

  if (
    !email ||
    !senha
  ) {
    throw new Error(
      "Credenciais E2E não carregadas.",
    );
  }

  await page.goto(
    "/login",
  );

  await page
    .getByRole(
      "textbox",
      {
        name: "E-mail",
        exact: true,
      },
    )
    .fill(
      email,
    );

  await page
    .getByLabel(
      "Senha",
      {
        exact: true,
      },
    )
    .fill(
      senha,
    );

  await page
    .getByRole(
      "button",
      {
        name: "Entrar no sistema",
        exact: true,
      },
    )
    .click();

  await expect(
    page,
  ).toHaveURL(
    /\/dashboard(?:[/?#]|$)/,
    {
      timeout: 20_000,
    },
  );

  await aguardarAplicacao(
    page,
  );
}

async function navegar(
  page: Page,
  rota: string,
) {
  const link =
    page
      .locator(
        `aside.main-sidebar a[href="${rota}"]`,
      )
      .first();

  await expect(
    link,
  ).toBeVisible({
    timeout: 15_000,
  });

  await link.click();

  const rotaEscapada =
    rota.replace(
      /[.*+?^${}()|[\]\\]/g,
      "\\$&",
    );

  await expect(
    page,
  ).toHaveURL(
    new RegExp(
      `${rotaEscapada}(?:[/?#]|$)`,
    ),
    {
      timeout: 20_000,
    },
  );

  await aguardarAplicacao(
    page,
  );

  await page.waitForTimeout(
    500,
  );
}

function hojeLocal() {
  const agora =
    new Date();

  const ano =
    agora.getFullYear();

  const mes =
    String(
      agora.getMonth() + 1,
    ).padStart(
      2,
      "0",
    );

  const dia =
    String(
      agora.getDate(),
    ).padStart(
      2,
      "0",
    );

  return `${ano}-${mes}-${dia}`;
}

async function executarAguardandoResposta(
  page: Page,
  metodo: string,
  trechoUrl: string,
  statusEsperado: number,
  acao: () => Promise<unknown>,
) {
  const [
    resposta,
  ] =
    await Promise.all([
      page.waitForResponse(
        (
          response,
        ) =>
          response
            .request()
            .method() ===
            metodo &&
          response
            .url()
            .includes(
              trechoUrl,
            ),
        {
          timeout:
            60_000,
        },
      ),

      acao(),
    ]);

  if (
    resposta.status() !==
    statusEsperado
  ) {
    let corpo =
      "";

    try {
      corpo =
        await resposta.text();
    }
    catch {
      corpo =
        "<corpo indisponível>";
    }

    throw new Error(
      [
        `Resposta inesperada em ${metodo} ${trechoUrl}.`,
        `Esperado: HTTP ${statusEsperado}.`,
        `Recebido: HTTP ${resposta.status()}.`,
        `Corpo: ${corpo}`,
      ].join(
        "\n",
      ),
    );
  }
}

async function confirmarSwal(
  page: Page,
  titulo: string,
  timeout = 60_000,
) {
  const popup =
    page
      .locator(
        ".swal2-popup",
      )
      .filter({
        hasText:
          titulo,
      })
      .last();

  await expect(
    popup,
  ).toBeVisible({
    timeout,
  });

  await popup
    .locator(
      ".swal2-confirm",
    )
    .click();

  await expect(
    popup,
  ).toBeHidden({
    timeout:
      15_000,
  });
}

async function fecharSwalOpcional(
  page: Page,
) {
  const popup =
    page
      .locator(
        ".swal2-popup",
      )
      .last();

  try {
    await expect(
      popup,
    ).toBeVisible({
      timeout:
        3_000,
    });
  }
  catch {
    return;
  }

  const confirmar =
    popup.locator(
      ".swal2-confirm",
    );

  if (
    await confirmar.count()
  ) {
    await confirmar.click();

    await expect(
      popup,
    ).toBeHidden({
      timeout:
        15_000,
    });
  }
}

function localizarLinhaConta(
  page: Page,
  descricao: string,
) {
  return page
    .locator(
      "tr.accounts-row",
    )
    .filter({
      hasText:
        descricao,
    })
    .first();
}

async function abrirDetalheConta(
  page: Page,
  descricao: string,
): Promise<Locator> {
  const linha =
    localizarLinhaConta(
      page,
      descricao,
    );

  await expect(
    linha,
  ).toBeVisible({
    timeout:
      60_000,
  });

  const botaoExpandir =
    linha.locator(
      "button.accounts-expand-button",
    );

  await expect(
    botaoExpandir,
  ).toBeVisible({
    timeout:
      15_000,
  });

  const textoBotao =
    (
      await botaoExpandir
        .innerText()
    ).trim();

  if (
    textoBotao.includes(
      "Parcelas",
    )
  ) {
    await botaoExpandir.click();
  }

  const detalhe =
    linha.locator(
      'xpath=following-sibling::tr[contains(@class,"accounts-detail-row")][1]',
    );

  await expect(
    detalhe,
  ).toBeVisible({
    timeout:
      20_000,
  });

  return detalhe;
}

test.describe(
  "Fluxo financeiro",
  () => {
    test(
      "categoria rápida, fornecedor, conta, pagamento e estorno",
      async ({
        page,
      }) => {
        test.setTimeout(
          360_000,
        );

        page.setDefaultTimeout(
          15_000,
        );

        page.setDefaultNavigationTimeout(
          30_000,
        );

        const identificador =
          Date.now();

        const categoria =
          `Categoria E2E ${identificador}`;

        const fornecedor =
          `Fornecedor E2E ${identificador}`;

        const descricao =
          `Conta Financeiro E2E ${identificador}`;

        const documento =
          `FIN-E2E-${identificador}`;

        const motivoEstorno =
          `Estorno E2E ${identificador}`;

        const data =
          hojeLocal();

        await login(
          page,
        );

        await navegar(
          page,
          "/financeiro",
        );

        await expect(
          page.getByText(
            "Carregando contas a pagar...",
            {
              exact: false,
            },
          ),
        ).toHaveCount(
          0,
          {
            timeout:
              60_000,
          },
        );

        await page
          .getByRole(
            "button",
            {
              name: "Nova conta",
              exact: true,
            },
          )
          .click();

        const modalConta =
          page.locator(
            ".new-account-backdrop",
          );

        await expect(
          modalConta,
        ).toBeVisible({
          timeout:
            15_000,
        });

        // --------------------------------------------------
        // CATEGORIA RÁPIDA
        // --------------------------------------------------

        await modalConta
          .getByRole(
            "button",
            {
              name: "+ Nova categoria",
              exact: true,
            },
          )
          .click();

        const modalCategoria =
          page.locator(
            ".cadastro-rapido-global__modal",
          );

        await expect(
          modalCategoria
            .getByRole(
              "heading",
              {
                name: "Nova categoria financeira",
                exact: true,
              },
            ),
        ).toBeVisible({
          timeout:
            15_000,
        });

        await modalCategoria
          .locator(
            'input[type="text"]',
          )
          .first()
          .fill(
            categoria,
          );

        await modalCategoria
          .locator(
            "select",
          )
          .nth(
            0,
          )
          .selectOption(
            "DESPESA",
          );

        await modalCategoria
          .locator(
            "select",
          )
          .nth(
            1,
          )
          .selectOption(
            "VARIAVEL",
          );

        await executarAguardandoResposta(
          page,
          "POST",
          "/api/financeiro/categorias",
          201,
          () =>
            modalCategoria
              .getByRole(
                "button",
                {
                  name: "Salvar e selecionar",
                  exact: true,
                },
              )
              .click(),
        );

        await expect(
          modalCategoria,
        ).toBeHidden({
          timeout:
            20_000,
        });

        const selectCategoria =
          modalConta
            .locator(
              "label.new-account-field",
            )
            .filter({
              hasText:
                "Categoria",
            })
            .locator(
              "select",
            );

        await expect(
          selectCategoria.locator(
            "option:checked",
          ),
        ).toHaveText(
          categoria,
          {
            timeout:
              15_000,
          },
        );

        // --------------------------------------------------
        // FORNECEDOR RÁPIDO
        // --------------------------------------------------

        await modalConta
          .getByRole(
            "button",
            {
              name: "+ Novo fornecedor",
              exact: true,
            },
          )
          .click();

        const modalFornecedor =
          page.locator(
            ".cadastro-rapido-global__modal",
          );

        await expect(
          modalFornecedor
            .getByRole(
              "heading",
              {
                name: "Novo fornecedor",
                exact: true,
              },
            ),
        ).toBeVisible({
          timeout:
            15_000,
        });

        await modalFornecedor
          .locator(
            'input[type="text"]',
          )
          .first()
          .fill(
            fornecedor,
          );

        await executarAguardandoResposta(
          page,
          "POST",
          "/api/financeiro/fornecedores",
          201,
          () =>
            modalFornecedor
              .getByRole(
                "button",
                {
                  name: "Salvar e selecionar",
                  exact: true,
                },
              )
              .click(),
        );

        await expect(
          modalFornecedor,
        ).toBeHidden({
          timeout:
            20_000,
        });

        const selectFornecedor =
          modalConta
            .locator(
              "label.new-account-field",
            )
            .filter({
              hasText:
                "Fornecedor",
            })
            .locator(
              "select",
            );

        await expect(
          selectFornecedor.locator(
            "option:checked",
          ),
        ).toHaveText(
          fornecedor,
          {
            timeout:
              15_000,
          },
        );

        // --------------------------------------------------
        // CRIAR CONTA
        // --------------------------------------------------

        await modalConta
          .getByPlaceholder(
            "Ex.: Energia elétrica da clínica",
          )
          .fill(
            descricao,
          );

        await modalConta
          .locator(
            "label.new-account-field",
          )
          .filter({
            hasText:
              "Valor total",
          })
          .locator(
            "input",
          )
          .fill(
            "123,45",
          );

        await modalConta
          .getByPlaceholder(
            "Nota fiscal, boleto...",
          )
          .fill(
            documento,
          );

        await modalConta
          .locator(
            "label.new-account-field",
          )
          .filter({
            hasText:
              "Competência",
          })
          .locator(
            'input[type="date"]',
          )
          .fill(
            data,
          );

        await modalConta
          .locator(
            "label.new-account-field",
          )
          .filter({
            hasText:
              "Data de emissão",
          })
          .locator(
            'input[type="date"]',
          )
          .fill(
            data,
          );

        await modalConta
          .locator(
            "label.new-account-field",
          )
          .filter({
            hasText:
              "Primeiro vencimento",
          })
          .locator(
            'input[type="date"]',
          )
          .fill(
            data,
          );

        await modalConta
          .locator(
            "label.new-account-field",
          )
          .filter({
            hasText:
              "Número de parcelas",
          })
          .locator(
            'input[type="number"]',
          )
          .fill(
            "1",
          );

        await executarAguardandoResposta(
          page,
          "POST",
          "/api/financeiro/contas-pagar",
          201,
          () =>
            modalConta
              .getByRole(
                "button",
                {
                  name: "Cadastrar conta",
                  exact: true,
                },
              )
              .click(),
        );

        await expect(
          modalConta,
        ).toBeHidden({
          timeout:
            60_000,
        });

        await confirmarSwal(
          page,
          "Conta cadastrada",
        );

        // --------------------------------------------------
        // LOCALIZAR CONTA CRIADA
        // --------------------------------------------------

        const busca =
          page.getByPlaceholder(
            "Descrição, documento, categoria ou fornecedor",
          );

        await busca.fill(
          descricao,
        );

        await executarAguardandoResposta(
          page,
          "GET",
          "/api/financeiro/contas-pagar",
          200,
          () =>
            page
              .getByRole(
                "button",
                {
                  name: "Filtrar",
                  exact: true,
                },
              )
              .click(),
        );

        await expect(
          page.getByText(
            "Carregando contas a pagar...",
            {
              exact: false,
            },
          ),
        ).toHaveCount(
          0,
          {
            timeout:
              60_000,
          },
        );

        let linhaConta =
          localizarLinhaConta(
            page,
            descricao,
          );

        await expect(
          linhaConta,
        ).toBeVisible({
          timeout:
            60_000,
        });

        await expect(
          linhaConta,
        ).toContainText(
          categoria,
        );

        await expect(
          linhaConta,
        ).toContainText(
          fornecedor,
        );

        await expect(
          linhaConta.locator(
            ".accounts-status",
          ),
        ).toHaveText(
          "Pendente",
        );

        // --------------------------------------------------
        // PAGAMENTO INTEGRAL
        // --------------------------------------------------

        let detalhe =
          await abrirDetalheConta(
            page,
            descricao,
          );

        await detalhe
          .getByRole(
            "button",
            {
              name: "Registrar pagamento",
              exact: true,
            },
          )
          .click();

        const tituloPagamento =
          page
            .getByRole(
              "heading",
              {
                name: "Registrar pagamento",
                exact: true,
              },
            )
            .last();

        await expect(
          tituloPagamento,
        ).toBeVisible({
          timeout:
            15_000,
        });

        const modalPagamento =
          page
            .getByRole(
              "dialog",
            )
            .filter({
              has:
                tituloPagamento,
            })
            .last();

        await expect(
          modalPagamento,
        ).toBeVisible({
          timeout:
            15_000,
        });
        await modalPagamento
          .getByRole(
            "button",
            {
              name: "Usar saldo total",
              exact: true,
            },
          )
          .click();

        await expect(
          modalPagamento
            .getByPlaceholder(
              "0,00",
            ),
        ).toHaveValue(
          "123,45",
        );

        await modalPagamento
          .locator(
            "select",
          )
          .first()
          .selectOption(
            "PIX",
          );

        await modalPagamento
          .locator(
            'input[type="date"]',
          )
          .fill(
            data,
          );

        await executarAguardandoResposta(
          page,
          "POST",
          "/api/financeiro/parcelas-pagar/",
          201,
          () =>
            modalPagamento
              .getByRole(
                "button",
                {
                  name: "Registrar pagamento",
                  exact: true,
                },
              )
              .click(),
        );

        await fecharSwalOpcional(
          page,
        );

        await expect(
          modalPagamento,
        ).toBeHidden({
          timeout:
            60_000,
        });

        linhaConta =
          localizarLinhaConta(
            page,
            descricao,
          );

        await expect(
          linhaConta.locator(
            ".accounts-status",
          ),
        ).toHaveText(
          "Paga",
          {
            timeout:
              60_000,
          },
        );

        detalhe =
          await abrirDetalheConta(
            page,
            descricao,
          );

        await expect(
          detalhe.locator(
            ".accounts-installment-paid-label",
          ),
        ).toContainText(
          "Quitada",
        );

        let historico =
          detalhe
            .locator(
              ".accounts-payment-item",
            )
            .filter({
              hasText:
                "PIX",
            })
            .first();

        await expect(
          historico,
        ).toBeVisible({
          timeout:
            20_000,
        });

        await expect(
          historico,
        ).toContainText(
          "R$ 123,45",
        );

        await expect(
          historico,
        ).toContainText(
          "Confirmado",
        );

        await expect(
          historico.locator("button.accounts-reverse-payment-button"),
        ).toBeVisible();

        // --------------------------------------------------
        // ESTORNO
        // --------------------------------------------------

        // Fecha eventual alerta de sucesso do pagamento
        // que pode aparecer depois da atualização da conta.
        await fecharSwalOpcional(
          page,
        );

        await historico
          .locator("button.accounts-reverse-payment-button")
          .click();

        const popupEstorno =
          page
            .locator(
              ".swal2-popup",
            )
            .filter({
              hasText:
                "Estornar pagamento?",
            })
            .last();

        await expect(
          popupEstorno,
        ).toBeVisible({
          timeout:
            20_000,
        });

        await popupEstorno
          .locator(
            ".swal2-textarea",
          )
          .fill(
            motivoEstorno,
          );

        await executarAguardandoResposta(
          page,
          "PATCH",
          "/api/financeiro/pagamentos-pagar/",
          200,
          () =>
            popupEstorno
              .getByRole(
                "button",
                {
                  name: "Confirmar estorno",
                  exact: true,
                },
              )
              .click(),
        );

        await confirmarSwal(
          page,
          "Pagamento estornado",
        );

        // --------------------------------------------------
        // VALIDAR RETORNO AO ESTADO PENDENTE
        // --------------------------------------------------

        linhaConta =
          localizarLinhaConta(
            page,
            descricao,
          );

        await expect(
          linhaConta.locator(
            ".accounts-status",
          ),
        ).toHaveText(
          "Pendente",
          {
            timeout:
              60_000,
          },
        );

        detalhe =
          await abrirDetalheConta(
            page,
            descricao,
          );

        await expect(
          detalhe.getByRole(
            "button",
            {
              name: "Registrar pagamento",
              exact: true,
            },
          ),
        ).toBeVisible({
          timeout:
            20_000,
        });

        historico =
          detalhe
            .locator(
              ".accounts-payment-item.is-reversed",
            )
            .filter({
              hasText:
                "PIX",
            })
            .first();

        await expect(
          historico,
        ).toBeVisible({
          timeout:
            20_000,
        });

        await expect(
          historico,
        ).toContainText(
          "Estornado",
        );

        await expect(
          historico,
        ).toContainText(
          motivoEstorno,
        );

        await expect(
          historico,
        ).toContainText(
          "Motivo do estorno:",
        );
      },
    );
  },
);
