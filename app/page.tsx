"use client";

import { useState } from "react";
import { useAppStore } from "@/core/stores/useAppStore";
import { SESSION_EXPIRED_KEY } from "@/core/session/session-expired";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { LogIn, ShieldCheck } from "lucide-react";

import { LoginModal } from "@/modules/auth/components/LoginModal";

export default function Home() {
  const router = useRouter();
  const [loginOpen, setLoginOpen] = useState(false);
  const [sessaoExpirada] = useState(
    () => typeof window !== "undefined" && window.sessionStorage.getItem(SESSION_EXPIRED_KEY) === "1",
  );

  return (
    <main className="relative flex min-h-dvh w-full flex-col items-center justify-center bg-[color:var(--background)] px-5 pb-[max(1.5rem,var(--safe-bottom))] pt-[max(1.5rem,env(safe-area-inset-top))]">
      {/* Fundo estático e leve: um único gradiente, sem filtros de desfoque. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(16,185,129,0.09),transparent_55%),radial-gradient(ellipse_at_bottom,rgba(225,29,72,0.05),transparent_50%)]"
      />

      <section
        aria-labelledby="home-title"
        className="hmn-home-in relative z-10 flex w-full max-w-[420px] flex-col items-center text-center"
      >
        <div className="relative h-[84px] w-[200px] sm:h-[100px] sm:w-[240px]">
          <Image
            src="/logo-hmn.png"
            alt="HMN Frutas"
            fill
            priority
            sizes="240px"
            className="object-contain"
          />
        </div>

        <h1
          id="home-title"
          className="mt-8 text-[26px] font-semibold tracking-[-0.02em] text-[color:var(--foreground)] sm:text-[32px]"
        >
          HMN Frutas
        </h1>
        <p className="mt-1.5 text-[13px] text-[color:var(--muted)]">
          Plataforma operacional privada
        </p>

        <button
          type="button"
          onClick={() => setLoginOpen(true)}
          aria-haspopup="dialog"
          className="mt-9 inline-flex h-12 w-full max-w-[260px] items-center justify-center gap-2 rounded-xl bg-[color:var(--brand)] text-[15px] font-semibold text-white shadow-sm transition-colors hover:bg-emerald-800 active:bg-emerald-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
        >
          <LogIn size={18} aria-hidden="true" />
          Login
        </button>

        {sessaoExpirada && (
          <p role="alert" className="mt-6 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-center text-sm font-semibold text-amber-900">
            Sua sessão expirou. Entre novamente para continuar.
          </p>
        )}

        <p className="mt-8 inline-flex items-center gap-1.5 text-[12px] text-[color:var(--muted-soft)]">
          <ShieldCheck size={14} aria-hidden="true" />
          Acesso restrito a usuários autorizados
        </p>
      </section>

      <LoginModal
        open={loginOpen}
        onClose={() => setLoginOpen(false)}
        onSuccess={() => {
          setLoginOpen(false);
          useAppStore.getState().setMode("COMPRAS");
          router.replace("/dashboard");
        }}
      />
    </main>
  );
}
