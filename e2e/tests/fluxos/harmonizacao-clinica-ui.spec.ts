import { expect, test, type Page } from "@playwright/test";
import { stat } from "node:fs/promises";

type Json = Record<string, any>;
const itens = (valor: Json | Json[]) => (Array.isArray(valor) ? valor : valor.itens || valor.data?.itens || []) as Json[];
const producoes = (valor: Json) => (valor.producoes || valor.data?.producoes || []) as Json[];

async function login(page: Page) {
  await page.goto("/login");
  await page.getByRole("textbox", { name: "E-mail", exact: true }).fill(process.env.E2E_ADMIN_EMAIL || "");
  await page.getByLabel("Senha", { exact: true }).fill(process.env.E2E_ADMIN_SENHA || "");
  await page.getByRole("button", { name: /entrar/i }).click();
  await page.waitForURL("**/dashboard");
  await page.evaluate(() => localStorage.setItem("@MarcellaERP:area-ativa", "HARMONIZACAO"));
  await page.reload();
  await expect(page.locator("label.app-environment-selector select")).toHaveValue("HARMONIZACAO");
}

async function api(page: Page, method: string, rota: string, body?: unknown) {
  const resposta = await page.evaluate(async ({ method, rota, body }) => {
    const chave = Object.keys(localStorage).find((item) => item.toLowerCase().includes("token")) || "@MarcellaERP:token";
    const http = await fetch(`http://localhost:3333/api${rota}`, { method, headers: { Authorization: `Bearer ${localStorage.getItem(chave)}`, "X-MarcellaERP-Area": "HARMONIZACAO", ...(body === undefined ? {} : { "Content-Type": "application/json" }) }, body: body === undefined ? undefined : JSON.stringify(body) });
    return { ok: http.ok, status: http.status, data: await http.json().catch(() => ({})) };
  }, { method, rota, body });
  if (!resposta.ok) throw new Error(`${method} ${rota}: ${resposta.status} ${JSON.stringify(resposta.data)}`);
  return resposta.data as Json;
}

