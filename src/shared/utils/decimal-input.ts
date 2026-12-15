// API decimals use a dot. Operator input may use a comma and grouped thousands.
// Keep the origin explicit: a canonical 1.234 is never treated as 1234.
export function apiDecimalToInput(
  value: number | string | null | undefined,
): string {
  if (value === null || value === undefined || value === "") return "";
  let canonical = String(value);
  const exponent = /^([+-]?)(\d+)(?:\.(\d+))?[eE]([+-]?\d+)$/.exec(canonical);
  if (exponent && Number.isFinite(Number(canonical))) {
    const [, sign, whole, fraction = "", power] = exponent;
    if (Math.abs(Number(power)) > 324) return "";
    const digits = whole + fraction;
    const point = whole.length + Number(power);
    canonical =
      sign +
      (point <= 0
        ? `0.${"0".repeat(-point)}${digits}`
        : point >= digits.length
          ? digits + "0".repeat(point - digits.length)
          : `${digits.slice(0, point)}.${digits.slice(point)}`);
  }
  if (
    !/^[+-]?\d+(?:\.\d+)?$/.test(canonical) ||
    !Number.isFinite(Number(canonical))
  ) {
    return "";
  }
  return canonical.replace(".", ",");
}

export function parseDecimalInput(value: string): number {
  const input = value.trim();
  if (!input || !/^[+-]?(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d*)?$/.test(input)) return Number.NaN;
  const canonical = input.replace(/\./g, "").replace(",", ".");
  const result = Number(canonical);
  return Number.isFinite(result) ? result : Number.NaN;
}

export function parseOptionalDecimalInput(value: string): number {
  return value.trim() === "" ? 0 : parseDecimalInput(value);
}

export function formatWeightBR(value: number | string | null | undefined): string {
  const localized = apiDecimalToInput(value);
  if (!localized) return "";
  const [whole, fraction] = localized.split(",");
  return whole.replace(/\B(?=(\d{3})+(?!\d))/g, ".") + (fraction === undefined ? "" : `,${fraction}`);
}
