"use client";

import { useState } from "react";
import Link from "next/link";
import { BarChart3, Users } from "lucide-react";
import { UltimasComprasCard } from "./UltimasComprasCard";
import { VendasFiltersCard } from "@/modules/vendas-relatorios/components/VendasFiltersCard";
import { VendasResumoCard } from "@/modules/vendas-relatorios/components/VendasResumoCard";
import { VendasRelatorioTable } from "@/modules/vendas-relatorios/components/VendasRelatorioTable";
import { useVendasRelatorio } from "@/modules/vendas-relatorios/hooks/useVendasRelatorio";
import type { SearchVendaParams } from "@/modules/vendas-relatorios/services/vendas-relatorios.service";

import { ClientesTable } from "@/modules/clientes/components/ClientesTable";
import { NovaVendaCard } from "./NovaVendaCard";
import { useClientes } from "@/modules/clientes/hooks/useClientes";
import { EstoqueCard } from "@/modules/estoque/components/EstoqueCard";
import { NovoClienteQuickCard } from "@/modules/clientes/components/NovoClienteQuickCard";
import { guardInternalLink } from "@/ui/layout/draft-guard-link";

export function VendasAdminDashboard() {
  const { clientes } = useClientes();
  const [reportFilters, setReportFilters] = useState<SearchVendaParams | null>(null);
  const [reportExpanded, setReportExpanded] = useState(false);
  const report = useVendasRelatorio(reportFilters ?? {}, Boolean(reportFilters));

  return (
    <>
      <div className="max-w-[1400px] mx-auto space-y-4 sm:space-y-6">
        {/* ================= CABEÇALHO ================= */}
        <header className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
          <div className="min-w-0">
            <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-[color:var(--accent-strong)]">
              Operação
            </p>
            <h1 className="text-[24px] sm:text-[28px] font-semibold tracking-[-0.01em] text-[color:var(--foreground)]">
              Vendas
            </h1>
          </div>
        </header>

        {/* ================= OPERAÇÃO ================= */}
        {/*
          Mobile: estoque → nova venda → apoio (cliente, últimas compras, relatórios).
          Desktop (xl): nova venda à esquerda; estoque e apoio fixos na coluna direita,
          para o formulário começar acima da dobra em 1366×768.
        */}
        <div className="grid grid-cols-1 xl:grid-cols-12 xl:grid-rows-[auto_1fr] gap-4 xl:gap-5 items-start">
          <div className="min-w-0 xl:col-span-4 xl:col-start-9 xl:row-start-1">
            <EstoqueCard compact />
          </div>

          <div className="min-w-0 xl:col-span-8 xl:col-start-1 xl:row-start-1 xl:row-span-2">
            <NovaVendaCard />
          </div>

          <aside aria-label="Apoio à venda" className="min-w-0 space-y-4 xl:col-span-4 xl:col-start-9 xl:row-start-2">
            <NovoClienteQuickCard />

            <UltimasComprasCard />

            <section className="soft-card rounded-2xl p-3 sm:p-4 min-w-0 space-y-3">
              <div className="flex flex-col gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <BarChart3 size={20} className="mt-0.5 shrink-0 text-emerald-700" aria-hidden="true" />
                  <div className="min-w-0">
                    <h2 className="text-sm font-semibold">Relatórios de vendas</h2>
                    <p className="text-xs text-[color:var(--muted)]">Consulte vendas, filtros, indicadores e exportações.</p>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button type="button" aria-expanded={reportExpanded} aria-controls="vendas-dashboard-relatorio" onClick={() => setReportExpanded(!reportExpanded)} className="min-h-11 rounded-xl border border-[color:var(--border-strong)] px-3 text-xs font-semibold hover:bg-emerald-50">
                    {reportExpanded ? "Recolher relatório" : "Ver relatório"}
                  </button>
                  <Link href="/relatorios" onClick={guardInternalLink} className="inline-flex min-h-11 items-center justify-center rounded-xl border border-emerald-200 px-3 text-xs font-semibold text-emerald-700 hover:bg-emerald-50">Central de relatórios</Link>
                </div>
              </div>
            </section>
          </aside>
        </div>

        {/* Relatório expandido ocupa a largura toda (tabela precisa de espaço). */}
        <section id="vendas-dashboard-relatorio" hidden={!reportExpanded} aria-label="Relatório de vendas" data-draft-ignore className="hmn-reports soft-card rounded-2xl p-3 sm:p-4 min-w-0">
          <div className="space-y-4 min-w-0">
            <VendasFiltersCard
              clientes={clientes}
              loading={report.loading}
              onSearch={(filters) =>
                setReportFilters({ ...filters, page: 1, pageSize: 25 })
              }
              onClear={() => setReportFilters(null)}
            />
            {reportFilters ? (
              <>
                {!report.loading && !report.error && report.summary && (
                  <VendasResumoCard summary={report.summary} />
                )}
                <VendasRelatorioTable
                  vendas={report.vendas}
                  loading={report.loading}
                  error={report.error?.message}
                  onRetry={() => void report.refetch()}
                  pagination={report.pagination}
                  onPageChange={(page) => setReportFilters({ ...reportFilters, page })}
                />
              </>
            ) : (
              <p className="rounded-[var(--radius-md)] border border-dashed border-[color:var(--border-strong)] bg-white px-4 py-3 text-sm text-[color:var(--muted)]">
                Selecione os filtros e gere o relatório de vendas. Sem status
                selecionado, canceladas são excluídas.
              </p>
            )}
          </div>
        </section>

        {/* ================= CLIENTES ================= */}
        <section
          aria-labelledby="vendas-clientes-title"
          className="rounded-[var(--radius-lg)] border border-[color:var(--border-soft)] bg-white shadow-[var(--shadow-soft)] p-3 sm:p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-[color:var(--brand-soft)] text-[color:var(--brand)]">
                <Users size={20} aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[color:var(--brand)]">
                  Gestão de relacionamento
                </p>
                <h2 id="vendas-clientes-title" className="text-[20px] sm:text-[22px] font-semibold leading-tight text-[color:var(--foreground)]">
                  Clientes
                </h2>
              </div>
            </div>

            <p className="rounded-full bg-[color:var(--surface-200)] px-3 py-1 text-[13px] font-semibold tabular text-[color:var(--foreground)]">
              {clientes?.length ?? 0} <span className="font-medium text-[color:var(--muted)]">registros</span>
            </p>
          </div>

          <ClientesTable />
        </section>
      </div>
    </>
  );
}
