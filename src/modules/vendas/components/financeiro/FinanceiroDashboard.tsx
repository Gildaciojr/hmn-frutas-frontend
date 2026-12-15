"use client";

import { ShoppingCart,Truck,ArrowLeftRight,FileText,type LucideIcon } from "lucide-react";
import { motion } from "framer-motion";
import { useState } from "react";

import { FinanceiroResumo } from "../FinanceiroResumo";
import { FinanceiroModal } from "../FinanceiroModal";
import { useFinanceiroModalStore } from "@/core/stores/useFinanceiroModalStore";

import { AdminOperacoesResumo } from "../AdminOperacoesResumo";
import { FinanceiroVendasTable } from "./FinanceiroVendasTable";
import { CaixaPeriodoChart } from "./CaixaPeriodoChart";
import { FinanceiroComprasTable } from "./FinanceiroComprasTable";
import { RelatorioProducao } from "./RelatorioProducao";

type FinanceiroTab = "vendas" | "compras" | "fluxo" | "producao";

const FINANCEIRO_TABS:readonly {id:FinanceiroTab;label:string;icon:LucideIcon}[]=[{id:"vendas",label:"A receber",icon:ShoppingCart},{id:"compras",label:"A pagar",icon:Truck},{id:"fluxo",label:"Caixa realizado",icon:ArrowLeftRight},{id:"producao",label:"Produção",icon:FileText}];

export function FinanceiroDashboard() {
  const [tab, setTab] = useState<FinanceiroTab>("vendas");

  const { openModal } = useFinanceiroModalStore();

  return (
    <>
      <div className="space-y-3">
        {/* ================= HEADER ================= */}
        <div
          className="
    flex

    flex-col

    sm:flex-row

    sm:items-center

    justify-between

    gap-3

  "
        >
          <div
            className="
    flex
    items-center
    justify-start

    gap-3
  "
          >
            <div
              className="
                w-10 h-10 rounded-[20px]
                bg-gradient-to-br from-emerald-500 to-emerald-700
                flex items-center justify-center
                text-white text-sm
                shadow-[0_10px_24px_rgba(4,120,87,0.18)]
              "
            >
              ↗
            </div>

            <div className="flex flex-col">
              <h2 className="text-[24px] sm:text-[28px] font-semibold tracking-tight text-[color:var(--foreground)]">
                Financeiro
              </h2>
            </div>
          </div>
        </div>

        {/* ================= CARD PRINCIPAL ================= */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="
            rounded-[var(--radius-md)]
            border border-[color:var(--border-soft)]
            bg-[color:var(--surface-100)]
            shadow-[var(--shadow-card)]

            overflow-hidden

            min-w-0
          "
        >
          {/* ================= RESUMO ================= */}
          <div className="p-2.5 pb-2">
            <FinanceiroResumo />
          </div>

          <div className="h-px bg-[color:var(--border-soft)]" />

          {/* ================= TABS ================= */}
          <div className="px-3 py-2">
            <div className="flex items-center gap-1 relative overflow-x-auto overscroll-x-contain snap-x rounded-[var(--radius-md)] bg-[color:var(--surface-200)] p-1">
              {FINANCEIRO_TABS.map((item) => {
                const active = tab === item.id;

                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={active}
                    style={{ scrollSnapAlign: "start" }}
                    onClick={() => setTab(item.id)}
                    className={`
                      relative flex shrink-0 items-center gap-1.5
                      min-h-[44px] md:min-h-[38px]
                      px-3.5 py-2
                      text-[13px]
                      rounded-[var(--radius-sm)]
                      whitespace-nowrap
                      transition-all
                      ${
                        active
                          ? "bg-white text-[color:var(--brand)] shadow-[0_1px_3px_rgba(0,0,0,0.08)]"
                          : "text-[color:var(--muted)] hover:text-[color:var(--foreground)]"
                      }
                    `}
                  >
                    <item.icon size={15} aria-hidden="true"/>
                    <span className="font-medium">{item.label}</span>

                    {active && (
                      <motion.div
                        layoutId="financeiro-tab-indicator"
                        className="
                          absolute bottom-[-4px] left-0 right-0
                          h-[2px]
                          bg-[color:var(--brand)]
                          rounded-full
                        "
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* ================= CONTEÚDO ================= */}
          <div className="border-t border-[color:var(--border-soft)]">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3">
              <div className="space-y-0.5">
                <h3 className="text-[16px] sm:text-[14px] font-semibold text-[color:var(--foreground)]">
                  {tab === "vendas" && "Contas a receber"}
                  {tab === "compras" && "Contas a pagar"}
                  {tab === "fluxo" && "Caixa realizado"}
                  {tab === "producao" && "Relatório de Produção"}
                </h3>

                <p className="text-[12px] sm:text-[11px] text-[color:var(--muted)]">
                  {tab === "vendas" && "Vendas e recebimentos"}
                  {tab === "compras" && "Compras e pagamentos"}
                  {tab === "fluxo" && "Recebimentos e pagamentos realizados"}
                  {tab === "producao" && "Produção operacional por usuário"}
                </p>
              </div>

            </div>

            {/* ================= BODY ================= */}
            <div className="px-3 sm:px-4 pb-4 pt-3">
              {tab === "vendas" && (
                <motion.div
                  key="vendas"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                >
                  <FinanceiroVendasTable />
                </motion.div>
              )}

              {tab === "compras" && (
                <motion.div
                  key="compras"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                >
                  <FinanceiroComprasTable />
                </motion.div>
              )}

              {tab === "fluxo" && (
                <motion.div
                  key="fluxo"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                >
                  <div className="space-y-3">
                    <CaixaPeriodoChart />
                    <AdminOperacoesResumo />
                  </div>
                </motion.div>
              )}

              {tab === "producao" && (
                <motion.div
                  key="producao"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                >
                  <RelatorioProducao />
                </motion.div>
              )}
            </div>
          </div>
        </motion.div>
      </div>

      <FinanceiroModal />
    </>
  );
}

