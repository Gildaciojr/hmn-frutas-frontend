import { OperacaoGestao } from "@/modules/gestao/GestaoRegistro";
import { FileText, Pencil } from "lucide-react";

export type AcaoOperacao = "editar" | "romaneio";

export function OperacaoBotoes({
  referencia,
  tipo,
  id,
  cancelada,
  onAcao,
}: {
  referencia: string;
  tipo?: "compra" | "venda";
  id?: string;
  cancelada: boolean;
  onAcao: (acao: AcaoOperacao) => void;
}) {
  const classe =
    "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-emerald-200 px-2.5 text-emerald-800";
  return (
    <div className="flex flex-wrap gap-2">
      {!cancelada && (
        <button
          type="button"
          className={classe}
          aria-label={`Editar operação ${referencia}`}
          onClick={() => onAcao("editar")}
        >
          <Pencil size={14} aria-hidden="true" />
          <span className="text-xs font-semibold">Editar operação</span>
        </button>
      )}
      <button
        type="button"
        className={classe}
        aria-label={`Romaneio da operação ${referencia}`}
        onClick={() => onAcao("romaneio")}
      >
        <FileText size={14} aria-hidden="true" />
        <span className="text-xs font-semibold">Romaneio</span>
      </button>
      {tipo && id && <OperacaoGestao tipo={tipo} id={id} referencia={referencia} cancelada={cancelada} onCorrigir={() => onAcao("editar")}/>}
    </div>
  );
}
