"use client";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import { api } from "@/core/http/api";
import { searchCompras } from "@/modules/compras-relatorios/services/compras-relatorios.service";
import { searchVendas } from "@/modules/vendas-relatorios/services/vendas-relatorios.service";
import { collectReport } from "@/shared/report-export/report-export";
import {
  formatOperationalDate,
  getBusinessTodayYmd,
} from "@/shared/utils/report-period";
import { EstoqueCard } from "@/modules/estoque/components/EstoqueCard";
import { FinanceiroResumo } from "@/modules/vendas/components/FinanceiroResumo";
import type { DespesaOperacional } from "@/modules/despesas-operacionais/services/despesas-operacionais.service";
import {
  buildSeries,
  chartBounds,
  groupExpenses,
  moneyCents,
  type ChartPoint,
} from "./chart-data";
const control =
  "min-h-11 rounded-xl border border-slate-300 px-3 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-emerald-700";
function Series({ points }: { points: readonly ChartPoint[] }) {
  const [selected, setSelected] = useState(points.length - 1);
  const index = Math.min(selected, points.length - 1),
    point = points[index];
  if (!point) return <p>Nenhuma operação no período.</p>;
  const max = Math.max(
      1,
      ...points.flatMap((p) => [Number(p.purchases), Number(p.sales)]),
    ),
    min = Math.min(
      0,
      ...points.flatMap((p) => [Number(p.purchases), Number(p.sales)]),
    );
  const x = (i: number) => 24 + (i * 592) / Math.max(1, points.length - 1),
    y = (v: bigint) => 156 - ((Number(v) - min) * 130) / (max - min);
  const line = (field: "purchases" | "sales") =>
    points.map((p, i) => `${x(i)},${y(p[field])}`).join(" ");
  return (
    <>
      <output
        aria-live="polite"
        className="block min-h-16 rounded-xl bg-slate-50 px-3 py-2 text-xs"
        data-chart-selection
      >
        <strong>{formatOperationalDate(point.date)}</strong>
        <span className="block">
          Compras {moneyCents(point.purchases)} · Vendas{" "}
          {moneyCents(point.sales)}
        </span>
      </output>
      <svg
        viewBox="0 0 640 180"
        className="mx-auto mt-2 w-full max-w-[760px] touch-pan-y"
        role="img"
        aria-label="Evolução diária de compras e vendas nominais. Selecione o dia no controle abaixo."
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          setSelected(
            Math.max(
              0,
              Math.min(
                points.length - 1,
                Math.round(
                  ((((e.clientX - r.left) / r.width) * 640 - 24) / 592) *
                    (points.length - 1),
                ),
              ),
            ),
          );
        }}
        onPointerDown={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          setSelected(
            Math.max(
              0,
              Math.min(
                points.length - 1,
                Math.round(
                  ((((e.clientX - r.left) / r.width) * 640 - 24) / 592) *
                    (points.length - 1),
                ),
              ),
            ),
          );
        }}
      >
        <line x1="24" x2="616" y1="156" y2="156" stroke="#cbd5e1" />
        <polyline
          points={line("purchases")}
          fill="none"
          stroke="#334155"
          strokeWidth="3"
          strokeDasharray="6 3"
        />
        <polyline
          points={line("sales")}
          fill="none"
          stroke="#047857"
          strokeWidth="3"
        />
        <line
          x1={x(index)}
          x2={x(index)}
          y1="20"
          y2="156"
          stroke="#64748b"
          strokeDasharray="3 3"
        />
        <circle cx={x(index)} cy={y(point.purchases)} r="5" fill="#334155" />
        <circle cx={x(index)} cy={y(point.sales)} r="5" fill="#047857" />
      </svg>
      <div className="flex justify-between text-[11px] text-slate-600">
        <span>{formatOperationalDate(points[0].date)}</span>
        <span>Compras — tracejado · Vendas — contínuo</span>
        <span>{formatOperationalDate(points[points.length - 1].date)}</span>
      </div>
      <label className="block text-xs text-slate-600">
        Selecionar dia
        <input
          aria-label="Selecionar dia do gráfico"
          className="block min-h-11 w-full accent-emerald-700"
          type="range"
          min="0"
          max={points.length - 1}
          step="1"
          value={index}
          onChange={(e) => setSelected(Number(e.target.value))}
        />
      </label>
    </>
  );
}
export function OnlineIndicators() {
  const [days, setDays] = useState<30 | 90 | 180>(30),
    today = getBusinessTodayYmd(),
    bounds = chartBounds(days, today);
  const query = useQuery({
    queryKey: ["online-indicators", bounds.start, bounds.end],
    retry: false,
    staleTime: 30000,
    queryFn: async () => {
      const filters = { dataInicio: bounds.start, dataFim: bounds.end };
      const [purchases, sales, expenses] = await Promise.all([
        (async () => {
          const first = await searchCompras({
            ...filters,
            page: 1,
            pageSize: 100,
          });
          return first.pagination.total
            ? collectReport((page, pageSize) =>
                page === 1
                  ? Promise.resolve(first)
                  : searchCompras({ ...filters, page, pageSize }),
              )
            : { items: first.items, summary: first.summary };
        })(),
        (async () => {
          const first = await searchVendas({
            ...filters,
            page: 1,
            pageSize: 100,
          });
          return first.pagination.total
            ? collectReport((page, pageSize) =>
                page === 1
                  ? Promise.resolve(first)
                  : searchVendas({ ...filters, page, pageSize }),
              )
            : { items: first.items, summary: first.summary };
        })(),
        api.get<{ success: boolean; data: DespesaOperacional[] }>(
          "/despesas-operacionais/search",
          { params: { dataInicial: bounds.start, dataFinal: bounds.end } },
        ),
      ]);
      return {
        points: buildSeries(
          purchases.items.map((p) => ({
            id: p.id,
            date: p.dataCompra,
            value: p.valorTotal,
          })),
          sales.items.map((s) => ({
            id: s.id,
            date: s.dataVenda,
            value: s.valorTotal,
          })),
          bounds.start,
          bounds.end,
        ),
        expenses: groupExpenses(expenses.data.data),
        purchaseTotal: purchases.summary.valorLiquido,
        saleTotal: sales.summary.valorLiquidoVendido,
        count: purchases.items.length + sales.items.length,
      };
    },
  });
  return (
    <section aria-label="Indicadores online" className="space-y-4 min-w-0">
      <div className="flex flex-wrap justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold">Indicadores e evolução</h2>
          <p className="text-xs text-slate-600">
            Dados do servidor · {formatOperationalDate(bounds.start)} a{" "}
            {formatOperationalDate(bounds.end)}
          </p>
        </div>
        <button
          type="button"
          className={control + " inline-flex items-center gap-2"}
          disabled={query.isFetching}
          onClick={() => void query.refetch()}
        >
          <RefreshCw size={16} />
          Atualizar indicadores
        </button>
      </div>
      <div
        data-draft-ignore
        className="flex gap-2"
        aria-label="Período dos indicadores"
      >
        {([30, 90, 180] as const).map((value) => (
          <button
            className={
              control +
              (days === value
                ? " bg-emerald-700 text-white border-emerald-700"
                : " bg-white")
            }
            type="button"
            key={value}
            aria-pressed={days === value}
            onClick={() => setDays(value)}
          >
            {value} dias
          </button>
        ))}
      </div>
      <p className="text-xs text-slate-600">
        Valores nominais de todas as operações no período, excluindo canceladas
        conforme os relatórios. Não representam caixa recebido ou lucro por
        carga.
      </p>
      {query.isFetching && (
        <p role="status">Carregando indicadores do servidor…</p>
      )}
      {query.isError && (
        <p
          role="alert"
          className="rounded-xl bg-red-50 p-3 text-sm text-red-800"
        >
          Não foi possível carregar a série completa. Atualize os indicadores;
          nenhum total parcial é exibido.
        </p>
      )}
      {query.isSuccess && !query.isFetching && (
        <>
          <div className="grid grid-cols-2 gap-2 text-sm">
            <p className="rounded-xl bg-slate-50 p-3">
              Compras no período
              <strong className="block tabular-nums">
                {new Intl.NumberFormat("pt-BR", {
                  style: "currency",
                  currency: "BRL",
                }).format(query.data.purchaseTotal)}
              </strong>
            </p>
            <p className="rounded-xl bg-emerald-50 p-3">
              Vendas no período
              <strong className="block tabular-nums">
                {new Intl.NumberFormat("pt-BR", {
                  style: "currency",
                  currency: "BRL",
                }).format(query.data.saleTotal)}
              </strong>
            </p>
          </div>
          <section
            aria-label="Gráfico de compras e vendas"
            className="min-w-0 rounded-2xl border border-slate-200 p-3"
          >
            <h3 className="mb-2 text-sm font-semibold">
              Compras e vendas por dia
            </h3>
            {query.data.count ? (
              <Series
                key={bounds.start + query.dataUpdatedAt}
                points={query.data.points}
              />
            ) : (
              <p className="text-sm text-slate-600">
                Nenhuma compra ou venda neste período.
              </p>
            )}
          </section>
          <section
            aria-label="Despesas por atividade"
            className="rounded-2xl border border-slate-200 p-3"
          >
            <h3 className="text-sm font-semibold">Despesas por atividade</h3>
            <p className="mb-3 text-xs text-slate-600">
              Agrupadas pelo campo atividade existente, sem criar categorias
              financeiras.
            </p>
            {query.data.expenses.length ? (
              <ul className="space-y-3">
                {query.data.expenses.map((e) => (
                  <li key={e.label} className="text-sm">
                    <div className="flex justify-between gap-3">
                      <span className="min-w-0 break-words">{e.label}</span>
                      <strong className="shrink-0 tabular-nums">
                        {moneyCents(e.value)}
                      </strong>
                    </div>
                    <div className="mt-1 h-2 rounded bg-slate-100">
                      <div
                        className="h-2 rounded bg-emerald-700"
                        style={{
                          width: `${Math.max(0, (Number(e.value) / Math.max(1, Number(query.data.expenses[0].value))) * 100)}%`,
                        }}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-slate-600">
                Nenhuma despesa neste período.
              </p>
            )}
          </section>
        </>
      )}
      <div className="grid gap-3 xl:grid-cols-2">
        <EstoqueCard compact />
        <div>
          <h3 className="mb-2 text-sm font-semibold">
            Financeiro global confirmado
          </h3>
          <FinanceiroResumo />
        </div>
      </div>
    </section>
  );
}
