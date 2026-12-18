"use client";

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, Search, X } from "lucide-react";
import { matchesSearch } from "@/shared/utils/search-match";

export interface SmartOption {
  id: string;
  title: string;
  /** Segunda linha: telefone, cidade etc. */
  detail?: string;
  badge?: string;
  /** Textos extras consultados pela busca (além de título e detalhe). */
  keywords?: readonly (string | null | undefined)[];
}

const BATCH = 40;
const collator = new Intl.Collator("pt-BR", { sensitivity: "base", numeric: true });

/** Em celular o teclado so abre quando o usuario toca na busca. */
function canAutoFocusSearch(): boolean {
  return typeof window === "undefined" || !window.matchMedia("(pointer: coarse)").matches;
}

/**
 * Seletor pesquisável: folha inferior no celular, modal centralizado no desktop.
 * A lista recebida é a lista completa devolvida pelo servidor, então a busca
 * local vale para todos os cadastros; a renderização é que é progressiva.
 */
export function SmartSelect({
  label,
  placeholder,
  options,
  selectedId,
  onSelect,
  onClear,
  loading = false,
  error = false,
  onRetry,
  onOpen,
  disabledReason,
  emptyText = "Nenhum cadastro encontrado",
  action,
}: {
  label: string;
  placeholder: string;
  options: readonly SmartOption[];
  selectedId?: string;
  onSelect: (id: string) => void;
  onClear?: () => void;
  loading?: boolean;
  error?: boolean;
  onRetry?: () => void;
  /** Chamado ao abrir, para reconsultar o servidor. */
  onOpen?: () => void;
  disabledReason?: string;
  emptyText?: string;
  action?: (search: string, close: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [term, setTerm] = useState("");
  const [limit, setLimit] = useState(BATCH);
  const [active, setActive] = useState(0);
  const [viewport, setViewport] = useState<{ height: number; top: number } | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const listId = useId();
  const unique = useMemo(() => {
    const seen = new Set<string>();
    const distinct = options.filter((option) => (seen.has(option.id) ? false : (seen.add(option.id), true)));
    // Ordem alfabetica pt-BR, sem acento/caixa, desempate pelo id: lista deterministica.
    return [...distinct].sort((a, b) => collator.compare(a.title, b.title) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  }, [options]);
  const selected = unique.find((option) => option.id === selectedId);

  // Sem termo a lista volta na hora; enquanto digita, a busca espera uma pausa curta.
  useEffect(() => {
    const timer = window.setTimeout(() => { setTerm(text); setLimit(BATCH); setActive(0); }, text.trim() ? 160 : 0);
    return () => window.clearTimeout(timer);
  }, [text]);

  const filtered = useMemo(
    () => unique.filter((option) => matchesSearch(term, [option.title, option.detail, ...(option.keywords ?? [])])),
    [unique, term],
  );
  const shown = filtered.slice(0, limit);
  const current = Math.min(active, Math.max(shown.length - 1, 0));

  function show() {
    // Abre já posicionado no registro escolhido, carregando quantos lotes forem necessários.
    const position = unique.findIndex((option) => option.id === selectedId);
    setText(""); setTerm(""); setLimit(Math.max(BATCH, Math.ceil((position + 1) / BATCH) * BATCH)); setActive(Math.max(position, 0));
    setOpen(true);
    onOpen?.();
  }
  function close() {
    setOpen(false);
    window.setTimeout(() => trigger.current?.focus({ preventScroll: true }), 0);
  }
  function choose(id: string) {
    onSelect(id);
    close();
  }

  // Teclado virtual: a folha acompanha a área realmente visível.
  useEffect(() => {
    if (!open) return;
    const visual = window.visualViewport;
    const update = () => { if (visual) setViewport({ height: visual.height, top: visual.offsetTop }); };
    update();
    visual?.addEventListener("resize", update);
    visual?.addEventListener("scroll", update);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      visual?.removeEventListener("resize", update);
      visual?.removeEventListener("scroll", update);
      document.body.style.overflow = overflow;
    };
  }, [open]);

  useEffect(() => {
    if (open) list.current?.querySelector(`[data-index="${current}"]`)?.scrollIntoView({ block: "nearest" });
  }, [current, open]);

  function onKeyDown(event: KeyboardEvent) {
    // O modal é filho de formulários que também tratam Escape.
    if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); close(); }
    else if (event.key === "ArrowDown") { event.preventDefault(); setActive(Math.min(current + 1, shown.length - 1)); if (current >= shown.length - 3) setLimit((value) => value + BATCH); }
    else if (event.key === "ArrowUp") { event.preventDefault(); setActive(Math.max(current - 1, 0)); }
    else if (event.key === "Enter" && event.target instanceof HTMLInputElement) { event.preventDefault(); if (shown[current]) choose(shown[current].id); }
    else if (event.key === "Tab") {
      const focusable = dialog.current?.querySelectorAll<HTMLElement>("button:not([disabled]),input");
      if (!focusable?.length) return;
      const first = focusable[0], last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    }
  }

  if (disabledReason) {
    return <div className="flex min-h-[46px] items-center rounded-xl border border-dashed border-[color:var(--border-soft)] bg-[color:var(--surface-100)] px-4 text-sm text-[color:var(--muted)]">{disabledReason}</div>;
  }

  return (
    <div className="w-full min-w-0" data-smart-select={label}>
      <div className="flex min-w-0 items-stretch gap-2">
        <button
          ref={trigger}
          type="button"
          onClick={show}
          aria-haspopup="dialog"
          aria-label={selected ? `${label}: ${selected.title}. Trocar` : placeholder}
          className={`flex min-h-[48px] w-full min-w-0 items-center justify-between gap-2 rounded-xl border bg-white px-3 py-2 text-left transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-[color:var(--brand)] ${selected ? "border-[color:var(--brand)]" : "border-[color:var(--border-soft)]"}`}
        >
          <span className="min-w-0">
            {selected ? (
              <>
                <span className="block truncate text-[15px] font-semibold text-[color:var(--foreground)]">{selected.title}</span>
                {selected.detail && <span className="block truncate text-[12px] text-[color:var(--muted)]">{selected.detail}</span>}
              </>
            ) : (
              <span className="block truncate text-[15px] text-[color:var(--muted)]">{loading ? "Carregando…" : placeholder}</span>
            )}
          </span>
          <ChevronDown size={18} aria-hidden="true" className="shrink-0 text-[color:var(--muted)]" />
        </button>
        {selected && onClear && (
          <button type="button" onClick={onClear} aria-label={`Limpar ${label.toLowerCase()}`} className="flex w-11 shrink-0 items-center justify-center rounded-xl border border-[color:var(--border-soft)] bg-white">
            <X size={16} aria-hidden="true" />
          </button>
        )}
      </div>

      {open && createPortal(
        <div
          className="hmn-select-backdrop fixed inset-x-0 top-0 z-[10020] flex items-end justify-center bg-black/45 md:items-center md:p-6"
          style={{ height: viewport ? viewport.height : "100dvh", transform: viewport ? `translateY(${viewport.top}px)` : undefined }}
          onClick={(event) => { event.stopPropagation(); if (event.target === event.currentTarget) close(); }}
          onMouseDown={(event) => event.stopPropagation()}
          onKeyDown={onKeyDown}
        >
          <div ref={dialog} role="dialog" aria-modal="true" aria-label={label} className="hmn-select-sheet flex max-h-[92%] min-h-[60%] w-full flex-col overflow-hidden rounded-t-3xl bg-white pb-[env(safe-area-inset-bottom)] shadow-2xl md:min-h-0 md:max-h-[min(640px,90%)] md:max-w-[520px] md:rounded-2xl md:pb-0">
            <div aria-hidden="true" className="mx-auto mt-2 h-1 w-10 rounded-full bg-black/15 md:hidden" />
            <div className="flex items-center justify-between gap-2 px-4 pt-2">
              <p className="text-base font-semibold">{label}</p>
              <button type="button" onClick={close} aria-label="Fechar" className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-black/5"><X size={18} aria-hidden="true" /></button>
            </div>
            <div className="relative px-4 pb-2">
              <Search size={16} aria-hidden="true" className="absolute left-7 top-1/2 -translate-y-[calc(50%+4px)] text-[color:var(--muted)]" />
              <input
                autoFocus={canAutoFocusSearch()}
                value={text}
                onChange={(event) => setText(event.target.value)}
                placeholder="Buscar"
                aria-label={`Buscar ${label.toLowerCase()}`}
                aria-controls={listId}
                aria-activedescendant={shown[current] ? `${listId}-${current}` : undefined}
                enterKeyHint="search"
                autoComplete="off"
                className="h-12 w-full rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--surface-100)] pl-10 pr-11 text-[16px] outline-none focus:border-[color:var(--brand)]"
              />
              {text && (
                <button type="button" onClick={() => { setText(""); dialog.current?.querySelector("input")?.focus(); }} aria-label="Limpar busca" className="absolute right-5 top-1/2 flex h-10 w-10 -translate-y-[calc(50%+4px)] items-center justify-center rounded-full text-[color:var(--muted)] hover:bg-black/5">
                  <X size={16} aria-hidden="true" />
                </button>
              )}
            </div>
            <p className="px-4 pb-1 text-[12px] text-[color:var(--muted)]" aria-live="polite">
              {loading ? "Consultando…" : error ? "" : `${filtered.length} ${filtered.length === 1 ? "cadastro" : "cadastros"}${term.trim() ? (filtered.length === 1 ? " encontrado" : " encontrados") : ""}${shown.length < filtered.length ? ` · exibindo ${shown.length}, role para ver mais` : ""}`}
            </p>
            <ul
              id={listId}
              ref={list}
              role="listbox"
              aria-label={label}
              className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-2"
              onScroll={(event) => { const node = event.currentTarget; if (node.scrollTop + node.clientHeight >= node.scrollHeight - 120 && limit < filtered.length) setLimit((value) => value + BATCH); }}
            >
              {shown.map((option, index) => (
                <li key={option.id} id={`${listId}-${index}`} role="option" aria-selected={option.id === selectedId} data-index={index}>
                  <button
                    type="button"
                    onClick={() => choose(option.id)}
                    onMouseEnter={() => setActive(index)}
                    className={`flex min-h-[54px] w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left ${index === current ? "bg-[color:var(--surface-200)]" : ""}`}
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-[15px] font-medium">{option.title}</span>
                      {option.detail && <span className="block truncate text-[12px] text-[color:var(--muted)]">{option.detail}</span>}
                    </span>
                    <span className="flex shrink-0 items-center gap-2">
                      {option.badge && <span className="rounded-full bg-[color:var(--surface-200)] px-2 py-0.5 text-[11px] font-semibold text-[color:var(--muted)]">{option.badge}</span>}
                      {option.id === selectedId && <Check size={16} aria-label="Selecionado" className="text-[color:var(--brand)]" />}
                    </span>
                  </button>
                </li>
              ))}
              {error && (
                <li className="px-3 py-6 text-center text-sm text-red-800" role="alert">
                  Não foi possível consultar os cadastros.{" "}
                  {onRetry && <button type="button" onClick={onRetry} className="min-h-11 font-semibold underline">Tentar novamente</button>}
                </li>
              )}
              {loading && unique.length === 0 && [0, 1, 2, 3].map((n) => <li key={n} aria-hidden="true" className="mx-3 my-2 h-11 animate-pulse rounded-xl bg-[color:var(--surface-200)]" />)}
              {!loading && !error && filtered.length === 0 && <li className="px-3 py-6 text-center text-sm text-[color:var(--muted)]">{emptyText}</li>}
            </ul>
            {action && <div className="border-t border-[color:var(--border-soft)] p-3">{<SmartSelectAction action={action} text={text.trim()} onClose={close} />}</div>}
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}

function SmartSelectAction({ action, text, onClose }: { action: (text: string, close: () => void) => React.ReactNode; text: string; onClose: () => void }) {
  return action(text, onClose);
}
