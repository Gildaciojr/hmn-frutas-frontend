"use client";

import { ChevronRight } from "lucide-react";

interface Props {
  label: string;
  value: string;
  delta?: number;
  highlight?: boolean; // 🔥 NOVO
  /** Quando informado, o card inteiro vira um botão de navegação. */
  onClick?: () => void;
  /** Texto de ação para leitores de tela (ex.: "Abrir compras de hoje"). */
  actionLabel?: string;
}

export function KpiCard({ label, value, delta, highlight, onClick, actionLabel }: Props) {
  const hasValue =
    value !== "0" && value !== "R$ 0,00" && value !== "0 kg" && value !== "0";

  const isPositive = typeof delta === "number" ? delta >= 0 : null;

  const interactive = typeof onClick === "function";
  const classes = `
        relative
        min-w-0
        overflow-hidden

        px-3 py-2.5
        sm:px-4 sm:py-3

        rounded-[var(--radius-md)]

        border

        ${
          highlight
            ? "border-emerald-200 bg-emerald-50/70"
            : "border-[color:var(--border-soft)] bg-white"
        }

        shadow-[var(--shadow-soft)]
        ${interactive ? "w-full text-left cursor-pointer transition active:scale-[0.99] hover:border-emerald-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700" : ""}
      `;
  const content = (
    <>
      {/* Faixa de destaque (identidade, não depende só de cor: o rótulo informa) */}
      {highlight && (
        <span aria-hidden="true" className="absolute inset-y-0 left-0 w-[3px] bg-[color:var(--brand)]" />
      )}

      {/* ================= HEADER ================= */}
      <div className="flex items-center justify-between gap-2">
        <p
          className={`
            truncate
            text-[11px] sm:text-[12px]
            font-semibold
            uppercase
            tracking-[0.06em]

            ${highlight ? "text-[color:var(--brand)]" : "text-[color:var(--muted)]"}
          `}
        >
          {label}
        </p>

        {/* DELTA */}
        {typeof delta === "number" && (
          <span
            className={`
              shrink-0
              text-[11px] font-semibold tabular

              ${isPositive ? "text-emerald-700" : "text-red-700"}
            `}
          >
            {isPositive ? "↑" : "↓"} {Math.abs(delta).toFixed(1)}%
          </span>
        )}
      </div>

      {/* ================= VALOR ================= */}
      <p
        className={`
          mt-1
          ${highlight ? "text-[19px] sm:text-[22px]" : "text-[17px] sm:text-[20px]"}
          leading-tight
          break-words
          tabular

          font-semibold
          tracking-tight

          ${hasValue ? "text-[color:var(--foreground)]" : "text-[color:var(--muted)]"}
        `}
      >
        {value}
      </p>

      {interactive && (
        <ChevronRight size={14} aria-hidden="true" className="absolute bottom-2 right-2 text-[color:var(--muted)]" />
      )}
    </>
  );

  if (interactive) {
    return (
      <button type="button" onClick={onClick} aria-label={`${label}: ${value}.${actionLabel ? ` ${actionLabel}` : ""}`} className={classes}>
        {content}
      </button>
    );
  }
  return <div className={classes}>{content}</div>;
}
