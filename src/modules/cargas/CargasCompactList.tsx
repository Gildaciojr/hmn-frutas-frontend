"use client";
import Link from "next/link";
import { PackageMinus } from "lucide-react";
import type { CargaItem } from "./cargas.service";
import { formatOperationalDate } from "@/shared/utils/report-period";
import { kg, SoldBar } from "./CargaUi";
export function saleBlockReason(c:Pick<CargaItem,"status"|"disponibilidadeMaximaKg"|"novaVendaVinculada">):string{return c.status==='CANCELADA'?'Compra cancelada':c.disponibilidadeMaximaKg<=0?'Sem disponibilidade física para esta carga':'Situação da carga não permite nova venda'}

const sellClass = "rounded-lg bg-emerald-700 px-3 font-semibold text-white disabled:bg-slate-100 disabled:text-slate-500";
const lossClass = "inline-flex items-center justify-center gap-1 rounded-lg border border-[color:var(--border-strong)] bg-white px-2 font-semibold";

export function CargasCompactList({ items, onSale, onLoss }: { items: readonly CargaItem[]; onSale: (id: string) => void; onLoss?: (id: string) => void }) {
  return (
    <>
      {/* ================= NOTEBOOK / DESKTOP ================= */}
      <div className="hidden overflow-hidden rounded-xl border border-[color:var(--border-soft)] bg-white xl:block">
        <table className="w-full table-fixed text-xs">
          <thead className="bg-[color:var(--surface-200)] text-left">
            <tr>
              {[["Folha / data", "w-[10%]"], ["Fornecedor / fazenda", "w-[20%]"], ["Placa", "w-[8%]"], ["Peso bruto", "w-[10%] text-right"], ["Vendido", "w-[15%]"], ["Perdas", "w-[8%] text-right"], ["Saldo nominal", "w-[10%] text-right"], ["Disponível", "w-[10%] text-right"], ["Ações", "w-[14%]"]].map(([label, width]) => (
                <th className={`h-9 px-2 font-semibold ${width}`} key={label}>{label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {items.map((c) => {
              const blocked = !c.novaVendaVinculada.permitida;
              return (
                <tr className="h-12 border-t border-[color:var(--border-soft)] hover:bg-[color:var(--surface-200)]/50" key={c.id}>
                  <td className="px-2">
                    <Link href={`/cargas/${c.id}`} className="font-semibold text-emerald-800 underline">{c.numeroFolha ?? "Sem número"}</Link>
                    <p className="text-[11px] text-[color:var(--muted)]">{formatOperationalDate(c.dataCompra)}</p>
                  </td>
                  <td className="px-2">
                    <p className="truncate font-medium" title={c.fornecedor?.nome}>{c.fornecedor?.nome ?? "Não informado"}</p>
                    <p className="truncate text-[11px] text-[color:var(--muted)]">{c.fazendaFornecedor?.nome ?? "Fazenda não informada"}</p>
                  </td>
                  <td className="px-2 tabular-nums">{c.placa}</td>
                  <td className="px-2 text-right tabular-nums">{kg(c.kgBruto)}</td>
                  <td className="px-2" title={`Vendido ${kg(c.pesoBrutoVendidoExatoKg)}`}>
                    <p className="tabular-nums">{kg(c.pesoBrutoVendidoExatoKg)}</p>
                    <SoldBar compact soldKg={c.pesoBrutoVendidoKg} totalKg={c.kgBruto} />
                  </td>
                  <td className={"px-2 text-right tabular-nums " + (c.perdasEfetivasKg > 0 ? "font-semibold text-amber-800" : "text-[color:var(--muted)]")}>{kg(c.perdasEfetivasExatoKg)}</td>
                  <td className={"px-2 text-right tabular-nums " + (c.disponibilidadeNominal === "NEGATIVA" ? "text-red-800" : "")}>{c.disponibilidadeNominal === "NEGATIVA" ? "Negativo · " : ""}{kg(c.saldoNominalExatoKg)}</td>
                  <td className="px-2 text-right text-[13px] font-semibold tabular-nums">{kg(c.disponibilidadeMaximaExataKg)}</td>
                  <td className="px-2 py-1">
                    <div className="flex gap-1">
                      <button type="button" className={`min-h-9 flex-1 ${sellClass}`} disabled={blocked} title={blocked ? saleBlockReason(c) : undefined} onClick={() => onSale(c.id)}>Vender</button>
                      {onLoss && c.status !== "CANCELADA" && (
                        <button type="button" className={`min-h-9 ${lossClass}`} aria-label={`Registrar perda na folha ${c.numeroFolha ?? "sem número"}`} title="Registrar perda" onClick={() => onLoss(c.id)}><PackageMinus size={15} aria-hidden="true" /></button>
                      )}
                    </div>
                    {blocked && <p className="truncate text-[10px] text-slate-600" title={saleBlockReason(c)}>{saleBlockReason(c)}</p>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* ================= CELULAR / TABLET ================= */}
      <div className="grid grid-cols-1 gap-2 md:grid-cols-2 xl:hidden">
        {items.map((c) => (
          <article key={c.id} className="min-w-0 rounded-xl border border-[color:var(--border-soft)] bg-white px-3 pb-2">
            <div className="flex items-center justify-between gap-2">
              <Link href={`/cargas/${c.id}`} className="inline-flex min-h-11 items-center text-sm font-semibold text-emerald-800 underline">Folha {c.numeroFolha ?? "sem número"}</Link>
              <span className="text-xs text-[color:var(--muted)]">{c.placa} · {formatOperationalDate(c.dataCompra)}</span>
            </div>
            <p className="truncate text-xs" title={`${c.fornecedor?.nome ?? ""} · ${c.fazendaFornecedor?.nome ?? ""}`}>{c.fornecedor?.nome ?? "Fornecedor não informado"} · {c.fazendaFornecedor?.nome ?? "Fazenda não informada"}</p>
            <div className="mt-1 flex items-center justify-between gap-2">
              <div className="min-w-0 flex-1">
                <p className="break-words text-sm font-semibold tabular-nums">Disponível {kg(c.disponibilidadeMaximaExataKg)}</p>
                <div className="mt-1">
                  <SoldBar compact soldKg={c.pesoBrutoVendidoKg} totalKg={c.kgBruto} detail={`de ${kg(c.kgBruto)}${c.perdasEfetivasKg > 0 ? ` · perdas ${kg(c.perdasEfetivasExatoKg)}` : ""}`} />
                </div>
              </div>
              <div className="flex shrink-0 gap-1.5">
                {onLoss && c.status !== "CANCELADA" && (
                  <button type="button" className={`h-11 w-11 ${lossClass}`} aria-label={`Registrar perda na folha ${c.numeroFolha ?? "sem número"}`} onClick={() => onLoss(c.id)}><PackageMinus size={18} aria-hidden="true" /></button>
                )}
                <button type="button" className={`min-h-11 text-sm ${sellClass}`} disabled={!c.novaVendaVinculada.permitida} onClick={() => onSale(c.id)}>Vender</button>
              </div>
            </div>
            {!c.novaVendaVinculada.permitida && <p className="mt-1 text-xs text-red-800">{saleBlockReason(c)}</p>}
          </article>
        ))}
      </div>
    </>
  );
}
