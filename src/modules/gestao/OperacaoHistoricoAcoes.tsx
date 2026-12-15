"use client";
import { useState } from "react";
import { OperacaoGestao } from "./GestaoRegistro";
import { OperacaoDialogs } from "@/modules/documentos/OperacaoDialogs";
export function OperacaoHistoricoAcoes({
  tipo,
  id,
  referencia,
  cancelada = false,
}: {
  tipo: "compra" | "venda";
  id: string;
  referencia: string;
  cancelada?: boolean;
}) {
  const [edit, setEdit] = useState(false);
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
