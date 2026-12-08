import { expect, test, type Page } from "@playwright/test";
import { stat } from "node:fs/promises";

type Json = Record<string, any>;
const itens = (valor: Json | Json[]) => (Array.isArray(valor) ? valor : valor.itens || valor.data?.itens || []) as Json[];

async function login(page: Page) {
  await page.goto("/login");
  await page.getByRole("textbox", { name: "E-mail", exact: true }).fill(process.env.E2E_ADMIN_EMAIL || "");
  await page.getByLabel("Senha", { exact: true }).fill(process.env.E2E_ADMIN_SENHA || "");
  await page.getByRole("button", { name: /entrar/i }).click();
  await page.waitForURL("**/dashboard");
  await page.locator("label.app-environment-selector select").selectOption("ODONTOLOGIA");
}

async function api(page: Page, method: string, rota: string, body?: unknown) {
  const resposta = await page.evaluate(async ({ method, rota, body }) => {
    const chave = Object.keys(localStorage).find((item) => item.toLowerCase().includes("token")) || "@MarcellaERP:token";
    const http = await fetch(`http://localhost:3333/api${rota}`, { method, headers: { Authorization: `Bearer ${localStorage.getItem(chave)}`, "X-MarcellaERP-Area": "ODONTOLOGIA", ...(body === undefined ? {} : { "Content-Type": "application/json" }) }, body: body === undefined ? undefined : JSON.stringify(body) });
    return { ok: http.ok, status: http.status, data: await http.json().catch(() => ({})) };
  }, { method, rota, body });
  if (!resposta.ok) throw new Error(`${method} ${rota}: ${resposta.status} ${JSON.stringify(resposta.data)}`);
  return resposta.data as Json;
}

test("Odontograma, plano, aceite e PDF persistem pela interface", async ({ page }) => {
  test.setTimeout(300_000);
  page.setDefaultTimeout(20_000);
  const id = Date.now();
  const tituloOdontograma = `E2E Odontograma ${id}`;
  const tituloPlano = `E2E Orcamento ${id}`;
  const nomeProcedimento = `E2E Procedimento Orcamento ${id}`;
  await login(page);

  const paciente = await api(page, "POST", "/pacientes", { nome: `E2E Paciente Orcamento ${id}`, telefone: `619${String(id).slice(-8)}` });
  const pacienteId = (paciente.paciente || paciente.item || paciente).id as string;
  const existentes = itens(await api(page, "GET", "/procedimentos?limite=20"));
  const procedimento = await api(page, "POST", "/procedimentos", {
    nome: nomeProcedimento,
    categoria: String(existentes[0]?.categoria || "Odontologia"),
    descricao: "Procedimento controlado E2E",
    valorPadrao: 250,
    custoEstimado: 0,
    tipoRepasseProfissional: "NENHUM",
    percentualRepasseProfissional: null,
    valorFixoRepasseProfissional: null,
    baseCalculoRepasseProfissional: "VALOR_COBRADO",
    duracaoMinutos: 30,
    controlaEstoque: false,
    ativo: true,
  });
  const procedimentoId = (procedimento.item || procedimento).id as string;

  await page.goto(`/pacientes/${pacienteId}`);
  await page.getByRole("button", { name: /Prontu.rio e odontograma/i }).click();
  await page.getByRole("button", { name: /Criar prontu.rio/i }).click();
  await page.getByPlaceholder(/Avalia..o inicial/i).fill(tituloOdontograma);
  await page.getByRole("button", { name: "Novo odontograma", exact: true }).click();
  await expect(page.getByText(tituloOdontograma, { exact: true })).toBeVisible({ timeout: 30_000 });
  await page.getByRole("button", { name: "Selecionar dente 11", exact: true }).click();
  const editor = page.locator("form.odontologia-formulario").first();
  await editor.getByText(/Condi..o geral/i).locator("..").getByRole("combobox").selectOption({ index: 1 });
  await editor.getByText(/Diagn.stico/i).locator("..").getByRole("textbox").fill(`E2E diagnostico ${id}`);
  await editor.getByRole("button", { name: "Salvar dente", exact: true }).click();
  await expect(page.getByText(/Dente 11 atualizado/i)).toBeVisible({ timeout: 30_000 });
  await page.reload();
  await page.getByRole("button", { name: "Selecionar dente 11", exact: true }).click();
  await expect(page.locator("form.odontologia-formulario textarea").first()).toHaveValue(`E2E diagnostico ${id}`);

  await page.getByRole("button", { name: /Plano de tratamento/i }).click();
  await page.getByRole("button", { name: "Novo plano", exact: true }).click();
  const formularioPlano = page.locator("form.plano-tratamento-formulario").first();
  await formularioPlano.getByText(/T.tulo/, { exact: true }).locator("..").getByRole("textbox").fill(tituloPlano);
  await formularioPlano.getByText("Status", { exact: true }).locator("..").getByRole("combobox").selectOption("APROVADO");
  await formularioPlano.getByRole("button", { name: "Criar plano", exact: true }).click();
  await expect(page.getByText(tituloPlano, { exact: true }).first()).toBeVisible({ timeout: 30_000 });

  const formularioItem = page.locator("form.plano-tratamento-formulario--item");
  await formularioItem.getByText("Procedimento", { exact: true }).locator("..").getByRole("combobox").selectOption(procedimentoId);
  await formularioItem.getByRole("button", { name: "Adicionar procedimento", exact: true }).click();
  await expect(page.getByText(nomeProcedimento, { exact: true })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText(/R\$\s*250,00/).first()).toBeVisible();

  const aceite = page.locator("form.plano-tratamento-aceite");
  await aceite.getByText("Nome do paciente", { exact: true }).locator("..").getByRole("textbox").fill(`Paciente E2E ${id}`);
  await aceite.getByRole("checkbox").check();
  page.once("dialog", (dialog) => dialog.accept());
  await aceite.getByRole("button", { name: "Registrar aceite do paciente", exact: true }).click();
  await expect(page.getByRole("heading", { name: /Aceite do paciente registrado/i })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("button", { name: "Registrar aceite do paciente", exact: true })).toHaveCount(0);

  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Baixar PDF", exact: true }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename().toLowerCase()).toMatch(/\.pdf$/);
  expect((await stat((await download.path())!)).size).toBeGreaterThan(0);
});
