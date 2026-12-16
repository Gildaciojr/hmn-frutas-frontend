"use client";

import { UserPlus } from "lucide-react";

import { useClienteStore } from "../store/useClienteStore";

interface Props {
  onClick?: () => void;
}

/** Ação rápida compacta: abre o cadastro de cliente já existente. */
export function NovoClienteQuickCard({ onClick }: Props) {
  const openCreateModal = useClienteStore((state) => state.openCreateModal);

  return (
    <button
      type="button"
      title="Cadastrar novo cliente"
      onClick={() => {
        onClick?.();
        openCreateModal();
      }}
      className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 text-[13px] font-semibold text-[color:var(--brand)] transition-colors hover:bg-emerald-100 active:bg-emerald-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
    >
      <UserPlus size={16} aria-hidden="true" />
      Novo cliente
    </button>
  );
}
