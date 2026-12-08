import { expect, test, type Page } from "@playwright/test";

type Json = Record<string, any>;

function dataHoraLocal(data: Date) {
  const local = new Date(data.getTime() - data.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

async function login(page: Page) {
  await page.goto("/login");
  await page.getByRole("textbox", { name: "E-mail", exact: true }).fill(process.env.E2E_ADMIN_EMAIL || "");
  await page.getByLabel("Senha", { exact: true }).fill(process.env.E2E_ADMIN_SENHA || "");
  await page.getByRole("button", { name: /entrar/i }).click();
  await page.waitForURL("**/dashboard");
  await page.locator("label.app-environment-selector select").selectOption("HARMONIZACAO");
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

test("Agenda da Harmonizacao cria, reagenda, abre paciente e cancela pela interface", async ({ page }) => {
  test.setTimeout(180_000);
  page.setDefaultTimeout(20_000);
  const id = Date.now();
  const titulo = `E2E Agenda Harm ${id}`;
  const tituloAtualizado = `${titulo} Reagendado`;
  await login(page);
  const paciente = await api(page, "POST", "/pacientes", { nome: `E2E Paciente Agenda Harm ${id}`, telefone: `619${String(id).slice(-8)}` });
  const pacienteId = (paciente.paciente || paciente.item || paciente).id as string;

  const inicio = new Date();
  inicio.setDate(inicio.getDate() + 1);
  inicio.setHours(8, 0, 0, 0);
  inicio.setMinutes(Number(id % 570));
  const fim = new Date(inicio.getTime() + 30 * 60_000);

  await page.goto("/agenda");
  await page.getByRole("button", { name: "Novo agendamento", exact: true }).click();
  const modal = page.locator(".agenda-modal");
  await modal.getByText(/Paciente \*/).locator("..").getByRole("combobox").selectOption(pacienteId);
  await modal.getByPlaceholder(/Avalia..o facial/i).fill(titulo);
  await modal.getByPlaceholder(/Toxina botul.nica/i).fill(`Procedimento E2E ${id}`);
  const datas = modal.locator('input[type="datetime-local"]');
  await datas.nth(0).fill(dataHoraLocal(inicio));
  await datas.nth(1).fill(dataHoraLocal(fim));
  await modal.getByRole("button", { name: "Agendar", exact: true }).click();
  await expect(modal).toBeHidden({ timeout: 30_000 });

  await page.locator(".fc-event").filter({ hasText: titulo }).first().evaluate((elemento: HTMLElement) => elemento.click());
  await expect(modal.getByRole("heading", { name: "Editar agendamento" })).toBeVisible();
  await modal.getByPlaceholder(/Avalia..o facial/i).fill(tituloAtualizado);
  const novoInicio = new Date(inicio.getTime() + 15 * 60_000);
  const novoFim = new Date(fim.getTime() + 15 * 60_000);
  await datas.nth(0).fill(dataHoraLocal(novoInicio));
  await datas.nth(1).fill(dataHoraLocal(novoFim));
  await modal.getByRole("button", { name: "Atualizar", exact: true }).click();
  await expect(modal).toBeHidden({ timeout: 30_000 });

  await page.locator(".fc-event").filter({ hasText: tituloAtualizado }).first().evaluate((elemento: HTMLElement) => elemento.click());
  await modal.getByRole("link", { name: "Abrir paciente", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/pacientes/${pacienteId}`));
  await page.goto("/agenda");
  await page.locator(".fc-event").filter({ hasText: tituloAtualizado }).first().evaluate((elemento: HTMLElement) => elemento.click());
  page.once("dialog", (dialog) => dialog.accept("Cancelamento E2E Agenda Harmonizacao"));
  await modal.getByRole("button", { name: "Cancelar", exact: true }).click();
  await expect(page.getByText(/Agendamento alterado para cancelado/i)).toBeVisible({ timeout: 30_000 });

  await page.locator("label.app-environment-selector select").selectOption("ODONTOLOGIA");
  await expect(page.getByText(tituloAtualizado, { exact: false })).toHaveCount(0);
});
