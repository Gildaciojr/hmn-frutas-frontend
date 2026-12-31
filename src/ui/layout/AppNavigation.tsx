"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { BarChart3, Boxes, ShoppingCart, TriangleAlert, Truck, Wallet } from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { useAppStore } from "@/core/stores/useAppStore";

////////////////////////////////////////////////////////////
// DESTINOS (somente rotas e modos existentes)
////////////////////////////////////////////////////////////

export type ModuleKey = "COMPRAS" | "VENDAS" | "FINANCEIRO" | "RELATORIOS" | "CARGAS";

export interface ModuleItem {
  key: ModuleKey;
  label: string;
  icon: LucideIcon;
}

export const MODULE_ITEMS: readonly ModuleItem[] = [
  { key: "COMPRAS", label: "Compras", icon: Truck },
  { key: "VENDAS", label: "Vendas", icon: ShoppingCart },
  { key: "CARGAS", label: "Cargas", icon: Boxes },
  { key: "FINANCEIRO", label: "Financeiro", icon: Wallet },
  { key: "RELATORIOS", label: "Relatórios", icon: BarChart3 },
];

// Cor do estado ativo: Vendas usa o vermelho da polpa; os demais, o verde da casca.
export function moduleTone(key: ModuleKey): { text: string; soft: string; bar: string } {
  return key === "VENDAS"
    ? { text: "text-[color:var(--accent-strong)]", soft: "bg-[color:var(--accent-soft)]", bar: "bg-[color:var(--accent)]" }
    : { text: "text-[color:var(--brand)]", soft: "bg-[color:var(--brand-soft)]", bar: "bg-[color:var(--brand)]" };
}

type NavigationTarget = ModuleKey | "FORNECEDORES" | "CLIENTES" | "ESTOQUE" | "VISAO_GERAL" | "INDICADORES" | "REGISTRO_PAGAMENTOS" | "COMPROVANTES";

////////////////////////////////////////////////////////////
// PROTEÇÃO DE RASCUNHO
// Leitura somente do DOM: o valor de cada campo é anotado no
// primeiro foco e comparado na hora de sair. Não duplica o
// estado dos formulários nem interfere em seus handlers.
////////////////////////////////////////////////////////////

type DraftField = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

const initialValues = new WeakMap<DraftField, string>();
const trackedFields = new Set<DraftField>();
const selections = new Map<HTMLElement,string>();

function isDraftField(target: EventTarget | null): target is DraftField {
  return (
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement
  );
}

// Buscas e filtros não são rascunho.
function isSearchOrFilter(field: DraftField): boolean {
  if (field.closest("[data-draft-ignore]")) return true;
  if (field instanceof HTMLSelectElement) return false;
  if (field instanceof HTMLInputElement && field.type === "search") return true;
  return /^buscar/i.test(field.getAttribute("aria-label") ?? field.placeholder);
}

// Sessão encerrada pelo sistema: a saída não pode ser bloqueada.
let unloadAllowed = false;

export function allowUnload(): void {
  unloadAllowed = true;
}

function fieldValue(field: DraftField): string {
  if (field instanceof HTMLInputElement && (field.type === "checkbox" || field.type === "radio")) {
    return String(field.checked);
  }
  return field.value;
}

export function useDraftTracking(): void {
  useEffect(() => {
    function handleFocusIn(event: FocusEvent) {
      const target = event.target;
      if (!isDraftField(target)) return;
      const root=target.closest<HTMLElement>("[data-draft-selection]");
      if(root&&!selections.has(root)) selections.set(root,root.dataset.draftSelection??"");
      if (isSearchOrFilter(target)) return;
      if(!trackedFields.has(target)){initialValues.set(target, fieldValue(target));trackedFields.add(target);}
    }

    // Recarregar/fechar: o navegador mostra o aviso padrão. Não altera intenções pendentes.
    function handleBeforeUnload(event: BeforeUnloadEvent) {
      if (unloadAllowed || !hasUnsavedDraft()) return;
      event.preventDefault();
      event.returnValue = "";
    }

    document.addEventListener("focusin", handleFocusIn, true);
    function preserveOnHistory(){if(hasUnsavedDraft())window.dispatchEvent(new Event("hmn:preserve-draft"));}
    window.addEventListener("popstate",preserveOnHistory);
    window.addEventListener("beforeunload", handleBeforeUnload);

    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
      window.removeEventListener("popstate",preserveOnHistory);
      document.removeEventListener("focusin", handleFocusIn, true);
    };
  }, []);
}

export function hasUnsavedDraft(): boolean {
  for(const [root,value] of selections){if(!root.isConnected)selections.delete(root);else if((root.dataset.draftSelection??"")!==value)return true;}
  for (const field of trackedFields) {
    if (!field.isConnected) {
      trackedFields.delete(field);
      continue;
    }
    if (initialValues.get(field) !== fieldValue(field)) return true;
  }
  return false;
}

export function resetDraftTracking(): void {
  trackedFields.clear();
  selections.clear();
  unloadAllowed=false;
}

////////////////////////////////////////////////////////////
// NAVEGAÇÃO ENTRE MÓDULOS
// Reutiliza o mecanismo de /select-mode: setMode + router.push.
////////////////////////////////////////////////////////////

export function useActiveModule(): ModuleKey | null {
  const pathname = usePathname();
  const mode = useAppStore((state) => state.mode);
  if (pathname.startsWith("/cargas")) return "CARGAS";

  if (pathname.startsWith("/financeiro")) return "FINANCEIRO";
  if (pathname.startsWith("/relatorios")) return "RELATORIOS";
  if (pathname.startsWith("/dashboard")) return mode;
  return null;
}

