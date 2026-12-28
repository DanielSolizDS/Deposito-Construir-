import fs from "node:fs";
import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
const local = "http://127.0.0.1:3108/";
async function setup(page: Page) {
  await page.goto(local);
  await page
    .getByRole("button", { name: "Acesso da loja", exact: true })
    .click();
  await page.getByLabel("Senha da loja", { exact: true }).fill("123456");
  await page.getByRole("button", { name: "Criar acesso e começar" }).click();
  await expect(
    page.getByRole("heading", { name: "Caixa (PDV)", exact: true }),
  ).toBeVisible();
}
// Depois de criada a senha, o aparelho segue liberado ao recarregar.
async function unlock(page: Page) {
  await page.getByRole("button", { name: "Caixa (PDV)", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Caixa (PDV)", exact: true }),
  ).toBeVisible();
}
async function product(page: Page) {
  await page
    .getByRole("button", { name: "Produtos e estoque", exact: true })
    .click();
  await page.getByRole("button", { name: "Novo produto", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Nome do produto").fill("Areia cadastrada pela loja");
  await dialog.getByLabel("SKU / código").fill("ARE-LOCAL");
  await dialog.getByLabel("Unidade", { exact: true }).selectOption("m³");
  await dialog.getByLabel("Estoque", { exact: true }).fill("10");
  await dialog.getByLabel("Preço de venda (R$)", { exact: true }).fill("100");
  await dialog.getByLabel("Custo de compra (R$)", { exact: true }).fill("50");
  await dialog.getByLabel("Permitir quantidade fracionada").check();
  await dialog.getByRole("button", { name: "Salvar produto" }).click();
  await expect(dialog).toHaveCount(0);
}
async function openCash(page: Page) {
  await page.getByRole("button", { name: "Caixa (PDV)", exact: true }).click();
  await page.getByRole("button", { name: "Abrir caixa", exact: true }).click();
  await page.getByLabel("Dinheiro inicial para troco (R$)").fill("100");
  await page.getByRole("button", { name: "Confirmar", exact: true }).click();
  await expect(
    page.getByText(/Caixa aberto · Dinheiro esperado/),
  ).toBeVisible();
}
const read = async (page: Page) =>
  page.evaluate(() =>
    JSON.parse(localStorage.getItem("construir-commerce-v1")!),
  );

test("Loja, carrinho recuperado, pedido, PDV, troco e estoque usam os mesmos dados locais", async ({
  page,
}) => {
  await setup(page);
  await product(page);
  await page.getByRole("button", { name: "Loja", exact: true }).click();
  await page
    .getByRole("button", { name: "Adicionar ao carrinho", exact: true })
    .click();
  await page.getByRole("button", { name: "Abrir carrinho local" }).click();
  await page.getByLabel("Quantidade de Areia cadastrada pela loja").fill("1.5");
  await expect.poll(async () => (await read(page)).cart[0].qty).toBe(1.5);
  await page.reload();
  await page.getByRole("button", { name: "Abrir carrinho local" }).click();
  await expect(
    page.getByLabel("Quantidade de Areia cadastrada pela loja"),
  ).toHaveValue("1.5");
  await page.getByLabel("Seu nome", { exact: true }).fill("Cliente Local");
  await page.getByLabel("Telefone com DDD").fill("11999998888");
  await page.getByRole("button", { name: "Reservar para retirada" }).click();
  await expect
    .poll(async () => (await read(page)).orders[0]?.status)
    .toBe("pendente");
  await unlock(page);
  await openCash(page);
  await page.getByRole("button", { name: "Pedidos", exact: true }).click();
  await page.getByRole("button", { name: "Receber no caixa" }).click();
  await page.getByRole("radio", { name: "PIX já recebido" }).check();
  await page.getByLabel("Valor recebido (R$)").fill("50");
  await page
    .getByRole("button", { name: "Dividir pagamento / adicionar parcela" })
    .click();
  await expect.poll(async () => (await read(page)).pdvPayments.length).toBe(1);
  await page.reload();
  await unlock(page);
  await expect(page.getByText("PIX confirmado: R$ 50,00")).toBeVisible();
  await page.getByLabel("Valor recebido (R$)").fill("150");
  await page
    .getByRole("button", { name: "Concluir venda e calcular troco" })
    .click();
  await expect(page.getByRole("dialog")).toContainText("Troco:");
  await expect(page.getByRole("dialog")).toContainText("50,00");
  const data = await read(page);
  expect(data.products[0].stock).toBe(8.5);
  expect(data.orders[0].status).toBe("concluida");
  expect(data.orders[0].changeCents).toBe(5000);
  expect(data.cash[0].movements[0].amountCents).toBe(10000);
  expect(JSON.stringify(data)).not.toContain("123456");
});

test("Aplicação abre novamente sem internet e conclui venda local após autenticação da loja", async ({
  page,
  context,
}) => {
  await setup(page);
  await product(page);
  await openCash(page);
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller)
      await new Promise<void>((resolve) =>
        navigator.serviceWorker.addEventListener(
          "controllerchange",
          () => resolve(),
          { once: true },
        ),
      );
  });
  await context.setOffline(true);
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Bloquear", exact: true }),
  ).toBeVisible();
  await unlock(page);
  await page.locator(".local-product-list button").first().click();
  await page
    .getByRole("button", { name: "Concluir venda e calcular troco" })
    .click();
  await expect(page.getByRole("dialog")).toContainText("Venda recebida");
  const data = await read(page);
  expect(data.orders).toHaveLength(1);
  expect(data.orders[0].sync).toBe("pendente");
  expect(data.products[0].stock).toBe(9.5);
});

