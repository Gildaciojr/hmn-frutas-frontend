"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

import { useAppStore } from "@/core/stores/useAppStore";
import { useAuthStore } from "@/core/stores/useAuthStore";

/**
 * Rota mantida apenas por compatibilidade (links antigos, favoritos e redirecionamentos).
 * A antiga tela de seleção de módulos foi removida do fluxo: usuários autenticados seguem
 * para o dashboard (Compras é o módulo inicial) e os demais voltam à tela de acesso.
 */
export default function SelectModeCompat() {
  const router = useRouter();
  const hydrated = useAuthStore((state) => state.hydrated);
  const token = useAuthStore((state) => state.token);
  const mode = useAppStore((state) => state.mode);
  const setMode = useAppStore((state) => state.setMode);

  useEffect(() => {
    if (!hydrated) return;
    if (!token) {
      router.replace("/");
      return;
    }
    if (!mode) setMode("COMPRAS");
    router.replace("/dashboard");
  }, [hydrated, token, mode, setMode, router]);

  return null;
}
