"use client";
import { useEffect, useSyncExternalStore } from "react";
import { useAppStore } from "@/core/stores/useAppStore";
import { EstoqueDetalhe } from "@/modules/painel/EstoqueDetalhe";
let revision = 0;
const EVENT = "hmn:dashboard-destination";
function subscribe(notify: () => void) {
  window.addEventListener("hashchange", notify);
  window.addEventListener("popstate", notify);
  const destination = () => {
    revision += 1;
    notify();
  };
  window.addEventListener(EVENT, destination);
  return () => {
    window.removeEventListener("hashchange", notify);
    window.removeEventListener("popstate", notify);
    window.removeEventListener(EVENT, destination);
  };
}
export function DashboardDestination() {
  const snapshot = useSyncExternalStore(
    subscribe,
    () => `${window.location.hash}|${revision}`,
    () => "",
  );
  const hash = snapshot.split("|")[0];
  const mode = useAppStore((s) => s.mode);
  const ready = useAppStore((s) => s.hydrated);
  const setMode = useAppStore((s) => s.setMode);
  useEffect(() => {
    if (
      typeof window === "undefined" ||
      window.location.hash !== hash ||
      !ready ||
      !["#fornecedores", "#clientes"].includes(hash)
    )
      return;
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
  }, [hash, snapshot, mode, ready, setMode]);
  return ready && hash === "#estoque" ? (
    <EstoqueDetalhe
      onClose={() => {
        history.replaceState(null, "", location.pathname + location.search);
        window.dispatchEvent(new Event(EVENT));
      }}
    />
  ) : null;
}
