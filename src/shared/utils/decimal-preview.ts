import { apiDecimalToInput } from "./decimal-input";
interface DecimalParts {
  coefficient: bigint;
  scale: number;
}
function parts(value: number | string): DecimalParts {
  const canonical = apiDecimalToInput(value).replace(",", ".");
  if (!/^[+-]?\d+(?:\.\d+)?$/.test(canonical))
    throw new Error("Número decimal inválido para prévia.");
  const negative = canonical.startsWith("-"),
    [whole, fraction = ""] = canonical.replace(/^[+-]/, "").split(".");
  return {
    coefficient: BigInt((negative ? "-" : "") + whole + fraction),
    scale: fraction.length,
  };
}
const power = (scale: number) => BigInt(10) ** BigInt(scale);
function sum(values: readonly (number | string)[]): DecimalParts {
  const parsed = values.map(parts),
    scale = Math.max(0, ...parsed.map((p) => p.scale));
  return {
    coefficient: parsed.reduce(
      (n, p) => n + p.coefficient * power(scale - p.scale),
      BigInt(0),
    ),
    scale,
  };
}
function text({ coefficient, scale }: DecimalParts): string {
  const negative = coefficient < BigInt(0),
    digits = String(negative ? -coefficient : coefficient).padStart(
      scale + 1,
      "0",
    );
  return (
    (negative ? "-" : "") +
    (scale ? digits.slice(0, -scale) + "." + digits.slice(-scale) : digits)
  );
}
/** Soma apenas para apresentação: preserva todos os decimais canônicos da API, sem escala física nova. */
export function sumCanonicalDecimals(
  values: readonly (number | string)[],
): string {
  return text(sum(values));
}
function q2(value: DecimalParts): number {
  let coefficient = value.coefficient;
  if (value.scale <= 2) coefficient *= power(2 - value.scale);
  else {
    const divisor = power(value.scale - 2),
      negative = coefficient < BigInt(0),
      absolute = negative ? -coefficient : coefficient;
    const rounded =
      absolute / divisor +
      ((absolute % divisor) * BigInt(2) >= divisor ? BigInt(1) : BigInt(0));
    coefficient = negative ? -rounded : rounded;
  }
  return Number(text({ coefficient, scale: 2 }));
}
/** Espelha o q2 HALF_UP já homologado no backend; não altera dados-base ou contratos. */
export function previewMoneyProduct(weight: number, price: number): number {
  if (!Number.isFinite(weight) || !Number.isFinite(price)) return Number.NaN;
  const a = parts(weight),
    b = parts(price);
  return q2({
    coefficient: a.coefficient * b.coefficient,
    scale: a.scale + b.scale,
  });
}
export function previewMoneyDifference(
  total: number,
  ...deductions: number[]
): number {
  if (![total, ...deductions].every(Number.isFinite)) return Number.NaN;
  return q2(sum([total, ...deductions.map((v) => -v)]));
}
