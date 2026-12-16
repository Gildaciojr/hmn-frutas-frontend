"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuthStore } from "@/core/stores/useAuthStore";
import { AppLayout } from "@/ui/layout/AppLayout";
import { IndicadoresAtividade } from "@/modules/painel/PainelAnalitico";

export default function IndicadoresPage() {
  const token = useAuthStore((state) => state.token);
  const authReady = useAuthStore((state) => state.hydrated);
  const router = useRouter();

  useEffect(() => {
    if (authReady && !token) router.replace("/select-mode");
  }, [authReady, token, router]);

  if (!authReady || !token) return null;

  return (
    <AppLayout>
      <div className="mx-auto max-w-[1400px] px-1 sm:px-0">
        <IndicadoresAtividade />
      </div>
    </AppLayout>
  );
}
