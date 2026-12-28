import { test, expect } from '@playwright/test';

test('Caixa separado em /pdv usa o mesmo catálogo do site', async ({ page }) => {
  await page.goto('/pdv');
  await expect(page.getByRole('heading', { name: 'Frente de Caixa' })).toBeVisible();
  await expect(page.getByText('Voltar para a Loja')).toHaveCount(0);
  await page.getByLabel('E-mail').fill('caixa@depositoconstruir.com.br');
  await page.getByLabel('Senha').fill('Caixa@123');
  await page.getByRole('button', { name: 'Entrar no caixa' }).click();
  await expect(page.getByPlaceholder(/Bipe o código/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Painel', exact: true })).toHaveCount(0);
  const site = await (await page.request.get('/api/public/products?limit=1')).json();
  const pdv = await (await page.request.get('/api/pdv/products/search?q=')).json();
  console.log('site', site.total, 'caixa', pdv.items.length);
  expect(pdv.items.length).toBeGreaterThanOrEqual(site.total);

  // venda no caixa baixa o estoque que o site mostra
  const item = pdv.items.find((p: any) => p.available_stock > 5);
  const stock = async () => (await (await page.request.get(`/api/public/products/${item.id}`)).json()).product.available_stock;
  const before = await stock();
  const current = await (await page.request.get('/api/pdv/register/current')).json();
  if (!current.register) await page.request.post('/api/pdv/register/open', { headers: { 'X-Requested-With': 'XMLHttpRequest' }, data: { initial_cents: 10000 } });
  const sale = await page.request.post('/api/pdv/sales', {
    headers: { 'Idempotency-Key': `sync-${Date.now()}`, 'X-Requested-With': 'XMLHttpRequest' },
    data: { status: 'concluida', items: [{ product_id: item.id, qty: 2 }], payments: [{ method: 'dinheiro', amount_cents: item.effective_price_cents * 2 }] },
  });
  expect(sale.ok(), await sale.text()).toBeTruthy();
  expect(await stock()).toBe(before - 2);
});

test('Caixa oferece instalação no computador', async ({ page }) => {
  await page.goto('/pdv');
  await page.getByLabel('E-mail').fill('caixa@depositoconstruir.com.br');
  await page.getByLabel('Senha').fill('Caixa@123');
  await page.getByRole('button', { name: 'Entrar no caixa' }).click();
  await expect(page.getByRole('button', { name: 'Baixar caixa' })).toBeVisible();
  await page.getByRole('button', { name: 'Baixar caixa' }).click();
  const senha = page.getByLabel('Digite sua senha para baixar');
  await senha.fill('errada');
  await page.getByRole('button', { name: 'Liberar download' }).click();
  await expect(page.getByRole('dialog').getByRole('alert')).toBeVisible();
  await senha.fill('Caixa@123');
  await page.getByRole('button', { name: 'Liberar download' }).click();
  await expect(page.getByText(/precisa de conexão com o servidor/)).toBeVisible();
  const manifest = await (await page.request.get('/pdv.webmanifest')).json();
  expect(manifest.start_url).toBe('/pdv');
  for (const icon of manifest.icons) expect((await page.request.get(icon.src)).headers()['content-type']).toBe('image/png');
  const cdp = await page.context().newCDPSession(page);
  await page.waitForTimeout(1000);
  const { installabilityErrors } = await cdp.send('Page.getInstallabilityErrors');
  console.log('instalacao', JSON.stringify(installabilityErrors));
});
