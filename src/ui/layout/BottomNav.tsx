"use client";

import { useEffect, useRef, useState } from "react";
import { Users, Handshake, Package, Wallet, Boxes, LayoutDashboard, Activity, ChevronRight, Ellipsis, LayoutGrid, LogOut, X } from "lucide-react";

import { MODULE_ITEMS, moduleTone, useManagementArea, useModuleNavigation } from "./AppNavigation";

////////////////////////////////////////////////////////////
// TECLADO VIRTUAL
// Esconde a navegação quando o visualViewport encolhe (teclado
// aberto), para não cobrir o campo ativo nem o rodapé do formulário.
////////////////////////////////////////////////////////////

function useKeyboardOpen(): boolean {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;

    function update() {
      if (!viewport) return;
      const keyboard = window.innerHeight - viewport.height > 150;
      setOpen(keyboard);
      // Rodapés fixos de formulário descem quando o nav some (ver globals.css).
      document.documentElement.toggleAttribute("data-keyboard-open", keyboard);
    }

    viewport.addEventListener("resize", update);
    update();

    return () => {
      viewport.removeEventListener("resize", update);
      document.documentElement.removeAttribute("data-keyboard-open");
    };
  }, []);

  return open;
}

export function BottomNav({ onLogout }: { onLogout: () => void }) {
  const { active, navigate, dialog } = useModuleNavigation();
  const area = useManagementArea();
  const keyboardOpen = useKeyboardOpen();
  const [moreOpen, setMoreOpen] = useState(false);
  const moreButtonRef = useRef<HTMLButtonElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!moreOpen) return;
    const trigger = moreButtonRef.current;
    sheetRef.current?.querySelector<HTMLButtonElement>("button")?.focus();

    function handleKey(event: KeyboardEvent) {
      if (event.key === "Escape") setMoreOpen(false);
      if (event.key !== "Tab") return;
      // Mantém o foco dentro da folha enquanto ela está aberta.
      const items = sheetRef.current?.querySelectorAll<HTMLButtonElement>("button");
      if (!items?.length) return;
      const edge = event.shiftKey ? items[0] : items[items.length - 1];
      if (document.activeElement === edge) {
        event.preventDefault();
        (event.shiftKey ? items[items.length - 1] : items[0]).focus();
      }
    }

    document.addEventListener("keydown", handleKey);

    return () => {
      document.removeEventListener("keydown", handleKey);
      trigger?.focus();
    };
  }, [moreOpen]);

  // Cargas fica dentro de "Mais": o botão indica quando é a seção atual.
  const moreActive = active === "CARGAS" || area !== null;
  const itemClass = "relative flex h-full w-full touch-manipulation select-none flex-col items-center justify-center gap-1 transition-colors active:bg-[color:var(--surface-200)]";
  // O CSS global aplica "font: inherit" aos botões: o tamanho do texto vai no <span>.
  const labelClass = "max-w-full truncate text-[11px] min-[380px]:text-[12px]";
  const rowClass = "flex min-h-[48px] w-full touch-manipulation items-center gap-3 rounded-[var(--radius-md)] px-3 text-left transition-colors active:bg-[color:var(--surface-200)] hover:bg-[color:var(--surface-200)]";

  return (
    <>
      <nav
        aria-label="Módulos"
        hidden={keyboardOpen}
        className="
          lg:hidden
          fixed inset-x-0 bottom-0 z-40
          border-t border-[color:var(--border-soft)]
          bg-white/95 backdrop-blur
          pb-[var(--safe-bottom)]
        "
      >
        <ul className="mx-auto grid h-[var(--app-bottom-nav-h)] max-w-xl grid-cols-5">
          {MODULE_ITEMS.filter(item => item.key !== "CARGAS").map(({ key, label, icon: Icon }) => {
            const isActive = active === key;
            const tone = moduleTone(key);

            return (
              <li key={key} className="min-w-0">
                <button
                  type="button"
                  aria-current={isActive ? "page" : undefined}
                  onClick={() => navigate(key)}
                  className={`${itemClass} ${isActive ? tone.text : "text-[color:var(--muted)]"}`}
                >
                  {isActive && <span aria-hidden="true" className={`absolute inset-x-5 top-0 h-[3px] rounded-b-full ${tone.bar}`} />}
                  <span className={`flex h-7 w-14 items-center justify-center rounded-full transition-colors ${isActive ? tone.soft : ""}`}>
                    <Icon size={20} strokeWidth={isActive ? 2.4 : 2} aria-hidden="true" />
                  </span>
                  <span className={`${labelClass} ${isActive ? "font-bold" : "font-medium"}`}>{label}</span>
                </button>
              </li>
            );
          })}

          <li className="min-w-0">
            <button
              ref={moreButtonRef}
              type="button"
              aria-haspopup="dialog"
              aria-expanded={moreOpen}
              aria-current={moreActive ? "true" : undefined}
              onClick={() => setMoreOpen(true)}
              className={`${itemClass} ${moreActive ? moduleTone("CARGAS").text : "text-[color:var(--muted)]"}`}
            >
              {moreActive && <span aria-hidden="true" className={`absolute inset-x-5 top-0 h-[3px] rounded-b-full ${moduleTone("CARGAS").bar}`} />}
              <span className={`flex h-7 w-14 items-center justify-center rounded-full ${moreActive ? moduleTone("CARGAS").soft : ""}`}>
                <Ellipsis size={20} aria-hidden="true" />
              </span>
              <span className={`${labelClass} ${moreActive ? "font-bold" : "font-medium"}`}>Mais</span>
            </button>
          </li>
        </ul>
      </nav>

      {moreOpen && (
        <div className="lg:hidden fixed inset-0 z-[60] flex items-end justify-center bg-black/45" onClick={() => setMoreOpen(false)}>
          <div
            ref={sheetRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="more-sheet-title"
            onClick={(event) => event.stopPropagation()}
            className="max-h-[85dvh] w-full max-w-xl overflow-y-auto rounded-t-[22px] bg-white px-3 pt-2 pb-[calc(12px+var(--safe-bottom))] shadow-[0_-12px_40px_rgba(0,0,0,0.18)]"
          >
            <div className="mx-auto mb-2 h-1 w-10 rounded-full bg-black/15" aria-hidden="true" />
            <div className="flex items-center justify-between pl-3 pb-1">
              <h2 id="more-sheet-title" className="text-base font-semibold">
                Mais opções
              </h2>
              <button
                type="button"
                aria-label="Fechar"
                onClick={() => setMoreOpen(false)}
                className="flex h-11 w-11 items-center justify-center rounded-full text-[color:var(--muted)]"
              >
                <X size={20} aria-hidden="true" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1 border-b border-[color:var(--border-soft)] pb-2 mb-2">
              {([{key:"FORNECEDORES",label:"Fornecedores",icon:Handshake},{key:"CLIENTES",label:"Clientes",icon:Users},{key:"ESTOQUE",label:"Estoque",icon:Package},{key:"FINANCEIRO",label:"Financeiro",icon:Wallet},{key:"VISAO_GERAL",label:"Visão geral",icon:LayoutDashboard},{key:"INDICADORES",label:"Indicadores e atividade",icon:Activity}] as const).map(({key,label,icon:Icon}) => <button key={key} type="button" aria-current={area===key?"page":undefined} className={`${rowClass} ${area===key?"bg-[color:var(--brand-soft)]":""}`} onClick={() => {setMoreOpen(false);navigate(key);}}><Icon size={20} aria-hidden="true" className="text-[color:var(--brand)] shrink-0"/><span className="text-sm font-semibold leading-tight">{label}</span></button>)}
            </div><ul className="space-y-1">
              <li>
                <button type="button" aria-current={moreActive ? "page" : undefined} onClick={() => { setMoreOpen(false); navigate("CARGAS"); }} className={`${rowClass} ${moreActive ? "bg-[color:var(--brand-soft)]" : ""}`}>
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[color:var(--brand-soft)] text-[color:var(--brand)]">
                    <Boxes size={20} aria-hidden="true" />
                  </span>
                  <span className="flex-1 text-[15px] font-semibold">Central de cargas</span>
                  <ChevronRight size={18} className="text-[color:var(--muted-soft)]" aria-hidden="true" />
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => {
                    setMoreOpen(false);
                    navigate("SELECT_MODE");
                  }}
                  className={rowClass}
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[color:var(--surface-200)] text-[color:var(--brand)]">
                    <LayoutGrid size={20} aria-hidden="true" />
                  </span>
                  <span className="flex-1 text-[15px] font-medium">Tela de seleção de módulo</span>
                  <ChevronRight size={18} className="text-[color:var(--muted-soft)]" aria-hidden="true" />
                </button>
              </li>
              <li className="border-t border-[color:var(--border-soft)] pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setMoreOpen(false);
                    onLogout();
                  }}
                  className={`${rowClass} text-[color:var(--accent-strong)]`}
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[color:var(--accent-soft)]">
                    <LogOut size={20} aria-hidden="true" />
                  </span>
                  <span className="flex-1 text-[15px] font-medium">Sair</span>
                </button>
              </li>
            </ul>
          </div>
        </div>
      )}

      {dialog}
    </>
  );
}
