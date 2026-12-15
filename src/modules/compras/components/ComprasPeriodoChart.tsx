"use client";

import { BarSeriesChart } from "@/shared/charts/BarSeriesChart";
import { useCompras } from "../hooks/useCompras";

/** Peso bruto comprado (GET /compras devolve o conjunto completo). */
export function ComprasPeriodoChart() {
  const { compras, loading, error, refetch } = useCompras();
  return (
    <BarSeriesChart
      titulo="Peso bruto comprado"
      descricao="Compras não canceladas, pela data da compra."
      series={[{ nome: "Comprado", cor: "var(--brand)" }]}
      lancamentos={compras.filter((compra) => compra.status !== "CANCELADA").map((compra) => ({ data: compra.dataCompra.slice(0, 10), serie: 0, valor: Number(compra.kgBruto) }))}
      formatar={(valor) => `${valor.toLocaleString("pt-BR", { maximumFractionDigits: 3 })} kg`}
      loading={loading}
      error={Boolean(error)}
      onRetry={() => void refetch()}
    />
  );
}
