"use client";

import ui from "@/ui/operational/operational.module.css";
import { useState } from "react";

import { QuickActionTile } from "@/ui/dashboard/QuickActionTile";

import { UserPlus } from "lucide-react";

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

      {open && (
        <div
          className="
            fixed
            inset-0

            z-[999]

            bg-[rgba(15,23,42,0.52)]

            backdrop-blur-[3px]
            sm:backdrop-blur-[6px]

            flex

            items-end
            md:items-center

            justify-center

            overflow-hidden
            overscroll-none

            p-2
            sm:p-3
          "
        >
          <div
            className="
              relative

              overflow-y-auto
              overflow-x-hidden

              w-full

              max-w-[680px]

              max-h-[calc(100dvh-1rem)]
              sm:max-h-[calc(100dvh-1.5rem)]

              rounded-[24px]
              sm:rounded-[32px]

              border
              border-emerald-200/40

              bg-[linear-gradient(180deg,rgba(255,255,255,0.97),rgba(236,253,245,0.94))]

              p-3

              sm:p-6

              shadow-[0_16px_44px_rgba(16,185,129,0.10)]
              sm:shadow-[0_30px_90px_rgba(16,185,129,0.12)]

              backdrop-blur-none
              sm:backdrop-blur-xl

              overscroll-contain
            "
          >
            {/* ============================================== */}
            {/* FX */}
            {/* ============================================== */}

            <div
              className="
                hidden sm:block
                absolute

                top-[-80px]
                right-[-80px]

                w-[140px]
                h-[140px]

                md:w-[240px]
                md:h-[240px]

                rounded-full

                bg-emerald-400/10

                blur-[70px]
              "
            />

            <div
              className="
                hidden sm:block
                absolute inset-0

                opacity-[0.03]

                bg-[linear-gradient(rgba(0,0,0,0.4)_1px,transparent_1px),
                    linear-gradient(90deg,rgba(0,0,0,0.4)_1px,transparent_1px)]

                bg-[size:24px_24px]
              "
            />

            {/* ============================================== */}
            {/* HEADER */}
            {/* ============================================== */}

            <div className="relative z-10 mb-3 sm:mb-5">
              <div
                className="
                  inline-flex

                  items-center

                  gap-2

                  rounded-full

                  border
                  border-emerald-300/40

                  bg-emerald-400/10

                  px-2.5
                  py-1
                  sm:px-3
                  sm:py-1.5

                  text-[11px]
                  font-semibold

                  uppercase
                  tracking-[0.18em]

                  text-emerald-700
                "
              >
                <div className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                Cadastro
              </div>

              <h2
                className="
                  mt-3

                  text-[20px]

                  sm:text-[28px]

                  font-semibold

                  tracking-[-0.04em]

                  text-[color:var(--foreground)]
                "
              >
                Novo Fornecedor
              </h2>

              <p
                className="
                  hidden sm:block
                  mt-2

                  text-[14px]

                  leading-snug

                  text-[color:var(--muted)]
                "
              >
                Configure fornecedores e fazendas.
              </p>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="
    absolute

    top-0
    right-0

    h-11
    w-11

    md:h-10
    md:w-10

    rounded-xl

    border
    border-[color:var(--border-soft)]

    bg-white/70

    flex
    items-center
    justify-center

    transition-all
    duration-200

    sm:hover:bg-white
  "
              >
                ✕
              </button>
            </div>

            {/* ============================================== */}
            {/* FORM */}
            {/* ============================================== */}

            <div className="relative z-10">
              <FornecedorForm
                loading={creating}
                onSubmit={handleCreateFornecedor}
              />
            </div>
          </div>
        </div>
      )}
    </>
  );
}
