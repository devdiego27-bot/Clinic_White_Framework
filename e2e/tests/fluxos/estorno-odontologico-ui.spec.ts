import { expect, test, type Page } from "@playwright/test";

type Json = Record<string, any>;

function dataHoje() {
  const data = new Date();
  data.setMinutes(data.getMinutes() - data.getTimezoneOffset());
  return data.toISOString().slice(0, 10);
}

function itens(valor: Json) {
  return (valor.itens || valor.data?.itens || []) as Json[];
}

async function login(page: Page) {
  await page.goto("/login");
  await page.getByRole("textbox", { name: "E-mail", exact: true }).fill(process.env.E2E_ADMIN_EMAIL || "");
  await page.getByLabel("Senha", { exact: true }).fill(process.env.E2E_ADMIN_SENHA || "");
  await page.getByRole("button", { name: /entrar/i }).click();
  await page.waitForURL("**/dashboard");
  await page.locator("label.app-environment-selector select").selectOption("ODONTOLOGIA");
}

async function api(page: Page, method: string, rota: string, body?: unknown) {
  const resultado = await page.evaluate(async ({ method, rota, body }) => {
    const chave = Object.keys(localStorage).find((item) => item.toLowerCase().includes("token")) || "@MarcellaERP:token";
    const resposta = await fetch(`http://localhost:3333/api${rota}`, {
      method,
      headers: { Authorization: `Bearer ${localStorage.getItem(chave)}`, "X-MarcellaERP-Area": "ODONTOLOGIA", ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const data = await resposta.json().catch(() => ({}));
    return { ok: resposta.ok, status: resposta.status, data };
  }, { method, rota, body });
  if (!resultado.ok) throw new Error(`${method} ${rota}: HTTP ${resultado.status} ${JSON.stringify(resultado.data)}`);
  return resultado.data as Json;
}

test("cancelamento odontologico pela UI estorna consumo FEFO multilote", async ({ page }) => {
  test.setTimeout(240_000);
  const id = Date.now();
  const hoje = dataHoje();
  const nomeProduto = `E2E Insumo Odonto ${id}`;
  const nomeProcedimento = `E2E Procedimento Odonto ${id}`;
  await login(page);

  const categoriasProduto = itens(await api(page, "GET", "/categorias-produtos?limite=100"));
  const unidades = itens(await api(page, "GET", "/unidades-medida?limite=100"));
  expect(categoriasProduto[0]).toBeTruthy();
  expect(unidades[0]).toBeTruthy();
  const produtoCriado = await api(page, "POST", "/produtos", { nome: nomeProduto, codigoInterno: `E2EO${id}`, categoriaId: categoriasProduto[0].id, unidadeMedidaId: unidades[0].id, custoUnitario: 0, estoqueAtual: 0, estoqueMinimo: 1, controlaValidade: true, ativo: true, observacoes: "E2E estorno odontologico" });
  const produtoId = produtoCriado.item.id as string;

  await api(page, "POST", "/movimentacoes-estoque/acoes/registrar-entrada", { produtoId, quantidade: 2, custoUnitario: 100, numeroLote: `E2E-OA-${id}`, dataValidade: "2026-09-01" });
  await api(page, "POST", "/movimentacoes-estoque/acoes/registrar-entrada", { produtoId, quantidade: 5, custoUnitario: 120, numeroLote: `E2E-OB-${id}`, dataValidade: "2026-10-01" });

  const procedimentosAtuais = itens(await api(page, "GET", "/procedimentos?limite=100"));
  const categoriaProcedimento = String(procedimentosAtuais.find((item) => item.categoria)?.categoria || "Outro");
  const procedimentoCriado = await api(page, "POST", "/procedimentos", { nome: nomeProcedimento, categoria: categoriaProcedimento, descricao: "E2E consumo odontologico", valorPadrao: 100, custoEstimado: 0, tipoRepasseProfissional: "PERCENTUAL", percentualRepasseProfissional: 10, valorFixoRepasseProfissional: null, baseCalculoRepasseProfissional: "VALOR_COBRADO", duracaoMinutos: 30, prazoRetornoDias: null, controlaEstoque: true, ativo: true });
  const procedimentoId = (procedimentoCriado.item || procedimentoCriado.data || procedimentoCriado).id as string;
  await api(page, "PUT", `/procedimentos/${procedimentoId}/insumos`, { itens: [{ produtoId, quantidadePrevista: 4, ativo: true }] });

  const profissional = await api(page, "POST", "/usuarios", { nome: `E2E Dentista ${id}`, email: `e2e.dentista.${id}@marcellaerp.test`, senha: "[REDACTED_TEST_PASSWORD]", perfil: "PROFISSIONAL", profissao: "DENTISTA", areaInicial: "ODONTOLOGIA", areasPermitidas: ["ODONTOLOGIA"], ativo: true });
  const profissionalId = (profissional.item || profissional.data || profissional).id as string;
  const paciente = await api(page, "POST", "/pacientes", { nome: `E2E Paciente Odonto ${id}`, telefone: `619${String(id).slice(-8)}` });
  const pacienteId = (paciente.paciente || paciente.item || paciente.data || paciente).id as string;
  await api(page, "POST", `/pacientes/${pacienteId}/odontologia/prontuario`, {});

  const basePlano = `/pacientes/${pacienteId}/odontologia/planos-tratamento`;
  const planoCriado = await api(page, "POST", basePlano, { titulo: `E2E Plano ${id}`, status: "APROVADO", profissionalResponsavelId: profissionalId, dataPlano: hoje, validadeAte: null, desconto: 0, acrescimo: 0, observacoes: "E2E estorno UI" });
  const planoId = (planoCriado.plano || planoCriado.data || planoCriado).id as string;
  const itemCriado = await api(page, "POST", `${basePlano}/${planoId}/itens`, { procedimentoId, profissionalResponsavelId: profissionalId, quantidade: 1, valorUnitario: 100, desconto: 0, acrescimo: 0, prioridade: "NORMAL", status: "PLANEJADO", dataPrevista: hoje, observacoes: "E2E item estorno UI" });
  let itemId = (itemCriado.item || itemCriado.data?.item || itemCriado.data || itemCriado).id as string;
  if (!itemId) {
    const plano = (await api(page, "GET", `${basePlano}/${planoId}`)).plano;
    itemId = plano.itens.find((item: Json) => item.procedimentoId === procedimentoId).id;
  }
  await api(page, "POST", `/fechamento-procedimento/${pacienteId}/${itemId}/fechar`, { desconto: 0, acrescimo: 0, numeroParcelas: 1, primeiroVencimento: hoje, formaPagamento: "PIX", recebidoAgora: true, custosProfissionais: [], observacoes: "E2E fechamento" });
  await api(page, "POST", `${basePlano}/${planoId}/concluir`, { profissionalResponsavelId: profissionalId });

  let estoque = itens(await api(page, "GET", `/produto-estoque?produtoId=${produtoId}&limite=20`));
  expect(Number(estoque[0].saldoAtual)).toBe(3);
  const consumos = itens(await api(page, "GET", `/movimentacoes-estoque?produtoId=${produtoId}&tipoMovimentacao=CONSUMO&limite=100`));
  expect(consumos).toHaveLength(1);
  expect(Number(consumos[0].quantidade)).toBe(4);

  page.on("dialog", async (dialog) => {
    if (dialog.type() === "prompt") await dialog.accept("Cancelamento E2E confirmado");
    else await dialog.accept();
  });
  await page.goto(`/pacientes/${pacienteId}`);
  await page.getByRole("button", { name: /Plano de tratamento/i }).click();
  await expect(page.getByText(nomeProcedimento, { exact: true })).toBeVisible();
  const respostaCancelamento = page.waitForResponse(
    (resposta) =>
      resposta.url().includes(`/itens/${itemId}/cancelar-conclusao`) &&
      resposta.request().method() === "POST",
    { timeout: 30_000 },
  );
  await page.getByRole("button", { name: "Cancelar conclusão", exact: true }).click();
  const httpCancelamento = await respostaCancelamento;
  expect(
    httpCancelamento.status(),
    await httpCancelamento.text(),
  ).toBe(200);
  await expect(page.getByText(/Conclus.o cancelada e consumo de estoque estornado/i)).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("button", { name: "Cancelar conclusão", exact: true })).toHaveCount(0);

  const planoFinal = (await api(page, "GET", `${basePlano}/${planoId}`)).plano;
  expect(planoFinal.itens.find((item: Json) => item.id === itemId).status).toBe("CANCELADO");
  estoque = itens(await api(page, "GET", `/produto-estoque?produtoId=${produtoId}&limite=20`));
  expect(Number(estoque[0].saldoAtual)).toBe(7);
  const lotes = itens(await api(page, "GET", `/produto-lote?produtoId=${produtoId}&limite=20`));
  expect(lotes.map((item) => Number(item.saldoAtual)).sort()).toEqual([2, 5]);
  const movimentos = itens(await api(page, "GET", `/movimentacoes-estoque?produtoId=${produtoId}&limite=100`));
  expect(movimentos.filter((item) => item.tipoMovimentacao === "ESTORNO")).toHaveLength(1);

  const duplicado = await page.evaluate(async ({ pacienteId, planoId, itemId }) => {
    const chave = Object.keys(localStorage).find((item) => item.toLowerCase().includes("token")) || "@MarcellaERP:token";
    return fetch(`http://localhost:3333/api/pacientes/${pacienteId}/odontologia/planos-tratamento/${planoId}/itens/${itemId}/cancelar-conclusao`, { method: "POST", headers: { Authorization: `Bearer ${localStorage.getItem(chave)}`, "X-MarcellaERP-Area": "ODONTOLOGIA", "Content-Type": "application/json" }, body: JSON.stringify({ motivo: "Duplicado E2E" }) }).then((resposta) => resposta.status);
  }, { pacienteId, planoId, itemId });
  expect(duplicado).toBe(409);
});
