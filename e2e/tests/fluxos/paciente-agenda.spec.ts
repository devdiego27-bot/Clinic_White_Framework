import {
  test,
  expect,
  type Page,
  type Locator,
} from '@playwright/test';

import {
  mkdirSync,
  writeFileSync,
} from 'node:fs';

import {
  resolve,
} from 'node:path';

async function aguardarAplicacaoPronta(
  page: Page,
) {
  await expect(
    page.locator('.app-layout'),
  ).toBeVisible({
    timeout: 30_000,
  });

  await expect(
    page.getByText(
      'Validando sua sessão...',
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

  if (!email || !senha) {
    throw new Error(
      'Credenciais E2E não foram carregadas.',
    );
  }

  await page.goto('/login');

  await page
    .getByRole(
      'textbox',
      {
        name: 'E-mail',
        exact: true,
      },
    )
    .fill(email);

  await page
    .getByLabel(
      'Senha',
      {
        exact: true,
      },
    )
    .fill(senha);

  await page
    .getByRole(
      'button',
      {
        name: 'Entrar no sistema',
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

  await aguardarAplicacaoPronta(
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

  await expect(
    page,
  ).toHaveURL(
    new RegExp(
      `${rota.replace(
        /[.*+?^${}()|[\]\\]/g,
        '\\$&',
      )}(?:[/?#]|$)`,
    ),
    {
      timeout: 20_000,
    },
  );

  await aguardarAplicacaoPronta(
    page,
  );

  await page.waitForTimeout(
    500,
  );
}

async function recarregarPagina(
  page: Page,
) {
  await page.reload({
    waitUntil: 'domcontentloaded',
  });

  await aguardarAplicacaoPronta(
    page,
  );

  await page.waitForTimeout(
    800,
  );
}

function dataHoraLocal(
  data: Date,
) {
  const ano =
    data.getFullYear();

  const mes =
    String(
      data.getMonth() + 1,
    ).padStart(
      2,
      '0',
    );

  const dia =
    String(
      data.getDate(),
    ).padStart(
      2,
      '0',
    );

  const hora =
    String(
      data.getHours(),
    ).padStart(
      2,
      '0',
    );

  const minuto =
    String(
      data.getMinutes(),
    ).padStart(
      2,
      '0',
    );

  return `${ano}-${mes}-${dia}T${hora}:${minuto}`;
}

function registrar(
  relatorio: string[],
  status: 'OK' | 'FALHA' | 'INFO',
  etapa: string,
  detalhe?: string,
) {
  relatorio.push(
    `[${status}] ${etapa}${
      detalhe
        ? ` - ${detalhe}`
        : ''
    }`,
  );
}

async function abrirNovoAgendamento(
  page: Page,
) {
  await page
    .getByRole(
      'button',
      {
        name: 'Novo agendamento',
        exact: true,
      },
    )
    .click();

  const modal =
    page
      .getByRole('dialog')
      .last();

  await expect(
    modal,
  ).toBeVisible({
    timeout: 15_000,
  });

  await expect(
    modal.getByRole(
      'heading',
      {
        name: 'Novo agendamento',
        exact: true,
      },
    ),
  ).toBeVisible({
    timeout: 10_000,
  });

  return modal;
}

async function fecharNovoAgendamento(
  modal: Locator,
) {
  const fechar =
    modal.getByRole(
      'button',
      {
        name: 'Fechar',
        exact: true,
      },
    );

  if (
    await fechar.count()
  ) {
    await fechar.click();

    await expect(
      modal,
    ).toBeHidden({
      timeout: 10_000,
    });
  }
}

async function localizarSelectPaciente(
  modal: Locator,
  nomePaciente: string,
) {
  //
  // Primeiro tenta identificar o select
  // pelo cadastro rápido.
  //

  const porCadastroRapido =
    modal.locator(
      'select[data-cadastro-rapido-tipo="paciente"]',
    );

  if (
    await porCadastroRapido.count() === 1
  ) {
    return porCadastroRapido;
  }

  //
  // Depois tenta pelo label acessível.
  //

  const porLabel =
    modal.getByLabel(
      /^Paciente\b/i,
    );

  if (
    await porLabel.count() === 1
  ) {
    return porLabel;
  }

  //
  // Último fallback:
  // procura o select que começa com
  // "Selecione o paciente".
  //

  const selects =
    modal.locator('select');

  const quantidade =
    await selects.count();

  for (
    let i = 0;
    i < quantidade;
    i += 1
  ) {
    const select =
      selects.nth(i);

    const primeiroTexto =
      await select
        .locator('option')
        .first()
        .textContent();

    if (
      primeiroTexto
        ?.trim()
        .toLowerCase()
        .includes(
          'selecione o paciente',
        )
    ) {
      return select;
    }
  }

  throw new Error(
    `Select de paciente não encontrado no Novo agendamento para ${nomePaciente}.`,
  );
}

async function listarOpcoes(
  select: Locator,
) {
  return await select
    .locator('option')
    .evaluateAll(
      (options) =>
        options.map(
          (option) => ({
            value:
              (
                option as
                  HTMLOptionElement
              ).value,

            text:
              (
                option.textContent ||
                ''
              ).trim(),
          }),
        ),
    );
}

async function procurarPacienteNoSelect(
  selectPaciente: Locator,
  nomePaciente: string,
) {
  const options =
    selectPaciente.locator(
      'option',
    );

  const quantidade =
    await options.count();

  for (
    let i = 0;
    i < quantidade;
    i += 1
  ) {
    const option =
      options.nth(i);

    const texto =
      (
        await option.textContent()
      )
        ?.trim() ||
      '';

    if (
      texto.includes(
        nomePaciente,
      )
    ) {
      const value =
        await option.getAttribute(
          'value',
        );

      if (value) {
        return value;
      }
    }
  }

  return null;
}

test(
  'Paciente → Agenda funciona de ponta a ponta',
  async ({ page }) => {
    test.setTimeout(
      150_000,
    );

    const id =
      Date.now();

    const nomePaciente =
      `Paciente E2E ${id}`;

    const titulo =
      `Avaliacao E2E ${id}`;

    const relatorio:
      string[] = [
        'MARCELLAERP - E2E PACIENTE + AGENDA',
        `Executado em: ${new Date().toISOString()}`,
        `Paciente: ${nomePaciente}`,
        `Agendamento: ${titulo}`,
        '',
      ];

    try {
      //
      // LOGIN
      //

      await login(
        page,
      );

      registrar(
        relatorio,
        'OK',
        'Login ADMIN',
      );

      //
      // PACIENTES
      //

      await navegar(
        page,
        '/pacientes',
      );

      registrar(
        relatorio,
        'OK',
        'Modulo Pacientes aberto',
      );

      //
      // CADASTRO
      //

      await page
        .getByPlaceholder(
          'Nome completo',
        )
        .fill(
          nomePaciente,
        );

      await page
        .getByPlaceholder(
          '(00) 00000-0000',
        )
        .fill(
          '61999999999',
        );

      await page
        .getByRole(
          'button',
          {
            name: 'Cadastrar paciente',
            exact: true,
          },
        )
        .click();

      await expect(
        page.getByText(
          'Paciente cadastrado com sucesso.',
          {
            exact: false,
          },
        ),
      ).toBeVisible({
        timeout: 20_000,
      });

      registrar(
        relatorio,
        'OK',
        'Cadastro do paciente confirmado pela interface',
      );

      //
      // ESPERA O CADASTRO E A LISTA TERMINAREM
      //

      await expect(
        page.getByRole(
          'button',
          {
            name: 'Cadastrar paciente',
            exact: true,
          },
        ),
      ).toBeEnabled({
        timeout: 30_000,
      });

      await expect(
        page.getByText(
          'Carregando pacientes...',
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

      registrar(
        relatorio,
        'OK',
        'Atualizacao da lista concluida',
      );

      //
      // PESQUISA
      //

      const pesquisa =
        page.getByPlaceholder(
          'Nome, CPF, telefone, email ou cidade',
        );

      await pesquisa.fill(
        nomePaciente,
      );

      await page
        .getByRole(
          'button',
          {
            name: 'Aplicar filtros',
            exact: true,
          },
        )
        .click();

      await expect(
        page.getByText(
          'Carregando pacientes...',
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

      await expect(
        page.getByText(
          nomePaciente,
          {
            exact: false,
          },
        ).last(),
      ).toBeVisible({
        timeout: 20_000,
      });

      registrar(
        relatorio,
        'OK',
        'Paciente localizado em Pacientes',
        nomePaciente,
      );

      //
      // AGENDA
      //

      await navegar(
        page,
        '/agenda',
      );

      registrar(
        relatorio,
        'OK',
        'Modulo Agenda aberto',
      );

      //
      // PRIMEIRA TENTATIVA
      //

      let modal =
        await abrirNovoAgendamento(
          page,
        );

      registrar(
        relatorio,
        'OK',
        'Formulario Novo agendamento aberto',
      );

      let selectPaciente =
        await localizarSelectPaciente(
          modal,
          nomePaciente,
        );

      let pacienteId =
        await procurarPacienteNoSelect(
          selectPaciente,
          nomePaciente,
        );

      //
      // SE A AGENDA ESTIVER COM CACHE ANTIGO,
      // RECARREGA UMA VEZ E TENTA NOVAMENTE.
      //

      if (!pacienteId) {
        const opcoesAntes =
          await listarOpcoes(
            selectPaciente,
          );

        registrar(
          relatorio,
          'INFO',
          'Paciente não apareceu na primeira carga da Agenda',
          JSON.stringify(
            opcoesAntes,
          ),
        );

        await fecharNovoAgendamento(
          modal,
        );

        await recarregarPagina(
          page,
        );

        await expect(
          page,
        ).toHaveURL(
          /\/agenda(?:[/?#]|$)/,
        );

        registrar(
          relatorio,
          'INFO',
          'Agenda recarregada para eliminar cache local',
        );

        modal =
          await abrirNovoAgendamento(
            page,
          );

        selectPaciente =
          await localizarSelectPaciente(
            modal,
            nomePaciente,
          );

        pacienteId =
          await procurarPacienteNoSelect(
            selectPaciente,
            nomePaciente,
          );
      }

      //
      // SE AINDA NÃO EXISTIR, AGORA É UMA FALHA REAL
      // ENTRE O CADASTRO DE PACIENTES E A AGENDA.
      //

      if (!pacienteId) {
        const opcoesFinais =
          await listarOpcoes(
            selectPaciente,
          );

        registrar(
          relatorio,
          'FALHA',
          'Paciente ausente no select da Agenda mesmo após recarregar',
          JSON.stringify(
            opcoesFinais,
          ),
        );

        throw new Error(
          `Paciente recém-cadastrado "${nomePaciente}" não apareceu no Novo agendamento mesmo após recarregar a Agenda.`,
        );
      }

      //
      // VINCULA PACIENTE
      //

      await selectPaciente
        .selectOption(
          pacienteId,
        );

      await expect(
        selectPaciente,
      ).toHaveValue(
        pacienteId,
      );

      registrar(
        relatorio,
        'OK',
        'Paciente vinculado ao agendamento',
        pacienteId,
      );

      //
      // TÍTULO
      //

      const campoTitulo =
        modal.getByPlaceholder(
          'Ex.: Avaliação facial',
        );

      await campoTitulo.fill(
        titulo,
      );

      await expect(
        campoTitulo,
      ).toHaveValue(
        titulo,
      );

      registrar(
        relatorio,
        'OK',
        'Titulo preenchido',
        titulo,
      );

      //
      // DATA E HORÁRIO
      //

      const inicio =
        new Date();

      const diasAdiante =
        30 +
        (id % 300);

      inicio.setDate(
        inicio.getDate() +
          diasAdiante,
      );

      const slot =
        Math.floor(
          id / 300,
        ) % 20;

      const hora =
        8 +
        Math.floor(
          slot / 2,
        );

      const minuto =
        slot % 2 === 0
          ? 0
          : 30;

      inicio.setHours(
        hora,
        minuto,
        0,
        0,
      );

      if (
        inicio.getDay() === 0
      ) {
        inicio.setDate(
          inicio.getDate() + 1,
        );
      }

      if (
        inicio.getDay() === 6
      ) {
        inicio.setDate(
          inicio.getDate() + 2,
        );
      }

      const fim =
        new Date(
          inicio,
        );

      fim.setMinutes(
        fim.getMinutes() + 30,
      );

      const valorInicio =
        dataHoraLocal(
          inicio,
        );

      const valorFim =
        dataHoraLocal(
          fim,
        );

      const camposData =
        modal.locator(
          'input[type="datetime-local"]',
        );

      await expect(
        camposData,
      ).toHaveCount(
        2,
      );

      await camposData
        .nth(0)
        .fill(
          valorInicio,
        );

      await camposData
        .nth(1)
        .fill(
          valorFim,
        );

      await expect(
        camposData.nth(0),
      ).toHaveValue(
        valorInicio,
      );

      await expect(
        camposData.nth(1),
      ).toHaveValue(
        valorFim,
      );

      registrar(
        relatorio,
        'OK',
        'Data e horario preenchidos',
        `${valorInicio} ate ${valorFim}`,
      );

      //
      // PROFISSIONAL
      //

      const selectProfissional =
        modal.locator(
          'select[data-cadastro-rapido-tipo="profissional"]',
        );

      await expect(
        selectProfissional,
      ).toHaveCount(
        1,
        {
          timeout: 15_000,
        },
      );

      const profissionalOption =
        selectProfissional
          .locator(
            'option',
            {
              hasText:
                'MarcellaERP E2E',
            },
          )
          .first();

      await expect(
        profissionalOption,
      ).toHaveCount(
        1,
      );

      const profissionalId =
        await profissionalOption.getAttribute(
          'value',
        );

      if (!profissionalId) {
        throw new Error(
          'ID do profissional MarcellaERP E2E não foi encontrado.',
        );
      }

      await selectProfissional
        .selectOption(
          profissionalId,
        );

      await expect(
        selectProfissional,
      ).toHaveValue(
        profissionalId,
      );

      registrar(
        relatorio,
        'OK',
        'Profissional E2E selecionado',
        profissionalId,
      );

      //
      // SALVAR
      //

      const botaoAgendar =
        modal.getByRole(
          'button',
          {
            name: 'Agendar',
            exact: true,
          },
        );

      await expect(
        botaoAgendar,
      ).toBeEnabled({
        timeout: 10_000,
      });

      const [
        respostaAgendamento,
      ] =
        await Promise.all([
          page.waitForResponse(
            (response) =>
              response
                .request()
                .method() ===
                'POST' &&
              response
                .url()
                .includes(
                  '/api/agendamentos',
                ),
            {
              timeout: 60_000,
            },
          ),

          botaoAgendar.click(),
        ]);

      if (
        respostaAgendamento.status() !==
        201
      ) {
        let corpoResposta =
          '<corpo indisponivel>';

        try {
          corpoResposta =
            await respostaAgendamento.text();
        } catch {
          // Mantem a mensagem padrao.
        }

        throw new Error(
          `Falha ao criar agendamento. HTTP ${respostaAgendamento.status()}: ${corpoResposta}`,
        );
      }

      const agendamentoCriado =
        (await respostaAgendamento.json()) as {
          id?: string;
          titulo?: string;
        };

      if (
        !agendamentoCriado.id
      ) {
        throw new Error(
          'Resposta de criacao nao retornou o ID do agendamento.',
        );
      }

      expect(
        agendamentoCriado.titulo,
      ).toBe(
        titulo,
      );

      await expect(
        modal,
      ).toBeHidden({
        timeout: 20_000,
      });

      registrar(
        relatorio,
        'OK',
        'Agendamento salvo',
      );

      //
      // CONFIRMA CRIACAO
      //

      registrar(
        relatorio,
        'OK',
        'Agendamento criado e confirmado pela API',
        `${agendamentoCriado.id} - ${titulo}`,
      );

      relatorio.push(
        '',
        'RESULTADO FINAL: APROVADO',
      );
    } catch (
      error
    ) {
      registrar(
        relatorio,
        'FALHA',
        'Fluxo Paciente -> Agenda',
        error instanceof Error
          ? error.message
          : String(error),
      );

      relatorio.push(
        '',
        'RESULTADO FINAL: REPROVADO',
      );

      throw error;
    } finally {
      const pasta =
        resolve(
          process.cwd(),
          'test-results',
        );

      mkdirSync(
        pasta,
        {
          recursive: true,
        },
      );

      const arquivo =
        resolve(
          pasta,
          'fluxo-paciente-agenda.txt',
        );

      writeFileSync(
        arquivo,
        relatorio.join(
          '\r\n',
        ),
        'utf8',
      );

      console.log(
        `Relatório salvo em: ${arquivo}`,
      );
    }
  },
);
