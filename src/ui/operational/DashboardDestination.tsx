"use client";
import { useEffect, useSyncExternalStore } from "react";
import { useAppStore } from "@/core/stores/useAppStore";
import { EstoqueDetalhe } from "@/modules/painel/EstoqueDetalhe";
const EVENT = "hmn:dashboard-destination";
function subscribe(notify: () => void) {
  window.addEventListener("hashchange", notify);
  window.addEventListener("popstate", notify);
  window.addEventListener(EVENT, notify);
  return () => {
    window.removeEventListener("hashchange", notify);
    window.removeEventListener("popstate", notify);
    window.removeEventListener(EVENT, notify);
  };
}
export function DashboardDestination() {
  const hash = useSyncExternalStore(
    subscribe,
    () => window.location.hash,
    () => "",
  );
  const mode = useAppStore((s) => s.mode);
  const ready = useAppStore((s) => s.hydrated);
  const setMode = useAppStore((s) => s.setMode);
  useEffect(() => {
    if (!ready || !["#fornecedores", "#clientes"].includes(hash)) return;
    const desired = hash === "#clientes" ? "VENDAS" : "COMPRAS";
    if (mode !== desired) {
      setMode(desired);
      return;
    }
    let timer: ReturnType<typeof setTimeout>;
    let stopped = false;
    let attempts = 0;
    const show = () => {
      if (stopped) return;
      const section = document.getElementById(hash.slice(1));
      if (section) {
        section.scrollIntoView({ block: "start" });
        section.focus({ preventScroll: true });
      } else if (++attempts < 60) timer = setTimeout(show, 100);
    };
    show();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [hash, mode, ready, setMode]);
  return ready && hash === "#estoque" ? (
    <EstoqueDetalhe
      onClose={() => {
        history.replaceState(null, "", location.pathname + location.search);
        window.dispatchEvent(new Event(EVENT));
      }}
    />
  ) : null;
}
