"use client";

import { useState, type PointerEvent } from "react";

export interface TrendPoint {
  chave: string;
  rotulo: string;
  titulo: string;
  valores: number[];
}

/** Linha ou área com seleção de ponto por mouse, toque ou teclado. */
export function TrendChart({ points, series, format, area = false, label }: {
  points: readonly TrendPoint[];
  series: readonly { nome: string; cor: string }[];
  format: (value: number) => string;
  area?: boolean;
  label: string;
}) {
  const [selected, setSelected] = useState<number | null>(null);
  if (!points.length) return <p role="status" className="rounded-xl bg-[color:var(--surface-100)] py-8 text-center text-sm text-[color:var(--muted)]">Sem dados no período.</p>;
  const index = Math.min(selected ?? points.length - 1, points.length - 1);
  const values = points.flatMap((point) => point.valores);
  const max = Math.max(1, ...values), min = Math.min(0, ...values);
  const x = (i: number) => 6 + (i * 588) / Math.max(1, points.length - 1);
  const y = (value: number) => 150 - ((value - min) * 138) / (max - min);
  const pick = (event: PointerEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const ratio = (((event.clientX - box.left) / box.width) * 600 - 6) / 588;
    setSelected(Math.max(0, Math.min(points.length - 1, Math.round(ratio * (points.length - 1)))));
  };
  return (
    <div>
      <p data-chart-scale className="sr-only">Escala linear: {format(min)} a {format(max)} · picos preservados</p>
      <output aria-live="polite" data-chart-value className="mb-2 flex min-h-11 flex-wrap items-baseline justify-between gap-x-3 rounded-lg bg-slate-50 px-2 py-2 text-[13px]">
        <span className="text-[color:var(--muted)]">{points[index].titulo}</span>
        <span className="flex flex-wrap gap-x-3">
          {series.map((item, s) => (
            <strong key={item.nome} className="tabular" style={{ color: item.cor }}>
              {series.length > 1 ? `${item.nome}: ` : ""}{format(points[index].valores[s])}
            </strong>
          ))}
        </span>
      </output>
      {series.length > 1 && (
        <div className="mb-1 flex flex-wrap gap-x-3 text-[11px] font-medium">
          {series.map((item) => <span key={item.nome} className="inline-flex items-center gap-1 text-[color:var(--muted)]"><span aria-hidden="true" className="h-2 w-2 rounded-full" style={{ background: item.cor }} />{item.nome}</span>)}
        </div>
      )}
      <div className="relative">
      <span aria-hidden="true" className="pointer-events-none absolute left-1 top-0 z-10 max-w-[60%] truncate rounded bg-white/80 px-1 text-[10px] tabular-nums text-[color:var(--muted)]">{format(max)}</span>
      <svg viewBox="0 0 600 160" preserveAspectRatio="none" role="img" aria-label={label} className="h-36 w-full touch-pan-y select-none sm:h-48" onPointerDown={pick} onPointerMove={pick}>
        {[0.25, 0.5, 0.75].map((f) => <line key={f} x1="6" x2="594" y1={12 + 138 * f} y2={12 + 138 * f} stroke="#f1f5f9" vectorEffect="non-scaling-stroke" />)}
        <line x1="6" x2="594" y1={y(0)} y2={y(0)} stroke="#cbd5e1" vectorEffect="non-scaling-stroke" />
        {series.map((item, s) => {
          const line = points.map((point, i) => `${x(i)},${y(point.valores[s])}`).join(" ");
          return (
            <g key={item.nome}>
              {area && <polygon points={`${x(0)},${y(0)} ${line} ${x(points.length - 1)},${y(0)}`} fill={item.cor} opacity="0.14" />}
              <polyline points={line} fill="none" stroke={item.cor} strokeWidth="2.5" strokeDasharray={s ? "6 4" : undefined} vectorEffect="non-scaling-stroke" />
            </g>
          );
        })}
        <line x1={x(index)} x2={x(index)} y1="4" y2="152" stroke="#94a3b8" strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />
        {series.map((item, s) => <circle key={item.nome} cx={x(index)} cy={y(points[index].valores[s])} r="4" fill={item.cor} />)}
      </svg>
      </div>
      <input type="range" min={0} max={points.length - 1} value={index} onChange={(event) => setSelected(Number(event.target.value))} aria-label={`Selecionar ponto: ${label}`} aria-valuetext={points[index].titulo} className="sr-only focus:not-sr-only focus:w-full" />
      <div className="flex justify-between text-[11px] text-[color:var(--muted)]">
        <span>{points[0].rotulo}</span>
        <span>{points[points.length - 1].rotulo}</span>
      </div>
    </div>
  );
}

export function PeriodPicker<T extends string>({ value, options, onChange }: { value: T; options: readonly { id: T; label: string }[]; onChange: (value: T) => void }) {
  return (
    <div role="group" aria-label="Período" className="flex w-fit gap-1 rounded-[var(--radius-md)] bg-[color:var(--surface-200)] p-1">
      {options.map((option) => (
        <button key={option.id} type="button" aria-pressed={value === option.id} onClick={() => onChange(option.id)}
          className={`min-h-[44px] rounded-[10px] px-3 text-[12px] font-semibold md:min-h-[32px] ${value === option.id ? "bg-white text-[color:var(--brand)] shadow-sm" : "text-[color:var(--muted)]"}`}>
          {option.label}
        </button>
      ))}
    </div>
  );
}
