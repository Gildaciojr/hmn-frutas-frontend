"use client";

import ui from "@/ui/operational/operational.module.css";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useQuery } from "@tanstack/react-query";
import { Info, X } from "lucide-react";
import { getCargas } from "@/modules/cargas/cargas.service";
import { PeriodPicker, TrendChart } from "@/shared/charts/TrendChart";
import { formatWeightBR } from "@/shared/utils/decimal-input";
import { evolucaoEstoque, movimentos, PERIODOS, totaisEstoqueExatos, type Periodo, type TipoMovimento } from "./painel-data";
import { useHistoricoEstoque } from "./useHistoricoEstoque";

const kg = (value: number | string) => `${formatWeightBR(value)} kg`;
export type FiltroMovimento = TipoMovimento | "VENDAS" | "";
const TIPOS: readonly { id: FiltroMovimento; label: string }[] = [
  { id: "", label: "Tudo" }, { id: "COMPRA", label: "Compras" }, { id: "VENDAS", label: "Vendas" }, { id: "VENDA_VINCULADA", label: "Vendas vinculadas" },
  { id: "VENDA_AVULSA", label: "Vendas avulsas" }, { id: "PERDA", label: "Perdas" }, { id: "PERDA_REVERTIDA", label: "Reversões" },
];
const PAGE = 20;

