"use client";

import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

type Tone = "brand" | "accent" | "warning";

const TONES: Record<Tone, { icon: string; button: string }> = {
  brand: {
    icon: "bg-[color:var(--brand-soft)] text-[color:var(--brand)]",
    button: "bg-[color:var(--brand)] hover:bg-[color:var(--brand-strong)] text-white",
  },
  accent: {
    icon: "bg-[color:var(--accent-soft)] text-[color:var(--accent-strong)]",
    button: "bg-[color:var(--accent)] hover:bg-[color:var(--accent-strong)] text-white",
  },
  warning: {
    icon: "bg-amber-50 text-amber-700",
    button: "bg-amber-700 hover:bg-amber-800 text-white",
  },
};

/**
 * Cartão de ação rápida do painel. Apenas apresentação: o clique chama o
 * handler já existente do módulo (abrir modal/formulário).
 */
export function QuickActionTile({
  icon: Icon,
  title,
  description,
  actionLabel,
  onAction,
  tone = "brand",
  disabled,
  footer,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  actionLabel: string;
  onAction: () => void;
  tone?: Tone;
  disabled?: boolean;
  footer?: ReactNode;
}) {
  const palette = TONES[tone];

  return (
    // Mobile: linha compacta (ícone, título, ação). Tablet/desktop: cartão com ação abaixo.
    <div className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 rounded-[var(--radius-lg)] border border-[color:var(--border-soft)] bg-white p-3 sm:grid-cols-[auto_minmax(0,1fr)] sm:content-start sm:p-3 shadow-[var(--shadow-soft)]">
      <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] ${palette.icon}`}>
        <Icon size={20} aria-hidden="true" />
      </span>

      <div className="min-w-0">
        <h3 className="text-[15px] font-semibold leading-tight text-[color:var(--foreground)]">{title}</h3>
        <p className="mt-0.5 hidden text-[12.5px] leading-snug text-[color:var(--muted)] sm:block">{description}</p>
      </div>

      <button
        type="button"
        onClick={onAction}
        disabled={disabled}
        className={`
          inline-flex min-h-[44px] items-center justify-center gap-2
          rounded-[var(--radius-md)] px-4
          text-[14px] font-semibold whitespace-nowrap
          transition-colors
          disabled:cursor-not-allowed disabled:opacity-50
          sm:col-span-2 sm:mt-1 sm:w-full
          ${palette.button}
        `}
      >
        {actionLabel}
      </button>

      {footer && <div className="col-span-full min-w-0 empty:hidden border-t border-[color:var(--border-soft)] pt-1">{footer}</div>}
    </div>
  );
}
