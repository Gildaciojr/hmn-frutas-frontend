"use client";
import ui from "@/ui/operational/operational.module.css";

import type { VendasReportSummary } from "../services/vendas-relatorios.service";
const currency = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});
export function VendasResumoCard({
  summary,
}: {
  summary: VendasReportSummary;
}) {
  const cards = [
    [
      "Operações",
      summary.operacoes.toLocaleString("pt-BR"),
      "operações encontradas",
    ],
    [
      "Kg líquido vendido",
      `${summary.kgLiquidoVendido.toLocaleString("pt-BR")} kg`,
      "peso líquido",
    ],
    [
      "Valor líquido vendido",
      currency.format(summary.valorLiquidoVendido),
      "total operacional",
    ],
    [
      "Preço comercial médio/kg",
      currency.format(summary.precoComercialMedioKg),
      "preço ponderado pelo kg líquido",
    ],
    [
      "Ticket médio líquido",
      currency.format(summary.ticketMedioLiquido),
      "por venda",
    ],
  ];
  return (
    <section className={ui.reportSummary} aria-label="Indicadores de vendas">
      <h2>Indicadores de vendas</h2>
      <dl className={ui.reportMetrics}>
        {cards.map(([label, value, subtitle]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
            <p>{subtitle}</p>
          </div>
        ))}
      </dl>
    </section>
  );
}
