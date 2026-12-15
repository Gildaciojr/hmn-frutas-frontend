"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { EstoqueDetalhe } from "@/modules/painel/EstoqueDetalhe";
import { Boxes, Info, Plus, RefreshCw } from "lucide-react";
import { AppLayout } from "@/ui/layout/AppLayout";
import { useAuthStore } from "@/core/stores/useAuthStore";
import { formatOperationalDate } from "@/shared/utils/report-period";
import {
  acknowledgeResolvedCreation,
  intentionSnapshot,
} from "@/shared/utils/durable-creation";
import { PendingCreation } from "@/shared/components/PendingCreation";
import { getCargas, type CargaFilters } from "./cargas.service";
import {
  action,
  control,
  Empty,
  Field,
  kg,
  Metric,
  Pages,
  secondary,
} from "./CargaUi";
import { PerdaModal } from "./PerdaModal";
import { SkeletonRows } from "@/shared/components/Skeleton";
import { useAppStore } from "@/core/stores/useAppStore";
import { CargasCompactList } from "./CargasCompactList";
import { PerdasList } from "./PerdasList";
export function CargasPage() {
  const token = useAuthStore((s) => s.token),
    router = useRouter();
  const [filters, setFilters] = useState<CargaFilters>({
      page: 1,
      pageSize: 20,
    }),
    [busca, setBusca] = useState(""),
    [tab, setTab] = useState<"CARGAS" | "PERDAS">("CARGAS"),
    [perda, setPerda] = useState(false),
    [perdaOrigem, setPerdaOrigem] = useState<string | undefined>();
  const openLoss = (origemId?: string) => {
    if (intentionSnapshot("/perdas") === "CONFIRMADA") acknowledgeResolvedCreation("/perdas");
    setPerdaOrigem(origemId);
    setPerda(true);
  };
  // Filtros ativos além da busca (para mostrar a contagem e permitir limpar).
  const activeFilters = [filters.disponibilidadeNominal, filters.disponibilidadeEfetiva, filters.ordem === "ASC" ? "ASC" : undefined, filters.dataInicio, filters.dataFim, filters.fornecedorId].filter(Boolean).length;
  useEffect(() => {
    if (!token) router.replace("/login");
  }, [token, router]);
  const query = useQuery({
    queryKey: ["cargas", filters],
    queryFn: () => getCargas(filters),
    enabled: !!token,
  });
  const [estoqueAberto,setEstoqueAberto]=useState(false);
  const [advanced,setAdvanced]=useState(false),[expandedList,setExpandedList]=useState(false);
  const setMode=useAppStore(state=>state.setMode);
  const onSale=(id:string)=>{setMode("VENDAS");router.push(`/dashboard?carga=${id}`)};
  const setFilter = (value: Partial<CargaFilters>) =>
    setFilters((previous) => ({ ...previous, ...value, page: 1 }));
  return (
    <AppLayout>
      <div className="mx-auto max-w-[1440px] space-y-2 pb-2">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="sr-only">
              Operação · Compras e estoque
            </p>
            <h1 className="mt-1 flex items-center gap-2 text-lg font-semibold tracking-tight sm:text-xl">
              <Boxes aria-hidden="true" />
              <span className="sm:hidden">Cargas</span><span className="hidden sm:inline">Central de cargas</span>
            </h1>
            <p className="hidden 2xl:block mt-1 text-sm text-[color:var(--muted)]">
              Da entrada às vendas parciais, com rastreabilidade física e
              financeira.
            </p>
          </div>
          <div className="flex flex-wrap gap-2"><button type="button" className={secondary} onClick={()=>{setMode("COMPRAS");router.push("/dashboard?novaCompra=1")}}>Nova compra</button>
            <button
              type="button"
              className={secondary+" px-3"}
              onClick={() => void query.refetch()}
              aria-label="Atualizar cargas"
            >
              <RefreshCw size={16} />
              <span className="sr-only">Atualizar</span>
            </button>
            <button
              type="button"
              className={action.replace("inline-flex", "hidden sm:inline-flex")}
              onClick={() => openLoss()}
            >
              <Plus size={16} />
              Registrar perda
            </button>
          </div>
        </header>
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-white px-3 py-0"><button type="button" aria-haspopup="dialog" onClick={() => setEstoqueAberto(true)} className="flex min-h-11 flex-1 flex-wrap items-center gap-2 text-left text-sm">Estoque global <strong className="tabular-nums">{query.data?kg(query.data.estoqueGlobalDisponivelExatoKg):"Consultando…"}</strong><span className="font-semibold text-emerald-800 underline">Ver detalhes</span></button><details className="text-xs text-[color:var(--muted)]"><summary aria-label="Como ler os saldos" className="flex min-h-11 min-w-11 cursor-pointer items-center justify-center"><Info size={16}/><span className="sr-only">Como ler os saldos</span></summary><p>Uma compra permite várias vendas. Saldo nominal acompanha a origem; máximo físico considera também o estoque global. Não há reserva ou alocação automática de vendas avulsas.</p></details></div>
        {estoqueAberto && <EstoqueDetalhe onClose={() => setEstoqueAberto(false)} />}
        <PendingCreation resource="/perdas" />
        <div
          role="tablist"
          aria-label="Visão operacional"
          className="flex gap-2 overflow-x-auto border-b border-[color:var(--border-soft)] pb-2"
        >
          {(["CARGAS", "PERDAS"] as const).map((t) => (
            <button
              type="button"
              role="tab"
              aria-selected={tab === t}
              key={t}
              className={tab === t ? action : secondary}
              onClick={() => setTab(t)}
            >
              {t === "CARGAS" ? "Cargas" : "Perdas e reversões"}
            </button>
          ))}
        </div>
        {tab === "PERDAS" ? (
          <div><button className={action+" mb-2 sm:hidden"} type="button" onClick={()=>openLoss()}>Registrar perda</button><PerdasList /></div>
        ) : (
          <>
            <form data-draft-ignore
              className="rounded-2xl border border-[color:var(--border-soft)] bg-white p-2"
              onSubmit={(e) => {
                e.preventDefault();
                setFilter({ busca: busca.trim() || undefined });
              }}
            >
              <div className="flex flex-wrap items-center gap-2">
                <input
                  className={control + " !w-auto min-w-[140px] flex-1 lg:max-w-[360px]"}
                  aria-label="Folha, placa ou fornecedor"
                  placeholder="Buscar folha, placa ou fornecedor"
                  type="search"
                  value={busca}
                  maxLength={120}
                  onChange={(e) => setBusca(e.target.value)}
                />
                <button type="submit" className={action}>Buscar<span className="sr-only"> cargas</span></button>
                <button type="button" className={secondary} aria-expanded={advanced} onClick={() => setAdvanced((v) => !v)}>
                  Filtros{activeFilters > 0 ? ` (${activeFilters})` : ""}
                </button>
                <div role="group" aria-label="Disponibilidade" className="flex gap-1 overflow-x-auto">
                  {([["", "Todas"], ["DISPONIVEL", "Com saldo"], ["INDISPONIVEL", "Sem saldo"]] as const).map(([value, label]) => (
                    <button
                      key={label}
                      type="button"
                      aria-pressed={(filters.disponibilidadeEfetiva ?? "") === value}
                      onClick={() => setFilter({ disponibilidadeEfetiva: value === "" ? undefined : value })}
                      className={"min-h-11 shrink-0 rounded-full border px-3 text-[13px] font-semibold xl:min-h-9 " + ((filters.disponibilidadeEfetiva ?? "") === value ? "border-emerald-700 bg-emerald-50 text-emerald-800" : "border-[color:var(--border-strong)] bg-white text-[color:var(--muted)]")}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                {(activeFilters > 0 || filters.busca) && (
                  <button
                    type="button"
                    className="min-h-11 px-2 text-sm font-semibold text-emerald-800 underline"
                    onClick={() => {
                      setBusca("");
                      setFilters({ page: 1, pageSize: 20 });
                    }}
                  >
                    Limpar filtros
                  </button>
                )}
              </div>
              <div className={advanced ? "mt-2 grid grid-cols-2 gap-2 border-t border-[color:var(--border-soft)] pt-2 lg:grid-cols-5" : "hidden"}>
              <div><Field label="Saldo nominal">
                <select
                  className={control}
                  value={filters.disponibilidadeNominal ?? ""}
                  onChange={(e) => {
                    const v = e.target.value;
                    setFilter({
                      disponibilidadeNominal:
                        v === "POSITIVA" || v === "ZERADA" || v === "NEGATIVA"
                          ? v
                          : undefined,
                    });
                  }}
                >
                  <option value="">Todos os saldos</option>
                  <option value="POSITIVA">Com saldo na origem</option>
                  <option value="ZERADA">Saldo nominal zerado</option>
                  <option value="NEGATIVA">Histórico negativo</option>
                </select>
              </Field></div>
              <div><Field label="Ordenação">
                <select
                  className={control}
                  value={filters.ordem ?? "DESC"}
                  onChange={(e) =>
                    setFilter({
                      ordem: e.target.value === "ASC" ? "ASC" : "DESC",
                    })
                  }
                >
                  <option value="DESC">Mais recentes</option>
                  <option value="ASC">Mais antigas</option>
                </select>
              </Field></div>
              <div><Field label="Data inicial">
                <input
                  className={control}
                  type="date"
                  value={filters.dataInicio ?? ""}
                  onChange={(e) =>
                    setFilter({ dataInicio: e.target.value || undefined })
                  }
                />
              </Field></div>
              <div><Field label="Data final">
                <input
                  className={control}
                  type="date"
                  value={filters.dataFim ?? ""}
                  onChange={(e) =>
                    setFilter({ dataFim: e.target.value || undefined })
                  }
                />
              </Field></div>
              {filters.fornecedorId && (
                <p className="self-end text-xs text-emerald-800">
                  Fornecedor selecionado · use Limpar filtros para ver todos.
                </p>
              )}
              </div>
            </form>
            {query.isPending && <SkeletonRows rows={6} label="Carregando cargas…" />}
            {query.isFetching && !query.isPending && (
              <p role="status" className="text-xs text-[color:var(--muted)]">
                Consultando dados atuais…
              </p>
            )}
            {query.error && (
              <p
                role="alert"
                className="rounded-xl bg-red-50 p-3 text-sm text-red-800"
              >
                Não foi possível consultar as cargas. Confira os filtros.{" "}
                <button type="button" className="min-h-11 font-semibold underline" onClick={() => void query.refetch()}>Tentar novamente</button>
              </p>
            )}
            {advanced&&<button type="button" onClick={()=>setExpandedList(v=>!v)} className={secondary}>{expandedList?"Visão compacta":"Ver todos os indicadores por carga"}</button>}{!expandedList&&<CargasCompactList items={query.data?.items??[]} onSale={onSale} onLoss={openLoss}/>}{expandedList&&(<div className="grid gap-3 lg:grid-cols-2">
              {query.data?.items.map((c) => (
                <article
                  key={c.id}
                  className="min-w-0 rounded-2xl border border-[color:var(--border-soft)] bg-white p-4 shadow-[var(--shadow-soft)]"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <Link
                        href={`/cargas/${c.id}`}
                        className="inline-flex min-h-11 items-center text-lg font-semibold text-emerald-800 underline-offset-4 hover:underline"
                      >
                        Folha {c.numeroFolha ?? "sem número"}
                      </Link>
                      <button
                        type="button"
                        className="block min-h-11 break-words text-left text-sm font-medium underline underline-offset-4"
                        onClick={() =>
                          setFilters((f) => ({
                            ...f,
                            fornecedorId: c.fornecedorId ?? undefined,
                            page: 1,
                          }))
                        }
                      >
                        {c.fornecedor?.nome ?? "Fornecedor não informado"}{" "}
                        {c.fornecedor?.sobrenome}
                      </button>
                      <p className="mt-1 text-xs text-[color:var(--muted)]">
                        {c.fazendaFornecedor?.nome ?? "Fazenda não informada"} ·{" "}
                        {formatOperationalDate(c.dataCompra)}
                      </p>
                      <p className="mt-1 break-words text-xs">
                        {c.placa} ·{" "}
                        {c.motoristaNome ?? "Motorista não informado"}
                      </p>
                    </div>
                    <span
                      className={
                        "rounded-full px-2 py-1 text-xs font-medium " +
                        (c.novaVendaVinculada.permitida
                          ? "bg-emerald-50 text-emerald-800"
                          : "bg-[color:var(--surface-200)] text-[color:var(--muted)]")
                      }
                    >
                      {c.status === "CANCELADA"
                        ? "Compra cancelada"
                        : c.disponibilidadeNominal === "NEGATIVA"
                          ? "Histórico negativo"
                          : c.novaVendaVinculada.permitida
                            ? "Disponível para venda"
                            : "Sem disponibilidade"}
                    </span>
                  </div>
                  <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-3 text-xs sm:grid-cols-3">
                    {[
                      ["Peso bruto", kg(c.kgBruto)],
                      ["Peso líquido", kg(c.kgLiquido)],
                      ["Bruto vendido", kg(c.pesoBrutoVendidoExatoKg)],
                      ["Perdas efetivas", kg(c.perdasEfetivasExatoKg)],
                      ["Saldo nominal", kg(c.saldoNominalExatoKg)],
                      ["Máximo físico", kg(c.disponibilidadeMaximaExataKg)],
                    ].map(([label, value]) => (
                      <div key={label} className="min-w-0">
                        <dt className="text-[color:var(--muted)]">{label}</dt>
                        <dd className="mt-1 break-words font-semibold tabular-nums">
                          {value}
                        </dd>
                      </div>
                    ))}
                  </dl>
                  <Link
                    href={`/cargas/${c.id}`}
                    className={secondary + " mt-4 w-full"}
                  >
                    Detalhes e operações →
                  </Link>
                </article>
              ))}
            </div>)}
            {query.data?.items.length === 0 && (
              <Empty>
                Nenhuma carga encontrada. Revise os filtros ou registre uma
                compra no módulo Compras.
              </Empty>
            )}
            {query.data && (
              <Pages
                data={query.data.pagination}
                onPage={(page) => setFilters((p) => ({ ...p, page }))}
              />
            )}
          </>
        )}
        {perda && <PerdaModal origemId={perdaOrigem} onClose={() => setPerda(false)} />}
      </div>
    </AppLayout>
  );
}
