export interface ChartOperation {
  id: string;
  date: string;
  value: string | number;
}
export interface ChartExpense {
  id: string;
  atividade: string;
  valor: string | number;
}
export interface ChartPoint {
  date: string;
  purchases: bigint;
  sales: bigint;
}
export function cents(value: string | number): bigint {
  const text = String(value);
  if (!/^-?\d+(?:\.\d{1,2})?$/.test(text))
    throw new Error("Valor monetário inválido na fonte do gráfico.");
  const negative = text.startsWith("-"),
    [whole, fraction = ""] = text.replace(/^-/, "").split(".");
  const result = BigInt(whole) * BigInt(100) + BigInt(fraction.padEnd(2, "0"));
  return negative ? -result : result;
}
export function chartBounds(days: 30 | 90 | 180, today: string) {
  const end = new Date(today + "T00:00:00.000Z");
  if (Number.isNaN(end.getTime())) throw new Error("Período inválido");
  const start = new Date(end);
  start.setUTCDate(start.getUTCDate() - days + 1);
  return { start: start.toISOString().slice(0, 10), end: today };
}
export function buildSeries(
  purchases: readonly ChartOperation[],
  sales: readonly ChartOperation[],
  start: string,
  end: string,
): ChartPoint[] {
  const grouped = new Map<string, ChartPoint>();
  for (
    const d = new Date(start + "T00:00:00Z");
    d.toISOString().slice(0, 10) <= end;
    d.setUTCDate(d.getUTCDate() + 1)
  ) {
    const date = d.toISOString().slice(0, 10);
    grouped.set(date, { date, purchases: BigInt(0), sales: BigInt(0) });
  }
  for (const [items, field] of [
    [purchases, "purchases"],
    [sales, "sales"],
  ] as const) {
    const ids = new Set<string>();
    for (const op of items) {
      if (ids.has(op.id))
        throw new Error("Registros duplicados na série. Atualize o painel.");
      ids.add(op.id);
      const point = grouped.get(op.date.slice(0, 10));
      if (!point) throw new Error("Data fora do período solicitado.");
      point[field] += cents(op.value);
    }
  }
  return [...grouped.values()];
}
export function groupExpenses(items: readonly ChartExpense[]) {
  const result = new Map<string, bigint>(),
    ids = new Set<string>();
  for (const e of items) {
    if (ids.has(e.id)) throw new Error("Despesa duplicada na consulta.");
    ids.add(e.id);
    const label = e.atividade.trim() || "Atividade não informada";
    result.set(label, (result.get(label) ?? BigInt(0)) + cents(e.valor));
  }
  return [...result]
    .map(([label, value]) => ({ label, value }))
    .sort((a, b) =>
      a.value > b.value
        ? -1
        : a.value < b.value
          ? 1
          : a.label.localeCompare(b.label),
    );
}
export function moneyCents(value: bigint) {
  const negative = value < BigInt(0),
    absolute = negative ? -value : value;
  return `${negative ? "-" : ""}R$ ${new Intl.NumberFormat("pt-BR").format(absolute / BigInt(100))},${String(absolute % BigInt(100)).padStart(2, "0")}`;
}
