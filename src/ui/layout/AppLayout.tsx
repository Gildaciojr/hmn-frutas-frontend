"use client";
import { GestaoPendencias } from "@/modules/gestao/GestaoRegistro";

import { AppHeader } from "./AppHeader";
import { useDraftTracking } from "./AppNavigation";

import { AlertRealtimeToast } from "@/ui/notifications/AlertRealtimeToast";
import { PagamentoCargasPendencia } from "@/modules/registro-pagamentos/PagamentoCargasPendencia";
import { PaymentRecovery } from "@/shared/components/PaymentRecovery";

export function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  useDraftTracking();

  return (
    <div
      className="
        min-h-dvh

        w-full

        flex
        flex-col

        bg-[color:var(--background)]

        text-[color:var(--foreground)]
      "
    >
      {/* ================================================== */}
      {/* HEADER + NAVEGAÇÃO (header fixo; bottom nav no mobile) */}
      {/* ================================================== */}

      {/* Teclado: salta o cabeçalho e vai direto ao conteúdo. */}
      <a
        href="#conteudo"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-2 focus:z-[80] focus:rounded-[10px] focus:bg-[color:var(--brand)] focus:px-4 focus:py-3 focus:text-sm focus:font-semibold focus:text-white"
      >
        Pular para o conteúdo
      </a>

      <AppHeader />

      {/* ================================================== */}
      {/* WRAPPER */}
      {/* ================================================== */}

      <div
        className="
          relative

          flex-1
          min-w-0
        "
      >
        {/* ================================================= */}
        {/* CONTENT */}
        {/* Espaço inferior no mobile = bottom nav + safe area */}
        {/* ================================================= */}

        <main
          id="conteudo"
          tabIndex={-1}
          className="
            relative

            w-full
            min-w-0
            min-h-full
            outline-none

            px-3
            sm:px-4
            lg:px-6
            xl:px-8

            pt-3
            sm:pt-5
            lg:pt-6

            pb-[calc(var(--app-bottom-nav-h)+var(--safe-bottom)+16px)]
            lg:pb-10
          "
        >
          <PaymentRecovery />
          <PagamentoCargasPendencia />
          <GestaoPendencias />
          {children}
        </main>

        {/* ================================================= */}
        {/* REALTIME ALERT TOAST */}
        {/* ================================================= */}

        <AlertRealtimeToast />
      </div>
    </div>
  );
}
