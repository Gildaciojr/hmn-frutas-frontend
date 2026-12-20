"use client";
import { useCallback, useEffect, useState } from "react";
import { SecaoFreteTransportador } from "@/modules/gestao/SecaoFreteTransportador";
import { buscarRelatorioFrete, type RelatorioFrete } from "@/modules/vendas/services/frete-transportador.service";
import { operationalMessage } from "@/shared/utils/operational-message";

const brl = (valor: string | number) => Number(valor).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/** Frete a pagar ao transportador (uso interno da HMN): previsto, pago e pendente por venda/carga. */
export function FretesTransportadorPanel({ admin }: { admin: boolean }) {
  const [dados, setDados] = useState<RelatorioFrete | null>(null);
  const [pendentes, setPendentes] = useState(true);
  const [busca, setBusca] = useState("");
  const [erro, setErro] = useState("");
  const [aberta, setAberta] = useState<string | null>(null);
  const carregar = useCallback(async () => {
    try { setDados(await buscarRelatorioFrete({ pendentes, busca })); setErro(""); } catch (e: unknown) { setErro(operationalMessage(e)); }
  }, [pendentes, busca]);
  useEffect(() => { const t = setTimeout(() => void carregar(), 250); return () => clearTimeout(t); }, [carregar]);
  return (
    <div className="space-y-3" data-testid="fretes-transportador">
      <div className="flex flex-wrap items-center gap-2">
        <input aria-label="Buscar frete por romaneio, placa ou cliente" className="h-11 min-w-0 flex-1 rounded-xl border border-[color:var(--border-soft)] px-3 text-sm" placeholder="Romaneio, placa ou cliente" value={busca} onChange={(e) => setBusca(e.target.value)} />
        <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={pendentes} onChange={(e) => setPendentes(e.target.checked)} /> Somente com saldo a pagar</label>
      </div>
      {dados && (
        <dl className="grid grid-cols-2 gap-2 rounded-xl bg-slate-50 p-3 text-sm sm:grid-cols-4">
          <div><dt className="text-[color:var(--muted)]">Frete cobrado</dt><dd className="font-semibold tabular-nums">{brl(dados.totais.freteCobrado)}</dd></div>
          <div><dt className="text-[color:var(--muted)]">Custo previsto</dt><dd className="font-semibold tabular-nums">{brl(dados.totais.custoPrevisto)}</dd></div>
          <div><dt className="text-[color:var(--muted)]">Pago</dt><dd className="font-semibold tabular-nums">{brl(dados.totais.pago)}</dd></div>
          <div><dt className="text-[color:var(--muted)]">A pagar</dt><dd className="font-semibold tabular-nums">{brl(dados.totais.pendente)}</dd></div>
        </dl>
      )}
      {erro && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{erro}</p>}
      {dados && dados.itens.length === 0 && <p className="text-sm text-[color:var(--muted)]">Nenhum frete encontrado para este filtro.</p>}
      <ul className="space-y-2">
        {dados?.itens.map((item) => (
          <li key={item.vendaId} className="rounded-2xl border border-[color:var(--border-soft)] p-3">
            <button type="button" className="flex min-h-11 w-full flex-wrap items-baseline justify-between gap-2 text-left" aria-expanded={aberta === item.vendaId} onClick={() => setAberta(aberta === item.vendaId ? null : item.vendaId)}>
              <span className="min-w-0 break-words text-sm font-semibold">Romaneio {item.romaneio ?? "—"} · {item.cliente ?? "Cliente"}</span>
              <span className="text-sm tabular-nums">{Number(item.pendenteBloqueado) > 0 ? <>Saldo bloqueado (venda cancelada) {brl(item.pendenteBloqueado)}</> : <>A pagar {brl(item.pendente)}</>} <span className="text-xs text-[color:var(--muted)]">de {brl(item.custoPrevisto)}</span></span>
            </button>
            {aberta === item.vendaId && <div className="mt-2"><SecaoFreteTransportador vendaId={item.vendaId} admin={admin} aoAlterar={() => void carregar()} /></div>}
          </li>
        ))}
      </ul>
    </div>
  );
}
