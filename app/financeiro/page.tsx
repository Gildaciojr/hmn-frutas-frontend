"use client";
import { HistoricoRegistro } from "@/modules/gestao/GestaoRegistro";

import { AcordosPanel } from "@/modules/acordos/AcordosPanel";
import { AppLayout } from "@/ui/layout/AppLayout";

import { FinanceiroDashboard } from "@/modules/vendas/components/financeiro/FinanceiroDashboard";

export default function FinanceiroPage() {
  return (
    <AppLayout>
      <div className="max-w-[1400px] mx-auto px-2 sm:px-0">
        <FinanceiroDashboard />
        <div className="my-3"><HistoricoRegistro /></div>
        <AcordosPanel />
      </div>
    </AppLayout>
  );
}