test("Harmonizacao finaliza, consome, baixa PDF e cancela evolucao pela UI", async ({ page }) => {
  test.setTimeout(300_000);
  page.setDefaultTimeout(20_000);
  const id = Date.now();
  const nomeProduto = `E2E Insumo Harm ${id}`;
  const nomeProcedimento = `E2E 000 Procedimento Harm ${id}`;
  const titulo = `E2E Evolucao Harm ${id}`;
  await login(page);

  const categoria = itens(await api(page, "GET", "/categorias-produtos?limite=100"))[0];
  const unidade = itens(await api(page, "GET", "/unidades-medida?limite=100"))[0];
  const produto = await api(page, "POST", "/produtos", { nome: nomeProduto, codigoInterno: `E2EH${id}`, categoriaId: categoria.id, unidadeMedidaId: unidade.id, custoUnitario: 0, estoqueAtual: 0, estoqueMinimo: 1, controlaValidade: true, ativo: true });
  const produtoId = produto.item.id as string;
  await api(page, "POST", "/movimentacoes-estoque/acoes/registrar-entrada", { produtoId, quantidade: 2, custoUnitario: 100, numeroLote: `E2E-HA-${id}`, dataValidade: "2026-09-01" });
  await api(page, "POST", "/movimentacoes-estoque/acoes/registrar-entrada", { produtoId, quantidade: 5, custoUnitario: 120, numeroLote: `E2E-HB-${id}`, dataValidade: "2026-10-01" });

  const categoriaProcedimento = "Preenchimento";
  const procedimento = await api(page, "POST", "/procedimentos", { nome: nomeProcedimento, categoria: categoriaProcedimento, descricao: "E2E Harmonizacao", valorPadrao: 100, custoEstimado: 0, tipoRepasseProfissional: "PERCENTUAL", percentualRepasseProfissional: 10, valorFixoRepasseProfissional: null, baseCalculoRepasseProfissional: "VALOR_COBRADO", duracaoMinutos: 30, prazoRetornoDias: null, controlaEstoque: true, ativo: true });
  const procedimentoId = (procedimento.item || procedimento.data || procedimento).id as string;
  await api(page, "PUT", `/procedimentos/${procedimentoId}/insumos`, { itens: [{ produtoId, quantidadePrevista: 4, ativo: true }] });
  const paciente = await api(page, "POST", "/pacientes", { nome: `E2E Paciente Harm ${id}`, telefone: `619${String(id).slice(-8)}` });
  const pacienteId = (paciente.paciente || paciente.item || paciente.data || paciente).id as string;

  await page.goto(`/pacientes/${pacienteId}`);
  await page.getByRole("button", { name: "Prontuário", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Evolução clínica", exact: true })).toBeVisible();
  await page.getByLabel("Tipo de registro").selectOption("PROCEDIMENTO");
  const respostaBusca = page.waitForResponse(
    (resposta) =>
      resposta.url().includes("/api/procedimentos") &&
      resposta.url().includes("busca="),
  );
  await page.getByPlaceholder("Digite para buscar o procedimento").fill(nomeProcedimento);
  const httpBusca = await respostaBusca;
  expect(httpBusca.status(), await httpBusca.text()).toBe(200);
  expect(itens(await httpBusca.json()).some((item) => item.id === procedimentoId)).toBe(true);
  await expect.poll(() =>
    page.locator("#evolucao-procedimentos-opcoes option").evaluateAll(
      (opcoes, nome) => opcoes.filter((opcao) => (opcao as HTMLOptionElement).value === nome).length,
      nomeProcedimento,
    ),
  ).toBe(1);
  await page.getByLabel(/Quantidade realizada/i).fill("1");
  await page.getByPlaceholder("Ex.: Avaliação inicial").fill(titulo);
  await page.getByPlaceholder(/Descreva a avalia/i).fill("E2E procedimento estruturado finalizado pela interface");
  await page.getByRole("button", { name: "Salvar rascunho", exact: true }).click();
  const artigo = page.locator("article.evolucao-v2__registro").filter({ hasText: titulo });
  await expect(artigo).toBeVisible();
  page.once("dialog", (dialog) => dialog.accept());
  await artigo.getByRole("button", { name: "Finalizar", exact: true }).click();
  await expect(artigo).toContainText("Finalizada", { timeout: 30_000 });

  let estoque = itens(await api(page, "GET", `/produto-estoque?produtoId=${produtoId}&limite=20`));
  expect(Number(estoque[0].saldoAtual)).toBe(3);
  const consumos = itens(await api(page, "GET", `/movimentacoes-estoque?produtoId=${produtoId}&tipoMovimentacao=CONSUMO&limite=100`));
  expect(consumos).toHaveLength(1);
  const producoesAtuais = producoes(await api(page, "GET", `/producao-profissional?origem=HARMONIZACAO_EVOLUCAO&busca=${encodeURIComponent(nomeProcedimento)}&limite=100`));
  const producao = producoesAtuais.find((item) => item.procedimentoId === procedimentoId);
  expect(producao).toMatchObject({
    areaSistema: "HARMONIZACAO",
    procedimentoId,
    origem: "HARMONIZACAO_EVOLUCAO",
    statusRepasse: "PREVISTO",
  });
  expect(Number(producao.valorCobrado)).toBe(100);
  expect(Number(producao.valorRepasse)).toBe(10);

  const contas = itens(await api(page, "GET", `/pacientes/${pacienteId}/contas-receber`));
  const conta = contas.find((item) => item.descricao?.includes(producao.origemRegistroId));
  expect(conta).toMatchObject({ status: "PENDENTE" });
  expect(Number(conta.valorTotal)).toBe(100);

  const repeticao = await page.evaluate(async (evolucaoId) => {
    const chave = Object.keys(localStorage).find((item) => item.toLowerCase().includes("token")) || "@MarcellaERP:token";
    const resposta = await fetch(`http://localhost:3333/api/evolucoes/${evolucaoId}/finalizar`, { method: "POST", headers: { Authorization: `Bearer ${localStorage.getItem(chave)}`, "X-MarcellaERP-Area": "HARMONIZACAO" } });
    return resposta.status;
  }, producao.origemRegistroId);
  expect(repeticao).toBe(409);
  expect(producoes(await api(page, "GET", `/producao-profissional?origem=HARMONIZACAO_EVOLUCAO&busca=${encodeURIComponent(nomeProcedimento)}&limite=100`)).filter((item) => item.procedimentoId === procedimentoId)).toHaveLength(1);
  expect(itens(await api(page, "GET", `/pacientes/${pacienteId}/contas-receber`)).filter((item) => item.descricao?.includes(producao.origemRegistroId))).toHaveLength(1);
  expect(itens(await api(page, "GET", `/movimentacoes-estoque?produtoId=${produtoId}&tipoMovimentacao=CONSUMO&limite=100`))).toHaveLength(1);

  const produtoSemSaldo = await api(page, "POST", "/produtos", { nome: `E2E Insumo Sem Saldo ${id}`, codigoInterno: `E2EHS${id}`, categoriaId: categoria.id, unidadeMedidaId: unidade.id, custoUnitario: 0, estoqueAtual: 0, estoqueMinimo: 1, controlaValidade: true, ativo: true });
  const produtoSemSaldoId = produtoSemSaldo.item.id as string;
  const procedimentoRollbackResposta = await api(page, "POST", "/procedimentos", { nome: `E2E Procedimento Rollback ${id}`, categoria: categoriaProcedimento, descricao: "E2E rollback transacional", valorPadrao: 80, custoEstimado: 0, tipoRepasseProfissional: "NENHUM", percentualRepasseProfissional: null, valorFixoRepasseProfissional: null, baseCalculoRepasseProfissional: "VALOR_COBRADO", duracaoMinutos: 30, controlaEstoque: true, ativo: true });
  const procedimentoRollbackId = (procedimentoRollbackResposta.item || procedimentoRollbackResposta).id as string;
  await api(page, "PUT", `/procedimentos/${procedimentoRollbackId}/insumos`, { itens: [{ produtoId, quantidadePrevista: 1, ativo: true }, { produtoId: produtoSemSaldoId, quantidadePrevista: 1, ativo: true }] });
  const tituloRollback = `E2E Evolucao Rollback ${id}`;
  const evolucaoRollbackResposta = await api(page, "POST", `/pacientes/${pacienteId}/evolucoes`, { tipo: "PROCEDIMENTO", procedimentoId: procedimentoRollbackId, quantidadeRealizada: 1, titulo: tituloRollback, descricao: "E2E deve reverter financeiro producao e estoque" });
  const evolucaoRollbackId = (evolucaoRollbackResposta.evolucao || evolucaoRollbackResposta.item || evolucaoRollbackResposta).id as string;
  await page.reload();
  await page.getByRole("button", { name: /Prontu.rio/i }).click();
  const artigoRollback = page.locator("article.evolucao-v2__registro").filter({ hasText: tituloRollback });
  page.once("dialog", (dialog) => dialog.accept());
  const respostaRollback = page.waitForResponse((resposta) => resposta.url().includes("/evolucoes/") && resposta.url().endsWith("/finalizar") && resposta.request().method() === "POST");
  await artigoRollback.getByRole("button", { name: "Finalizar", exact: true }).click();
  expect((await respostaRollback).status()).toBe(404);
  await expect(artigoRollback).toContainText("Rascunho");
  expect(producoes(await api(page, "GET", `/producao-profissional?origem=HARMONIZACAO_EVOLUCAO&busca=${encodeURIComponent(`E2E Procedimento Rollback ${id}`)}&limite=100`))).toHaveLength(0);
  expect(itens(await api(page, "GET", `/pacientes/${pacienteId}/contas-receber`)).filter((item) => item.descricao?.includes(evolucaoRollbackId))).toHaveLength(0);
  expect(Number(itens(await api(page, "GET", `/produto-estoque?produtoId=${produtoId}&limite=20`))[0].saldoAtual)).toBe(3);

  const downloadPromise = page.waitForEvent("download");
  await artigo.getByRole("button", { name: "Baixar PDF", exact: true }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename().toLowerCase()).toMatch(/\.pdf$/);
  expect((await stat((await download.path())!)).size).toBeGreaterThan(0);

  page.on("dialog", async (dialog) => dialog.type() === "prompt" ? dialog.accept("Cancelamento E2E Harmonizacao") : dialog.accept());
  await artigo.getByRole("button", { name: "Cancelar", exact: true }).click();
  await expect(artigo).toContainText("Cancelada", { timeout: 30_000 });
  estoque = itens(await api(page, "GET", `/produto-estoque?produtoId=${produtoId}&limite=20`));
  expect(Number(estoque[0].saldoAtual)).toBe(7);
  const lotes = itens(await api(page, "GET", `/produto-lote?produtoId=${produtoId}&limite=20`));
  expect(lotes.map((item) => Number(item.saldoAtual)).sort()).toEqual([2, 5]);
  const movimentos = itens(await api(page, "GET", `/movimentacoes-estoque?produtoId=${produtoId}&limite=100`));
  expect(movimentos.filter((item) => item.tipoMovimentacao === "ESTORNO")).toHaveLength(1);
  const producoesCanceladas = producoes(await api(page, "GET", `/producao-profissional?origem=HARMONIZACAO_EVOLUCAO&busca=${encodeURIComponent(nomeProcedimento)}&limite=100`));
  expect(producoesCanceladas.find((item) => item.id === producao.id)?.statusRepasse).toBe("CANCELADO");
  const contasCanceladas = itens(await api(page, "GET", `/pacientes/${pacienteId}/contas-receber`));
  expect(contasCanceladas.find((item) => item.id === conta.id)?.status).toBe("CANCELADA");
});
