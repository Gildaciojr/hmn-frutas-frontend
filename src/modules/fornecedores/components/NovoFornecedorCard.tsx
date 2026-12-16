"use client";

import ui from "@/ui/operational/operational.module.css";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useModalFocus } from "@/shared/hooks/useModalFocus";

import { QuickActionTile } from "@/ui/dashboard/QuickActionTile";

import { UserPlus, X } from "lucide-react";

import { FornecedorForm } from "./FornecedorForm";

import { useCreateFazenda, useFornecedores } from "../hooks/useFornecedores";

export function NovoFornecedorCard({ compact = false }: { compact?: boolean }) {
  const [open, setOpen] = useState(false);

  const { createFornecedor, creating } = useFornecedores();

  const { createFazenda } = useCreateFazenda();

  async function handleCreateFornecedor(data: {
    nome: string;
    sobrenome?: string;
    telefone?: string;
    estado?: string;
    observacoes?: string;

    criarFazenda?: boolean;

    nomeFazenda?: string;
    cidadeFazenda?: string;
    estadoFazenda?: string;
  }) {
    const fornecedor = await createFornecedor({
      nome: data.nome,
      sobrenome: data.sobrenome,
      telefone: data.telefone,
      estado: data.estado,
      observacoes: data.observacoes,
    });

    if (data.criarFazenda && data.nomeFazenda?.trim()) {
      await createFazenda({
        fornecedorId: fornecedor.id,
        payload: {
          nome: data.nomeFazenda.trim(),
          cidade: data.cidadeFazenda?.trim(),
          estado: data.estadoFazenda?.trim().toUpperCase(),
        },
      });
    }

    setOpen(false);
  }

  return (
    <>
      {/* CARD (ação rápida; abre o modal existente) */}
      {compact ? <button type="button" className={ui.newButton} onClick={() => setOpen(true)}><UserPlus size={16} aria-hidden="true"/>Novo fornecedor</button> : <QuickActionTile
        icon={UserPlus}
        title="Cadastro de fornecedor"
        description="Produtor e fazendas de origem das compras."
        actionLabel="Novo Fornecedor"
        onAction={() => setOpen(true)}
      />}

      {/* ====================================================== */}
      {/* MODAL */}
      {/* ====================================================== */}

      {open && <NovoFornecedorModal creating={creating} onSubmit={handleCreateFornecedor} onClose={() => setOpen(false)} />}
    </>
  );
}

type FornecedorFormData = Parameters<typeof FornecedorForm>[0]["onSubmit"];

function NovoFornecedorModal({
  creating,
  onSubmit,
  onClose,
}: {
  creating: boolean;
  onSubmit: FornecedorFormData;
  onClose: () => void;
}) {
  const dialogRef = useModalFocus(true, onClose);

  useEffect(() => {
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = overflow;
    };
  }, []);

  const dialog = (
    <div className="fixed inset-0 z-[300] flex items-end justify-center bg-black/50 sm:items-center sm:p-4">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="novo-fornecedor-titulo"
        tabIndex={-1}
        className="flex max-h-[100dvh] w-full max-w-[560px] flex-col overflow-hidden rounded-t-2xl bg-white outline-none sm:max-h-[90dvh] sm:rounded-2xl sm:border sm:border-[color:var(--border-soft)] sm:shadow-xl"
      >
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-[color:var(--border-soft)] px-4 py-2.5 sm:px-5">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[color:var(--brand-soft)] text-[color:var(--brand)]">
              <UserPlus size={18} aria-hidden="true" />
            </span>
            <h2 id="novo-fornecedor-titulo" className="text-[17px] font-semibold">
              Novo fornecedor
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar cadastro de fornecedor"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[color:var(--border-soft)] text-[color:var(--muted)] hover:bg-[color:var(--surface-100)]"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3 sm:px-5">
          <FornecedorForm loading={creating} onSubmit={onSubmit} onCancel={onClose} />
        </div>
      </div>
    </div>
  );

  return typeof document === "undefined" ? dialog : createPortal(dialog, document.body);
}
