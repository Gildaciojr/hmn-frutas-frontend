"use client";
import Link from "next/link";
import { camposConsolidados, type RelatorioCargas } from "./cargas-report";
export function FechamentoCargas({ relatorio }: { relatorio: RelatorioCargas }) {
  const c = relatorio.consolidacao;
  if (!c?.acordos.length) return null;
  return <section aria-label="Fechamento financeiro consolidado" className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/40 p-3">
    <h3 className="text-sm font-semibold">Fechamento financeiro consolidado</h3>
    <p className="text-xs text-slate-600">Pagamentos diretos pertencem às operações. Ajustes e pagamentos dos acordos não são rateados por carga. Totais de acordos incluem apenas os integralmente cobertos pelo filtro.</p>
    <dl className="grid gap-2 text-sm sm:grid-cols-2">{camposConsolidados(relatorio.fechamento.total,c).map(([k,v])=><div key={k} className="min-w-0"><dt className="text-xs text-slate-600">{k}</dt><dd className="break-words font-semibold">{v}</dd></div>)}</dl>
    {c.acordos.map(a=><div key={a.id} className="space-y-1 border-t border-emerald-200 pt-2 text-xs"><p className="font-semibold">Acordo {a.id.slice(0,8).toUpperCase()} · {a.situacao}</p><p>{a.escopo==='PARCIAL'?'Este acordo abrange outros títulos fora do filtro. O saldo integral não compõe o saldo exclusivo destas cargas e não foi proporcionalizado.':a.escopo==='REVERTIDO'?'Acordo revertido; os títulos voltam a seguir seus saldos originais.':'Todas as operações deste acordo estão no filtro; fechamento considerado uma única vez.'}</p><Link href={a.acesso} className="inline-flex min-h-11 items-center font-semibold text-emerald-800 underline">Abrir acordo completo</Link></div>)}
  </section>;
}