export function EstoqueDetalhe({ onClose, initialType = "" }: { onClose: () => void; initialType?: FiltroMovimento }) {
  const { historico, resumo } = useHistoricoEstoque();
  const [periodo, setPeriodo] = useState<Periodo>("30d");
  const [tipo, setTipo] = useState<FiltroMovimento>(initialType);
  const [desde, setDesde] = useState("");
  const [ate, setAte] = useState("");
  const [limite, setLimite] = useState(PAGE);
  const [info, setInfo] = useState(false);
  const [aba, setAba] = useState<"movimentos" | "cargas">("movimentos");
  const [paginaCargas, setPaginaCargas] = useState(1);
  const cargas = useQuery({ queryKey: ["painel", "cargas", paginaCargas], queryFn: () => getCargas({ page: paginaCargas, pageSize: 20, ordem: "DESC" }), enabled: aba === "cargas" });
  const dialog = useRef<HTMLDivElement>(null);
  const lista = useMemo(() => (historico.data ? movimentos(historico.data) : []), [historico.data]);
  const totais = historico.data ? totaisEstoqueExatos(historico.data) : null;
  const filtrados = lista.filter((item) => (!tipo || (tipo === "VENDAS" ? item.tipo.startsWith("VENDA") : item.tipo === tipo)) && (!desde || item.data >= desde) && (!ate || item.data <= ate));

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialog.current?.focus();
    return () => { document.body.style.overflow = overflow; previous?.focus({ preventScroll: true }); };
  }, []);

  const linha = (label: string, value: string) => (
    <div className="rounded-xl bg-[color:var(--surface-100)] p-3"><dt className="text-[11px] text-[color:var(--muted)]">{label}</dt><dd className="text-[15px] font-semibold tabular">{value}</dd></div>
  );
  const totalCargas = cargas.data?.pagination.total ?? 0;

  return createPortal(
    <div className={`${ui.stockDialog} fixed inset-0 z-[300] flex items-end justify-end bg-black/45 md:items-stretch`} onClick={(event) => { if (event.target === event.currentTarget) onClose(); }} onKeyDown={(event) => { if (event.key === "Escape") onClose(); if (event.key === "Tab") { const items=dialog.current?.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),[tabindex="0"]'); if (!items?.length) return; const first=items[0], last=items[items.length-1]; if(event.shiftKey && (document.activeElement === first || document.activeElement === dialog.current)){event.preventDefault();last.focus();}else if(!event.shiftKey && (document.activeElement === last || document.activeElement === dialog.current)){event.preventDefault();first.focus();} } }}>
      <div ref={dialog} tabIndex={-1} role="dialog" aria-modal="true" aria-label="Estoque detalhado" className="flex max-h-[94dvh] w-full flex-col overflow-hidden rounded-t-3xl bg-white outline-none md:max-h-none md:max-w-[560px] md:rounded-none">
        <header className="flex items-start justify-between gap-2 border-b px-4 py-3">
          <div>
            <p className="text-[12px] text-[color:var(--muted)]">Estoque físico disponível</p>
            <p className="text-xl font-semibold tabular text-[color:var(--brand)]" data-estoque-global>{resumo.data ? kg(resumo.data.estoqueDisponivelExatoKg) : "Consultando…"}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Fechar" className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-black/5"><X size={18} aria-hidden="true" /></button>
        </header>
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain p-4">
          {historico.isError && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">Não foi possível consultar o histórico. <button type="button" className="font-semibold underline" onClick={() => void historico.refetch()}>Tentar novamente</button></p>}
          {historico.isPending && <p className="text-sm text-[color:var(--muted)]">Consultando movimentações…</p>}
          {historico.data && totais && (
            <>
              <dl className="grid grid-cols-2 gap-2">
                {linha("Entradas por compras", kg((totais.compras)))}
                {linha("Saídas por vendas vinculadas", kg((totais.vendasVinculadas)))}
                {linha("Saídas por vendas avulsas", kg((totais.vendasAvulsas)))}
                {linha("Perdas efetivas", kg((totais.perdas)))}
                {linha("Perdas revertidas", kg((totais.revertidas)))}
                {linha("Saldo dos registros atuais", kg((totais.saldo)))}
              </dl>
              <section aria-label="Evolução do estoque" className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="flex items-center gap-1 text-[14px] font-semibold">
                    Evolução do estoque
                    <button type="button" aria-label="Sobre este gráfico" aria-expanded={info} aria-controls="evolucao-info" onClick={() => setInfo((v) => !v)} className="flex h-11 w-11 items-center justify-center rounded-full text-[color:var(--muted)] hover:bg-black/5"><Info size={16} aria-hidden="true" /></button>
                  </h3>
                  <PeriodPicker value={periodo} options={PERIODOS} onChange={setPeriodo} />
                </div>
                {info && <p id="evolucao-info" role="note" className="rounded-xl bg-[color:var(--surface-100)] p-3 text-xs text-[color:var(--muted)]">Reconstruído pelos registros atuais e suas datas operacionais; não é uma trilha histórica de eventos. Reversões e edições podem alterar períodos anteriores. Os totais acima preservam os decimais da API.</p>}
                <TrendChart area label="Evolução do estoque pelos registros atuais" points={evolucaoEstoque(lista, periodo)} series={[{ nome: "Estoque", cor: "#047857" }]} format={kg} />
              </section>
              <div role="tablist" className="flex gap-1 rounded-xl bg-[color:var(--surface-200)] p-1">
                {([["movimentos", "Movimentações"], ["cargas", "Saldo por carga"]] as const).map(([id, label]) => (
                  <button key={id} type="button" role="tab" aria-selected={aba === id} onClick={() => setAba(id)} className={`min-h-11 flex-1 rounded-lg text-[13px] font-semibold ${aba === id ? "bg-white shadow-sm" : "text-[color:var(--muted)]"}`}>{label}</button>
                ))}
              </div>
              {aba === "movimentos" && (
                <section aria-label="Movimentações" className="space-y-2">
                  <div className="flex gap-1 overflow-x-auto pb-1">
                    {TIPOS.map((item) => <button key={item.id} type="button" aria-pressed={tipo === item.id} onClick={() => { setTipo(item.id); setLimite(PAGE); }} className={`min-h-11 shrink-0 rounded-full border px-3 text-[12px] font-semibold ${tipo === item.id ? "border-[color:var(--brand)] text-[color:var(--brand)]" : "border-[color:var(--border-soft)]"}`}>{item.label}</button>)}
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-[11px] text-[color:var(--muted)]">
                    <label>De<input type="date" value={desde} onChange={(e) => { setDesde(e.target.value); setLimite(PAGE); }} className="block h-11 w-full rounded-lg border px-2 text-[14px] text-black" /></label>
                    <label>Até<input type="date" value={ate} onChange={(e) => { setAte(e.target.value); setLimite(PAGE); }} className="block h-11 w-full rounded-lg border px-2 text-[14px] text-black" /></label>
                  </div>
                  <ul className="divide-y">
                    {filtrados.slice(0, limite).map((item) => {
                      const corpo = (
                        <>
                          <span className="min-w-0"><span className="block break-words text-[13px] font-medium">{item.descricao}</span><span className="block text-[11px] text-[color:var(--muted)]">{item.data.split("-").reverse().join("/")}</span></span>
                          <span className={`shrink-0 text-[13px] font-semibold tabular ${item.efeitoMg > 0 ? "text-emerald-700" : item.efeitoMg < 0 ? "text-red-700" : "text-[color:var(--muted)]"}`}>{item.efeitoMg > 0 ? "+" : item.efeitoMg < 0 ? "−" : ""}{kg(item.pesoExatoKg)}</span>
                        </>
                      );
                      return <li key={`${item.tipo}-${item.id}`}>{item.compraId ? <Link href={`/cargas/${item.compraId}`} className="flex min-h-12 items-center justify-between gap-3 py-2">{corpo}</Link> : <div className="flex min-h-12 items-center justify-between gap-3 py-2">{corpo}</div>}</li>;
                    })}
                  </ul>
                  <p className="text-[11px] text-[color:var(--muted)]">{filtrados.length} movimentações no filtro. Vendas avulsas não são rateadas entre cargas.</p>
                  {limite < filtrados.length && <button type="button" onClick={() => setLimite((value) => value + PAGE)} className="min-h-11 w-full rounded-xl border text-sm font-semibold">Carregar mais</button>}
                </section>
              )}
              {aba === "cargas" && (
                <section aria-label="Saldo por carga" className="space-y-2">
                  {cargas.isPending && <p className="text-sm text-[color:var(--muted)]">Consultando cargas…</p>}
                  {cargas.isError && <p role="alert" className="text-sm text-red-800">Não foi possível consultar as cargas.</p>}
                  <ul className="divide-y">
                    {cargas.data?.items.map((carga) => (
                      <li key={carga.id}>
                        <Link href={`/cargas/${carga.id}`} className="flex min-h-12 items-center justify-between gap-3 py-2">
                          <span className="min-w-0 text-[13px] font-medium">Carga {carga.numeroFolha}<span className="block text-[11px] text-[color:var(--muted)]">{carga.placa}</span></span>
                          <span className="shrink-0 text-right text-[13px] font-semibold tabular">{kg(carga.disponibilidadeMaximaExataKg)}<span className="block text-[11px] font-normal text-[color:var(--muted)]">nominal {kg(carga.saldoNominalExatoKg)}</span></span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                  <p className="text-[11px] text-[color:var(--muted)]">Disponível é o máximo físico: nunca passa do estoque global. {totalCargas} cargas.</p>
                  <div className="flex gap-2">
                    <button type="button" disabled={paginaCargas === 1} onClick={() => setPaginaCargas((p) => p - 1)} className="min-h-11 flex-1 rounded-xl border text-sm font-semibold disabled:opacity-40">Anterior</button>
                    <button type="button" disabled={paginaCargas * 20 >= totalCargas} onClick={() => setPaginaCargas((p) => p + 1)} className="min-h-11 flex-1 rounded-xl border text-sm font-semibold disabled:opacity-40">Próxima</button>
                  </div>
                </section>
              )}
            </>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
