import { expect, test, type Page } from "@playwright/test";

const emailAdmin = process.env.E2E_ADMIN_EMAIL || "";
const senha = process.env.E2E_ADMIN_SENHA || "";
const [localEmail, dominioEmail] = emailAdmin.split("@");
const emailSegundo = `${localEmail}+tema@${dominioEmail}`;

async function login(page: Page, email: string) {
  await page.goto("/login");
  await page.getByRole("textbox", { name: "E-mail", exact: true }).fill(email);
  await page.getByLabel("Senha", { exact: true }).fill(senha);
  await page.getByRole("button", { name: /entrar/i }).click();
  await page.waitForURL("**/dashboard");
}

async function corAplicada(page: Page) {
  return page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--primary").trim().toUpperCase());
}

async function salvarPreset(page: Page, nome: string) {
  await page.goto("/configuracoes/aparencia");
  await page.getByRole("button", { name: `Usar ${nome}`, exact: true }).click();
  await page.getByRole("button", { name: "Salvar aparência" }).click();
  await page.getByRole("button", { name: "OK" }).click();
}

test("tema pertence ao usuario, persiste no login, na area e permite reset", async ({ page }) => {
  test.setTimeout(120_000);
  await login(page, emailAdmin);
  await salvarPreset(page, "Azul");
  expect(await corAplicada(page)).toBe("#2563EB");
  await page.goto("/dashboard"); expect(await corAplicada(page)).toBe("#2563EB");
  await page.locator("label.app-environment-selector select").selectOption("HARMONIZACAO"); expect(await corAplicada(page)).toBe("#2563EB");
  await page.getByRole("button", { name: /sair do sistema/i }).click();
  await login(page, emailAdmin); expect(await corAplicada(page)).toBe("#2563EB");
  await page.goto("/configuracoes/aparencia"); await page.getByRole("button", { name: "Restaurar padrão" }).click(); await page.getByRole("button", { name: "OK" }).click(); expect(await corAplicada(page)).toBe("#C6A96B");
  await page.getByRole("button", { name: /sair do sistema/i }).click();
  await login(page, emailSegundo); await salvarPreset(page, "Roxo"); expect(await corAplicada(page)).toBe("#7C3AED");
  await page.getByRole("button", { name: /sair do sistema/i }).click();
  await login(page, emailAdmin); expect(await corAplicada(page)).toBe("#C6A96B");
});
