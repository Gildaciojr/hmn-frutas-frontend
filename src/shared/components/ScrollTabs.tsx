"use client";

import { useEffect, useRef, useState, type ReactNode, type SyntheticEvent } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

/** Navegação local rolável; mantém os controles e o estado do consumidor. */
export function ScrollTabs({ label, children, className = "", navigation = false, desktopGrid = false, activeKey }: {
  label: string;
  children: ReactNode;
  className?: string;
  navigation?: boolean;
  desktopGrid?: boolean;
  activeKey?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ before: false, after: false });
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const update = () => setEdges({ before: node.scrollLeft > 2, after: node.scrollLeft + node.clientWidth < node.scrollWidth - 2 });
    const observer = new ResizeObserver(update);
    observer.observe(node);
    node.addEventListener("scroll", update, { passive: true });
    update();
    return () => { observer.disconnect(); node.removeEventListener("scroll", update); };
  }, []);
  useEffect(() => {
    const node = ref.current;
    const active = node?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!node || !active) return;
    const bounds = node.getBoundingClientRect(), item = active.getBoundingClientRect();
    if (item.left < bounds.left) node.scrollLeft -= bounds.left - item.left;
    else if (item.right > bounds.right) node.scrollLeft += item.right - bounds.right;
  }, [activeKey]);
  const reveal = (event: SyntheticEvent) => {
    if (event.target instanceof Element) {
      event.target.closest("button")?.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
    }
  };
  return (
    <div className={`min-w-0 ${className}`}>
      <div className="flex min-w-0 items-center gap-1">
        {edges.before && <button type="button" aria-label={`Opções anteriores: ${label}`} onClick={() => ref.current?.scrollBy({ left: -240, behavior: "smooth" })} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-white text-emerald-800"><ChevronLeft size={18} aria-hidden="true" /></button>}
        <div ref={ref} role={navigation ? "navigation" : "group"} aria-label={label} onClickCapture={reveal} onFocusCapture={reveal} className={`flex min-w-0 flex-1 gap-2 overflow-x-auto overscroll-x-contain pb-1 ${desktopGrid ? "lg:grid lg:grid-cols-6" : ""}`}>
          {children}
        </div>
        {edges.after && <button type="button" aria-label={`Mais opções: ${label}`} onClick={() => ref.current?.scrollBy({ left: 240, behavior: "smooth" })} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-white text-emerald-800"><ChevronRight size={18} aria-hidden="true" /></button>}
      </div>
      {(edges.before || edges.after) && <p className="mt-0.5 text-right text-[11px] text-slate-600">Deslize ou use as setas para ver todas as opções</p>}
    </div>
  );
}
