import { expect, test, type Page } from "@playwright/test";

type Perfil = "RECEPCAO" | "PROFISSIONAL" | "FINANCEIRO";
type Credencial = { perfil: Perfil; email: string; senha: string };

async function login(page: Page, email: string, senha: string) {
  await page.goto("/login");
  await page.getByRole("textbox", { name: "E-mail", exact: true }).fill(email);
  await page.getByLabel("Senha", { exact: true }).fill(senha);
  await page.getByRole("button", { name: /entrar/i }).click();
  await page.waitForURL(/\/(dashboard|agenda|producao-repasse)/, { timeout: 30_000 });
}

async function requisicao(page: Page, method: string, rota: string, body?: unknown) {
  return page.evaluate(async ({ method, rota, body }) => {
    const chave = Object.keys(localStorage).find((item) => item.toLowerCase().includes("token")) || "@MarcellaERP:token";
    const resposta = await fetch(`http://localhost:3333/api${rota}`, {
      method,
      headers: { Authorization: `Bearer ${localStorage.getItem(chave)}`, "X-MarcellaERP-Area": "HARMONIZACAO", ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: resposta.status, data: await resposta.json().catch(() => ({})) };
  }, { method, rota, body });
}

test("RECEPCAO, PROFISSIONAL e FINANCEIRO respeitam menus, rotas e backend", async ({ page }) => {
  test.setTimeout(240_000);
  page.setDefaultTimeout(20_000);
  const id = Date.now();
  const senha = "E2ETeste@2026Aa!";
  await login(page, process.env.E2E_ADMIN_EMAIL || "", process.env.E2E_ADMIN_SENHA || "");
  const credenciais: Credencial[] = [];
  for (const perfil of ["RECEPCAO", "PROFISSIONAL", "FINANCEIRO"] as Perfil[]) {
    const email = `e2e.${perfil.toLowerCase()}.${id}@marcellaerp.test`;
    const criado = await requisicao(page, "POST", "/usuarios", {
      nome: `E2E ${perfil} ${id}`,
      email,
      senha,
      perfil,
      profissao: perfil === "PROFISSIONAL" ? "HARMONIZADOR" : perfil === "RECEPCAO" ? "RECEPCIONISTA" : "FINANCEIRO",
      areaInicial: "HARMONIZACAO",
      areasPermitidas: ["HARMONIZACAO"],
      modulosPermitidos: perfil === "PROFISSIONAL" ? ["AGENDA", "PACIENTES", "PRODUCAO_REPASSE", "PROCEDIMENTOS"] : [],
      ativo: true,
    });
    expect(criado.status, JSON.stringify(criado.data)).toBe(201);
    credenciais.push({ perfil, email, senha });
  }
  const paciente = await requisicao(page, "POST", "/pacientes", { nome: `E2E Paciente Perfis ${id}`, telefone: `619${String(id).slice(-8)}` });
  expect(paciente.status).toBe(201);
  const pacienteId = paciente.data.paciente?.id || paciente.data.item?.id || paciente.data.id;

  for (const credencial of credenciais) {
    await page.getByRole("button", { name: /Sair do sistema/i }).click();
    await login(page, credencial.email, credencial.senha);
    await expect(page.locator("aside.main-sidebar")).toContainText(credencial.perfil === "RECEPCAO" ? /Recep..o/i : credencial.perfil === "PROFISSIONAL" ? /Profissional/i : /Financeiro/i);
    await expect(page.locator('aside.main-sidebar a[href="/usuarios"]')).toHaveCount(0);

    if (credencial.perfil === "RECEPCAO") {
      await expect(page).toHaveURL(/\/agenda/);
      await expect(page.locator('aside.main-sidebar a[href="/agenda"]')).toBeVisible();
      await expect(page.locator('aside.main-sidebar a[href="/financeiro"]')).toHaveCount(0);
      const agenda = await requisicao(page, "GET", "/agenda");
      expect(agenda.status, JSON.stringify(agenda.data)).toBe(200);
      expect((await requisicao(page, "GET", "/usuarios")).status).toBe(403);
      expect((await requisicao(page, "POST", "/pacientes", { nome: `E2E Recepcao Acao ${id}` })).status).toBe(201);
    }

    if (credencial.perfil === "PROFISSIONAL") {
      await expect(page).toHaveURL(/\/producao-repasse/);
      await expect(page.locator('aside.main-sidebar a[href="/pacientes"]')).toBeVisible();
      await expect(page.locator('aside.main-sidebar a[href="/financeiro"]')).toHaveCount(0);
      expect((await requisicao(page, "GET", "/pacientes")).status).toBe(200);
      expect((await requisicao(page, "PUT", `/pacientes/${pacienteId}`, { nome: `E2E Paciente Perfis ${id}`, observacoes: `E2E profissional ${id}` })).status).toBe(200);
      expect((await requisicao(page, "GET", "/pacientes/dashboard/geral")).status).toBe(403);
    }

    if (credencial.perfil === "FINANCEIRO") {
      await expect(page).toHaveURL(/\/dashboard/);
      await expect(page.locator('aside.main-sidebar a[href="/financeiro"]')).toBeVisible();
      await expect(page.locator('aside.main-sidebar a[href="/agenda"]')).toHaveCount(0);
      expect((await requisicao(page, "GET", "/financeiro/dashboard")).status).toBe(200);
      expect((await requisicao(page, "POST", "/pacientes", { nome: `E2E Financeiro Proibido ${id}` })).status).toBe(403);
    }

    await page.goto("/usuarios");
    await expect(page).not.toHaveURL(/\/usuarios$/);
  }
});
