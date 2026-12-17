import { enumLabel } from "@/shared/utils/enum-label";

const TONES: Record<string, string> = {
  PAGO: "border-emerald-200 bg-emerald-50 text-emerald-800",
  ENTREGUE: "border-emerald-200 bg-emerald-50 text-emerald-800",
  FECHADA: "border-emerald-200 bg-emerald-50 text-emerald-800",
  PARCIAL: "border-amber-200 bg-amber-50 text-amber-900",
  PENDENTE: "border-red-200 bg-red-50 text-red-800",
  ATRASADO: "border-red-300 bg-red-100 text-red-900",
  VENCIDO: "border-red-300 bg-red-100 text-red-900",
  CANCELADA: "border-slate-200 bg-slate-100 text-slate-600",
  CANCELADO: "border-slate-200 bg-slate-100 text-slate-600",
  BAIXADO: "border-sky-200 bg-sky-50 text-sky-800",
};

export function StatusBadge({ value, prefix }: { value: string; prefix?: string }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${TONES[value] ?? "border-slate-200 bg-white text-slate-700"}`}>
      {prefix && <span className="font-medium opacity-80">{prefix}</span>}
      {enumLabel(value)}
    </span>
  );
}
