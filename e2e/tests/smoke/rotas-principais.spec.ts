import {
  test,
  expect,
  type Page,
} from '@playwright/test';

type AreaSistema =
  | 'HARMONIZACAO'
  | 'ODONTOLOGIA';

interface AreaAuditoria {
  codigo: AreaSistema;
  nome: string;
}

interface ResultadoRota {
  rota: string;
  status: 'OK' | 'FALHOU';
}

const areas: AreaAuditoria[] = [
  {
    codigo: 'HARMONIZACAO',
    nome: 'Harmonização',
  },
  {
    codigo: 'ODONTOLOGIA',
    nome: 'Odontologia',
  },
];

test.describe.configure({
  mode: 'parallel',
});

async function realizarLogin(
  page: Page,
) {
  const email =
    process.env.E2E_ADMIN_EMAIL;

  const senha =
    process.env.E2E_ADMIN_SENHA;

  if (!email || !senha) {
    throw new Error(
      'Credenciais E2E não foram carregadas.',
    );
  }

  await page.goto('/login');

  await page
    .getByRole('textbox', {
      name: 'E-mail',
      exact: true,
    })
    .fill(email);

  await page
    .getByLabel('Senha', {
      exact: true,
    })
    .fill(senha);

  await page
    .getByRole('button', {
      name: 'Entrar no sistema',
      exact: true,
    })
    .click();

  await expect(page).toHaveURL(
    /\/dashboard(?:[/?#]|$)/,
  );
}

async function obterRotasMenu(
  page: Page,
): Promise<string[]> {
  const hrefs = await page
    .locator(
      'aside.main-sidebar a[href]',
    )
    .evaluateAll((links) =>
      links
        .map(
          (link) =>
            link.getAttribute('href') ||
            '',
        )
        .filter(
          (href) =>
            href.startsWith('/'),
        ),
    );

  return [
    ...new Set(hrefs),
  ];
}

for (const area of areas) {
  test(
    `ADMIN audita ambiente ${area.nome}`,
    async ({ page }) => {
      test.setTimeout(
        180_000,
      );

      const problemas: string[] =
        [];

      const resultados:
        ResultadoRota[] = [];

      let rotaAtual =
        'Inicialização';

      //
      // ERROS JAVASCRIPT
      //

      page.on(
        'pageerror',
        (erro) => {
          problemas.push(
            `[${rotaAtual}] Erro JavaScript: ${erro.message}`,
          );
        },
      );

      //
      // ERROS HTTP DO BACKEND
      //

      page.on(
        'response',
        (response) => {
          if (
            response.status() >=
            500
          ) {
            problemas.push(
              `[${rotaAtual}] HTTP ${response.status()}: ${response.url()}`,
            );
          }
        },
      );

      //
      // LOGIN
      //

      rotaAtual =
        'Login';

      await realizarLogin(
        page,
      );

      //
      // ESCOLHE AMBIENTE
      //

      const seletorAmbiente =
        page.locator(
          '.app-environment-selector select',
        );

      await expect(
        seletorAmbiente,
      ).toBeVisible();

      const opcoes =
        await seletorAmbiente
          .locator('option')
          .evaluateAll(
            (options) =>
              options.map(
                (option) =>
                  (
                    option as
                      HTMLOptionElement
                  ).value,
              ),
          );

      expect(
        opcoes,
        `ADMIN E2E não possui acesso a ${area.nome}.`,
      ).toContain(
        area.codigo,
      );

      await seletorAmbiente
        .selectOption(
          area.codigo,
        );

      await expect(
        page.locator(
          '.app-environment-identification strong',
        ),
      ).toHaveText(
        area.nome,
      );

      //
      // DESCOBRE ROTAS AUTOMATICAMENTE
      //

      const rotas =
        await obterRotasMenu(
          page,
        );

      console.log(
        `\n[${area.nome}] ${rotas.length} rotas encontradas.`,
      );

      //
      // VARREDURA
      //

      for (
        const rota
        of rotas
      ) {
        await test.step(
          `${area.nome} → ${rota}`,
          async () => {
            rotaAtual =
              `${area.nome} ${rota}`;

            const problemasAntes =
              problemas.length;

            try {
              const response =
                await page.goto(
                  rota,
                  {
                    waitUntil:
                      'domcontentloaded',

                    timeout:
                      15_000,
                  },
                );

              if (
                response &&
                response.status() >=
                  400
              ) {
                problemas.push(
                  `[${rotaAtual}] Navegação HTTP ${response.status()}.`,
                );
              }

              //
              // Tempo curto para APIs da página.
              //

              await page.waitForTimeout(
                350,
              );

              const urlAtual =
                new URL(
                  page.url(),
                );

              //
              // NÃO PODE VOLTAR AO LOGIN
              //

              if (
                urlAtual.pathname ===
                '/login'
              ) {
                problemas.push(
                  `[${rotaAtual}] Redirecionou para o login.`,
                );
              }

              //
              // NÃO PODE IR PARA OUTRA ROTA
              //

              if (
                urlAtual.pathname !==
                rota
              ) {
                problemas.push(
                  `[${rotaAtual}] Redirecionou para ${urlAtual.pathname}.`,
                );
              }

              //
              // BODY PRECISA EXISTIR
              //

              const body =
                page.locator(
                  'body',
                );

              if (
                await body.count() ===
                0
              ) {
                problemas.push(
                  `[${rotaAtual}] Página sem body.`,
                );
              } else {
                const texto =
                  (
                    await body
                      .innerText()
                  )
                    .trim();

                if (!texto) {
                  problemas.push(
                    `[${rotaAtual}] Página sem conteúdo visível.`,
                  );
                }
              }

              //
              // DETECTA ERROS VISUAIS COMUNS
              //

              const textoPagina =
                (
                  await page
                    .locator('body')
                    .innerText()
                )
                  .toLowerCase();

              const mensagensCriticas =
                [
                  'application error',
                  'internal server error',
                  'failed to fetch dynamically imported module',
                  'unexpected application error',
                ];

              for (
                const mensagem
                of mensagensCriticas
              ) {
                if (
                  textoPagina.includes(
                    mensagem,
                  )
                ) {
                  problemas.push(
                    `[${rotaAtual}] Tela exibiu erro crítico: "${mensagem}".`,
                  );
                }
              }
            } catch (
              error
            ) {
              problemas.push(
                `[${rotaAtual}] ${
                  error instanceof Error
                    ? error.message
                    : String(
                        error,
                      )
                }`,
              );
            }

            const falhou =
              problemas.length >
              problemasAntes;

            resultados.push({
              rota,

              status:
                falhou
                  ? 'FALHOU'
                  : 'OK',
            });
          },
        );
      }

      //
      // RESULTADO
      //

      const aprovadas =
        resultados.filter(
          (resultado) =>
            resultado.status ===
            'OK',
        );

      const falharam =
        resultados.filter(
          (resultado) =>
            resultado.status ===
            'FALHOU',
        );

      console.log(
        '\n========================================',
      );

      console.log(
        `MARCELLAERP - ${area.nome.toUpperCase()}`,
      );

      console.log(
        '========================================',
      );

      console.log(
        `Rotas verificadas: ${resultados.length}`,
      );

      console.log(
        `Aprovadas: ${aprovadas.length}`,
      );

      console.log(
        `Falharam: ${falharam.length}`,
      );

      console.log(
        '========================================',
      );

      for (
        const resultado
        of resultados
      ) {
        console.log(
          `${
            resultado.status ===
            'OK'
              ? '✓'
              : '✘'
          } ${resultado.rota}`,
        );
      }

      if (
        problemas.length >
        0
      ) {
        throw new Error(
          [
            '',
            `PROBLEMAS EM ${area.nome.toUpperCase()}:`,
            '',
            ...problemas.map(
              (
                problema,
                indice,
              ) =>
                `${indice + 1}. ${problema}`,
            ),
          ].join(
            '\n',
          ),
        );
      }
    },
  );
}