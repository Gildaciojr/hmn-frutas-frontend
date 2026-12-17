"use client";
import { useEffect, useId, useRef, useState } from "react";
import { Ellipsis, Pencil } from "lucide-react";
import { OperacaoGestao, useAdmin } from "./GestaoRegistro";
import { OperacaoDialogs } from "@/modules/documentos/OperacaoDialogs";
export function OperacaoHistoricoAcoes({
  tipo,
  id,
  referencia,
  cancelada = false,
  variant = "lista",
}: {
  tipo: "compra" | "venda";
  id: string;
  referencia: string;
  cancelada?: boolean;
  variant?: "lista" | "card";
}) {
  const [edit, setEdit] = useState(false);
  const [menu, setMenu] = useState(false);
  const admin = useAdmin();
  const menuId = useId();
  const raiz = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!menu) return;
    function fora(event: PointerEvent) {
      if (raiz.current && !raiz.current.contains(event.target as Node)) setMenu(false);
    }
    function tecla(event: KeyboardEvent) {
      if (event.key === "Escape") setMenu(false);
    }
    document.addEventListener("pointerdown", fora);
    document.addEventListener("keydown", tecla);
    return () => {
      document.removeEventListener("pointerdown", fora);
      document.removeEventListener("keydown", tecla);
    };
  }, [menu]);

  if (variant === "card") {
    // Histórico e cancelamento ficam no menu "Mais ações". O OperacaoGestao permanece montado
    // (apenas oculto) para que seus diálogos continuem vivos depois que o menu fecha.
    const temMais = admin || !cancelada;
    return (
      <>
        {!cancelada && (
          <button
            type="button"
            className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl border border-[color:var(--border-soft)] bg-white px-3 text-[13px] font-semibold hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
            onClick={() => setEdit(true)}
          >
            <Pencil size={16} aria-hidden="true" />
            Editar {tipo}
          </button>
        )}
        {temMais && (
          <div ref={raiz} className="relative">
            <button
              type="button"
              aria-haspopup="true"
              aria-expanded={menu}
              aria-controls={menuId}
              className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl border border-[color:var(--border-soft)] bg-white px-3 text-[13px] font-semibold hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
              onClick={() => setMenu((aberto) => !aberto)}
            >
              <Ellipsis size={16} aria-hidden="true" />
              Mais ações
            </button>
            <div
              id={menuId}
              hidden={!menu}
              onClick={() => setMenu(false)}
              className="absolute bottom-full right-0 z-30 mb-1 w-56 max-w-[calc(100vw-2rem)] rounded-xl border border-[color:var(--border-soft)] bg-white p-1.5 shadow-lg [&>div]:flex-col [&>div]:flex-nowrap [&_button]:w-full [&_button]:justify-start [&_button]:border-transparent [&_[data-acao=cancelar]]:text-red-700 [&_[data-acao=cancelar]]:hover:bg-red-50"
            >
              <OperacaoGestao tipo={tipo} id={id} referencia={referencia} cancelada={cancelada} onCorrigir={() => setEdit(true)} />
            </div>
          </div>
        )}
        {edit && <OperacaoDialogs alvo={{ tipo, id, acao: "editar" }} onClose={() => setEdit(false)} />}
      </>
    );
  }

  return (
    <div className="my-2 flex flex-wrap gap-2">
      {!cancelada && (
        <button
          type="button"
          className="min-h-11 rounded-xl border px-3 text-xs font-semibold"
          onClick={() => setEdit(true)}
        >
          Editar {tipo}
        </button>
      )}
      <OperacaoGestao
        tipo={tipo}
        id={id}
        referencia={referencia}
        cancelada={cancelada}
        onCorrigir={() => setEdit(true)}
      />
      {edit && (
        <OperacaoDialogs
          alvo={{ tipo, id, acao: "editar" }}
          onClose={() => setEdit(false)}
        />
      )}
    </div>
  );
}
