"use client";

import { useState } from "react";

import { ReceiptText } from "lucide-react";

import { QuickActionTile } from "@/ui/dashboard/QuickActionTile";

import { DespesaOperacionalModal } from "./DespesaOperacionalModal";

export function NovaDespesaCard() {
  const [open, setOpen] = useState(false);

  return (
    <>
      <QuickActionTile
        icon={ReceiptText}
        tone="warning"
        title="Despesa operacional"
        description="Diesel, mão de obra, pedágio e demais custos do dia."
        actionLabel="Nova Despesa"
        onAction={() => setOpen(true)}
      />

      <DespesaOperacionalModal
        open={open}
        onClose={() => setOpen(false)}
      />
    </>
  );
}
