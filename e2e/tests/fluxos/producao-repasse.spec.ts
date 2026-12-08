import {
  test,
  expect,
  type Page,
} from '@playwright/test';

type Registro = Record<string, unknown>;

type ApiResultado<T> = {
  ok: boolean;
  status: number;
  data: T;
};

const VALOR_PROCEDIMENTO = 450;
const PERCENTUAL_REPASSE = 30;
const VALOR_REPASSE_ESPERADO = 135;

function registro(valor: unknown): Registro {
  return valor && typeof valor === 'object' && !Array.isArray(valor)
    ? (valor as Registro)
    : {};
}

function lista(valor: unknown): unknown[] {
  return Array.isArray(valor) ? valor : [];
}

function texto(valor: unknown): string {
  return typeof valor === 'string' ? valor : '';
}

function numero(valor: unknown): number {
  const convertido = Number(valor ?? 0);
  return Number.isFinite(convertido) ? convertido : 0;
}

function extrairId(valor: unknown): string {
  return texto(registro(valor).id);
}

function dataLocal(data: Date): string {
  const local = new Date(
    data.getTime() - data.getTimezoneOffset() * 60_000,
  );

  return local.toISOString().slice(0, 10);
}

function obterPlano(valor: unknown): Registro {
  const raiz = registro(valor);
  const data = registro(raiz.data);

  return registro(
    raiz.plano ??
      data.plano ??
      raiz.data ??
      valor,
  );
}

function obterItem(valor: unknown): Registro {
  const raiz = registro(valor);
  const data = registro(raiz.data);

  return registro(
    raiz.item ??
      data.item ??
      raiz.data ??
      valor,
  );
}

function obterOpcoes(valor: unknown): Registro {
  const raiz = registro(valor);
  const data = registro(raiz.data);

  return registro(
    raiz.opcoes ??
      data.opcoes ??
      raiz.data ??
      valor,
  );
}

function obterProducoes(valor: unknown): Registro[] {
  const raiz = registro(valor);
  const data = registro(raiz.data);

  const candidatos = [
    raiz.producoes,
    data.producoes,
    raiz.data,
    valor,
  ];

  for (const candidato of candidatos) {
    if (Array.isArray(candidato)) {
      return candidato.map(registro);
    }
  }

  return [];
}

async function aguardarAplicacao(page: Page) {
  await expect(page.locator('.app-layout')).toBeVisible({
    timeout: 30_000,
  });

  await expect(
    page.getByText('Validando sua sessão...', {
      exact: false,
    }),
  ).toHaveCount(0, {
    timeout: 30_000,
  });
}

