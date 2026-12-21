"use client";

import { descricaoFrete, MODALIDADES_VENDA, type ModalidadeVenda } from "@/shared/utils/venda-modalidade";

/** Seletor segmentado compacto: Venda colocada | Venda + frete. */
export function ModalidadeVendaSelector({ value, onChange, disabled, regraAtual = true }: {
  value: ModalidadeVenda; onChange: (value: ModalidadeVenda) => void; disabled?: boolean; regraAtual?: boolean;
}) {
  return (
    <div className="min-w-0 space-y-1" role="radiogroup" aria-label="Modalidade da venda">
      <p className="text-[12px] font-semibold text-[color:var(--muted)]">Modalidade da venda</p>
      <div className="grid grid-cols-2 gap-1 rounded-xl bg-[color:var(--surface-200)] p-1">
        {MODALIDADES_VENDA.map((option) => {
          const selected = option.value === value;
          return (
            <button key={option.value} type="button" role="radio" aria-checked={selected} disabled={disabled}
              onClick={() => onChange(option.value)}
              className={`min-h-11 min-w-0 rounded-lg px-2 text-[13px] font-semibold transition disabled:opacity-60 ${selected ? "bg-white text-[color:var(--foreground)] shadow-sm ring-1 ring-[color:var(--brand)]" : "text-[color:var(--muted)]"}`}>
              {option.label}
            </button>
          );
        })}
      </div>
      <p className="text-xs text-[color:var(--muted)]">{descricaoFrete(value, regraAtual)}</p>
    </div>
  );
}
