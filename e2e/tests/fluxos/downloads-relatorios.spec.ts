import { expect, test, type Download, type Page } from "@playwright/test";
import { stat } from "node:fs/promises";
import path from "node:path";

async function login(page: Page) {
  await page.goto("/login");
  await page.getByRole("textbox", { name: "E-mail", exact: true }).fill(process.env.E2E_ADMIN_EMAIL || "");
  await page.getByLabel("Senha", { exact: true }).fill(process.env.E2E_ADMIN_SENHA || "");
  await page.getByRole("button", { name: /entrar/i }).click();
  await page.waitForURL("**/dashboard");
}

async function validar(download: Download, extensao: string) {
  const nome = download.suggestedFilename();
  expect(path.extname(nome).toLowerCase()).toBe(extensao);
  const arquivo = await download.path();
  expect(arquivo).toBeTruthy();
  expect((await stat(arquivo!)).size).toBeGreaterThan(0);
}

test("relatorios gerenciais geram downloads PDF e Excel reais", async ({ page }) => {
  test.setTimeout(120_000);
  await login(page);
  await page.goto("/relatorios");
  await expect(page.getByRole("heading", { name: /Relat.rios Gerenciais/i })).toBeVisible();

  const pdf = page.waitForEvent("download");
  await page.getByRole("button", { name: /Exportar PDF/i }).click();
  await validar(await pdf, ".pdf");

  const excel = page.waitForEvent("download");
  await page.getByRole("button", { name: /Exportar Excel/i }).click();
  await validar(await excel, ".xlsx");
});
