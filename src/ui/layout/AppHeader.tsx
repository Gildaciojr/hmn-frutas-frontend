"use client";

import { useEffect } from "react";
import Image from "next/image";
import Link from "next/link";
import { useAppStore } from "@/core/stores/useAppStore";
import { useAuthStore } from "@/core/stores/useAuthStore";
import { useRouter } from "next/navigation";
import { Activity, FileCheck2, LayoutDashboard, LogOut, Receipt } from "lucide-react";
import { NotificationBell } from "@/ui/notifications/NotificationBell";
import { UserAvatar } from "@/ui/user/UserAvatar";

import { BottomNav } from "./BottomNav";
import { MODULE_ITEMS, hasUnsavedDraft, moduleTone, useManagementArea, useModuleNavigation, type ModuleKey } from "./AppNavigation";
import { registerLeaveHandler } from "./draft-guard-link";

export function AppHeader() {
  const logoutApp = useAppStore((state) => state.logout);
  const logoutAuth = useAuthStore((state) => state.logout);

  const router = useRouter();
  const { active, navigate, guard, dialog } = useModuleNavigation();
  const area = useManagementArea();

  useEffect(
    () =>
      registerLeaveHandler((event, href) => {
        if (!hasUnsavedDraft()) return;
        event.preventDefault();
        guard(() => router.push(href));
      }),
    [guard, router],
  );

  const activeItem = MODULE_ITEMS.find((item) => item.key === active);

  // O CSS global aplica "font: inherit" aos botões: o tamanho do texto vai no <span>.
  const labelClass = "text-[13px] xl:text-sm font-semibold";

  // Mesmo visual para o link de Relatórios e para os botões de módulo.
  function itemClass(key: ModuleKey) {
    const tone = moduleTone(key);
    return `relative inline-flex h-11 items-center gap-1.5 2xl:gap-2 rounded-[10px] px-2 2xl:px-4 whitespace-nowrap transition-colors ${
      active === key
        ? `${tone.soft} ${tone.text}`
        : "text-[color:var(--muted)] hover:bg-[color:var(--surface-200)] hover:text-[color:var(--foreground)]"
    }`;
  }

  function indicator(key: ModuleKey) {
    return active === key ? (
      <span aria-hidden="true" className={`absolute inset-x-3 -bottom-[6px] h-[3px] rounded-t-full ${moduleTone(key).bar}`} />
    ) : null;
  }

  function handleLogout() {
    guard(() => {
      logoutApp();

      logoutAuth();

      router.replace("/");
    });
  }

  return (
    <>
      <header
        className="
          sticky top-0 z-30

          w-full
          h-[var(--app-header-h)]

          flex items-center justify-between gap-3
          lg:grid lg:grid-cols-[1fr_auto_1fr]

          px-3
          sm:px-4
          lg:px-6
          xl:px-8

          bg-white/95 backdrop-blur

          border-b border-[color:var(--border-soft)]
        "
      >
        {/* ================= IDENTIDADE ================= */}
        <div className="flex min-w-0 items-center gap-3">
          <Image
            src="/logo-hmn.png"
            alt="HMN Frutas"
            width={618}
            height={404}
            priority
            sizes="80px"
            className="h-11 w-auto shrink-0 object-contain"
          />

          {/* Módulo atual (mobile: a navegação fica no rodapé) */}
          {activeItem && (
            <span
              className={`
                lg:hidden
                inline-flex min-w-0 items-center gap-1.5
                border-l border-[color:var(--border-strong)] pl-3
                text-[15px] font-semibold
                ${moduleTone(activeItem.key).text}
              `}
            >
              <activeItem.icon size={16} aria-hidden="true" className="shrink-0" />
              <span className="truncate">{activeItem.label}</span>
            </span>
          )}
        </div>

        {/* ================= MÓDULOS (desktop) ================= */}
        <nav aria-label="Módulos" className="hidden lg:block min-w-0">
          <ul className="flex items-center gap-1">
            {MODULE_ITEMS.map(({ key, label, icon: Icon }) => {
              const current = active === key ? ("page" as const) : undefined;

              return (
                <li key={key}>
                  {key === "RELATORIOS" ? (
                    // Rota simples: link real (abrir em nova aba funciona); o clique passa pela proteção de rascunho.
                    <Link
                      href="/relatorios"
                      aria-current={current}
                      onClick={(event) => {
                        event.preventDefault();
                        navigate(key);
                      }}
                      className={itemClass(key)}
                    >
                      <Icon size={17} aria-hidden="true" />
                      <span className={labelClass}>{label}</span>
                      {indicator(key)}
                    </Link>
                  ) : (
                    <button
                      type="button"
                      aria-current={current}
                      onClick={() => navigate(key)}
                      className={itemClass(key)}
                    >
                      <Icon size={17} aria-hidden="true" />
                      <span className={labelClass}>{label}</span>
                      {indicator(key)}
                    </button>
                  )}
                </li>
              );
            })}
            {([["REGISTRO_PAGAMENTOS", "Pagamentos", Receipt], ["COMPROVANTES", "Comprovantes", FileCheck2], ["VISAO_GERAL", "Visão geral", LayoutDashboard], ["INDICADORES", "Indicadores", Activity]] as const).map(([key, label, Icon]) => (
              <li key={key}>
                <button
                  type="button"
                  aria-current={area === key ? "page" : undefined}
                  title={key === "REGISTRO_PAGAMENTOS" ? "Registro de Pagamentos" : label}
                  aria-label={label}
                  onClick={() => navigate(key)}
                  className={`relative inline-flex h-11 items-center gap-1.5 2xl:gap-2 rounded-[10px] px-2 2xl:px-4 whitespace-nowrap transition-colors ${area === key ? "bg-[color:var(--brand-soft)] text-[color:var(--brand)]" : "text-[color:var(--muted)] hover:bg-[color:var(--surface-200)] hover:text-[color:var(--foreground)]"}`}
                >
                  <Icon size={17} aria-hidden="true" />
                  {/* Abaixo de 1350px as áreas gerenciais ficam só com o ícone (nome no title). */}
                  <span className={`hidden min-[1350px]:inline ${labelClass}`}>{label}</span>
                </button>
              </li>
            ))}
          </ul>
        </nav>

        {/* ================= AÇÕES ================= */}
        <div className="flex shrink-0 items-center justify-end gap-1.5 sm:gap-2">
          <NotificationBell />

          <UserAvatar name="HMN" />

          <span aria-hidden="true" className="hidden lg:block h-6 w-px bg-[color:var(--border-strong)]" />

          <button
            type="button"
            onClick={handleLogout}
            aria-label="Sair"
            title="Sair"
            className="
              hidden lg:inline-flex
              h-11 min-w-11 items-center justify-center gap-2 px-2.5

              rounded-[10px]

              text-[13px] font-semibold
              text-[color:var(--muted)]

              transition-colors

              hover:bg-[color:var(--surface-200)]
              hover:text-[color:var(--foreground)]
            "
          >
            <LogOut size={17} aria-hidden="true" />
            <span className="hidden xl:inline text-[13px] font-semibold">Sair</span>
          </button>
        </div>
      </header>

      <BottomNav onLogout={handleLogout} />

      {dialog}
    </>
  );
}
