import { expect, test, type Page } from "@playwright/test";

async function login(page: Page) {
  await page.goto("/login");
  await page.getByRole("textbox", { name: "E-mail", exact: true }).fill(process.env.E2E_ADMIN_EMAIL || "");
  await page.getByLabel("Senha", { exact: true }).fill(process.env.E2E_ADMIN_SENHA || "");
  await page.getByRole("button", { name: /entrar/i }).click();
  await page.waitForURL("**/dashboard");
}

test("configuracao de insumos acompanha a area ativa", async ({ page }) => {
  await login(page);
  const seletorArea = page.locator("label.app-environment-selector select");
  const opcoesPorArea: Record<string, string[]> = {};

  for (const area of ["HARMONIZACAO", "ODONTOLOGIA"] as const) {
    await seletorArea.selectOption(area);
    await page.goto("/procedimentos");
    await expect(page.getByText("INSUMOS / CONSUMO DE ESTOQUE", { exact: true })).toBeVisible();
    const seletorProcedimento = page.locator(".procedimento-insumos > label select");
    await expect(seletorProcedimento).toBeVisible();
    await expect.poll(() => seletorProcedimento.locator("option").count()).toBeGreaterThan(1);
    opcoesPorArea[area] = await seletorProcedimento.locator("option").allTextContents();
    await seletorProcedimento.selectOption({ index: 1 });
    await page.getByRole("button", { name: "Adicionar produto", exact: true }).click();
    await expect(page.locator(".procedimento-insumos__lista select")).toBeVisible();
    await expect(page.getByRole("button", { name: "Salvar insumos", exact: true })).toBeVisible();
  }

  expect(opcoesPorArea.HARMONIZACAO).not.toEqual(opcoesPorArea.ODONTOLOGIA);
});
