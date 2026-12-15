"use client";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/core/http/api";
import type { Acordo, TipoAcordo } from "./acordos";
export function AcordoIndicacao({ id, situacao }: { id?: string | null; situacao?: string | null }) {
  if (!id) return null;
  return <p className="text-xs text-emerald-900"><span className="font-semibold">{situacao || "Operação vinculada a acordo"}.</span>{" "}Valores consolidados sem rateio. <Link className="inline-flex min-h-11 items-center font-semibold underline" href={`/financeiro#acordo-${id}`}>Abrir acordo completo</Link></p>;
}
export function AcordosDaPessoa({ tipo, pessoaId }: { tipo: TipoAcordo; pessoaId: string }) {
  const q = useQuery({ queryKey:["acordos",tipo,pessoaId], enabled:!!pessoaId, queryFn: async()=> (await api.get<{data:Acordo[]}>(`/financeiro/acordos?tipo=${tipo}&contraparteId=${encodeURIComponent(pessoaId)}`)).data.data });
  if (q.error) return <p role="alert" className="text-xs text-red-800">Acordos indisponíveis. <button type="button" className="min-h-11 underline" onClick={()=>void q.refetch()}>Consultar novamente</button></p>;
  const acordos=(q.data??[]).filter(a=>a.estado==="ATIVO");
  if (!acordos.length) return null;
  return <aside aria-label="Acordos desta pessoa" className="my-2 space-y-1 rounded-xl border border-emerald-200 bg-emerald-50 p-3"><h4 className="text-sm font-semibold">Acordos de saldo</h4><p className="text-xs">Pague ou reverta pelo Financeiro › Acordos de saldo. Não há pagamento paralelo dos títulos vinculados.</p>{acordos.map(a=><AcordoIndicacao key={a.id} id={a.id} situacao={!a.titulo?"Liquidada por desconto integral":Number(a.titulo.valorRestante??0)===0?"Liquidada mediante acordo":Number(a.titulo.valorPago??0)>0?"Acordo parcialmente pago":"Acordo em aberto"}/>)}</aside>;
}
