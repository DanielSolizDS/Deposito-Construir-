import { test } from "node:test";
import assert from "node:assert/strict";
import {
  addQuantity,
  lineTotalCents,
  validateQuantity,
} from "../shared/commerce.ts";
import { CALCULATORS, calculateMaterials } from "../shared/calculators.ts";

test("Centavos e quantidades decimais mantêm arredondamento comercial exato", () => {
  assert.equal(lineTotalCents(175, 0.58), 102);
  assert.equal(lineTotalCents(13990, 1.5), 20985);
  assert.equal(addQuantity(0.1, 0.2), 0.3);
  assert.throws(() => lineTotalCents(100, 0.001));
  assert.throws(() => lineTotalCents(-1, 1));
  assert.throws(() =>
    validateQuantity({ allow_fraction: false, unit: "un" }, 1.1),
  );
  assert.throws(() =>
    validateQuantity({ allow_fraction: true, unit: "m³" }, 0.49),
  );
  assert.doesNotThrow(() =>
    validateQuantity({ allow_fraction: true, unit: "m³" }, 0.51),
  );
});

test("Quinze calculadoras usam medidas, consumo informado, perdas e arredondamento", () => {
  const expected = {
    area: 13.2,
    volume: 1.32,
    linear: 8.8,
    pisos: 13.2,
    caixas: 7,
    tintas: 2.64,
    argamassa: 66,
    rejunte: 66,
    blocos: 66,
    agregados: 1.32,
    concreto: 1.32,
    contrapiso: 1.32,
    reboco: 1.32,
    telhas: 66,
    impermeabilizacao: 132,
  };
  for (const kind of Object.keys(CALCULATORS) as (keyof typeof CALCULATORS)[]) {
    const result = calculateMaterials(
      kind,
      {
        length: 4,
        width: 3,
        depth: 10,
        runs: 2,
        coats: 2,
        yield: 10,
        consumption: 5,
        coverage: 2,
      },
      10,
    );
    assert.equal(result.quantity, expected[kind], kind);
  }
  assert.throws(() =>
    calculateMaterials("argamassa", { length: 4, width: 3 }, 10),
  );
  assert.throws(() => calculateMaterials("area", { length: 4, width: 3 }, -1));
  assert.throws(() =>
    calculateMaterials("linear", { length: 4, runs: 1.5 }, 10),
  );
  assert.throws(() =>
    calculateMaterials("area", { length: Infinity, width: 3 }, 10),
  );
});
