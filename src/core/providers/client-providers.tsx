"use client";

import { usePathname } from "next/navigation";
import { SESSION_EXPIRED_KEY } from "@/core/session/session-expired";
import { allowUnload } from "@/ui/layout/AppNavigation";
import { preserveExpiredDraft } from "@/shared/utils/session-draft";
import { PreservedDraft } from "@/shared/components/PreservedDraft";
import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { setupInterceptor } from "@/core/http/interceptor";

import { useAuthStore } from "@/core/stores/useAuthStore";
import { useAppStore } from "@/core/stores/useAppStore";

export function ClientProviders({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const token = useAuthStore(state => state.token);
  const mode = useAppStore(state => state.mode);
  const authReady = useAuthStore(state => state.hydrated);
  const appReady = useAppStore(state => state.hydrated);
  const client = useQueryClient();
  useEffect(() => {
    const refresh = () => { void client.invalidateQueries(); };
    const preserve=()=>preserveExpiredDraft();
    window.addEventListener("hmn:preserve-draft",preserve);
    window.addEventListener("hmn:operation-confirmed", refresh);
    window.addEventListener("hmn:stock-recheck", refresh);
    return () => { window.removeEventListener("hmn:operation-confirmed", refresh); window.removeEventListener("hmn:stock-recheck", refresh); window.removeEventListener("hmn:preserve-draft",preserve); };
  }, [client]);
  useEffect(() => {
    // 🔐 AUTH STORE
    const authStore = useAuthStore.getState();

    // 📦 APP STORE (MODE)
    const appStore = useAppStore.getState();

    // 🔥 HIDRATAÇÃO COMPLETA (ORDEM IMPORTA)
    setupInterceptor(() => useAuthStore.getState().token, () => {
      preserveExpiredDraft();
      window.sessionStorage.setItem(SESSION_EXPIRED_KEY, "1");
      allowUnload();
      useAuthStore.getState().logout();
      useAppStore.getState().logout();
      window.location.replace("/select-mode");
    });
    authStore.hydrate();
    appStore.hydrate();
  }, []);

  const publicPage = pathname === "/" || pathname === "/login" || pathname === "/select-mode";
  useEffect(() => { if(authReady && appReady && !publicPage && (!token || (!mode && pathname === "/dashboard"))) window.location.replace("/select-mode"); }, [authReady, appReady, publicPage, token, mode, pathname]);
  return authReady && appReady && (publicPage || !!token) ? <><PreservedDraft/>{children}</> : null;
}
