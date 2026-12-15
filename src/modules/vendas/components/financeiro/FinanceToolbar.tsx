"use client";

import { Search } from "lucide-react";
import { SITUACOES, type Situacao } from "./finance-list";

export function FinanceToolbar({
  rotuloBusca,
  busca,
  onBusca,
  situacao,
  onSituacao,
  exibidos,
  total,
  aviso,
}: {
  rotuloBusca: string;
  busca: string;
  onBusca: (valor: string) => void;
  situacao: Situacao | "TODOS";
  onSituacao: (valor: Situacao | "TODOS") => void;
  exibidos: number;
  total: number;
  aviso?: string;
}) {
  return (
    <div data-draft-ignore className="sticky top-[var(--app-header-h)] z-20 space-y-2 bg-white py-2 md:static md:py-0">
      <div className="relative">
        <Search size={16} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[color:var(--muted-soft)]" />
        <input type="search" aria-label={rotuloBusca} placeholder={rotuloBusca} value={busca} onChange={(event) => onBusca(event.target.value)} className="input-base !pl-9" />
      </div>
      <div role="group" aria-label="Situação financeira" className="flex gap-1.5 overflow-x-auto pb-1">
        {SITUACOES.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={situacao === item.id}
            onClick={() => onSituacao(item.id)}
            className={`min-h-[44px] shrink-0 rounded-full border px-3 text-[13px] font-semibold md:min-h-[34px] ${
              situacao === item.id ? "border-[color:var(--brand)] bg-[color:var(--brand-soft)] text-[color:var(--brand)]" : "border-[color:var(--border-strong)] bg-white text-[color:var(--muted)]"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>
      <p role="status" className="text-[12px] text-[color:var(--muted)]">
        {exibidos} de {total} registros{aviso ? ` · ${aviso}` : ""}
      </p>
    </div>
  );
}

export function FinanceListState({ erro, vazioFiltrado, onRetry }: { erro: boolean; vazioFiltrado: boolean; onRetry: () => void }) {
  if (erro) {
    return (
      <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
        Não foi possível carregar os registros.{" "}
        <button type="button" onClick={onRetry} className="min-h-[44px] font-semibold underline">
          Tentar novamente
        </button>
      </div>
    );
  }
  if (!vazioFiltrado) return null;
  return <p className="rounded-xl border border-dashed border-[color:var(--border-strong)] p-4 text-center text-sm text-[color:var(--muted)]">Nenhum registro corresponde à busca ou ao filtro.</p>;
}

export function LoadMore({ restantes, onClick }: { restantes: number; onClick: () => void }) {
  if (restantes === 0) return null;
  return (
    <button type="button" onClick={onClick} className="m-3 min-h-[44px] w-[calc(100%-1.5rem)] rounded-[var(--radius-md)] border border-[color:var(--border-strong)] bg-white text-sm font-semibold text-[color:var(--brand)]">
      Carregar mais ({restantes} restantes)
    </button>
  );
}