// Áreas gerenciais abertas pelo menu Mais (rotas próprias, sem módulo operacional ativo).
export function useManagementArea(): "VISAO_GERAL" | "INDICADORES" | "REGISTRO_PAGAMENTOS" | "COMPROVANTES" | null {
  const pathname = usePathname();
  if (pathname.startsWith("/visao-geral")) return "VISAO_GERAL";
  if (pathname.startsWith("/indicadores")) return "INDICADORES";
  if (pathname.startsWith("/registro-pagamentos")) return "REGISTRO_PAGAMENTOS";
  if (pathname.startsWith("/comprovantes")) return "COMPROVANTES";
  return null;
}

export function useModuleNavigation(): {
  active: ModuleKey | null;
  navigate: (target: NavigationTarget) => void;
  guard: (action: () => void) => void;
  dialog: ReactNode;
} {
  const router = useRouter();
  const setMode = useAppStore((state) => state.setMode);
  const active = useActiveModule();
  const [pending, setPending] = useState<{ run: () => void } | null>(null);

  const go = useCallback(
    (target: NavigationTarget) => {
      resetDraftTracking();

      if (target === "FORNECEDORES" || target === "CLIENTES" || target === "ESTOQUE") {
        if (target !== "ESTOQUE") setMode(target === "CLIENTES" ? "VENDAS" : "COMPRAS");
        const href = "/dashboard#" + target.toLowerCase();
        if (window.location.pathname === "/dashboard") { if(window.location.hash !== "#"+target.toLowerCase()) history.pushState(null, "", href); window.dispatchEvent(new Event("hmn:dashboard-destination")); }
        else router.push(href);
        return;
      }
      if (target === "VISAO_GERAL" || target === "INDICADORES") {
        router.push(target === "VISAO_GERAL" ? "/visao-geral" : "/indicadores");
        return;
      }
      if (target === "REGISTRO_PAGAMENTOS") { router.push("/registro-pagamentos"); return; }
      if (target === "CARGAS") { router.push("/cargas"); return; }
      if (target === "COMPROVANTES") { router.push("/comprovantes"); return; }
      if (target === "COMPRAS" || target === "VENDAS") {
        if(window.location.pathname === "/dashboard") {
          if(window.location.hash || window.location.search) { history.replaceState(null,"","/dashboard"); window.dispatchEvent(new Event("hmn:dashboard-destination")); }
          setMode(target);
          return;
        }
        setMode(target);
        router.push("/dashboard");
        return;
      }

      router.push(target === "FINANCEIRO" ? "/financeiro" : "/relatorios");
    },
    [router, setMode],
  );

  // Executa a saída somente se não houver rascunho, ou após a confirmação.
  const guard = useCallback((action: () => void) => {
    if (hasUnsavedDraft()) {
      setPending({ run: action });
      return;
    }

    action();
  }, []);

  const navigate = useCallback(
    (target: NavigationTarget) => {
      if (target === active && !window.location.hash) return;
      guard(() => go(target));
    },
    [active, go, guard],
  );

  const dialog = pending ? (
    <LeaveDraftDialog
      onStay={() => setPending(null)}
      onLeave={() => {
        const action = pending.run;
        setPending(null);
        resetDraftTracking();
        action();
      }}
    />
  ) : null;

  return { active, navigate, guard, dialog };
}

////////////////////////////////////////////////////////////
// DIÁLOGO DE CONFIRMAÇÃO
////////////////////////////////////////////////////////////

function LeaveDraftDialog({
  onStay,
  onLeave,
}: {
  onStay: () => void;
  onLeave: () => void;
}) {
  const stayRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const previous = document.activeElement;
    stayRef.current?.focus();

    function handleKey(event: KeyboardEvent) {
      if (event.key === "Escape") onStay();
    }

    document.addEventListener("keydown", handleKey);

    return () => {
      document.removeEventListener("keydown", handleKey);
      if (previous instanceof HTMLElement) previous.focus();
    };
  }, [onStay]);

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/45 p-3 backdrop-blur-[2px] sm:items-center">
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="leave-draft-title"
        aria-describedby="leave-draft-description"
        className="w-full max-w-sm rounded-[var(--radius-lg)] bg-white p-5 shadow-[0_24px_60px_rgba(0,0,0,0.2)] pb-[calc(1.25rem+var(--safe-bottom))] sm:p-6"
      >
        <span className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-[color:var(--accent-warning-soft)] text-amber-700">
          <TriangleAlert size={20} aria-hidden="true" />
        </span>
        <h2 id="leave-draft-title" className="text-base font-semibold text-[color:var(--foreground)]">
          Sair com dados não salvos?
        </h2>
        <p id="leave-draft-description" className="mt-1.5 text-sm text-[color:var(--muted)]">
          Há campos preenchidos nesta tela que ainda não foram registrados. Ao sair eles serão descartados.
        </p>
        <div className="mt-5 grid grid-cols-2 gap-2">
          <button
            ref={stayRef}
            type="button"
            onClick={onStay}
            className="min-h-[44px] rounded-[var(--radius-md)] bg-[color:var(--brand)] px-4 text-sm font-semibold text-white"
          >
            Continuar aqui
          </button>
          <button
            type="button"
            onClick={onLeave}
            className="min-h-[44px] rounded-[var(--radius-md)] border border-[color:var(--border-strong)] bg-white px-4 text-sm font-semibold text-[color:var(--accent-strong)]"
          >
            Descartar e sair
          </button>
        </div>
      </div>
    </div>
  );
}
