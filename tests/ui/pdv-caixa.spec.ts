import { test, expect } from '@playwright/test';

test('Caixa: abrir, bipar, receber em dinheiro, pausar e fechar', async ({ page }) => {
  await page.goto('/admin/login');
  await page.locator('input[type="email"]').fill('caixa@depositoconstruir.com.br');
  await page.locator('input[type="password"]').fill('Caixa@123');
  await page.locator('button[type="submit"]').click();
  await page.waitForURL((url) => !url.pathname.endsWith('/login'));
  await page.goto('/admin/pdv');

  // outro cenário pode ter deixado o turno aberto
  const abrir = page.getByRole('button', { name: 'Confirmar Abertura de Caixa' });
  await expect(abrir.or(page.getByText(/Caixa #\d+ Aberto/)).first()).toBeVisible();
  if (await abrir.isVisible()) await abrir.click();
  await expect(page.getByText(/Caixa #\d+ Aberto/)).toBeVisible();

  const { items } = await (await page.request.get('/api/pdv/products/search?q=')).json();
  const product = items.find((p: any) => p.available_stock > 5 && p.barcode);
  const search = page.getByPlaceholder(/Bipe o código/);

  // termo genérico não adiciona item sozinho
  await search.fill('a');
  await search.press('Enter');
  await expect(page.getByRole('alert')).toContainText('combinam');
  await expect(page.getByText(/Caixa livre/)).toBeVisible();

  await search.fill(`2*${product.barcode}`);
  await search.press('Enter');
  await expect(page.getByText(`1. ${product.name}`)).toBeVisible();

  // F5 pausa a venda que está no cupom
  await page.keyboard.press('F5');
  await expect(page.getByRole('heading', { name: /Comprovante|Venda/ }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Fechar janela' }).click();

  await search.fill(product.barcode);
  await search.press('Enter');
  await expect(page.getByText(`1. ${product.name}`)).toBeVisible();
  await page.keyboard.press('F10');
  const value = page.getByPlaceholder(/Valor recebido/);
  await expect(value).toBeFocused();
  await value.fill('5000.00');
  await value.press('Enter');
  await expect(page.getByText(/TROCO/i).first()).toBeVisible();
  await page.getByRole('button', { name: 'Fechar janela' }).click();

  await page.getByRole('button', { name: 'Fechar Caixa' }).click();
  const counted = page.locator('[role="dialog"] input');
  await expect(counted).toHaveValue('');
  await counted.fill('200.00');
  await page.getByRole('button', { name: /Encerrar Turno/ }).click();
  await expect(page.getByText(/Diferença/).first()).toBeVisible();
});
