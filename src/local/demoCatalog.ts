import catalog from "../../preview/catalogo.json";
import type { LocalProduct } from "./commerce.ts";

const fractionalUnits = new Set(["m³", "m²", "m"]);

export const demoProducts: LocalProduct[] = catalog.products.map((product) => ({
  id: "demo-" + product.sku,
  name: product.name,
  sku: product.sku,
  barcode: "",
  category: catalog.departments[product.department].name,
  unit: product.unit,
  fraction: fractionalUnits.has(product.unit),
  priceCents: product.priceCents,
  costCents: 0,
  costKnown: false,
  stock: product.stock,
  active: true,
}));

export const demoDetails = new Map(
  catalog.products.map((product) => [
    "demo-" + product.sku,
    {
      description: product.description,
      image: catalog.departments[product.department].image,
    },
  ]),
);
