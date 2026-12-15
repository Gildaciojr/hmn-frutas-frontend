"use client";
import ui from "@/ui/operational/operational.module.css";

import type { ComprasReportSummary } from "../services/compras-relatorios.service";

interface Props {
  summary: ComprasReportSummary;
}

function formatCurrency(value: number): string {
  return value.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: 2,
  });
}

function formatKg(value: number): string {
  return value.toLocaleString("pt-BR");
}

export function ComprasResumoCard({ summary }: Props) {
  const totalCompras = summary.operacoes;
  const totalKg = summary.kgLiquido;
  const valorComprado = summary.valorLiquido;
  const precoMedioKg = summary.precoComercialMedioKg;
  const ticketMedio = summary.ticketMedioLiquido;

  const cards = [
    {
      label: "Operações",
      value: totalCompras.toLocaleString("pt-BR"),
      subtitle: "operações encontradas",
    },

    {
      label: "Kg Líquido Comprado",
      value: `${formatKg(totalKg)} kg`,
      subtitle: "peso líquido",
    },

    {
      label: "Valor Líquido Comprado",
      value: formatCurrency(valorComprado),
      subtitle: "total operacional",
    },

    {
      label: "Preço Comercial Médio/Kg",
      value: formatCurrency(precoMedioKg),
      subtitle: "ponderado pelo kg líquido",
    },

    {
      label: "Ticket Médio Líquido",
      value: formatCurrency(ticketMedio),
      subtitle: "por compra",
    },
  ];

  return (
    <section className={ui.reportSummary} aria-label="Indicadores de compras">
      <h2>Indicadores de compras</h2>
      <dl className={ui.reportMetrics}>
        {cards.map(({ label, value, subtitle }) => (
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
