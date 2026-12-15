"use client";
import { useState } from "react";
import { OnlineIndicators } from "@/modules/relatorios/OnlineIndicators";
import Link from "next/link";
import {
  ArrowLeft,
  BarChart3,
  ShoppingCart,
  Truck,
  Wallet,
  Users,
  Handshake,
} from "lucide-react";
import "./reports.css";
import { NegociarSaldoButton } from "@/modules/acordos/NegociarSaldoDialog";
import { AppLayout } from "@/ui/layout/AppLayout";
import {
  ComprasReport,
  VendasReport,
} from "@/modules/relatorios/AnalyticalReports";
import { PartyReports } from "@/modules/relatorios/PartyReports";
import { RelatorioProducao } from "@/modules/vendas/components/financeiro/RelatorioProducao";

const areas = [
  { id: "indicadores", label: "Indicadores", description: "Evolução e despesas", icon: BarChart3 },
  {
    id: "compras",
    label: "Compras",
    description: "Fornecedor e período",
    icon: Truck,
  },
  {
    id: "vendas",
    label: "Vendas",
    description: "Cliente e operação",
    icon: ShoppingCart,
  },
  {
    id: "financeiro",
    label: "Financeiro",
    description: "Produção e período",
    icon: Wallet,
  },
  {
    id: "clientes",
    label: "Clientes",
    description: "Extrato consolidado",
    icon: Users,
  },
  {
    id: "fornecedores",
    label: "Fornecedores",
    description: "Histórico consolidado",
    icon: Handshake,
  },
] as const;
type Area = (typeof areas)[number]["id"];
export default function RelatoriosPage() {
  const [area, setArea] = useState<Area>("compras");
  return (
    <AppLayout>
      <main data-draft-ignore className="hmn-reports max-w-[1400px] mx-auto px-1 sm:px-0 space-y-3 min-w-0">
        <header className="flex items-center justify-between gap-2 py-1 sm:py-2">
          <div className="flex min-w-0 items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
              <BarChart3 size={20} aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h1 className="text-base font-semibold tracking-tight text-slate-900 sm:text-xl">
                Central de Relatórios
              </h1>
              <p className="mt-0.5 hidden text-xs text-slate-500 sm:block">
                Compras, vendas, financeiro, clientes e fornecedores.
              </p>
            </div>
          </div>
          <div className="ml-auto">
            <NegociarSaldoButton
              key={area}
              tipoInicial={
                area === "vendas" || area === "clientes" ? "ENTRADA" : "SAIDA"
              }
            />
          </div>
          <Link
            aria-label="Voltar ao painel"
            title="Voltar ao painel"
            href="/dashboard"
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1 rounded-lg px-2 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-emerald-600"
          >
            <ArrowLeft size={15} aria-hidden="true" />
            <span className="sr-only sm:not-sr-only">Voltar ao painel</span>
          </Link>
        </header>
        <div className="min-w-0">
        <nav
          aria-label="Áreas de relatórios"
          onClickCapture={(event) => {
            if (event.target instanceof Element) event.target.closest("button")?.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
          }}
          onFocusCapture={(event) => event.target.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" })}
          className="flex min-w-0 gap-2 overflow-x-auto overscroll-x-contain pb-1 lg:grid lg:grid-cols-6"
        >
          {areas.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={area === item.id}
              onClick={() => setArea(item.id)}
              className={`min-w-36 shrink-0 lg:min-w-0 min-h-[44px] flex items-center gap-2 rounded-xl border px-3 py-2.5 text-left break-words transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600  ${area === item.id ? "border-emerald-300 bg-emerald-50 text-emerald-800" : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50"}`}
            >
              <item.icon size={17} className="shrink-0" aria-hidden="true" />
              <span className="min-w-0">
                <span className="block text-sm font-semibold">
                  {item.label}
                </span>
                <span className="hidden text-[11px] mt-0.5 text-slate-500 xl:block">
                  {item.description}
                </span>
              </span>
            </button>
          ))}
        </nav>
        <p className="mt-0.5 flex items-center justify-between text-[11px] text-slate-600 lg:hidden">
          <button type="button" aria-label="Áreas anteriores" onClick={() => document.querySelector('[aria-label="Áreas de relatórios"]')?.scrollBy({ left: -240, behavior: "smooth" })} className="min-h-11 min-w-11 px-2">←</button>
          <span>Deslize ou use as setas para ver todas as áreas</span>
          <button type="button" aria-label="Mais áreas" onClick={() => document.querySelector('[aria-label="Áreas de relatórios"]')?.scrollBy({ left: 240, behavior: "smooth" })} className="min-h-11 min-w-11 px-2">→</button>
        </p>
        </div>
        <div
          className="min-w-0 space-y-4"
          aria-label={`Relatórios de ${areas.find((item) => item.id === area)?.label}`}
        >
          {area === "indicadores" && <OnlineIndicators />}
          {area === "compras" && <ComprasReport />}
          {area === "vendas" && <VendasReport />}
          {area === "financeiro" && (
            <>
              <p className="rounded-xl bg-slate-50 px-3 py-2 text-xs leading-relaxed text-slate-600">
                Produção registra valores operacionais nominais. Consulte
                recebido, pago, a receber e a pagar no{" "}
                <Link
                  href="/financeiro"
                  className="underline inline-flex min-h-[44px] items-center"
                >
                  painel financeiro
                </Link>
                .
              </p>
              <div className="min-w-0 max-w-full overflow-x-auto">
                <RelatorioProducao />
              </div>
            </>
          )}
          {(area === "clientes" || area === "fornecedores") && (
            <PartyReports key={area} kind={area} />
          )}
        </div>
      </main>
    </AppLayout>
  );
}