async function login(page: Page) {
  const email = process.env.E2E_ADMIN_EMAIL;
  const senha = process.env.E2E_ADMIN_SENHA;

  if (!email || !senha) {
    throw new Error('Credenciais E2E não carregadas.');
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

  await expect(page).toHaveURL(/\/dashboard(?:[/?#]|$)/, {
    timeout: 20_000,
  });

  await aguardarAplicacao(page);
}

async function ativarOdontologia(page: Page) {
  await page.evaluate(() => {
    localStorage.setItem(
      '@MarcellaERP:area-ativa',
      'ODONTOLOGIA',
    );
  });

  await page.reload({
    waitUntil: 'domcontentloaded',
  });

  await aguardarAplicacao(page);

  const area = await page.evaluate(() =>
    localStorage.getItem('@MarcellaERP:area-ativa'),
  );

  if (area !== 'ODONTOLOGIA') {
    throw new Error(
      `AMBIENTE_INCORRETO: esperado ODONTOLOGIA, recebido ${String(area)}`,
    );
  }
}

async function apiJson<T>(
  page: Page,
  method: string,
  path: string,
  body?: unknown,
): Promise<T> {
  const resultado = await page.evaluate(
    async ({ metodo, caminho, corpo }) => {
      const chaveToken =
        Object.keys(localStorage).find(
          (chave) =>
            chave.toLowerCase().includes('marcellaerp') &&
            chave.toLowerCase().includes('token'),
        ) ?? '@MarcellaERP:token';

      const token = localStorage.getItem(chaveToken);

      if (!token) {
        throw new Error('Token de autenticação não encontrado.');
      }

      const urlApi = caminho.startsWith("/api")
        ? `http://localhost:3333${caminho}`
        : caminho;

      const response = await fetch(urlApi, {
        method: metodo,
        headers: {
          Authorization: `Bearer ${token}`,
          'X-MarcellaERP-Area': 'ODONTOLOGIA',
          ...(corpo === undefined
            ? {}
            : {
                'Content-Type': 'application/json',
              }),
        },
        body:
          corpo === undefined
            ? undefined
            : JSON.stringify(corpo),
      });

      const bruto = await response.text();
      let data: unknown = null;

      if (bruto) {
        try {
          data = JSON.parse(bruto);
        } catch {
          data = bruto;
        }
      }

      return {
        ok: response.ok,
        status: response.status,
        data,
      };
    },
    {
      metodo: method,
      caminho: path,
      corpo: body,
    },
  );

  const resposta = resultado as ApiResultado<T>;

  if (!resposta.ok) {
    throw new Error(
      [
        `${method} ${path} -> HTTP ${resposta.status}`,
        JSON.stringify(resposta.data),
      ].join('\n'),
    );
  }

  return resposta.data;
}

async function consultarProducaoPorItem(
  page: Page,
  profissionalId: string,
  itemId: string,
  dataInicio: string,
  dataFim: string,
): Promise<Registro | null> {
  const parametros = new URLSearchParams({
    profissionalId,
    dataInicio,
    dataFim,
    pagina: '1',
    limite: '100',
  });

  const resposta = await apiJson<unknown>(
    page,
    'GET',
    `/api/producao-profissional?${parametros.toString()}`,
  );

  return (
    obterProducoes(resposta).find(
      (producao) =>
        texto(producao.origem) === 'ODONTOLOGIA_PLANO_ITEM' &&
        texto(producao.origemRegistroId) === itemId,
    ) ?? null
  );
}

async function esperarStatusProducao(
  page: Page,
  profissionalId: string,
  itemId: string,
  dataInicio: string,
  dataFim: string,
  statusEsperado: string,
) {
  let producao: Registro | null = null;

  await expect
    .poll(
      async () => {
        producao = await consultarProducaoPorItem(
          page,
          profissionalId,
          itemId,
          dataInicio,
          dataFim,
        );

        return producao
          ? texto(producao.statusRepasse)
          : '';
      },
      {
        timeout: 30_000,
        intervals: [300, 700, 1_500, 2_500],
      },
    )
    .toBe(statusEsperado);

  if (!producao) {
    throw new Error(
      `PRODUCAO_NAO_LOCALIZADA_NO_STATUS_${statusEsperado}`,
    );
  }

  return producao;
}

test.describe('Produção e Repasses', () => {
  test('fluxo positivo completo: produzir, liberar, fechar, pagar e estornar', async ({
    page,
  }) => {
    test.setTimeout(300_000);

    const identificador = Date.now();
    const nomePaciente = `Paciente E2E Repasse ${identificador}`;
    const telefone = `619${String(identificador).slice(-8)}`;
    const nomeProfissional = `Profissional E2E Repasse ${identificador}`;
    const emailProfissional = `e2e.repasse.${identificador}@marcellaerp.test`;
    const nomeProcedimento = `Procedimento E2E Repasse ${identificador}`;

    const agora = new Date();
    const hoje = dataLocal(agora);
    const periodoInicio = dataLocal(
      new Date(agora.getTime() - 24 * 60 * 60 * 1000),
    );
    const periodoFim = dataLocal(
      new Date(agora.getTime() + 24 * 60 * 60 * 1000),
    );
    const vencimentoRepasse = dataLocal(
      new Date(agora.getTime() + 7 * 24 * 60 * 60 * 1000),
    );

    console.log('');
    console.log('MARCELLAERP - E2E PRODUÇÃO E REPASSES');
    console.log(`Paciente: ${nomePaciente}`);
    console.log(`Profissional: ${nomeProfissional}`);
    console.log(`Procedimento: ${nomeProcedimento}`);

    await login(page);
    console.log('[OK] Login ADMIN');

    await ativarOdontologia(page);
    console.log('[OK] Ambiente ODONTOLOGIA');

    // Paciente exclusivo do teste.
    await page.goto('/pacientes');
    await aguardarAplicacao(page);

    await page
      .getByPlaceholder('Nome completo')
      .fill(nomePaciente);

    await page
      .getByPlaceholder('(00) 00000-0000')
      .fill(telefone);

    const respostaPacientePromise = page.waitForResponse(
      (response) => {
        const url = new URL(response.url());

        return (
          response.request().method() === 'POST' &&
          url.pathname === '/api/pacientes'
        );
      },
      {
        timeout: 30_000,
      },
    );

    await page
      .getByRole('button', {
        name: 'Cadastrar paciente',
        exact: true,
      })
      .click();

    const respostaPaciente = await respostaPacientePromise;

    if (!respostaPaciente.ok()) {
      throw new Error(
        `CADASTRO_PACIENTE_FALHOU: HTTP ${respostaPaciente.status()} - ${await respostaPaciente.text()}`,
      );
    }

    const corpoPaciente = registro(
      await respostaPaciente.json(),
    );

    const paciente = registro(
      corpoPaciente.paciente ??
        registro(corpoPaciente.data).paciente ??
        corpoPaciente.data ??
        corpoPaciente,
    );

    const pacienteId = extrairId(paciente);

    if (!pacienteId) {
      throw new Error(
        `PACIENTE_ID_NAO_ENCONTRADO: ${JSON.stringify(corpoPaciente)}`,
      );
    }

    console.log(`[OK] Paciente criado - ${pacienteId}`);

    // Profissional exclusivo: evita saldo anterior e não altera usuários reais.
    const profissionalResposta = await apiJson<unknown>(
      page,
      'POST',
      '/api/usuarios',
      {
        nome: nomeProfissional,
        email: emailProfissional,
        senha: '[REDACTED_TEST_PASSWORD]',
        perfil: 'PROFISSIONAL',
        profissao: 'DENTISTA',
        areaInicial: 'ODONTOLOGIA',
        areasPermitidas: ['ODONTOLOGIA'],
        ativo: true,
      },
    );

    const profissional = registro(profissionalResposta);
    const profissionalId = extrairId(profissional);

    if (!profissionalId) {
      throw new Error(
        `PROFISSIONAL_ID_NAO_ENCONTRADO: ${JSON.stringify(profissionalResposta)}`,
      );
    }

    expect(texto(profissional.perfil)).toBe('PROFISSIONAL');
    expect(texto(profissional.profissao)).toBe('DENTISTA');

    console.log(`[OK] Profissional odontológico criado - ${profissionalId}`);

    // Busca uma categoria que o proprio backend atual ja reconhece.
    // O teste nao depende mais de categoria hardcoded.
    const listaProcedimentosResposta =
      await apiJson<unknown>(
        page,
        'GET',
        '/api/procedimentos?pagina=1&limite=100',
      );

    const raizListaProcedimentos =
      registro(listaProcedimentosResposta);

    const dataListaProcedimentos =
      registro(raizListaProcedimentos.data);

    const candidatosProcedimentos = [
      raizListaProcedimentos.itens,
      dataListaProcedimentos.itens,
      raizListaProcedimentos.data,
      listaProcedimentosResposta,
    ];

    let procedimentosDisponiveis: Registro[] = [];

    for (const candidato of candidatosProcedimentos) {
      if (Array.isArray(candidato)) {
        procedimentosDisponiveis = candidato.map(registro);
        break;
      }
    }

    const categoriaValida =
      procedimentosDisponiveis
        .map((item) => texto(item.categoria).trim())
        .find((categoria) => categoria.length > 0);

    if (!categoriaValida) {
      throw new Error(
        'CATEGORIA_E2E_NAO_ENCONTRADA: ' +
          JSON.stringify(listaProcedimentosResposta),
      );
    }

    console.log(
      '[OK] Categoria valida obtida do backend - ' +
        categoriaValida,
    );

    // Procedimento exclusivo com regra determinística de repasse: 30% de R$ 450 = R$ 135.
    const procedimentoResposta = await apiJson<unknown>(
      page,
      'POST',
      '/api/procedimentos',
      {
        areaSistema: 'ODONTOLOGIA',
        nome: nomeProcedimento,
        categoria: categoriaValida,
        descricao: `Procedimento exclusivo do E2E ${identificador}`,
        valorPadrao: VALOR_PROCEDIMENTO,
        custoEstimado: 0,
        tipoRepasseProfissional: 'PERCENTUAL',
        percentualRepasseProfissional: PERCENTUAL_REPASSE,
        valorFixoRepasseProfissional: null,
        baseCalculoRepasseProfissional: 'VALOR_COBRADO',
        duracaoMinutos: 30,
        prazoRetornoDias: null,
        controlaEstoque: false,
        ativo: true,
      },
    );

    const procedimento = obterItem(procedimentoResposta);
    const procedimentoId = extrairId(procedimento);

    if (!procedimentoId) {
      throw new Error(
        `PROCEDIMENTO_ID_NAO_ENCONTRADO: ${JSON.stringify(procedimentoResposta)}`,
      );
    }

    expect(texto(procedimento.tipoRepasseProfissional)).toBe(
      'PERCENTUAL',
    );
    expect(
      numero(procedimento.percentualRepasseProfissional),
    ).toBeCloseTo(PERCENTUAL_REPASSE, 2);

    console.log(`[OK] Procedimento com repasse criado - ${procedimentoId}`);

    // Um paciente novo precisa iniciar o prontuario odontologico antes do plano.
    const prontuarioResposta = await apiJson<unknown>(
      page,
      "POST",
      "/api/pacientes/" + encodeURIComponent(pacienteId) +
        "/odontologia/prontuario",
      {},
    );

    const prontuario = registro(
      registro(prontuarioResposta).prontuario ??
        prontuarioResposta,
    );

    const prontuarioId = extrairId(prontuario);

    if (!prontuarioId) {
      throw new Error(
        "PRONTUARIO_ID_NAO_ENCONTRADO: " +
          JSON.stringify(prontuarioResposta),
      );
    }

    expect(texto(prontuario.status)).toBe("ATIVO");

    console.log(
      "[OK] Prontuario odontologico criado - " + prontuarioId,
    );

    const basePlano =
      `/api/pacientes/${encodeURIComponent(pacienteId)}` +
      '/odontologia/planos-tratamento';

    // Confirma que as opções reais do plano enxergam os dois registros recém-criados.
    const opcoesResposta = await apiJson<unknown>(
      page,
      'GET',
      `${basePlano}/opcoes`,
    );

    const opcoes = obterOpcoes(opcoesResposta);

    expect(
      lista(opcoes.profissionais).some(
        (item) => extrairId(item) === profissionalId,
      ),
    ).toBe(true);

    expect(
      lista(opcoes.procedimentos).some(
        (item) => extrairId(item) === procedimentoId,
      ),
    ).toBe(true);

    console.log('[OK] Profissional e procedimento disponíveis no plano');

    const planoResposta = await apiJson<unknown>(
      page,
      'POST',
      basePlano,
      {
        titulo: `Plano E2E Repasse ${identificador}`,
        status: 'APROVADO',
        profissionalResponsavelId: profissionalId,
        dataPlano: hoje,
        validadeAte: null,
        desconto: 0,
        acrescimo: 0,
        observacoes: `E2E Produção e Repasse ${identificador}`,
      },
    );

    const plano = obterPlano(planoResposta);
    const planoId = extrairId(plano);

    if (!planoId) {
      throw new Error(
        `PLANO_ID_NAO_ENCONTRADO: ${JSON.stringify(planoResposta)}`,
      );
    }

    expect(texto(plano.status)).toBe('APROVADO');
    console.log(`[OK] Plano APROVADO criado - ${planoId}`);

    const itemResposta = await apiJson<unknown>(
      page,
      'POST',
      `${basePlano}/${encodeURIComponent(planoId)}/itens`,
      {
        procedimentoId,
        profissionalResponsavelId: profissionalId,
        quantidade: 1,
        valorUnitario: VALOR_PROCEDIMENTO,
        desconto: 0,
        acrescimo: 0,
        prioridade: 'NORMAL',
        status: 'PLANEJADO',
        dataPrevista: hoje,
        observacoes: `Item E2E Repasse ${identificador}`,
      },
    );

    let item = obterItem(itemResposta);
    let itemId = extrairId(item);

    if (!itemId) {
      const planoAtualResposta = await apiJson<unknown>(
        page,
        'GET',
        `${basePlano}/${encodeURIComponent(planoId)}`,
      );

      const planoAtual = obterPlano(planoAtualResposta);
      const itemLocalizado = lista(planoAtual.itens)
        .map(registro)
        .find(
          (candidato) =>
            texto(candidato.procedimentoId) === procedimentoId,
        );

      item = itemLocalizado ?? {};
      itemId = extrairId(item);
    }

    if (!itemId) {
      throw new Error(
        `ITEM_PLANO_ID_NAO_ENCONTRADO: ${JSON.stringify(itemResposta)}`,
      );
    }

    expect(texto(item.status)).toBe('PLANEJADO');
    console.log(`[OK] Item PLANEJADO criado - ${itemId}`);

    // Fechamento obrigatório antes da conclusão clínica.
    // recebidoAgora=true já deixa a ContaReceber integralmente PAGA.
    const financeiroResposta = await apiJson<unknown>(
      page,
      'POST',
      `/api/fechamento-procedimento/${encodeURIComponent(
        pacienteId,
      )}/${encodeURIComponent(itemId)}/fechar`,
      {
        desconto: 0,
        acrescimo: 0,
        numeroParcelas: 1,
        primeiroVencimento: hoje,
        formaPagamento: 'PIX',
        recebidoAgora: true,
        custosProfissionais: [],
        observacoes: `Fechamento financeiro E2E ${identificador}`,
      },
    );

    const financeiro = registro(financeiroResposta);
    const itemFechado = registro(financeiro.item);
    const contaReceber = registro(financeiro.contaReceber);
    const resumoFinanceiro = registro(financeiro.resumo);

    expect(
      texto(itemFechado.statusFechamentoFinanceiro),
    ).toBe('FECHADO');
    expect(texto(contaReceber.status)).toBe('PAGA');
    expect(resumoFinanceiro.recebidoAgora).toBe(true);
    expect(numero(resumoFinanceiro.valorFinal)).toBeCloseTo(
      VALOR_PROCEDIMENTO,
      2,
    );

    console.log('[OK] Financeiro FECHADO e ContaReceber PAGA');

    const planoConcluidoResposta = await apiJson<unknown>(
      page,
      'POST',
      `${basePlano}/${encodeURIComponent(planoId)}/concluir`,
      {
        profissionalResponsavelId: profissionalId,
      },
    );

    const planoConcluido = obterPlano(planoConcluidoResposta);
    expect(texto(planoConcluido.status)).toBe('CONCLUIDO');

    console.log('[OK] Plano concluído clinicamente');

    let producao = await esperarStatusProducao(
      page,
      profissionalId,
      itemId,
      periodoInicio,
      periodoFim,
      'PREVISTO',
    );

    const producaoId = extrairId(producao);

    if (!producaoId) {
      throw new Error(
        `PRODUCAO_ID_NAO_ENCONTRADO: ${JSON.stringify(producao)}`,
      );
    }

    expect(texto(producao.procedimentoId)).toBe(procedimentoId);
    expect(texto(producao.pacienteId)).toBe(pacienteId);
    expect(texto(producao.profissionalId)).toBe(profissionalId);
    expect(texto(producao.origemRegistroId)).toBe(itemId);
    expect(texto(producao.tipoRepasseAplicado)).toBe('PERCENTUAL');
    expect(numero(producao.percentualRepasseAplicado)).toBeCloseTo(
      PERCENTUAL_REPASSE,
      2,
    );
    expect(numero(producao.valorCobrado)).toBeCloseTo(
      VALOR_PROCEDIMENTO,
      2,
    );
    expect(numero(producao.valorRepasse)).toBeCloseTo(
      VALOR_REPASSE_ESPERADO,
      2,
    );
    expect(numero(producao.valorCustosProfissionais)).toBeCloseTo(0, 2);
    expect(numero(producao.valorRepasseLiquido)).toBeCloseTo(
      VALOR_REPASSE_ESPERADO,
      2,
    );

    const liberacao = registro(producao.liberacaoRepasse);
    expect(liberacao.contaQuitada).toBe(true);
    expect(liberacao.podeLiberar).toBe(true);
    expect(texto(liberacao.statusContaReceber)).toBe('PAGA');

    console.log(`[OK] Produção PREVISTO validada - ${producaoId}`);

    await apiJson<unknown>(
      page,
      'PATCH',
      `/api/producao-profissional/${encodeURIComponent(
        producaoId,
      )}/liberar`,
    );

    producao = await esperarStatusProducao(
      page,
      profissionalId,
      itemId,
      periodoInicio,
      periodoFim,
      'LIBERADO',
    );

    console.log('[OK] Repasse LIBERADO');

    const parametrosSimulacao = new URLSearchParams({
      profissionalId,
      dataInicio: periodoInicio,
      dataFim: periodoFim,
    });

    const simulacaoResposta = await apiJson<unknown>(
      page,
      'GET',
      `/api/producao-profissional/fechamentos/simular?${parametrosSimulacao.toString()}`,
    );

    const simulacao = registro(simulacaoResposta);

    expect(simulacao.podeFechar).toBe(true);
    expect(simulacao.geraContaPagar).toBe(true);
    expect(numero(simulacao.quantidadeProducoes)).toBe(1);
    expect(numero(simulacao.valorRepasseBruto)).toBeCloseTo(
      VALOR_REPASSE_ESPERADO,
      2,
    );
    expect(numero(simulacao.valorCustosProfissionais)).toBeCloseTo(0, 2);
    expect(numero(simulacao.valorLiquidoPeriodo)).toBeCloseTo(
      VALOR_REPASSE_ESPERADO,
      2,
    );
    expect(numero(simulacao.saldoAnterior)).toBeCloseTo(0, 2);
    expect(numero(simulacao.valorPagar)).toBeCloseTo(
      VALOR_REPASSE_ESPERADO,
      2,
    );
    expect(numero(simulacao.saldoTransportado)).toBeCloseTo(0, 2);

    console.log('[OK] Simulação positiva validada - R$ 135,00 a pagar');

    const fechamentoRepasseResposta = await apiJson<unknown>(
      page,
      'POST',
      '/api/producao-profissional/fechamentos',
      {
        profissionalId,
        dataInicio: periodoInicio,
        dataFim: periodoFim,
        vencimento: vencimentoRepasse,
        observacoes: `Fechamento de repasse E2E ${identificador}`,
      },
    );

    const fechamentoRepasse = registro(fechamentoRepasseResposta);
    const fechamento = registro(fechamentoRepasse.fechamento);
    const contaPagar = registro(fechamentoRepasse.contaPagar);
    const parcelasPagar = lista(contaPagar.parcelas).map(registro);

    expect(fechamentoRepasse.contaPagarCriada).toBe(true);
    expect(fechamentoRepasse.pagamentoCriado).toBe(false);
    expect(texto(fechamento.status)).toBe('AGUARDANDO_PAGAMENTO');
    expect(numero(fechamento.quantidadeProducoes)).toBe(1);
    expect(numero(fechamento.valorPagar)).toBeCloseTo(
      VALOR_REPASSE_ESPERADO,
      2,
    );
    expect(texto(contaPagar.origem)).toBe('REPASSE_PROFISSIONAL');
    expect(texto(contaPagar.status)).toBe('PENDENTE');
    expect(numero(contaPagar.valorTotal)).toBeCloseTo(
      VALOR_REPASSE_ESPERADO,
      2,
    );
    expect(parcelasPagar).toHaveLength(1);
    expect(texto(parcelasPagar[0].status)).toBe('PENDENTE');
    expect(numero(parcelasPagar[0].valor)).toBeCloseTo(
      VALOR_REPASSE_ESPERADO,
      2,
    );

    const contaPagarId = extrairId(contaPagar);
    const parcelaPagarId = extrairId(parcelasPagar[0]);

    if (!contaPagarId || !parcelaPagarId) {
      throw new Error(
        `CONTA_OU_PARCELA_REPASSE_SEM_ID: ${JSON.stringify(contaPagar)}`,
      );
    }

    await esperarStatusProducao(
      page,
      profissionalId,
      itemId,
      periodoInicio,
      periodoFim,
      'EM_FECHAMENTO',
    );

    console.log(
      `[OK] Fechamento positivo criado - ContaPagar ${contaPagarId}`,
    );

    const pagamentoResposta = await apiJson<unknown>(
      page,
      'POST',
      `/api/financeiro/parcelas-pagar/${encodeURIComponent(
        parcelaPagarId,
      )}/pagamentos`,
      {
        valor: VALOR_REPASSE_ESPERADO,
        formaPagamento: 'PIX',
        dataPagamento: hoje,
        numeroDocumento: `E2E-${identificador}`,
        observacoes: `Pagamento de repasse E2E ${identificador}`,
      },
    );

    const pagamentoRaiz = registro(pagamentoResposta);
    const pagamento = registro(pagamentoRaiz.pagamento);
    const contaDepoisPagamento = registro(pagamentoRaiz.conta);
    const pagamentoId = extrairId(pagamento);

    if (!pagamentoId) {
      throw new Error(
        `PAGAMENTO_REPASSE_SEM_ID: ${JSON.stringify(pagamentoResposta)}`,
      );
    }

    expect(texto(contaDepoisPagamento.status)).toBe('PAGA');

    await esperarStatusProducao(
      page,
      profissionalId,
      itemId,
      periodoInicio,
      periodoFim,
      'PAGO',
    );

    console.log(`[OK] Repasse PAGO - pagamento ${pagamentoId}`);

    const estornoResposta = await apiJson<unknown>(
      page,
      'PATCH',
      `/api/financeiro/pagamentos-pagar/${encodeURIComponent(
        pagamentoId,
      )}/estornar`,
      {
        motivoEstorno: `Estorno E2E ${identificador}`,
      },
    );

    const estorno = registro(estornoResposta);
    const contaDepoisEstorno = registro(estorno.conta);

    expect(texto(contaDepoisEstorno.status)).not.toBe('PAGA');

    await esperarStatusProducao(
      page,
      profissionalId,
      itemId,
      periodoInicio,
      periodoFim,
      'EM_FECHAMENTO',
    );

    console.log('[OK] Estorno retornou produção para EM_FECHAMENTO');

    // Quita novamente para o teste terminar em um estado financeiro consistente.
    const novoPagamentoResposta = await apiJson<unknown>(
      page,
      'POST',
      `/api/financeiro/parcelas-pagar/${encodeURIComponent(
        parcelaPagarId,
      )}/pagamentos`,
      {
        valor: VALOR_REPASSE_ESPERADO,
        formaPagamento: 'PIX',
        dataPagamento: hoje,
        numeroDocumento: `E2E-FINAL-${identificador}`,
        observacoes: `Quitação final do repasse E2E ${identificador}`,
      },
    );

    const novoPagamento = registro(novoPagamentoResposta);
    expect(texto(registro(novoPagamento.conta).status)).toBe('PAGA');

    await esperarStatusProducao(
      page,
      profissionalId,
      itemId,
      periodoInicio,
      periodoFim,
      'PAGO',
    );

    // Confere também o histórico do fechamento após a quitação final.
    const parametrosHistorico = new URLSearchParams({
      profissionalId,
      pagina: '1',
      limite: '20',
    });

    const historicoResposta = await apiJson<unknown>(
      page,
      'GET',
      `/api/producao-profissional/fechamentos?${parametrosHistorico.toString()}`,
    );

    const historico = registro(historicoResposta);
    const fechamentoHistorico = lista(historico.fechamentos)
      .map(registro)
      .find(
        (itemHistorico) =>
          extrairId(itemHistorico) === extrairId(fechamento),
      );

    if (!fechamentoHistorico) {
      throw new Error(
        `FECHAMENTO_NAO_LOCALIZADO_NO_HISTORICO: ${JSON.stringify(historicoResposta)}`,
      );
    }

    expect(texto(fechamentoHistorico.status)).toBe('LIQUIDADO');
    expect(texto(fechamentoHistorico.contaPagarId)).toBe(contaPagarId);

    console.log('[OK] Quitação final restaurou produção PAGO');
    console.log('[OK] Fechamento LIQUIDADO confirmado no histórico');
    console.log('');
    console.log('RESULTADO FINAL: APROVADO');
  });

  test('fluxo negativo: compensa custo e transporta saldo sem conta a pagar', async ({
    page,
  }) => {
    test.setTimeout(300_000);

    const identificador = Date.now();
    const CUSTO_NEGATIVO = 200;
    const LIQUIDO_NEGATIVO =
      VALOR_REPASSE_ESPERADO - CUSTO_NEGATIVO;
    const nomePaciente = `Paciente E2E Repasse ${identificador}`;
    const telefone = `619${String(identificador).slice(-8)}`;
    const nomeProfissional = `Profissional E2E Repasse ${identificador}`;
    const emailProfissional = `e2e.repasse.${identificador}@marcellaerp.test`;
    const nomeProcedimento = `Procedimento E2E Repasse ${identificador}`;

    const agora = new Date();
    const hoje = dataLocal(agora);
    const periodoInicio = dataLocal(
      new Date(agora.getTime() - 24 * 60 * 60 * 1000),
    );
    const periodoFim = dataLocal(
      new Date(agora.getTime() + 24 * 60 * 60 * 1000),
    );
    const vencimentoRepasse = dataLocal(
      new Date(agora.getTime() + 7 * 24 * 60 * 60 * 1000),
    );

    console.log('');
    console.log('MARCELLAERP - E2E PRODUÇÃO E REPASSES');
    console.log(`Paciente: ${nomePaciente}`);
    console.log(`Profissional: ${nomeProfissional}`);
    console.log(`Procedimento: ${nomeProcedimento}`);

    await login(page);
    console.log('[OK] Login ADMIN');

    await ativarOdontologia(page);
    console.log('[OK] Ambiente ODONTOLOGIA');

    // Paciente exclusivo do teste.
    await page.goto('/pacientes');
    await aguardarAplicacao(page);

    await page
      .getByPlaceholder('Nome completo')
      .fill(nomePaciente);

    await page
      .getByPlaceholder('(00) 00000-0000')
      .fill(telefone);

    const respostaPacientePromise = page.waitForResponse(
      (response) => {
        const url = new URL(response.url());

        return (
          response.request().method() === 'POST' &&
          url.pathname === '/api/pacientes'
        );
      },
      {
        timeout: 30_000,
      },
    );

    await page
      .getByRole('button', {
        name: 'Cadastrar paciente',
        exact: true,
      })
      .click();

    const respostaPaciente = await respostaPacientePromise;

    if (!respostaPaciente.ok()) {
      throw new Error(
        `CADASTRO_PACIENTE_FALHOU: HTTP ${respostaPaciente.status()} - ${await respostaPaciente.text()}`,
      );
    }

    const corpoPaciente = registro(
      await respostaPaciente.json(),
    );

    const paciente = registro(
      corpoPaciente.paciente ??
        registro(corpoPaciente.data).paciente ??
        corpoPaciente.data ??
        corpoPaciente,
    );

    const pacienteId = extrairId(paciente);

    if (!pacienteId) {
      throw new Error(
        `PACIENTE_ID_NAO_ENCONTRADO: ${JSON.stringify(corpoPaciente)}`,
      );
    }

    console.log(`[OK] Paciente criado - ${pacienteId}`);

    // Profissional exclusivo: evita saldo anterior e não altera usuários reais.
    const profissionalResposta = await apiJson<unknown>(
      page,
      'POST',
      '/api/usuarios',
      {
        nome: nomeProfissional,
        email: emailProfissional,
        senha: '[REDACTED_TEST_PASSWORD]',
        perfil: 'PROFISSIONAL',
        profissao: 'DENTISTA',
        areaInicial: 'ODONTOLOGIA',
        areasPermitidas: ['ODONTOLOGIA'],
        ativo: true,
      },
    );

    const profissional = registro(profissionalResposta);
    const profissionalId = extrairId(profissional);

    if (!profissionalId) {
      throw new Error(
        `PROFISSIONAL_ID_NAO_ENCONTRADO: ${JSON.stringify(profissionalResposta)}`,
      );
    }

    expect(texto(profissional.perfil)).toBe('PROFISSIONAL');
    expect(texto(profissional.profissao)).toBe('DENTISTA');

    console.log(`[OK] Profissional odontológico criado - ${profissionalId}`);

    // Busca uma categoria que o proprio backend atual ja reconhece.
    // O teste nao depende mais de categoria hardcoded.
    const listaProcedimentosResposta =
      await apiJson<unknown>(
        page,
        'GET',
        '/api/procedimentos?pagina=1&limite=100',
      );

    const raizListaProcedimentos =
      registro(listaProcedimentosResposta);

    const dataListaProcedimentos =
      registro(raizListaProcedimentos.data);

    const candidatosProcedimentos = [
      raizListaProcedimentos.itens,
      dataListaProcedimentos.itens,
      raizListaProcedimentos.data,
      listaProcedimentosResposta,
    ];

    let procedimentosDisponiveis: Registro[] = [];

    for (const candidato of candidatosProcedimentos) {
      if (Array.isArray(candidato)) {
        procedimentosDisponiveis = candidato.map(registro);
        break;
      }
    }

    const categoriaValida =
      procedimentosDisponiveis
        .map((item) => texto(item.categoria).trim())
        .find((categoria) => categoria.length > 0);

    if (!categoriaValida) {
      throw new Error(
        'CATEGORIA_E2E_NAO_ENCONTRADA: ' +
          JSON.stringify(listaProcedimentosResposta),
      );
    }

    console.log(
      '[OK] Categoria valida obtida do backend - ' +
        categoriaValida,
    );

    // Procedimento exclusivo com regra determinística de repasse: 30% de R$ 450 = R$ 135.
    const procedimentoResposta = await apiJson<unknown>(
      page,
      'POST',
      '/api/procedimentos',
      {
        areaSistema: 'ODONTOLOGIA',
        nome: nomeProcedimento,
        categoria: categoriaValida,
        descricao: `Procedimento exclusivo do E2E ${identificador}`,
        valorPadrao: VALOR_PROCEDIMENTO,
        custoEstimado: 0,
        tipoRepasseProfissional: 'PERCENTUAL',
        percentualRepasseProfissional: PERCENTUAL_REPASSE,
        valorFixoRepasseProfissional: null,
        baseCalculoRepasseProfissional: 'VALOR_COBRADO',
        duracaoMinutos: 30,
        prazoRetornoDias: null,
        controlaEstoque: false,
        ativo: true,
      },
    );

    const procedimento = obterItem(procedimentoResposta);
    const procedimentoId = extrairId(procedimento);

    if (!procedimentoId) {
      throw new Error(
        `PROCEDIMENTO_ID_NAO_ENCONTRADO: ${JSON.stringify(procedimentoResposta)}`,
      );
    }

    expect(texto(procedimento.tipoRepasseProfissional)).toBe(
      'PERCENTUAL',
    );
    expect(
      numero(procedimento.percentualRepasseProfissional),
    ).toBeCloseTo(PERCENTUAL_REPASSE, 2);

    console.log(`[OK] Procedimento com repasse criado - ${procedimentoId}`);

    // Um paciente novo precisa iniciar o prontuario odontologico antes do plano.
    const prontuarioResposta = await apiJson<unknown>(
      page,
      "POST",
      "/api/pacientes/" + encodeURIComponent(pacienteId) +
        "/odontologia/prontuario",
      {},
    );

    const prontuario = registro(
      registro(prontuarioResposta).prontuario ??
        prontuarioResposta,
    );

    const prontuarioId = extrairId(prontuario);

    if (!prontuarioId) {
      throw new Error(
        "PRONTUARIO_ID_NAO_ENCONTRADO: " +
          JSON.stringify(prontuarioResposta),
      );
    }

    expect(texto(prontuario.status)).toBe("ATIVO");

    console.log(
      "[OK] Prontuario odontologico criado - " + prontuarioId,
    );

    const basePlano =
      `/api/pacientes/${encodeURIComponent(pacienteId)}` +
      '/odontologia/planos-tratamento';

    // Confirma que as opções reais do plano enxergam os dois registros recém-criados.
    const opcoesResposta = await apiJson<unknown>(
      page,
      'GET',
      `${basePlano}/opcoes`,
    );

    const opcoes = obterOpcoes(opcoesResposta);

    expect(
      lista(opcoes.profissionais).some(
        (item) => extrairId(item) === profissionalId,
      ),
    ).toBe(true);

    expect(
      lista(opcoes.procedimentos).some(
        (item) => extrairId(item) === procedimentoId,
      ),
    ).toBe(true);

    console.log('[OK] Profissional e procedimento disponíveis no plano');

    const planoResposta = await apiJson<unknown>(
      page,
      'POST',
      basePlano,
      {
        titulo: `Plano E2E Repasse ${identificador}`,
        status: 'APROVADO',
        profissionalResponsavelId: profissionalId,
        dataPlano: hoje,
        validadeAte: null,
        desconto: 0,
        acrescimo: 0,
        observacoes: `E2E Produção e Repasse ${identificador}`,
      },
    );

    const plano = obterPlano(planoResposta);
    const planoId = extrairId(plano);

    if (!planoId) {
      throw new Error(
        `PLANO_ID_NAO_ENCONTRADO: ${JSON.stringify(planoResposta)}`,
      );
    }

    expect(texto(plano.status)).toBe('APROVADO');
    console.log(`[OK] Plano APROVADO criado - ${planoId}`);

    const itemResposta = await apiJson<unknown>(
      page,
      'POST',
      `${basePlano}/${encodeURIComponent(planoId)}/itens`,
      {
        procedimentoId,
        profissionalResponsavelId: profissionalId,
        quantidade: 1,
        valorUnitario: VALOR_PROCEDIMENTO,
        desconto: 0,
        acrescimo: 0,
        prioridade: 'NORMAL',
        status: 'PLANEJADO',
        dataPrevista: hoje,
        observacoes: `Item E2E Repasse ${identificador}`,
      },
    );

    let item = obterItem(itemResposta);
    let itemId = extrairId(item);

    if (!itemId) {
      const planoAtualResposta = await apiJson<unknown>(
        page,
        'GET',
        `${basePlano}/${encodeURIComponent(planoId)}`,
      );

      const planoAtual = obterPlano(planoAtualResposta);
      const itemLocalizado = lista(planoAtual.itens)
        .map(registro)
        .find(
          (candidato) =>
            texto(candidato.procedimentoId) === procedimentoId,
        );

      item = itemLocalizado ?? {};
      itemId = extrairId(item);
    }

    if (!itemId) {
      throw new Error(
        `ITEM_PLANO_ID_NAO_ENCONTRADO: ${JSON.stringify(itemResposta)}`,
      );
    }

    expect(texto(item.status)).toBe('PLANEJADO');
    console.log(`[OK] Item PLANEJADO criado - ${itemId}`);

    // Fechamento obrigatório antes da conclusão clínica.
    // recebidoAgora=true já deixa a ContaReceber integralmente PAGA.
    const financeiroResposta = await apiJson<unknown>(
      page,
      'POST',
      `/api/fechamento-procedimento/${encodeURIComponent(
        pacienteId,
      )}/${encodeURIComponent(itemId)}/fechar`,
      {
        desconto: 0,
        acrescimo: 0,
        numeroParcelas: 1,
        primeiroVencimento: hoje,
        formaPagamento: 'PIX',
        recebidoAgora: true,
        custosProfissionais: [
          {
            tipo: 'PROTETICO',
            descricao: `Custo profissional negativo E2E ${identificador}`,
            fornecedorNome: 'Laboratorio E2E',
            valor: CUSTO_NEGATIVO,
          },
        ],
        observacoes: `Fechamento financeiro E2E ${identificador}`,
      },
    );

    const financeiro = registro(financeiroResposta);
    const itemFechado = registro(financeiro.item);
    const contaReceber = registro(financeiro.contaReceber);
    const resumoFinanceiro = registro(financeiro.resumo);

    expect(
      texto(itemFechado.statusFechamentoFinanceiro),
    ).toBe('FECHADO');
    expect(texto(contaReceber.status)).toBe('PAGA');
    expect(resumoFinanceiro.recebidoAgora).toBe(true);
    expect(numero(resumoFinanceiro.valorFinal)).toBeCloseTo(
      VALOR_PROCEDIMENTO,
      2,
    );

    expect(
      numero(resumoFinanceiro.totalCustosProfissionais),
    ).toBeCloseTo(CUSTO_NEGATIVO, 2);

    // A producao profissional nasce somente apos a conclusao clinica.
    // Portanto, neste momento o financeiro registra o custo,
    // mas ainda nao possui valores de repasse calculados na producao.
    expect(financeiro.producao ?? null).toBeNull();
    expect(resumoFinanceiro.repasseBruto ?? null).toBeNull();
    expect(resumoFinanceiro.repasseLiquido ?? null).toBeNull();

    console.log(
      '[OK] Financeiro FECHADO com custo profissional negativo',
    );

    const planoConcluidoResposta = await apiJson<unknown>(
      page,
      'POST',
      `${basePlano}/${encodeURIComponent(planoId)}/concluir`,
      {
        profissionalResponsavelId: profissionalId,
      },
    );

    const planoConcluido = obterPlano(planoConcluidoResposta);
    expect(texto(planoConcluido.status)).toBe('CONCLUIDO');

    console.log('[OK] Plano concluído clinicamente');

    let producao = await esperarStatusProducao(
      page,
      profissionalId,
      itemId,
      periodoInicio,
      periodoFim,
      'PREVISTO',
    );

    const producaoId = extrairId(producao);

    if (!producaoId) {
      throw new Error(
        `PRODUCAO_ID_NAO_ENCONTRADO: ${JSON.stringify(producao)}`,
      );
    }

    expect(texto(producao.procedimentoId)).toBe(procedimentoId);
    expect(texto(producao.pacienteId)).toBe(pacienteId);
    expect(texto(producao.profissionalId)).toBe(profissionalId);
    expect(texto(producao.origemRegistroId)).toBe(itemId);
    expect(texto(producao.tipoRepasseAplicado)).toBe('PERCENTUAL');
    expect(numero(producao.percentualRepasseAplicado)).toBeCloseTo(
      PERCENTUAL_REPASSE,
      2,
    );
    expect(numero(producao.valorCobrado)).toBeCloseTo(
      VALOR_PROCEDIMENTO,
      2,
    );
    expect(numero(producao.valorRepasse)).toBeCloseTo(
      VALOR_REPASSE_ESPERADO,
      2,
    );
    expect(numero(producao.valorCustosProfissionais)).toBeCloseTo(
      CUSTO_NEGATIVO,
      2,
    );

    expect(numero(producao.valorRepasseLiquido)).toBeCloseTo(
      LIQUIDO_NEGATIVO,
      2,
    );
    const liberacao = registro(producao.liberacaoRepasse);
    expect(liberacao.contaQuitada).toBe(true);
    expect(liberacao.podeLiberar).toBe(true);
    expect(texto(liberacao.statusContaReceber)).toBe('PAGA');

    console.log(`[OK] Produção PREVISTO validada - ${producaoId}`);

    await apiJson<unknown>(
      page,
      'PATCH',
      `/api/producao-profissional/${encodeURIComponent(
        producaoId,
      )}/liberar`,
    );

    producao = await esperarStatusProducao(
      page,
      profissionalId,
      itemId,
      periodoInicio,
      periodoFim,
      'LIBERADO',
    );

    console.log('[OK] Repasse LIBERADO');

    const parametrosSimulacao = new URLSearchParams({
      profissionalId,
      dataInicio: periodoInicio,
      dataFim: periodoFim,
    });

    const simulacaoResposta = await apiJson<unknown>(
      page,
      'GET',
      `/api/producao-profissional/fechamentos/simular?${parametrosSimulacao.toString()}`,
    );

    const simulacao = registro(simulacaoResposta);

    expect(simulacao.podeFechar).toBe(true);
    expect(simulacao.geraContaPagar).toBe(false);
    expect(numero(simulacao.quantidadeProducoes)).toBe(1);

    expect(numero(simulacao.valorRepasseBruto)).toBeCloseTo(
      VALOR_REPASSE_ESPERADO,
      2,
    );

    expect(numero(simulacao.valorCustosProfissionais)).toBeCloseTo(
      CUSTO_NEGATIVO,
      2,
    );

    expect(numero(simulacao.valorLiquidoPeriodo)).toBeCloseTo(
      LIQUIDO_NEGATIVO,
      2,
    );

    expect(numero(simulacao.saldoAnterior)).toBeCloseTo(0, 2);
    expect(numero(simulacao.saldoFechamento)).toBeCloseTo(
      LIQUIDO_NEGATIVO,
      2,
    );
    expect(numero(simulacao.valorPagar)).toBeCloseTo(0, 2);
    expect(numero(simulacao.saldoTransportado)).toBeCloseTo(
      LIQUIDO_NEGATIVO,
      2,
    );

    console.log(
      '[OK] Simulacao negativa validada - saldo transportado R$ -65,00',
    );
    const fechamentoRepasseResposta = await apiJson<unknown>(
      page,
      'POST',
      '/api/producao-profissional/fechamentos',
      {
        profissionalId,
        dataInicio: periodoInicio,
        dataFim: periodoFim,
        vencimento: null,
        observacoes: `Fechamento negativo E2E ${identificador}`,
      },
    );

    const fechamentoRepasse = registro(fechamentoRepasseResposta);
    const fechamento = registro(fechamentoRepasse.fechamento);
    const fechamentoId = extrairId(fechamento);

    if (!fechamentoId) {
      throw new Error(
        `FECHAMENTO_NEGATIVO_SEM_ID: ${JSON.stringify(fechamentoRepasseResposta)}`,
      );
    }

    expect(fechamentoRepasse.contaPagarCriada).toBe(false);
    expect(fechamentoRepasse.pagamentoCriado).toBe(false);
    expect(fechamentoRepasse.contaPagar ?? null).toBeNull();

    expect(texto(fechamento.status)).toBe('LIQUIDADO');
    expect(numero(fechamento.quantidadeProducoes)).toBe(1);
    expect(numero(fechamento.valorRepasseBruto)).toBeCloseTo(
      VALOR_REPASSE_ESPERADO,
      2,
    );
    expect(numero(fechamento.valorCustosProfissionais)).toBeCloseTo(
      CUSTO_NEGATIVO,
      2,
    );
    expect(numero(fechamento.valorLiquidoPeriodo)).toBeCloseTo(
      LIQUIDO_NEGATIVO,
      2,
    );
    expect(numero(fechamento.saldoAnterior)).toBeCloseTo(0, 2);
    expect(numero(fechamento.saldoFechamento)).toBeCloseTo(
      LIQUIDO_NEGATIVO,
      2,
    );
    expect(numero(fechamento.valorPagar)).toBeCloseTo(0, 2);
    expect(numero(fechamento.saldoTransportado)).toBeCloseTo(
      LIQUIDO_NEGATIVO,
      2,
    );
    expect(fechamento.contaPagarId ?? null).toBeNull();
    expect(texto(fechamento.liquidadoEm)).not.toBe('');

    await esperarStatusProducao(
      page,
      profissionalId,
      itemId,
      periodoInicio,
      periodoFim,
      'COMPENSADO',
    );

    console.log(
      '[OK] Producao COMPENSADO e nenhuma ContaPagar criada',
    );

    const parametrosHistoricoNegativo = new URLSearchParams({
      profissionalId,
      pagina: '1',
      limite: '20',
    });

    const historicoNegativoResposta = await apiJson<unknown>(
      page,
      'GET',
      '/api/producao-profissional/fechamentos?' +
        parametrosHistoricoNegativo.toString(),
    );

    const historicoNegativo = registro(historicoNegativoResposta);

    const fechamentoHistoricoNegativo =
      lista(historicoNegativo.fechamentos)
        .map(registro)
        .find(
          (itemHistorico) =>
            extrairId(itemHistorico) === fechamentoId,
        );

    if (!fechamentoHistoricoNegativo) {
      throw new Error(
        `FECHAMENTO_NEGATIVO_NAO_LOCALIZADO: ${JSON.stringify(historicoNegativoResposta)}`,
      );
    }

    expect(texto(fechamentoHistoricoNegativo.status)).toBe(
      'LIQUIDADO',
    );
    expect(
      fechamentoHistoricoNegativo.contaPagarId ?? null,
    ).toBeNull();
    expect(numero(fechamentoHistoricoNegativo.valorPagar)).toBeCloseTo(
      0,
      2,
    );
    expect(
      numero(fechamentoHistoricoNegativo.saldoTransportado),
    ).toBeCloseTo(LIQUIDO_NEGATIVO, 2);

    console.log(
      '[OK] Fechamento negativo LIQUIDADO confirmado no historico',
    );
    console.log('');
    console.log('RESULTADO NEGATIVO: APROVADO');
  });
});
