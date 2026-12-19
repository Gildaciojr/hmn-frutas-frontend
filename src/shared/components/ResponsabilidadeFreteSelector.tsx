"use client";

import type { ChangeEvent } from "react";
import {
  custoPrevistoDaEmpresa, exigeValorDeFrete, OPCOES_RESPONSABILIDADE_FRETE, type ResponsabilidadeFrete,
} from "@/shared/utils/responsabilidade-frete";

/** Escolha simples de quem assume o frete, com explicação e resumo em tempo real. Sem jargão logístico. */
const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const formatCurrency = (value: number): string => brl.format(value);

export function ResponsabilidadeFreteSelector({ value, onChange, valorFrete, onValorFreteChange, frete, custoTransportador, onCustoTransportadorChange, custo, mercadoria, total, disabled }: {
  value: ResponsabilidadeFrete;
  onChange: (value: ResponsabilidadeFrete) => void;
  /** Texto já mascarado e sua notificação de edição (máscara do formulário de origem). */
  valorFrete: string;
  onValorFreteChange: (event: ChangeEvent<HTMLInputElement>) => void;
  frete: number;
  custoTransportador: string;
  onCustoTransportadorChange: (event: ChangeEvent<HTMLInputElement>) => void;
  custo: number;
  mercadoria: number;
  total: number;
  disabled?: boolean;
}) {
  const opcao = OPCOES_RESPONSABILIDADE_FRETE.find((option) => option.value === value);
  const custoEmpresa = custoPrevistoDaEmpresa(value, frete, custo);
  return (
    <div className="min-w-0 space-y-2" data-testid="responsabilidade-frete">
      <div role="radiogroup" aria-label="Frete" className="grid grid-cols-1 gap-1 rounded-xl bg-[color:var(--surface-200)] p-1 sm:grid-cols-2">
        {OPCOES_RESPONSABILIDADE_FRETE.map((option) => {
          const selected = option.value === value;
          return (
            <button key={option.value} type="button" role="radio" aria-checked={selected} disabled={disabled} onClick={() => onChange(option.value)}
              className={`min-h-11 min-w-0 rounded-lg px-2 text-left text-[13px] font-semibold transition disabled:opacity-60 ${selected ? "bg-white text-[color:var(--foreground)] shadow-sm ring-1 ring-[color:var(--brand)]" : "text-[color:var(--muted)]"}`}>
              {option.titulo}
            </button>
          );
        })}
      </div>
      <p className="text-xs text-[color:var(--muted)]">{opcao?.explicacao}</p>
      {exigeValorDeFrete(value) && (
        <label className="block space-y-1">
          <span className="text-[12px] font-semibold text-[color:var(--muted)]">{value === "EMPRESA_COBRA_DO_CLIENTE" ? "Valor cobrado do cliente" : value === "EMPRESA_PAGA" ? "Valor do frete (custo da HMN)" : "Valor do frete (informativo)"}</span>
          <input type="text" inputMode="decimal" aria-label="Valor do frete" value={valorFrete} disabled={disabled} placeholder="0,00"
            onChange={onValorFreteChange}
            className="h-11 w-full rounded-xl border border-[color:var(--border-soft)] bg-transparent px-3 text-sm tabular-nums" />
        </label>
      )}
      {value === "EMPRESA_COBRA_DO_CLIENTE" && (
        <label className="block space-y-1">
          <span className="text-[12px] font-semibold text-[color:var(--muted)]">Custo do transportador (opcional)</span>
          <input type="text" inputMode="decimal" aria-label="Custo do transportador" value={custoTransportador} disabled={disabled} placeholder="0,00"
            onChange={onCustoTransportadorChange}
            className="h-11 w-full rounded-xl border border-[color:var(--border-soft)] bg-transparent px-3 text-sm tabular-nums" />
        </label>
      )}
      <dl className="min-w-0 space-y-1 rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--surface-100)] px-3 py-2 text-sm" aria-live="polite">
        <div className="flex justify-between gap-3"><dt className="text-[color:var(--muted)]">Mercadoria</dt><dd className="font-semibold tabular-nums">{formatCurrency(mercadoria)}</dd></div>
        {value === "EMPRESA_COBRA_DO_CLIENTE" && <div className="flex justify-between gap-3"><dt className="text-[color:var(--muted)]">Frete cobrado</dt><dd className="font-semibold tabular-nums">+ {formatCurrency(frete)}</dd></div>}
        {value === "CLIENTE_PAGA_TRANSPORTADOR" && frete > 0 && <div className="flex justify-between gap-3"><dt className="text-[color:var(--muted)]">Frete (cliente paga direto)</dt><dd className="font-semibold tabular-nums">{formatCurrency(frete)}</dd></div>}
        <div className="flex justify-between gap-3 border-t border-[color:var(--border-soft)] pt-1"><dt className="font-semibold">Valor a receber do cliente</dt><dd className="font-semibold tabular-nums">{formatCurrency(total)}</dd></div>
        {custoEmpresa > 0 && <div className="flex justify-between gap-3"><dt className="text-[color:var(--muted)]">Custo previsto de frete da HMN</dt><dd className="font-semibold tabular-nums">{formatCurrency(custoEmpresa)}</dd></div>}
      </dl>
    </div>
  );
}
