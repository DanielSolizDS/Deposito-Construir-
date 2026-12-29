import assert from "node:assert/strict";
import test from "node:test";
import { emptyLocalData } from "../src/local/commerce.ts";
import { parseNumber, parseProducts, templateSheets } from "../src/local/productSheet.ts";
import { buildXlsx } from "../src/utils/xlsx.ts";
import { readXlsx } from "../src/utils/readXlsx.ts";

const filled = async (rows: (string | number | null)[][]) => {
  const sheets = templateSheets([]);
  sheets[0].rows.push(...rows);
  return readXlsx(buildXlsx(sheets));
};

test("números no formato brasileiro", () => {
  assert.equal(parseNumber("R$ 1.234,56"), 1234.56);
  assert.equal(parseNumber("45,5"), 45.5);
  assert.equal(parseNumber("1.000"), 1000);
  assert.equal(parseNumber("abc"), null);
});

test("cria produto novo e altera só o que foi preenchido", async () => {
  const data = emptyLocalData();
  const first = parseProducts(await filled([["cim-10", "Cimento", null, "saco", "45,50", 30, 100]]), data, () => "a");
  assert.deepEqual([first.errors, first.added, first.updated], [[], 1, 0]);
  assert.equal(first.products[0].priceCents, 4550);
  assert.equal(first.products[0].category, "Outros");
  data.products = first.products;
  const second = parseProducts(await filled([["CIM-10", null, null, null, 50]]), data);
  assert.deepEqual([second.added, second.updated, second.products[0].stock, second.products[0].priceCents], [0, 1, 100, 5000]);
});

test("aponta a linha com problema", async () => {
  const plan = parseProducts(
    await filled([["A", "Sem preço"], ["B", "Fração", null, "un", 1, null, "1,5"], ["B", "Repetido", null, null, 1]]),
    emptyLocalData(),
  );
  assert.equal(plan.errors.length, 3);
  assert.match(plan.errors[0], /Linha 2/);
});
