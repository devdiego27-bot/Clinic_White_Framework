import { expect, test, type Locator, type Page } from "@playwright/test";

type Area = "HARMONIZACAO" | "ODONTOLOGIA";
type Json = Record<string, any>;

async function login(page: Page) {
  await page.goto("/login");
  await page.getByRole("textbox", { name: "E-mail", exact: true }).fill(process.env.E2E_ADMIN_EMAIL || "");
  await page.getByLabel("Senha", { exact: true }).fill(process.env.E2E_ADMIN_SENHA || "");
  await page.getByRole("button", { name: /entrar/i }).click();
  await page.waitForURL("**/dashboard");
}

async function api(page: Page, rota: string, init: RequestInit = {}, area: Area = "HARMONIZACAO") {
  return page.evaluate(async ({ rota, init, area }) => {
    const chave = Object.keys(localStorage).find((item) => item.toLowerCase().includes("token")) || "@MarcellaERP:token";
    const token = localStorage.getItem(chave);
    const resposta = await fetch(`http://localhost:3333/api${rota}`, { ...init, headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}`, "X-MarcellaERP-Area": area, ...(init.headers || {}) } });
    const data = await resposta.json().catch(() => ({}));
    if (!resposta.ok && resposta.status !== 409) throw new Error(`${resposta.status} ${JSON.stringify(data)}`);
    return { status: resposta.status, data };
  }, { rota, init, area }) as Promise<{ status: number; data: Json }>;
}

async function trocarArea(page: Page, area: Area) {
  const seletor = page.locator("label.app-environment-selector select");
  await seletor.selectOption(area);
  await expect(seletor).toHaveValue(area);
}

async function abrirMovimentacoes(page: Page) {
  await page.goto("/movimentacoes-estoque");
  await expect(page.getByRole("heading", { name: /Movimenta.*Estoque/i })).toBeVisible();
}

async function escolherProduto(dialog: Locator, nome: string) {
  await dialog.getByPlaceholder("Busque produto").fill(nome);
  const opcao = dialog.locator(".modulo-crud-relation-options button").filter({ hasText: new RegExp(`^${nome}$`) });
  await expect(opcao).toBeVisible();
  await opcao.click();
}

async function entrada(page: Page, nome: string, quantidade: string, custo: string, lote: string, validade: string) {
  await abrirMovimentacoes(page);
  await page.getByRole("button", { name: /Registrar entrada/i }).click();
  const dialog = page.getByRole("dialog");
  await escolherProduto(dialog, nome);
  const numeros = dialog.locator('input[type="number"]');
  await numeros.nth(0).fill(quantidade);
  await numeros.nth(1).fill(custo);
  await dialog.getByLabel(/N.mero do lote/i).fill(lote);
  await dialog.locator('input[type="date"]').fill(validade);
  const resposta = page.waitForResponse((r) => r.url().includes("/acoes/registrar-entrada") && r.request().method() === "POST");
  await dialog.getByRole("button", { name: /Registrar entrada/i }).click();
  expect((await resposta).status()).toBe(200);
  await expect(dialog).toBeHidden();
}

async function saida(page: Page, nome: string, quantidade: string) {
  await abrirMovimentacoes(page);
  await page.getByRole("button", { name: /Registrar sa.da/i }).click();
  const dialog = page.getByRole("dialog");
  await escolherProduto(dialog, nome);
  await dialog.locator('input[type="number"]').fill(quantidade);
  const resposta = page.waitForResponse((r) => r.url().includes("/acoes/registrar-saida") && r.request().method() === "POST");
  await dialog.getByRole("button", { name: /Registrar sa.da/i }).click();
  const http = await resposta;
  return { status: http.status(), corpo: await http.json() as Json };
}

async function estornar(page: Page, movimentacaoId: string) {
  await abrirMovimentacoes(page);
  await page.getByRole("button", { name: /Estornar movimenta/i }).click();
  const dialog = page.getByRole("dialog");
  await dialog.locator('input[type="text"]').fill(movimentacaoId);
  await dialog.locator("textarea").fill("E2E estorno controlado");
  const resposta = page.waitForResponse((r) => r.url().includes("/acoes/estornar-movimentacao") && r.request().method() === "POST");
  await dialog.getByRole("button", { name: /Estornar movimenta/i }).click();
  expect((await resposta).status()).toBe(200);
}

function itens(resposta: { data: Json }) {
  return (resposta.data.itens || resposta.data.data?.itens || []) as Json[];
}

test("estoque autossuficiente: lotes, FEFO, estorno, insuficiencia e multi-area", async ({ page }) => {
  test.setTimeout(180_000);
  const sufixo = Date.now();
  const nome = `E2E Estoque ${sufixo}`;
  const loteA = `E2E-A-${sufixo}`;
  const loteB = `E2E-B-${sufixo}`;
  await login(page);

  const categorias = itens(await api(page, "/categorias-produtos?limite=100"));
  const categoria = categorias.find((item) => item.ativo);
  const unidades = itens(await api(page, "/unidades-medida?limite=100"));
  const unidade = unidades.find((item) => item.ativo);
  expect(categoria, "Categoria ativa").toBeTruthy();
  expect(unidade, "Unidade ativa").toBeTruthy();

  const produtoResposta = await api(page, "/produtos", { method: "POST", body: JSON.stringify({ nome, codigoInterno: `E2E-${sufixo}`, categoriaId: categoria.id, unidadeMedidaId: unidade.id, custoUnitario: 0, estoqueAtual: 0, estoqueMinimo: 10, controlaValidade: true, ativo: true, observacoes: "Criado exclusivamente pela homologacao E2E" }) });
  expect(produtoResposta.status).toBe(201);
  const produtoId = produtoResposta.data.item.id as string;

  await trocarArea(page, "HARMONIZACAO");
  await entrada(page, nome, "2", "100", loteA, "2026-09-01");
  await entrada(page, nome, "5", "120", loteB, "2026-10-01");
  let estoque = itens(await api(page, `/produto-estoque?produtoId=${produtoId}&limite=20`));
  expect(Number(estoque[0].saldoAtual)).toBe(7);
  let lotes = itens(await api(page, `/produto-lote?produtoId=${produtoId}&limite=20`));
  expect(Number(lotes.find((item) => item.numeroLote === loteA)?.saldoAtual)).toBe(2);
  expect(Number(lotes.find((item) => item.numeroLote === loteB)?.saldoAtual)).toBe(5);

  const resultadoSaida = await saida(page, nome, "4");
  expect(resultadoSaida.status).toBe(200);
  const saidaId = resultadoSaida.corpo.resultado.movimentacao.id as string;
  expect(Number(resultadoSaida.corpo.resultado.movimentacao.custoTotal)).toBe(440);
  expect(Number(resultadoSaida.corpo.resultado.movimentacao.custoUnitario)).toBe(110);
  lotes = itens(await api(page, `/produto-lote?produtoId=${produtoId}&limite=20`));
  expect(Number(lotes.find((item) => item.numeroLote === loteA)?.saldoAtual)).toBe(0);
  expect(Number(lotes.find((item) => item.numeroLote === loteB)?.saldoAtual)).toBe(3);
  const detalhes = itens(await api(page, `/movimentacao-estoque-lote?movimentacaoEstoqueId=${saidaId}&limite=20`));
  expect(detalhes).toHaveLength(2);
  expect(detalhes.map((item) => Number(item.quantidade)).sort()).toEqual([2, 2]);

  await estornar(page, saidaId);
  estoque = itens(await api(page, `/produto-estoque?produtoId=${produtoId}&limite=20`));
  expect(Number(estoque[0].saldoAtual)).toBe(7);
  lotes = itens(await api(page, `/produto-lote?produtoId=${produtoId}&limite=20`));
  expect(Number(lotes.find((item) => item.numeroLote === loteA)?.saldoAtual)).toBe(2);
  expect(Number(lotes.find((item) => item.numeroLote === loteB)?.saldoAtual)).toBe(5);

  const insuficiente = await saida(page, nome, "99");
  expect(insuficiente.status).toBe(409);
  expect(insuficiente.corpo.codigo).toBe("estoque_lote_insuficiente");
  estoque = itens(await api(page, `/produto-estoque?produtoId=${produtoId}&limite=20`));
  expect(Number(estoque[0].saldoAtual)).toBe(7);
  const alertas = (await api(page, "/estoque/alertas")).data;
  expect(alertas.estoqueBaixo.itens.some((item: Json) => item.produtoId === produtoId)).toBe(true);

  await trocarArea(page, "ODONTOLOGIA");
  expect(itens(await api(page, `/produto-estoque?produtoId=${produtoId}&limite=20`, {}, "ODONTOLOGIA"))).toHaveLength(0);
  expect(itens(await api(page, `/produto-lote?produtoId=${produtoId}&limite=20`, {}, "ODONTOLOGIA"))).toHaveLength(0);
  expect(itens(await api(page, `/movimentacoes-estoque?produtoId=${produtoId}&limite=100`, {}, "ODONTOLOGIA"))).toHaveLength(0);
});
