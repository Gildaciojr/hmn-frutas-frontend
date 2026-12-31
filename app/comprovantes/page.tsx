"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuthStore } from "@/core/stores/useAuthStore";
import { AppLayout } from "@/ui/layout/AppLayout";
import { CentralComprovantes } from "@/modules/comprovantes/CentralComprovantes";

export default function ComprovantesPage() {
  const token = useAuthStore((state) => state.token);
  const authReady = useAuthStore((state) => state.hydrated);
  const router = useRouter();

  useEffect(() => {
    if (authReady && !token) router.replace("/");
  }, [authReady, token, router]);

  if (!authReady || !token) return null;

  return (
    <AppLayout>
      <CentralComprovantes />
    </AppLayout>
  );
}
