export type CalculatorKind =
  | "area"
  | "volume"
  | "linear"
  | "pisos"
  | "caixas"
  | "tintas"
  | "argamassa"
  | "rejunte"
  | "blocos"
  | "agregados"
  | "concreto"
  | "contrapiso"
  | "reboco"
  | "telhas"
  | "impermeabilizacao";
export type FieldKey =
  | "length"
  | "width"
  | "depth"
  | "runs"
  | "coats"
  | "yield"
  | "consumption"
  | "coverage";
export const CALCULATORS: Record<
  CalculatorKind,
  { label: string; unit: string; fields: FieldKey[]; formula: string }
> = {
  area: {
    label: "Área em m²",
    unit: "m²",
    fields: ["length", "width"],
    formula: "Comprimento × largura",
  },
  volume: {
    label: "Volume em m³",
    unit: "m³",
    fields: ["length", "width", "depth"],
    formula: "Comprimento × largura × (espessura em cm ÷ 100)",
  },
  linear: {
    label: "Metros lineares",
    unit: "mt",
    fields: ["length", "runs"],
    formula: "Comprimento × número de trechos iguais",
  },
  pisos: {
    label: "Pisos e revestimentos",
    unit: "m²",
    fields: ["length", "width"],
    formula: "Comprimento × largura",
  },
  caixas: {
    label: "Caixas de revestimento",
    unit: "caixa",
    fields: ["length", "width", "coverage"],
    formula: "Área com perdas ÷ cobertura por caixa; arredondar para cima",
  },
  tintas: {
    label: "Tintas",
    unit: "L",
    fields: ["length", "width", "coats", "yield"],
    formula: "Área × demãos ÷ rendimento em m²/L/demão",
  },
  argamassa: {
    label: "Argamassa",
    unit: "kg",
    fields: ["length", "width", "consumption"],
    formula: "Área × consumo em kg/m²",
  },
  rejunte: {
    label: "Rejunte",
    unit: "kg",
    fields: ["length", "width", "consumption"],
    formula: "Área × consumo em kg/m²",
  },
  blocos: {
    label: "Tijolos e blocos",
    unit: "un",
    fields: ["length", "width", "consumption"],
    formula: "Área líquida da parede × unidades/m²",
  },
  agregados: {
    label: "Areia e brita",
    unit: "m³",
    fields: ["length", "width", "depth"],
    formula: "Comprimento × largura × (espessura em cm ÷ 100)",
  },
  concreto: {
    label: "Volume de concreto",
    unit: "m³",
    fields: ["length", "width", "depth"],
    formula: "Comprimento × largura × (espessura em cm ÷ 100)",
  },
  contrapiso: {
    label: "Contrapiso",
    unit: "m³",
    fields: ["length", "width", "depth"],
    formula: "Comprimento × largura × (espessura em cm ÷ 100)",
  },
  reboco: {
    label: "Reboco",
    unit: "m³",
    fields: ["length", "width", "depth"],
    formula: "Área líquida da superfície × (espessura em cm ÷ 100)",
  },
  telhas: {
    label: "Telhas",
    unit: "un",
    fields: ["length", "width", "consumption"],
    formula: "Área inclinada real do telhado × telhas/m²",
  },
  impermeabilizacao: {
    label: "Impermeabilização",
    unit: "kg",
    fields: ["length", "width", "coats", "consumption"],
    formula: "Área × demãos × consumo em kg/m²/demão",
  },
};

export function calculateMaterials(
  kind: CalculatorKind,
  values: Partial<Record<FieldKey, number>>,
  waste: number,
) {
  const config = CALCULATORS[kind];
  if (!config || !Number.isFinite(waste) || waste < 0 || waste > 100)
    throw new Error("Informe perdas entre 0% e 100%.");
  for (const key of config.fields) {
    if (
      !Number.isFinite(values[key]) ||
      values[key]! <= 0 ||
      values[key]! > 1000000
    )
      throw new Error(
        "Preencha todas as medidas e consumos com valores positivos.",
      );
    if (["coats", "runs"].includes(key) && !Number.isInteger(values[key]))
      throw new Error("Demãos e trechos devem ser números inteiros.");
  }
  let base =
    values.length! * (kind === "linear" ? values.runs! : values.width!);
  if (config.fields.includes("depth")) base *= values.depth! / 100;
  if (kind === "tintas") base *= values.coats! / values.yield!;
  if (config.fields.includes("consumption")) base *= values.consumption!;
  if (kind === "impermeabilizacao") base *= values.coats!;
  if (kind === "caixas") base /= values.coverage!;
  const withWaste = base * (1 + waste / 100);
  if (!Number.isFinite(withWaste) || withWaste > 999999)
    throw new Error(
      "Quantidade acima do limite. Divida o cálculo em etapas menores.",
    );
  const quantity =
    config.unit === "un" || config.unit === "caixa"
      ? Math.ceil(withWaste - 1e-9)
      : Math.ceil(withWaste * 100 - 1e-9) / 100;
  return { base, quantity, unit: config.unit, formula: config.formula };
}
