"use client";

import { BarSeriesChart } from "@/shared/charts/BarSeriesChart";
import { civilDoInstante } from "@/shared/charts/series";
import { useFluxoFinanceiro } from "../../hooks/useFinanceiro";

/** Recebimentos e pagamentos realizados (GET /financeiro/fluxo devolve todos os eventos). */
export function CaixaPeriodoChart() {
  const { fluxo, loading, error, refetch } = useFluxoFinanceiro();
  return (
    <BarSeriesChart
      titulo="Recebido e pago"
      descricao="Pagamentos realizados, pela data do pagamento. Não é lucro."
      series={[
        { nome: "Recebido", cor: "var(--brand)" },
        { nome: "Pago", cor: "var(--accent)" },
      ]}
      lancamentos={fluxo.map((evento) => ({ data: civilDoInstante(evento.pagoEm), serie: evento.tipo === "ENTRADA" ? 0 : 1, valor: Math.round(Number(evento.valor) * 100) / 100 }))}
      formatar={(valor) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(Math.round(valor * 100) / 100)}
      loading={loading}
      error={Boolean(error)}
      onRetry={() => void refetch()}
    />
  );
}
