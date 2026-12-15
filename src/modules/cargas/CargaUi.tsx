"use client";
import type { ReactNode } from "react";
import { formatWeightBR } from "@/shared/utils/decimal-input";
import type { PageInfo } from "./cargas.service";
export const control =
  "min-h-11 w-full min-w-0 rounded-xl border border-[color:var(--border-strong)] bg-white px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-emerald-600";
export const action =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[color:var(--brand)] px-4 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50";
export const secondary =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[color:var(--border-strong)] bg-white px-4 py-2 text-sm font-semibold disabled:opacity-40";
export const kg = (value: number | string) => `${formatWeightBR(value)} kg`;
export const money = (value: string | number | null) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(
    Number(value ?? 0),
  );
export function Metric({
  label,
  value,
  note,
}: {
  label: string;
  value: string;
  note?: string;
}) {
  return (
    <div className="min-w-0 rounded-2xl border border-[color:var(--border-soft)] bg-white p-3 sm:p-4">
      <p className="text-xs text-[color:var(--muted)]">{label}</p>
      <p className="mt-1 break-words text-lg font-semibold tabular-nums tracking-tight sm:text-xl">
        {value}
      </p>
      {note && <p className="mt-1 text-xs text-[color:var(--muted)]">{note}</p>}
    </div>
  );
}
export function Field({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <label className="flex min-w-0 flex-col gap-1 text-xs font-medium">
      {label}
      {children}
    </label>
  );
}
export function Pages({
  data,
  onPage,
}: {
  data: PageInfo;
  onPage: (page: number) => void;
}) {
  return (
    <nav
      aria-label="Paginação"
      className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[color:var(--border-soft)] pt-3"
    >
      <p className="text-xs text-[color:var(--muted)]">
        {data.total} registros · página {data.page} de{" "}
        {Math.max(1, data.totalPages)}
      </p>
      <div className="flex gap-2">
        <button
          type="button"
          className={secondary}
          disabled={data.page <= 1}
          onClick={() => onPage(data.page - 1)}
        >
          Anterior
        </button>
        <button
          type="button"
          className={secondary}
          disabled={data.page >= data.totalPages}
          onClick={() => onPage(data.page + 1)}
        >
          Próxima
        </button>
      </div>
    </nav>
  );
}
export function Empty({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-xl border border-dashed border-[color:var(--border-strong)] p-6 text-center text-sm text-[color:var(--muted)]">
      {children}
    </p>
  );
}

/** Parte do peso bruto comprado já vendida (bruto vendido ÷ peso bruto). Não é lucro nem saldo. */
export function SoldBar({ soldKg, totalKg, compact, detail }: { soldKg: number; totalKg: number; compact?: boolean; detail?: string }) {
  const percent = totalKg > 0 ? (soldKg / totalKg) * 100 : 0;
  const text = `${percent.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;
  return (
    <div className="min-w-0">
      <div role="img" aria-label={`Vendido ${text} do peso bruto`} className={`w-full overflow-hidden rounded-full bg-[color:var(--surface-300)] ${compact ? "h-1.5" : "h-2"}`}>
        <div className="h-full rounded-full bg-[color:var(--brand)]" style={{ width: `${Math.min(100, Math.max(0, percent))}%` }} />
      </div>
      <p aria-hidden="true" className="mt-0.5 text-[11px] tabular-nums text-[color:var(--muted)]">{text} vendido{detail ? ` · ${detail}` : ""}</p>
    </div>
  );
}
