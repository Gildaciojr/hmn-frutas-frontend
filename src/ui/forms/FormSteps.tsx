"use client";

import { formatWeightBR } from "@/shared/utils/decimal-input";
import type { ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

/**
 * Etapas puramente visuais para formulários longos (abaixo de 1280 px).
 *
 * Todas as seções continuam montadas: o contêiner recebe `data-form-step`
 * e cada seção `data-step="n"` (lista separada por espaço). O CSS em
 * globals.css oculta, somente abaixo de xl, as seções de outras etapas.
 * Avançar/voltar não chama serviço, não valida e não altera estado do
 * formulário, chave de idempotência, versão ou confirmação comercial.
 */

export interface FormStep {
  label: string;
}

export function FormStepper({
  steps,
  current,
  onChange,
  idPrefix,
  always = false,
}: {
  always?: boolean;
  steps: readonly FormStep[];
  current: number;
  onChange: (step: number) => void;
  idPrefix: string;
}) {
  const active = steps[current - 1];

  return (
    <nav aria-label="Etapas do formulário" className={always ? undefined : "xl:hidden"}>
      <p id={`${idPrefix}-step-label`} className="mb-2 text-[12px] font-semibold text-[color:var(--muted)]" aria-live="polite">
        Etapa {current} de {steps.length} · <span className="text-[color:var(--foreground)]">{active?.label}</span>
      </p>

      <ol className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }}>
        {steps.map((step, index) => {
          const number = index + 1;
          const done = number < current;
          const isCurrent = number === current;

          return (
            <li key={step.label} className="min-w-0">
              <button
                type="button"
                onClick={() => onChange(number)}
                aria-current={isCurrent ? "step" : undefined}
                aria-label={`Etapa ${number}: ${step.label}`}
                className="group flex min-h-[44px] w-full items-center"
              >
                <span
                  className={`
                    block h-[5px] w-full rounded-full transition-colors
                    ${isCurrent || done ? "bg-[color:var(--brand)]" : "bg-black/10 group-hover:bg-black/20"}
                  `}
                />
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

export function FormStepFooter({
  current,
  total,
  onBack,
  onNext,
  summary,
  inModal = false,
  flush = false,
  action,
  always = false,
}: {
  always?: boolean;
  current: number;
  total: number;
  onBack: () => void;
  onNext: () => void;
  summary?: ReactNode;
  /** Dentro de modal o bottom nav fica por baixo: rodapé encosta na base. */
  inModal?: boolean;
  /** Encosta na base da área rolável (modal) sem alterar as margens laterais. */
  flush?: boolean;
  action?: ReactNode;
}) {
  const isLast = current === total;
  // Na última etapa o rodapé não é fixo: a ação de envio existente do formulário
  // mantém sua posição e nunca fica coberta.
  const position = isLast && !action ? "relative" : `sticky z-20 ${inModal || flush ? "bottom-0" : "bottom-[var(--bottom-nav-offset)]"}`;

  return (
    <div
      className={`
        ${always ? "" : "xl:hidden"}
        ${position}
        ${inModal ? "-mx-3 sm:-mx-6 md:-mx-8" : "-mx-3 sm:-mx-4"}
        mt-2
        border-t border-[color:var(--border-soft)]
        bg-white/95 backdrop-blur
        px-3 sm:px-4 pt-2 ${inModal ? "pb-[max(0.75rem,var(--safe-bottom))]" : "pb-3"}
        shadow-[0_-6px_18px_rgba(0,0,0,0.06)]
      `}
    >
      {summary && <div className="mb-2 min-w-0">{summary}</div>}

      <div className={`grid gap-2 ${isLast && !action ? "grid-cols-1" : "grid-cols-2"}`}>
        <button
          type="button"
          onClick={onBack}
          disabled={current === 1}
          className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-[var(--radius-md)] border border-[color:var(--border-strong)] bg-white px-4 text-[14px] font-semibold text-[color:var(--foreground)] disabled:opacity-40"
        >
          <ChevronLeft size={16} aria-hidden="true" />
          Voltar
        </button>

        {isLast&&action}
        {!isLast && (
          <button
            type="button"
            onClick={onNext}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-[var(--radius-md)] bg-[color:var(--brand)] px-4 text-[14px] font-semibold text-white hover:bg-[color:var(--brand-strong)]"
          >
            Próximo
            <ChevronRight size={16} aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
}

export function SummaryPair({ label, value, tone }: { label: string; value: string; tone?: "brand" | "accent" }) {
  return (
    <div className="min-w-0">
      <p className="truncate text-[11px] font-semibold uppercase tracking-[0.06em] text-[color:var(--muted)]">{label}</p>
      <p
        className={`truncate text-[15px] font-semibold tabular ${
          tone === "brand" ? "text-[color:var(--brand)]" : tone === "accent" ? "text-[color:var(--accent-strong)]" : "text-[color:var(--foreground)]"
        }`}
      >
        {value}
      </p>
    </div>
  );
}

/** Peso em kg para exibição (preserva frações; campo vazio/inválido vira "—"). */
export function formatKgDisplay(value: number): string {
  return Number.isFinite(value)
    ? `${formatWeightBR(value)} kg`
    : "—";
}

export interface ReviewRow {
  label: string;
  value: string;
  strong?: boolean;
}

/** Lista de revisão: apenas exibe os valores que o formulário vai enviar. */
export function ReviewList({rows}:{rows:readonly ReviewRow[]}){const shown=rows.filter(row=>row.value.trim()!=="—"&&row.value.trim()!==""),blank=rows.filter(row=>row.value.trim()==="—"||row.value.trim()==="");const ordered=[...shown.filter(r=>r.strong||r.label==="Confirmação comercial"),...shown.filter(r=>!r.strong&&r.label!=="Confirmação comercial")];const list=(items:readonly ReviewRow[])=><dl className="divide-y divide-[color:var(--border-soft)] text-[13px]">{items.map(row=><div key={row.label} className="flex items-baseline justify-between gap-3 py-1.5"><dt className="shrink-0 text-[color:var(--muted)]">{row.label}</dt><dd className={"min-w-0 break-words whitespace-pre-wrap text-right font-semibold tabular "+(row.strong?"text-base text-[color:var(--brand)]":"")}>{row.value}</dd></div>)}</dl>;return <>{list(ordered)}{blank.length>0&&<details className="mt-2 text-xs text-[color:var(--muted)]"><summary className="min-h-11 cursor-pointer py-3">Dados não informados ({blank.length})</summary>{list(blank)}</details>}</>}

export interface PendingField {
  label: string;
  step: number;
}

/** Campos que ainda impedem o envio, com retorno direto à etapa. */
export function PendingFields({ items, onGo }: { items: readonly PendingField[]; onGo: (step: number) => void }) {
  if (items.length === 0) return null;
  return (
    <div data-pending-fields className="rounded-[var(--radius-md)] border border-amber-300 bg-amber-50 p-3">
      <p className="text-[13px] font-semibold text-amber-900">Falta preencher para registrar:</p>
      <ul className="mt-1.5 flex flex-wrap gap-1.5">
        {items.map((item) => (
          <li key={item.label}>
            <button type="button" onClick={() => onGo(item.step)} className="min-h-[44px] rounded-full border border-amber-300 bg-white px-3 text-[13px] font-semibold text-amber-900">
              {item.label}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
