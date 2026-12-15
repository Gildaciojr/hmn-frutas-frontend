"use client";
import { useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { FechamentoCargas } from "./FechamentoCargas";

import { baixarRelatorioCargas } from "./cargas-export";
import type { RelatorioCargas } from "./cargas-report";

export function CargasReportAction({
  coletar,
  disabled = false,
  contexto = "",
}: {
  coletar: (arredondar: boolean) => Promise<RelatorioCargas>;
  disabled?: boolean;
  contexto?: string;
}) {
  const ocupado = useRef(false);
  const [gerando, setGerando] = useState(false);
  const [arredondar, setArredondar] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const [conferir, setConferir] = useState(false);
  const fechamento = useQuery({ queryKey: ["cargas-fechamento", contexto, arredondar], queryFn: () => coletar(arredondar), enabled: conferir && !disabled, staleTime: 0 });
  async function gerar() {
    if (ocupado.current || disabled) return;
    ocupado.current = true;
    setGerando(true);
    setErro(null);
    try {
      const atual = await fechamento.refetch();
      if (atual.error) throw atual.error;
      if (!atual.data) throw new Error("Não foi possível conferir o fechamento.");
      setConferir(true);
      await baixarRelatorioCargas(atual.data);
    } catch (causa: unknown) {
      setErro(
        causa instanceof Error
          ? causa.message
          : "Não foi possível gerar o relatório. Tente novamente.",
      );
    } finally {
      ocupado.current = false;
      setGerando(false);
    }
  }

  return (
    <div className="min-w-0 space-y-1">
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={disabled || gerando}
          onClick={() => void gerar()}
          className="min-h-[44px] rounded-xl bg-emerald-700 px-4 text-white disabled:opacity-50"
        >
          <span className="text-sm font-semibold">
            {gerando ? "Gerando..." : "Relatório de Cargas (PDF)"}
          </span>
        </button>
        <button type="button" disabled={disabled || fechamento.isFetching} onClick={() => { setConferir(true); void fechamento.refetch(); }} className="min-h-11 rounded-xl border border-emerald-200 px-3 text-sm text-emerald-800">Conferir fechamento</button>
        <label className="flex min-h-[44px] items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={arredondar}
            onChange={(evento) => setArredondar(evento.target.checked)}
            className="h-5 w-5"
          />
          Arredondar saldo final
        </label>
      </div>
      {arredondar && (
        <p className="text-xs text-slate-500">
          Somente informativo no PDF; não altera valores, títulos ou pagamentos.
        </p>
      )}
      {fechamento.isFetching && <p role="status" className="text-xs text-slate-600">Conferindo dados atuais…</p>}
      {fechamento.error && <p role="alert" className="text-sm text-red-700">{fechamento.error.message}</p>}
      {conferir && fechamento.data && !fechamento.isFetching && !fechamento.error && <FechamentoCargas relatorio={fechamento.data} />}
      {erro && (
        <p role="alert" className="text-sm text-red-600">
          {erro}
        </p>
      )}
    </div>
  );
}
