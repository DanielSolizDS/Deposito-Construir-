/** Quantities use hundredths; money uses integer cents in every sales channel. */
export function minimumQuantity(product: {
  allow_fraction: boolean | number;
  unit: string;
}): number {
  return product.allow_fraction ? (product.unit === "m³" ? 0.5 : 0.1) : 1;
}

export function quantityHundredths(qty: number): number {
  const scaled = Math.round(qty * 100);
  if (
    !Number.isFinite(qty) ||
    qty <= 0 ||
    qty > 999999 ||
    Math.abs(qty * 100 - scaled) > 1e-6
  ) {
    throw new Error("Quantidade inválida: use até duas casas decimais.");
  }
  return scaled;
}

export function validateQuantity(
  product: { allow_fraction: boolean | number; unit: string },
  qty: number,
): void {
  quantityHundredths(qty);
  if (
    qty < minimumQuantity(product) ||
    (!product.allow_fraction && !Number.isInteger(qty))
  ) {
    throw new Error(
      `Quantidade inválida para a unidade ${product.unit}. Mínimo: ${minimumQuantity(product)}.`,
    );
  }
}

export function lineTotalCents(unitPriceCents: number, qty: number): number {
  const hundredths = qty === 0 ? 0 : quantityHundredths(qty);
  if (!Number.isSafeInteger(unitPriceCents) || unitPriceCents < 0)
    throw new Error("Preço inválido.");
  const value = (BigInt(unitPriceCents) * BigInt(hundredths) + 50n) / 100n;
  if (value > BigInt(Number.MAX_SAFE_INTEGER))
    throw new Error("Valor acima do limite permitido.");
  return Number(value);
}

export function addQuantity(left: number, right: number): number {
  return (Math.round(left * 100) + Math.round(right * 100)) / 100;
}
