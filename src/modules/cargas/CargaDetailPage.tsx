"use client";
import { romaneioVisivel, documentoInternoDaVenda } from "@/shared/utils/referencia-romaneio";
import { OperacaoGestao } from "@/modules/gestao/GestaoRegistro";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { AppLayout } from "@/ui/layout/AppLayout";
import { useAuthStore } from "@/core/stores/useAuthStore";
import { useAppStore } from "@/core/stores/useAppStore";
import { CompraEditModal } from "@/modules/compras/components/CompraEditModal";
import { VendaEditModal } from "@/modules/vendas/components/VendaEditModal";
import { getVenda, type Venda } from "@/modules/vendas/services/vendas.service";
import { useDocumentActions } from "@/shared/hooks/useDocumentActions";
import { formatOperationalDate } from "@/shared/utils/report-period";
import { PendingCreation } from "@/shared/components/PendingCreation";
import {
  acknowledgeResolvedCreation,
  intentionSnapshot,
} from "@/shared/utils/durable-creation";
import { operationalMessage } from "@/shared/utils/operational-message";
import { getCarga, type DetailPages, type TituloCarga } from "./cargas.service";
import { PaymentDialog } from "./PaymentDialog";
import { action, Empty, kg, Metric, money, Pages, secondary, SoldBar } from "./CargaUi";
import { FileText } from "lucide-react";
import { enumLabel, statusDoTitulo } from "@/shared/utils/enum-label";
import { StatusBadge } from "@/shared/components/StatusBadge";
import { SkeletonRows } from "@/shared/components/Skeleton";
import { PerdaModal } from "./PerdaModal";
import { saleBlockReason } from "./CargasCompactList";
import { PerdasList } from "./PerdasList";
import { BotaoComprovante } from "@/modules/comprovantes/BotaoComprovante";
import { SecaoCancelamento } from "@/modules/estorno-pagamentos/HistoricoPagamentos";
export function CargaDetailPage() {
  const { compraId } = useParams<{ compraId: string }>(),
    token = useAuthStore((s) => s.token),
    router = useRouter(),
    setMode = useAppStore((s) => s.setMode),
    documents = useDocumentActions();
  const [pages, setPages] = useState<DetailPages>({
      vendasPageSize: 10,
      titulosPageSize: 10,
      pagamentosPageSize: 10,
    }),
    [tab, setTab] = useState<"VENDAS" | "PERDAS" | "FINANCEIRO">("VENDAS"),
    [lossOpen, setLossOpen] = useState(false),
    [edit, setEdit] = useState(false),
    [sale, setSale] = useState<Venda | null>(null),
    [error, setError] = useState("");
  useEffect(() => {
    if (!token) router.replace("/login");
  }, [token, router]);
  const query = useQuery({
    queryKey: ["carga", compraId, pages],
    queryFn: () => getCarga(compraId, pages),
    enabled: !!token,
  });
  const d = query.data;
  const [payment, setPayment] = useState<TituloCarga | null>(null);
  async function openPdf(kind: "compra" | "venda", id: string) {
    try {
      await documents.view({
        url: `/romaneios/${kind}/${id}/pdf`,
        filename: `HMN-${kind}-${id}.pdf`,
      });
    } catch (e: unknown) {
      setError(operationalMessage(e));
    }
  }
  function openLoss() {
    if (intentionSnapshot("/perdas") === "CONFIRMADA") acknowledgeResolvedCreation("/perdas");
    setLossOpen(true);
  }
  // Associa o pagamento ao título pelo ID; se o título estiver em outra página, informa isso.
  function paymentOrigin(transacaoId: string): string {
    const title = d?.titulos.items.find((item) => item.id === transacaoId);
    if (!title) return "Título em outra página da lista";
    return title.tipo === "SAIDA" ? "Compra · a pagar" : "Venda · a receber";
  }
  return (
    <AppLayout>
      <div className="mx-auto max-w-[1440px] space-y-3 max-md:pb-16">
        <Link
          className="inline-flex min-h-11 items-center text-sm font-semibold text-emerald-800"
          href="/cargas"
        >
          ← Central de cargas
        </Link>
        {query.isPending && <SkeletonRows rows={5} className="h-16" label="Carregando a carga…" />}
        {query.error && (
          <p
            role="alert"
            className="rounded-xl bg-red-50 p-3 text-sm text-red-800"
          >
            {operationalMessage(query.error)}
          </p>
        )}
        {error && (
          <p role="alert" className="text-sm text-red-700">
            {error}
          </p>
        )}
        {d && (
          <>
            <header className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase text-emerald-700">
                  Compra · carga de origem
                </p>
                <h1 className="mt-1 break-words text-2xl font-semibold sm:text-3xl">
                  Folha {d.compra.numeroFolha ?? "sem número"}
                </h1><StatusBadge value={d.compra.status} prefix="Compra"/>
                <p className="mt-1 break-words text-sm">
                  {d.compra.fornecedor?.nome ?? "Fornecedor não informado"}{" "}
                  {d.compra.fornecedor?.sobrenome} ·{" "}
                  {d.compra.fazendaFornecedor?.nome ?? "Fazenda não informada"}
                </p>
                <p className="mt-1 text-xs text-[color:var(--muted)]">
                  {formatOperationalDate(d.compra.dataCompra)} ·{" "}
                  {d.compra.placa} ·{" "}
                  {d.compra.motoristaNome ?? "Motorista não informado"}
                </p>
              </div>
              <div className="flex flex-wrap gap-2 max-md:w-full">
                <OperacaoGestao tipo="compra" id={compraId} referencia={d.compra.numeroFolha ?? compraId} cancelada={d.compra.status==='CANCELADA'}/>
                {d.compra.status!=="CANCELADA"&&<button type="button" className={secondary + " max-md:flex-1"} onClick={() => setEdit(true)}>
                  Editar compra
                </button>}
                <button type="button" className={secondary + " max-md:flex-1"} onClick={() => void openPdf("compra", compraId)}>
                  <FileText size={16} aria-hidden="true" />
                  Romaneio de compra
                </button>
                <div className="flex gap-2 max-md:fixed max-md:inset-x-0 max-md:bottom-[var(--bottom-nav-offset)] max-md:z-20 max-md:border-t max-md:border-[color:var(--border-soft)] max-md:bg-white max-md:px-3 max-md:py-2">
                  <button type="button" className={secondary + " max-md:flex-1"} onClick={openLoss} disabled={d.compra.status==='CANCELADA'} title={d.compra.status==='CANCELADA'?'Compra cancelada não permite nova perda':undefined}>
                    Registrar perda
                  </button>
                  <button
                    type="button"
                    className={action + " max-md:flex-1"}
                    disabled={!d.novaVendaVinculada.permitida}
                    onClick={() => {
                      setMode("VENDAS");
                      router.push(`/dashboard?carga=${compraId}`);
                    }}
                  >
                    Nova venda vinculada
                  </button>
                </div>
              </div>
            </header>
            {!d.novaVendaVinculada.permitida&&<p role="status" className="text-sm text-amber-900">Venda indisponível: {saleBlockReason({status:d.compra.status,disponibilidadeMaximaKg:d.estoque.disponibilidadeMaximaKg,novaVendaVinculada:d.novaVendaVinculada})}</p>}
            <div className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4">
              <Metric
                label="Saldo nominal da origem"
                value={kg(d.estoque.saldoNominalExatoKg)}
              />
              <Metric
                label="Estoque global disponível"
                value={kg(d.estoque.estoqueGlobalDisponivelExatoKg)}
              />
              <Metric
                label="Máximo físico vinculado"
                value={kg(d.estoque.disponibilidadeMaximaExataKg)}
                note={
                  d.novaVendaVinculada.permitida
                    ? "Disponibilidade consultada, sem reserva."
                    : d.compra.status === "CANCELADA"
                      ? "Nova venda bloqueada: compra cancelada."
                      : "Sem disponibilidade para nova venda."
                }
              />
              <Metric
                label="Valor comercial da compra"
                value={money(d.compra.valorTotal)}
                note="Valor persistido; não é lucro ou resultado realizado."
              />
            </div>
            <section aria-label="Movimentação física da carga" className="rounded-2xl border border-[color:var(--border-soft)] bg-white p-3 text-sm sm:p-4">
              <SoldBar soldKg={d.estoque.pesoBrutoVendidoKg} totalKg={d.compra.kgBruto} />
              <dl className="mt-2 grid grid-cols-2 gap-3 lg:grid-cols-5">
                {[
                  ["Peso bruto comprado", kg(d.compra.kgBruto)],
                  ["Peso líquido", kg(d.compra.kgLiquido)],
                  ["Bruto vendido", kg(d.estoque.pesoBrutoVendidoExatoKg)],
                  ["Perdas efetivas", kg(d.estoque.perdasEfetivasExatoKg)],
                  ["Frutas / transporte", `${d.compra.quantidadeFrutas.toLocaleString("pt-BR")} · ${enumLabel(d.compra.modeloCaminhao)}`],
                ].map(([label, value]) => (
                  <div className="min-w-0" key={label}>
                    <dt className="text-xs text-[color:var(--muted)]">{label}</dt>
                    <dd className="mt-0.5 break-words font-semibold tabular-nums">{value}</dd>
                  </div>
                ))}
              </dl>
            </section>
            <details className="rounded-2xl border border-[color:var(--border-soft)] bg-white p-3 text-sm sm:p-4" data-detalhes-carga>
              <summary className="min-h-11 cursor-pointer content-center font-semibold">Todos os dados da carga</summary>
              <div className="mt-2 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                {([
                  ["Partes", [["Fornecedor", [d.compra.fornecedor?.nome, d.compra.fornecedor?.sobrenome].filter(Boolean).join(" ")], ["Fazenda", d.compra.fazendaFornecedor?.nome]]],
                  ["Pesagem", [["Peso bruto", kg(d.compra.kgBruto)], ["Desconto", kg(d.compra.kgDescontado)], ["Peso líquido", kg(d.compra.kgLiquido)], ["Frutas", d.compra.quantidadeFrutas.toLocaleString("pt-BR")], ["Média por fruta", kg(d.compra.mediaFruta)]]],
                  ["Compra", [["Preço por kg", money(d.compra.precoKg)], ["Despesas", money(d.compra.despesas)], ["ICMS / outros", d.compra.icmsOutros === null ? null : money(d.compra.icmsOutros)], ["Total", money(d.compra.valorTotal)]]],
                  ["Transporte e motorista", [["Veículo", enumLabel(d.compra.modeloCaminhao)], ["Placa", d.compra.placa], ["Motorista", d.compra.motoristaNome], ["Telefone", d.compra.motoristaTelefone]]],
                ] as const).map(([titulo, linhas]) => (
                  <section key={titulo} aria-label={titulo}>
                    <h2 className="mb-1 text-xs font-semibold uppercase tracking-wide text-emerald-700">{titulo}</h2>
                    <dl className="divide-y">
                      {linhas.map(([label, value]) => (
                        <div key={label} className="flex justify-between gap-3 py-1.5">
                          <dt className="text-[color:var(--muted)]">{label}</dt>
                          <dd className="min-w-0 break-words text-right font-medium tabular-nums">{value || "Não informado"}</dd>
                        </div>
                      ))}
                    </dl>
                  </section>
                ))}
              </div>
            </details>
            <PendingCreation resource="/perdas" />
            <div
              role="tablist"
              aria-label="Histórico da carga"
              className="flex gap-2 overflow-x-auto border-b border-[color:var(--border-soft)] pb-2"
            >
              {(["VENDAS", "PERDAS", "FINANCEIRO"] as const).map((t) => (
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === t}
                  className={tab === t ? action : secondary}
                  key={t}
                  onClick={() => setTab(t)}
                >
                  {t === "VENDAS"
                    ? `Vendas (${d.vendas.pagination.total})`
                    : t === "PERDAS"
                      ? `Perdas (${d.perdas.pagination.total})`
                      : `Financeiro (${d.titulos.pagination.total})`}
                </button>
              ))}
            </div>
            {tab === "PERDAS" ? (
              <PerdasList
                origemId={compraId}
                collection={d.perdas}
                onPage={(page) => setPages((p) => ({ ...p, perdasPage: page }))}
              />
            ) : tab === "VENDAS" ? (
              <section className="space-y-3">
                <ul className="divide-y divide-[color:var(--border-soft)] overflow-hidden rounded-xl border border-[color:var(--border-soft)] bg-white empty:hidden">
                  {d.vendas.items.map((v) => (
                    <li className="grid gap-2 p-3 lg:grid-cols-[minmax(0,2fr)_minmax(0,1.4fr)_auto] lg:items-center" key={v.id}>
                      <div className="min-w-0">
                        <h2 className="break-words text-sm font-semibold">{v.cliente?.nome ?? v.clienteNomeSnapshot}</h2>
                        <p className="break-words text-xs text-[color:var(--muted)]">
                          Pedido {v.numeroPedido ?? "—"} · Romaneio {romaneioVisivel(v) ?? "—"}{documentoInternoDaVenda(v) ? ` (doc. ${documentoInternoDaVenda(v)})` : ""} · {formatOperationalDate(v.dataVenda)}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold tabular-nums">{kg(v.pesoBruto)} · {money(v.valorTotal)}</span>
                        <OperacaoGestao tipo="venda" id={v.id} referencia={v.numeroPedido??v.id} cancelada={v.status==='CANCELADA'}/>
                        <StatusBadge value={v.status} prefix="Venda" />
                        <StatusBadge value={v.situacaoAcordo ?? v.statusPagamento} prefix="Pagamento" />
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          className={secondary + " flex-1 lg:flex-none"}
                          onClick={async () => {
                            try {
                              setSale(await getVenda(v.id));
                            } catch (e: unknown) {
                              setError(operationalMessage(e));
                            }
                          }}
                        >
                          Consultar / editar
                        </button>
                        <button type="button" className={secondary} aria-label={`Romaneio do pedido ${v.numeroPedido ?? ""}`} onClick={() => void openPdf("venda", v.id)}>
                          <FileText size={16} aria-hidden="true" />
                          Romaneio
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
                {!d.vendas.items.length && (
                  <Empty>Nenhuma venda vinculada a esta carga.</Empty>
                )}
                <Pages
                  data={d.vendas.pagination}
                  onPage={(page) =>
                    setPages((p) => ({ ...p, vendasPage: page }))
                  }
                />
              </section>
            ) : (
              <div className="grid gap-4 xl:grid-cols-2">
                <section className="min-w-0 space-y-3">
                  <h2 className="text-lg font-semibold">
                    Títulos relacionados
                  </h2>
                  {d.titulos.items.map((t) => (
                    <article
                      key={t.id}
                      className="rounded-xl border border-[color:var(--border-soft)] bg-white p-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="font-semibold">{t.tipo === "SAIDA" ? "Compra · a pagar" : "Venda · a receber"}</p>
                        <StatusBadge value={statusDoTitulo(t)} />
                      </div>
                      {t.vencimento && <p className="text-xs text-[color:var(--muted)]">Vencimento {formatOperationalDate(t.vencimento)}</p>}
                      <dl className="mt-3 grid grid-cols-3 gap-2 text-xs">
                        <div>
                          <dt>Nominal</dt>
                          <dd className="mt-1 break-words font-semibold">
                            {money(t.valor)}
                          </dd>
                        </div>
                        <div>
                          <dt>Realizado</dt>
                          <dd className="mt-1 break-words font-semibold">
                            {money(t.valorPago)}
                          </dd>
                        </div>
                        <div>
                          <dt>Pendente</dt>
                          <dd className="mt-1 break-words font-semibold">
                            {money(t.valorRestante)}
                          </dd>
                        </div>
                      </dl>
                      <button
                        type="button"
                        className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold text-emerald-800 underline"
                        onClick={() => setPayment(t)}
                      >
                        Consultar / registrar pagamento
                      </button>
                    </article>
                  ))}
                  {!d.titulos.items.length && (
                    <Empty>Nenhum título associado.</Empty>
                  )}
                  <Pages
                    data={d.titulos.pagination}
                    onPage={(page) =>
                      setPages((p) => ({ ...p, titulosPage: page }))
                    }
                  />
                </section>
                <section className="min-w-0 space-y-3">
                  <h2 className="text-lg font-semibold">
                    Pagamentos registrados
                  </h2>
                  <SecaoCancelamento rotulo="Pagamentos e recebimentos desta carga: comprovantes e cancelamento" cargaId={compraId} semFiltros />
                  {d.pagamentos.items.map((p) => (
                    <article
                      key={p.id}
                      className="rounded-xl border border-[color:var(--border-soft)] bg-white p-4"
                    >
                      <p className="font-semibold tabular-nums">
                        {money(p.valor)} · {Number(p.valor) < 0 ? "Estorno" : enumLabel(p.formaPagamento)}
                      </p>
                      <p className="mt-1 text-xs text-[color:var(--muted)]">
                        {new Date(p.pagoEm).toLocaleString("pt-BR")}
                      </p>
                      <p className="mt-1 break-words text-xs text-[color:var(--muted)]">{paymentOrigin(p.transacaoId)}</p>
                      {Number(p.valor) > 0 && (
                        <div className="mt-2">
                          <BotaoComprovante pagamentoId={p.id} descricao={money(p.valor)} />
                        </div>
                      )}
                    </article>
                  ))}
                  {!d.pagamentos.items.length && (
                    <Empty>Nenhum pagamento registrado.</Empty>
                  )}
                  <Pages
                    data={d.pagamentos.pagination}
                    onPage={(page) =>
                      setPages((p) => ({ ...p, pagamentosPage: page }))
                    }
                  />
                </section>
              </div>
            )}
          </>
        )}
        {payment && (
          <PaymentDialog title={payment} onClose={() => setPayment(null)} />
        )}
        {lossOpen && (
          <PerdaModal origemId={compraId} onClose={() => setLossOpen(false)} />
        )}
        {edit && (
          <CompraEditModal
            compraId={compraId}
            open
            onClose={() => setEdit(false)}
          />
        )}
        {sale && (
          <VendaEditModal venda={sale} open onClose={() => setSale(null)} />
        )}
      </div>
    </AppLayout>
  );
}