test("Outro separador recebe alterações do estoque; interface local cabe em celular e mantém contraste", async ({
  page,
  context,
}) => {
  await setup(page);
  await product(page);
  const other = await context.newPage();
  await other.goto(local);
  await expect(
    other.getByRole("heading", { name: "Areia cadastrada pela loja" }),
  ).toBeVisible();
  await openCash(page);
  await page.locator(".local-product-list button").first().click();
  await page
    .getByRole("button", { name: "Concluir venda e calcular troco" })
    .click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(other.getByText("9,5 m³ disponível")).toBeVisible();
  await other.setViewportSize({ width: 390, height: 844 });
  expect(
    await other.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  const accessibility = await new AxeBuilder({ page: other })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  expect(
    accessibility.violations.map((v) => ({
      id: v.id,
      nodes: v.nodes.map((n) => n.target),
    })),
  ).toEqual([]);
});

test("Importa produtos reais da API e envia venda local uma única vez para estoque e financeiro do sistema", async ({
  page,
  request,
}) => {
  const login = await request.post("http://127.0.0.1:3107/api/auth/login", {
    data: { email: "admin@depositoconstruir.com.br", password: "Admin@123" },
  });
  const auth = await login.json();
  const headers = { Authorization: `Bearer ${auth.token}` };
  const current = await (
    await request.get("http://127.0.0.1:3107/api/pdv/register/current", {
      headers,
    })
  ).json();
  if (!current.register)
    await request.post("http://127.0.0.1:3107/api/pdv/register/open", {
      headers,
      data: { initial_cents: 10000 },
    });
  await setup(page);
  await page
    .getByRole("button", { name: "Configurações", exact: true })
    .click();
  await page
    .getByLabel("Endereço HTTPS do servidor")
    .fill("http://127.0.0.1:3107");
  await page.getByRole("button", { name: "Salvar conexão" }).click();
  await page
    .getByLabel("E-mail do sistema")
    .fill("admin@depositoconstruir.com.br");
  await page.getByLabel("Senha do sistema").fill("Admin@123");
  await page.getByRole("button", { name: "Conectar", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page
    .getByRole("button", { name: "Produtos e estoque", exact: true })
    .click();
  await page.getByRole("button", { name: "Importar do sistema" }).click();
  await expect
    .poll(async () => (await read(page)).products.length)
    .toBeGreaterThan(50);
  await openCash(page);
  const list = page.locator(".local-product-list button");
  await list.first().click();
  await page
    .getByRole("button", { name: "Concluir venda e calcular troco" })
    .click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByRole("button", { name: "Fechar comprovante" }).click();
  const sale = (await read(page)).orders[0];
  const serverId = sale.lines[0].serverId;
  const before = await (
    await request.get(`http://127.0.0.1:3107/api/public/products/${serverId}`)
  ).json();
  await page.getByRole("button", { name: "Pedidos", exact: true }).click();
  let loseResponse = true;
  await page.route("http://127.0.0.1:3107/api/pdv/sales", async (route) => {
    if (route.request().method() !== "POST") {
      await route.continue();
      return;
    }
    const response = await route.fetch();
    if (loseResponse) {
      loseResponse = false;
      await route.abort("failed");
    } else await route.fulfill({ response });
  });
  await page.getByRole("button", { name: "Enviar vendas ao sistema" }).click();
  await expect
    .poll(async () => (await read(page)).orders[0].sync)
    .toBe("revisar");
  await page.getByRole("button", { name: "Enviar vendas ao sistema" }).click();
  await expect
    .poll(async () => (await read(page)).orders[0].sync)
    .toBe("confirmado");
  await page.getByRole("button", { name: "Enviar vendas ao sistema" }).click();
  const after = await (
    await request.get(`http://127.0.0.1:3107/api/public/products/${serverId}`)
  ).json();
  expect(after.product.available_stock).toBe(
    before.product.available_stock - sale.lines[0].qty,
  );
  const finance = await (
    await request.get("http://127.0.0.1:3107/api/admin/financial", { headers })
  ).json();
  const stored = (await read(page)).orders[0];
  expect(
    finance.accounts.filter(
      (a: any) => a.ref_type === "pdv_sale" && a.ref_id === stored.serverSaleId,
    ),
  ).toHaveLength(1);
});

test("Comprovante PDF, fechamento e backup restauram o estado financeiro completo", async ({
  page,
}) => {
  await setup(page);
  await product(page);
  await openCash(page);
  await page.locator(".local-product-list button").first().click();
  await page
    .getByRole("button", { name: "Concluir venda e calcular troco" })
    .click();
  await expect(page.getByRole("dialog")).toBeVisible();
  const pdfPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Baixar PDF", exact: true }).click();
  const pdf = await pdfPromise;
  expect(
    fs
      .readFileSync((await pdf.path())!)
      .subarray(0, 5)
      .toString(),
  ).toBe("%PDF-");
  await page.getByRole("button", { name: "Fechar comprovante" }).click();
  await page
    .getByRole("button", { name: "Retirar / adicionar dinheiro" })
    .click();
  await page.getByLabel("Operação", { exact: true }).selectOption("sangria");
  await page.getByLabel("Valor (R$)", { exact: true }).fill("20");
  await page.getByLabel("Motivo", { exact: true }).fill("Retirada para cofre");
  await page.getByRole("button", { name: "Confirmar", exact: true }).click();
  await page.getByRole("button", { name: "Fechar caixa", exact: true }).click();
  await page.getByLabel("Dinheiro contado no caixa (R$)").fill("129");
  await page.getByRole("button", { name: "Confirmar", exact: true }).click();
  await expect
    .poll(async () => (await read(page)).cash[0].differenceCents)
    .toBe(-100);
  await page
    .getByRole("button", { name: "Configurações", exact: true })
    .click();
  const exported = page.waitForEvent("download");
  await page.getByRole("button", { name: "Exportar backup completo" }).click();
  const file = await exported;
  const raw = fs.readFileSync((await file.path())!, "utf8");
  const saved = JSON.parse(raw);
  expect(saved.data.orders).toHaveLength(1);
  await page
    .getByRole("button", { name: "Produtos e estoque", exact: true })
    .click();
  await page.getByRole("button", { name: "Editar", exact: true }).click();
  await page
    .getByRole("dialog")
    .getByLabel("Estoque", { exact: true })
    .fill("12");
  await page.getByRole("button", { name: "Salvar produto" }).click();
  await page
    .getByRole("button", { name: "Configurações", exact: true })
    .click();
  await page.getByLabel("Arquivo para restaurar").setInputFiles({
    name: "backup.json",
    mimeType: "application/json",
    buffer: Buffer.from(raw),
  });
  page.once("dialog", (dialog) => dialog.accept());
  await page
    .getByRole("button", { name: "Restaurar backup", exact: true })
    .click();
  await expect.poll(async () => (await read(page)).products[0].stock).toBe(9.5);
  expect((await read(page)).cash[0].differenceCents).toBe(-100);
});

test("Senha é lembrada ao sair e voltar, e Bloquear volta a pedir", async ({
  page,
}) => {
  await setup(page);
  await page.goto("about:blank");
  await page.goto(local + "#pdv");
  await expect(
    page.getByRole("heading", { name: "Caixa (PDV)", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Bloquear", exact: true }).click();
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Acesso da loja", exact: true }),
  ).toBeVisible();
});

test("Foto enviada no cadastro aparece em Produtos e estoque e no caixa", async ({
  page,
}) => {
  await setup(page);
  await product(page);
  await page.getByRole("button", { name: "Editar", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog
    .getByLabel("Foto do produto")
    .setInputFiles("public/pdv-icon-512.png");
  await dialog.getByRole("button", { name: "Salvar produto" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.locator(".local-stock-name img")).toHaveAttribute(
    "src",
    /^data:image\/jpeg/,
  );
  await page.reload();
  await page.getByRole("button", { name: "Caixa (PDV)", exact: true }).click();
  await expect(page.locator(".pos-tiles img")).toHaveAttribute(
    "src",
    /^data:image\/jpeg/,
  );
});
test("Trocar senha nas configurações passa a exigir a nova", async ({ page }) => {
  await setup(page);
  await page.getByRole("button", { name: "Configurações", exact: true }).click();
  await page.getByLabel("Senha atual").fill("123456");
  await page.getByLabel("Nova senha (6 a 12 números)").fill("654321");
  await page.getByLabel("Repita a nova senha").fill("654321");
  await page.getByRole("button", { name: "Trocar senha" }).click();
  await expect(page.getByText("Senha alterada.")).toBeVisible();
  await page.getByRole("button", { name: "Bloquear" }).click();
  await page.getByRole("button", { name: "Caixa (PDV)", exact: true }).click();
  await page.getByLabel("Senha da loja", { exact: true }).fill("654321");
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("heading", { name: "Caixa (PDV)", exact: true }),
  ).toBeVisible();
});
