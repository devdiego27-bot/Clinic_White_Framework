import { test, expect } from '@playwright/test';

test('ADMIN consegue entrar no MarcellaERP', async ({ page }) => {
  const email = process.env.E2E_ADMIN_EMAIL;
  const senha = process.env.E2E_ADMIN_SENHA;

  if (!email || !senha) {
    throw new Error('Credenciais E2E não foram carregadas.');
  }

  await page.goto('/login');

  await expect(
    page.getByRole('heading', {
      name: 'Bem-vindo ao Marcella ERP',
    }),
  ).toBeVisible();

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

  await expect(page).toHaveURL(
    /\/dashboard(?:[/?#]|$)/,
  );
});

test('login invalido permanece bloqueado e informa erro seguro', async ({ page }) => {
  await page.goto('/login');
  await page.getByRole('textbox', { name: 'E-mail', exact: true }).fill(`e2e-invalido-${Date.now()}@example.invalid`);
  await page.getByLabel('Senha', { exact: true }).fill('senha-incorreta-E2E');
  const resposta = page.waitForResponse((item) => item.url().includes('/api/auth/login') && item.request().method() === 'POST');
  await page.getByRole('button', { name: 'Entrar no sistema', exact: true }).click();
  expect((await resposta).status()).toBe(401);
  await expect(page).toHaveURL(/\/login(?:[/?#]|$)/);
  await expect(page.getByText(/incorretos|n.o foi poss.vel entrar/i)).toBeVisible();
});

test('logout encerra a sessao e impede retorno a rota protegida', async ({ page }) => {
  await page.goto('/login');
  await page.getByRole('textbox', { name: 'E-mail', exact: true }).fill(process.env.E2E_ADMIN_EMAIL || '');
  await page.getByLabel('Senha', { exact: true }).fill(process.env.E2E_ADMIN_SENHA || '');
  await page.getByRole('button', { name: 'Entrar no sistema', exact: true }).click();
  await page.waitForURL('**/dashboard');
  await page.getByRole('button', { name: 'Sair do sistema', exact: true }).click();
  await expect(page).toHaveURL(/\/login(?:[/?#]|$)/);
  await page.goto('/dashboard');
  await expect(page).toHaveURL(/\/login(?:[/?#]|$)/);
});

test('acesso direto sem sessao e bloqueado', async ({ page }) => {
  await page.goto('/dashboard');
  await expect(page).toHaveURL(/\/login(?:[/?#]|$)/);
  await expect(page.getByRole('button', { name: 'Entrar no sistema', exact: true })).toBeVisible();
});
