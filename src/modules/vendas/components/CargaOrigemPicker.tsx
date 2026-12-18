"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { useInfiniteQuery } from "@tanstack/react-query";
import { Check, Search, Truck, X } from "lucide-react";
import { getCargas, type CargaItem } from "@/modules/cargas/cargas.service";
import { formatWeightBR } from "@/shared/utils/decimal-input";
import { formatOperationalDate } from "@/shared/utils/report-period";
import { operationalMessage } from "@/shared/utils/operational-message";

const PAGE_SIZE = 15;
const MODELO: Record<CargaItem["modeloCaminhao"], string> = { TRUCK: "Truck", BITRUCK: "Bitruck", CARRETA: "Carreta" };

function fornecedorNome(item: CargaItem): string {
  return item.fornecedor ? [item.fornecedor.nome, item.fornecedor.sobrenome].filter(Boolean).join(" ") : "Sem fornecedor";
}

/**
 * Seletor de carga de origem para nova venda. Lista as compras recentes elegiveis direto do
 * GET /cargas (ordem DESC, somente disponibilidade efetiva calculada pelo backend); a busca
 * (folha, placa, fornecedor) tambem e feita no servidor, entao vale para todo o historico.
 */
export function CargaOrigemPicker({
  open,
  selectedId,
  onClose,
  onSelect,
  onManual,
}: {
  open: boolean;
  selectedId?: string | null;
  onClose: () => void;
  /** Resolve com mensagem de erro (carga recusada) ou null quando aplicada. */
  onSelect: (id: string) => Promise<string | null>;
  onManual: () => void;
}) {
  const [text, setText] = useState("");
  const [term, setTerm] = useState("");
  const [active, setActive] = useState(0);
  const [pending, setPending] = useState<string | null>(null);
  const [refusal, setRefusal] = useState<string | null>(null);
  const [viewport, setViewport] = useState<{ height: number; top: number } | null>(null);
  const dialog = useRef<HTMLDivElement>(null);
  const listId = useId();

  useEffect(() => {
    const timer = window.setTimeout(() => { setTerm(text.trim()); setActive(0); }, text.trim() ? 250 : 0);
    return () => window.clearTimeout(timer);
  }, [text]);

  const query = useInfiniteQuery({
    queryKey: ["vendas-carga-origem", term],
    enabled: open,
    initialPageParam: 1,
    queryFn: ({ pageParam }) =>
      getCargas({ busca: term || undefined, disponibilidadeEfetiva: "DISPONIVEL", ordem: "DESC", page: pageParam, pageSize: PAGE_SIZE }),
    getNextPageParam: (last) => (last.pagination.page < last.pagination.totalPages ? last.pagination.page + 1 : undefined),
    staleTime: 0,
    gcTime: 0,
    refetchOnMount: "always",
    retry: 1,
  });
  const items = (query.data?.pages ?? []).flatMap((page) => page.items).filter((item) => item.novaVendaVinculada.permitida);
  const total = query.data?.pages[0]?.pagination.total;
  const current = Math.min(active, Math.max(items.length - 1, 0));

  useEffect(() => {
    if (!open) return;
    const visual = window.visualViewport;
    const update = () => { if (visual) setViewport({ height: visual.height, top: visual.offsetTop }); };
    update();
    visual?.addEventListener("resize", update);
    visual?.addEventListener("scroll", update);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { visual?.removeEventListener("resize", update); visual?.removeEventListener("scroll", update); document.body.style.overflow = overflow; };
  }, [open]);

  // Esc fecha mesmo quando o foco nao esta dentro do modal (celular sem foco automatico na busca).
  useEffect(() => {
    if (!open) return;
    const onEscape = (event: globalThis.KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    document.addEventListener("keydown", onEscape);
    return () => document.removeEventListener("keydown", onEscape);
  }, [open, onClose]);

  useEffect(() => {
    if (open) dialog.current?.querySelector(`[data-index="${current}"]`)?.scrollIntoView({ block: "nearest" });
  }, [current, open]);

  async function choose(item: CargaItem) {
    if (pending) return;
    setPending(item.id); setRefusal(null);
    const result = await onSelect(item.id).catch((error: unknown) => operationalMessage(error));
    setPending(null);
    if (result) setRefusal(result);
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); onClose(); }
    else if (event.key === "ArrowDown") { event.preventDefault(); setActive(Math.min(current + 1, items.length - 1)); }
    else if (event.key === "ArrowUp") { event.preventDefault(); setActive(Math.max(current - 1, 0)); }
    else if (event.key === "Enter" && event.target instanceof HTMLInputElement && items[current]) { event.preventDefault(); void choose(items[current]); }
  }

  if (!open) return null;
  const searchAutoFocus = !window.matchMedia("(pointer: coarse)").matches;

  return createPortal(
    <div
      className="hmn-select-backdrop fixed inset-x-0 top-0 z-[10020] flex items-end justify-center bg-black/45 md:items-center md:p-6"
      style={{ height: viewport ? viewport.height : "100dvh", transform: viewport ? `translateY(${viewport.top}px)` : undefined }}
      onClick={(event) => { event.stopPropagation(); if (event.target === event.currentTarget) onClose(); }}
      onKeyDown={onKeyDown}
    >
      <div ref={dialog} role="dialog" aria-modal="true" aria-label="Selecionar carga" className="hmn-select-sheet flex max-h-[92%] min-h-[70%] w-full flex-col overflow-hidden rounded-t-3xl bg-white pb-[env(safe-area-inset-bottom)] shadow-2xl md:min-h-0 md:max-h-[min(720px,90%)] md:max-w-[640px] md:rounded-2xl md:pb-0">
        <div aria-hidden="true" className="mx-auto mt-2 h-1 w-10 rounded-full bg-black/15 md:hidden" />
        <div className="flex items-start justify-between gap-2 px-4 pt-2">
          <div className="min-w-0">
            <p className="text-base font-semibold">Selecionar carga</p>
            <p className="text-xs text-[color:var(--muted)]">Importe os dados de uma compra existente.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Fechar" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full hover:bg-black/5"><X size={18} aria-hidden="true" /></button>
        </div>
        <div className="relative px-4 pb-2 pt-2">
          <Search size={16} aria-hidden="true" className="absolute left-7 top-1/2 -translate-y-[calc(50%-4px)] text-[color:var(--muted)]" />
          <input
            autoFocus={searchAutoFocus}
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder="Buscar placa, folha ou fornecedor..."
            aria-label="Buscar carga"
            aria-controls={listId}
            enterKeyHint="search"
            autoComplete="off"
            className="h-12 w-full rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--surface-100)] pl-10 pr-3 text-[16px] outline-none focus:border-[color:var(--brand)]"
          />
        </div>
        <p className="px-4 pb-1 text-[12px] text-[color:var(--muted)]" aria-live="polite">
          {query.isError ? "" : query.isPending ? "Consultando…" : `${term ? "Resultado da busca" : "Compras recentes com saldo"} · ${items.length}${typeof total === "number" && total > items.length ? ` de ${total}` : ""}`}
        </p>
        {refusal && <p role="alert" className="mx-4 mb-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{refusal}</p>}
        <ul id={listId} role="listbox" aria-label="Cargas" className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-2">
          {items.map((item, index) => (
            <li key={item.id} role="option" aria-selected={item.id === selectedId} data-index={index}>
              <button
                type="button"
                disabled={pending !== null}
                onClick={() => void choose(item)}
                onMouseEnter={() => setActive(index)}
                className={`flex min-h-[64px] w-full items-start gap-3 rounded-xl px-3 py-2 text-left disabled:opacity-60 ${index === current ? "bg-[color:var(--surface-200)]" : ""}`}
              >
                <Truck size={18} aria-hidden="true" className="mt-1 shrink-0 text-[color:var(--muted)]" />
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-baseline gap-x-2">
                    <span className="text-[15px] font-bold tracking-[0.06em]">{item.placa}</span>
                    <span className="text-[12px] text-[color:var(--muted)]">{MODELO[item.modeloCaminhao]} · Folha {item.numeroFolha ?? "—"} · {formatOperationalDate(item.dataCompra)}</span>
                  </span>
                  <span className="block truncate text-[13px]">{fornecedorNome(item)}{item.fazendaFornecedor ? ` · ${item.fazendaFornecedor.nome}` : ""}</span>
                  <span className="block truncate text-[12px] text-[color:var(--muted)]">{item.motoristaNome ? `Motorista ${item.motoristaNome} · ` : ""}Comprado {formatWeightBR(item.kgBruto)} kg{item.mediaFruta ? ` · ${formatWeightBR(item.mediaFruta)} kg/fruta` : ""}</span>
                </span>
                <span className="shrink-0 text-right">
                  <span className="block text-[11px] uppercase tracking-wide text-[color:var(--muted)]">Disponível</span>
                  <span className="block text-[14px] font-semibold tabular-nums text-emerald-700">{formatWeightBR(item.disponibilidadeMaximaExataKg)} kg</span>
                  {item.id === selectedId && <Check size={14} aria-label="Selecionada" className="ml-auto mt-1 text-[color:var(--brand)]" />}
                </span>
              </button>
            </li>
          ))}
          {query.isError && (
            <li className="px-3 py-6 text-center text-sm text-red-800" role="alert">
              Não foi possível consultar as cargas.{" "}
              <button type="button" onClick={() => void query.refetch()} className="min-h-11 font-semibold underline">Tentar novamente</button>
            </li>
          )}
          {query.isPending && [0, 1, 2, 3].map((n) => <li key={n} aria-hidden="true" className="mx-3 my-2 h-14 animate-pulse rounded-xl bg-[color:var(--surface-200)]" />)}
          {!query.isPending && !query.isError && items.length === 0 && (
            <li className="px-3 py-6 text-center text-sm text-[color:var(--muted)]">{term ? "Nenhuma carga com saldo encontrada para esta busca." : "Nenhuma compra com saldo disponível para venda."}</li>
          )}
          {query.hasNextPage && (
            <li className="px-3 py-2 text-center">
              <button type="button" onClick={() => void query.fetchNextPage()} disabled={query.isFetchingNextPage} className="min-h-11 rounded-lg border px-4 text-sm font-semibold">{query.isFetchingNextPage ? "Carregando…" : "Ver mais"}</button>
            </li>
          )}
        </ul>
        <div className="border-t border-[color:var(--border-soft)] p-3">
          <button type="button" onClick={onManual} className="min-h-11 w-full rounded-xl border border-[color:var(--border-soft)] text-sm font-semibold">Informar placa manualmente</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
