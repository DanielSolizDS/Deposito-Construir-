import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem("construir_lgpd_consent", '{"essential":true}'),
  );
});
for (const width of [360, 390, 768, 1024, 1366, 1920]) {
  test(`Início e calculadoras acessíveis em ${width}px`, async ({
    page,
  }, testInfo) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.setViewportSize({ width, height: 768 });
    await page.goto("/");
    await expect(
      page.getByRole("heading", { name: "SUA OBRA, nossa solução." }),
    ).toBeVisible();
    const choices = page.getByRole("navigation", {
      name: "O que você deseja fazer?",
    });
    await expect(choices.getByRole("link")).toHaveCount(4);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    if (width === 1366)
      await page.screenshot({
        path: testInfo.outputPath("inicio-1366.png"),
        fullPage: true,
      });
    if (width >= 1366)
      expect(
        (await choices.boundingBox())!.y +
          (await choices.boundingBox())!.height,
      ).toBeLessThanOrEqual(768);
    await choices.getByRole("link", { name: /Calcular materiais/ }).click();
    await expect(page).toHaveURL(/\/calculadoras$/);
    await page.getByLabel("Comprimento / altura (m)").fill("4");
    await page.getByLabel("Largura (m)").fill("3");
    await expect(page.getByRole("status").first()).toContainText("13,2");
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page
      .getByRole("button", { name: "Solicitar orçamento", exact: true })
      .click();
    await expect(page).toHaveURL(/\/orcamento$/);
    await expect(page.locator("textarea").first()).toHaveValue(/13,2 m²/);
    expect(errors).toEqual([]);
  });
}

test("Auditoria automática de acessibilidade na inicial", async ({ page }) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "SUA OBRA, nossa solução." }),
  ).toBeVisible();
  const result = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(
    result.violations.map((v) => ({
      id: v.id,
      impact: v.impact,
      nodes: v.nodes.map((n) => n.target),
    })),
  ).toEqual([]);
});

test("Produto calculado entra no carrinho e compra de teste conclui online", async ({
  page,
}) => {
  await page.goto("/calculadoras");
  await page
    .getByRole("button", { name: "Areia e brita", exact: true })
    .click();
  await page.getByLabel("Comprimento / altura (m)").fill("2");
  await page.getByLabel("Largura (m)").fill("2");
  await page.getByLabel("Espessura (cm)").fill("25");
  await page.getByLabel("Pesquisar por nome ou SKU").fill("ARE-0001");
  await page
    .getByLabel("Produto", { exact: true })
    .selectOption({ label: "Areia Lavada Média (Metro Cúbico) · m³" });
  await page
    .getByRole("button", { name: "Adicionar ao carrinho", exact: true })
    .click();
  await expect(
    page
      .getByText("Areia Lavada Média (Metro Cúbico)", { exact: true })
      .first(),
  ).toBeVisible();
  await page.goto("/checkout");
  await expect(
    page
      .getByText("Areia Lavada Média (Metro Cúbico)", { exact: true })
      .first(),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Continuar para Identificação" })
    .click();
  const inputs = page.locator("main input");
  await inputs.nth(0).fill("Cliente Teste Interface");
  await inputs.nth(1).fill("52998224725");
  await inputs.nth(2).fill("11988887777");
  await inputs.nth(3).fill("interface@example.com");
  await page.getByRole("button", { name: "Continuar para Entrega" }).click();
  await page.getByRole("button", { name: /Retirar na Loja/ }).click();
  await page.getByRole("button", { name: "Continuar para Pagamento" }).click();
  await page.getByRole("button", { name: "Finalizar Pedido" }).click();
  await expect(page.getByText(/DC-[A-F0-9]{16}/).first()).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Simular confirmação (teste)" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Simular confirmação (teste)" })
    .click();
  await expect(
    page.getByText("Pagamento Aprovado", { exact: true }),
  ).toBeVisible();
});

test("Dashboard escuro carrega dados de loja e PDV após autenticação", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/admin/login");
  await page
    .locator('input[type="email"]')
    .fill("admin@depositoconstruir.com.br");
  await page.locator('input[type="password"]').fill("Admin@123");
  await page.getByRole("button", { name: /Entrar/i }).click();
  await expect(
    page.getByRole("heading", { name: "Visão geral da operação" }),
  ).toBeVisible();
  await expect(page.locator(".admin-dark")).toBeVisible();
  await page.getByRole("button", { name: "7d", exact: true }).click();
  await expect(
    page.getByRole("heading", {
      name: "Recebimentos no período por pagamento",
    }),
  ).toBeVisible();
  expect(errors).toEqual([]);
});
