"use client";
import ui from "@/ui/operational/operational.module.css";


import { enumLabel } from "@/shared/utils/enum-label";
import type { Compra } from "@/modules/compras/hooks/useCompras";
import type { ComprasReportResponse } from "../services/compras-relatorios.service";
import { formatOperationalDate } from "@/shared/utils/report-period";
import { OperacaoBotoes, type AcaoOperacao } from "../../documentos/OperacaoBotoes";

interface Props {
  compras: Compra[];
  loading?: boolean;
  error?: string;
  onRetry?: () => void;
  pagination?: ComprasReportResponse["pagination"];
  onPageChange?: (page: number) => void;
  onAcao?: (compraId: string, acao: AcaoOperacao) => void;
}

function formatCurrency(value: number | string) {
  return Number(value).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

function formatKg(value: number) {
  return `${value.toLocaleString("pt-BR")} kg`;
}

export function ComprasRelatorioTable({ compras, loading, error, onRetry, pagination, onPageChange, onAcao }: Props) {
  return (
    <section
      className={`${ui.reportResults}
        soft-card

        overflow-hidden

        rounded-[var(--radius-lg)]
      `}
    >
      {/* HEADER */}

      <div
        className="
          px-3
          sm:px-5

          py-3
          sm:py-4

          border-b

          border-[color:var(--border-soft)]
        "
      >
        <h2
          className="
            text-[14px]
            font-semibold

            tracking-tight
          "
        >
          Resultado da pesquisa
        </h2>

        <p
          className="
            mt-1

            text-[11px]

            text-[color:var(--muted)]
          "
        >
          {pagination?.total ?? compras.length} registro(s) encontrado(s)
        </p>
      </div>

      {/* EMPTY */}

      {loading && <p role="status" className="p-5 text-sm">Carregando relatório de compras...</p>}
      {error && !loading && (
        <div role="alert" className="p-5 text-sm text-red-700">
          <p>Não foi possível carregar o relatório. {error}</p>
          <button type="button" onClick={onRetry} className="min-h-[44px] mt-2 rounded-lg border px-3">Tentar novamente</button>
        </div>
      )}

      {!loading && !error && compras.length === 0 && (
        <div
          className="
            p-5
            sm:p-10

            text-center

            text-[15px]
            sm:text-sm

            text-[color:var(--muted)]
          "
        >
          Nenhuma compra encontrada para os filtros informados.
        </div>
      )}

      {/* TABLE */}

      {!loading && !error && compras.length > 0 && (
        <>
          {/* MOBILE CARDS */}
          <div className="lg:hidden p-3 sm:p-4 space-y-3">
            {compras.map((compra) => (
              <div
                key={compra.id}
                className="
            rounded-[18px]
            border border-[color:var(--border-soft)]
            bg-[color:var(--surface-100)]
            p-3

            sm:p-5
            shadow-none
            sm:hover:shadow-[0_12px_30px_rgba(0,0,0,0.06)]

            transition-all
            space-y-3
          "
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div>
                    <p className="text-[11px] text-[color:var(--muted)]">
                      Fornecedor
                    </p>

                    <p className="text-[15px] sm:text-sm font-semibold text-[color:var(--foreground)]">
                      {compra.fornecedor?.nome ?? compra.cliente?.nome ?? "-"}
                    </p>
                  </div>

                  <span
                    className={`
                shrink-0 inline-flex px-2.5 py-1 rounded-full
                text-[12px] sm:text-[11px] font-medium
                ${
                  compra.status === "FECHADA"
                    ? "bg-emerald-100 text-emerald-700"
                    : compra.status === "ABERTA"
                      ? "bg-amber-100 text-amber-700"
                      : "bg-red-100 text-red-700"
                }
              `}
                  >
                    {enumLabel(compra.status)}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <MobileInfo
                    label="Fazenda"
                    value={compra.fazendaFornecedor?.nome ?? "-"}
                  />
                  <MobileInfo
                    label="Data"
                    value={formatOperationalDate(compra.dataCompra)}
                  />
                  <MobileInfo label="Placa" value={compra.placa} />
                  <MobileInfo
                    label="Kg líquido"
                    value={formatKg(compra.kgLiquido)}
                  />
                  <MobileInfo
                    label="Frutas"
                    value={String(compra.quantidadeFrutas)}
                  />
                  <MobileInfo
                    label="Preço/Kg"
                    value={formatCurrency(compra.precoKg)}
                  />
                </div>

                <div
                  className="
              rounded-none
              sm:rounded-[16px]
              border-0
              border-t border-emerald-200
              sm:border
              bg-transparent
              sm:bg-emerald-50
              px-0 py-0 pt-2
              sm:px-3 sm:py-2
            "
                >
                  <p className="text-[11px] text-emerald-700/80">Total</p>
                  <p className="text-[18px] sm:text-[20px] lg:text-[22px] font-semibold text-emerald-700">
                    {formatCurrency(compra.valorTotal)}
                  </p>
                </div>
                {onAcao && (
                  <OperacaoBotoes tipo="compra" id={compra.id}
                    referencia={compra.numeroFolha ?? ""}
                    cancelada={compra.status === "CANCELADA"}
                    onAcao={(acao) => onAcao(compra.id, acao)}
                  />
                )}
              </div>
            ))}
          </div>

          {/* DESKTOP TABLE */}
          <div className="hidden lg:block overflow-x-auto">
            <table className="w-full min-w-[1100px]">
              <thead>
                <tr className="border-b border-[color:var(--border-soft)] bg-[color:var(--surface-200)]">
                  <th className="px-4 py-3 text-left text-xs">Fornecedor</th>
                  <th className="px-4 py-3 text-left text-xs">Fazenda</th>
                  <th className="px-4 py-3 text-left text-xs">Data</th>
                  <th className="px-4 py-3 text-left text-xs">Placa</th>
                  <th className="px-4 py-3 text-left text-xs">Kg Líquido</th>
                  <th className="px-4 py-3 text-left text-xs">Frutas</th>
                  <th className="px-4 py-3 text-left text-xs">Preço/Kg</th>
                  <th className="px-4 py-3 text-left text-xs">Total</th>
                  <th className="px-4 py-3 text-left text-xs">Status</th>
                  {onAcao && <th className="px-4 py-3 text-left text-xs">Ações</th>}
                </tr>
              </thead>

              <tbody>
                {compras.map((compra) => (
                  <tr
                    key={compra.id}
                    className="border-b border-[color:var(--border-soft)] hover:bg-black/[0.02] transition-colors"
                  >
                    <td className="px-4 py-3 text-sm">
                      {compra.fornecedor?.nome ?? compra.cliente?.nome ?? "-"}
                    </td>

                    <td className="px-4 py-3 text-sm">
                      {compra.fazendaFornecedor?.nome ?? "-"}
                    </td>

                    <td className="px-4 py-3 text-sm">
                      {formatOperationalDate(compra.dataCompra)}
                    </td>

                    <td className="px-4 py-3 text-sm">{compra.placa}</td>

                    <td className="px-4 py-3 text-sm">
                      {formatKg(compra.kgLiquido)}
                    </td>

                    <td className="px-4 py-3 text-sm">
                      {compra.quantidadeFrutas}
                    </td>

                    <td className="px-4 py-3 text-sm">
                      {formatCurrency(compra.precoKg)}
                    </td>

                    <td className="px-4 py-3 text-sm font-medium">
                      {formatCurrency(compra.valorTotal)}
                    </td>

                    <td className="px-4 py-3">
                      <span
                        className={`
                    inline-flex px-2.5 py-1 rounded-full text-[11px] font-medium
                    ${
                      compra.status === "FECHADA"
                        ? "bg-emerald-100 text-emerald-700"
                        : compra.status === "ABERTA"
                          ? "bg-amber-100 text-amber-700"
                          : "bg-red-100 text-red-700"
                    }
                  `}
                      >
                        {enumLabel(compra.status)}
                      </span>
                    </td>
                    {onAcao && (
                      <td className="px-4 py-3">
                        <OperacaoBotoes tipo="compra" id={compra.id}
                          referencia={compra.numeroFolha ?? ""}
                          cancelada={compra.status === "CANCELADA"}
                          onAcao={(acao) => onAcao(compra.id, acao)}
                        />
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      {pagination && pagination.totalPages > 0 && !error && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t p-3 text-sm">
          <span>Página {pagination.page} de {pagination.totalPages} · {pagination.total} operações</span>
          <div className="flex gap-2">
            <button type="button" disabled={loading || pagination.page <= 1} onClick={() => onPageChange?.(pagination.page - 1)} className="min-h-[44px] rounded-lg border px-3 disabled:opacity-40">Anterior</button>
            <button type="button" disabled={loading || pagination.page >= pagination.totalPages} onClick={() => onPageChange?.(pagination.page + 1)} className="min-h-[44px] rounded-lg border px-3 disabled:opacity-40">Próxima</button>
          </div>
        </div>
      )}
    </section>
  );
}
function MobileInfo({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <p
        className="
          text-[11px]
          text-[color:var(--muted)]
        "
      >
        {label}
      </p>

      <p
        className="
          break-words
          text-sm
          font-medium
          text-[color:var(--foreground)]
        "
      >
        {value}
      </p>
    </div>
  );
}
