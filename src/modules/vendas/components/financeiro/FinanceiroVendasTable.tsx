"use client";
import { romaneioVisivel, documentoInternoDaVenda } from "@/shared/utils/referencia-romaneio";
import { VendasGlobais } from "./VendasGlobais";
import { formatOperationalDate } from "@/shared/utils/report-period";

import { motion } from "framer-motion";
import { useMemo, useState } from "react";
import { useVendas } from "@/modules/vendas/hooks/useVendas";
import type { Venda } from "@/modules/vendas/services/vendas.service";
import { VendaEditModal } from "@/modules/vendas/components/VendaEditModal";
import { RomaneioModal } from "@/shared/components/RomaneioModal";
import { FinanceiroDetalhesModal } from "./FinanceiroDetalhes";
import { FinanceListState, FinanceToolbar, LoadMore } from "./FinanceToolbar";
import { proximoVencimento, situacoesDosTitulos, useFinanceList, type Situacao } from "./finance-list";

function formatCurrency(value: number | string) {
  return `R$ ${Number(value).toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
  })}`;
}

function formatDate(date: string) {
  return formatOperationalDate(date);
}

// 🔥 STATUS VISUAL MELHORADO
function getStatusMeta(status: "PAGO" | "PENDENTE" | "PARCIAL") {
  switch (status) {
    case "PAGO":
      return {
        label: "Pago",
        className: "bg-emerald-100 text-emerald-600 border-emerald-200",
      };

    case "PARCIAL":
      return {
        label: "Parcial",
        className: "bg-yellow-100 text-yellow-600 border-yellow-200",
      };

    case "PENDENTE":
      return {
        label: "Pendente",
        className: "bg-red-100 text-red-600 border-red-200",
      };
  }
}

// Limite atual de GET /vendas (registros mais recentes).
const LIMITE_LISTAGEM_VENDAS = 200;

type VendaProcessada = Venda & { atraso: boolean };

function textosDaVenda(venda: VendaProcessada) {
  return [venda.cliente?.nome, venda.clienteNomeSnapshot, venda.numeroPedido, venda.numeroRomaneio, venda.compraOrigemNumeroFolha, venda.numeroFolhaOrigemSnapshot, venda.placa];
}

function situacoesDaVenda(venda: VendaProcessada): Situacao[] {
  if (venda.status === "CANCELADA") return situacoesDosTitulos(venda.transacoes ?? [], true);
  return venda.atraso ? [venda.statusPagamento, "VENCIDO"] : [venda.statusPagamento];
}

function VendasRecentesTable() {
  const { vendas, loading, error, refetch } = useVendas();

  const [detalheId, setDetalheId] = useState<string | null>(null);

  const [vendaEditando, setVendaEditando] = useState<Venda | null>(null);

  const [romaneioVendaId, setRomaneioVendaId] = useState<string | null>(null);
  const vendaRomaneio = vendas.find((venda) => venda.id === romaneioVendaId && venda.clienteId !== null);

  const vendasProcessadas = useMemo(() => {
    return vendas.map((venda) => {
      const atraso =
        venda.status !== "CANCELADA" && (venda.transacoes ?? []).some(title => title.vencido === true && title.statusFinanceiro !== "CANCELADO" && Number(title.valorRestante ?? 0) > 0);

      return {
        ...venda,
        atraso,
      };
    });
  }, [vendas]);

  const lista = useFinanceList(vendasProcessadas, textosDaVenda, situacoesDaVenda);
  const detalhe = vendasProcessadas.find((venda) => venda.id === detalheId);

  return (
    <>
      <div className="space-y-3">
        <FinanceToolbar
          rotuloBusca="Buscar cliente, pedido, romaneio ou folha"
          busca={lista.busca}
          onBusca={lista.setBusca}
          situacao={lista.situacao}
          onSituacao={lista.setSituacao}
          exibidos={lista.visiveis.length}
          total={lista.filtrados.length}
          aviso={vendas.length >= LIMITE_LISTAGEM_VENDAS ? `busca limitada às ${LIMITE_LISTAGEM_VENDAS} vendas mais recentes` : undefined}
        />
        <FinanceListState erro={Boolean(error)} vazioFiltrado={!loading && vendas.length > 0 && lista.filtrados.length === 0} onRetry={() => void refetch()} />
        {vendaRomaneio && (
          <RomaneioModal
            key={`${vendaRomaneio.id}-${vendaRomaneio.updatedAt}`}
            documentUrl={`/romaneios/venda/${vendaRomaneio.id}/pdf`}
            filename={`romaneio-${vendaRomaneio.id}.pdf`}
            title={`Romaneio de venda ${vendaRomaneio.numeroRomaneio ?? vendaRomaneio.id}`}
            destinatarioNome={vendaRomaneio.cliente?.nome ?? vendaRomaneio.clienteNomeSnapshot}
            destinatarioTelefone={vendaRomaneio.telefone?.trim() || vendaRomaneio.cliente?.telefone}
            contexto="VENDA"
            onClose={() => setRomaneioVendaId(null)}
          />
        )}

        {/* 🔥 REMOVIDO HEADER DUPLICADO */}

        {/* TABELA */}
        <div
          className="
          overflow-y-auto
          overflow-x-auto
          overscroll-x-contain
          rounded-[16px]

          sm:rounded-[18px]

          border border-[color:var(--border-soft)]
          bg-[color:var(--surface-100)]
        "
        >
          {/* HEAD */}
          <div
            className="
            hidden md:grid
            min-w-[920px]
             grid-cols-[minmax(180px,2fr)_90px_110px_130px_130px_110px_100px]

            px-3 py-2

            text-[11px]
            uppercase tracking-[0.14em]
            text-[color:var(--muted-soft)]
            border-b border-[color:var(--border-soft)]
          "
          >
            <span>Cliente</span>
            <span>KG</span>
            <span>R$/KG</span>
            <span>Total</span>
            <span>Status</span>
            <span>Data</span>
            <span className="text-right">Ações</span>
          </div>

          {/* BODY */}
          <div className="md:max-h-[460px] md:overflow-auto">
            {/* LOADING */}
            {loading && (
              <div className="divide-y divide-[color:var(--border-soft)]">
                {[...Array(6)].map((_, i) => (
                  <div
                    key={i}
                    className="
          relative
          overflow-hidden

          grid
          grid-cols-[minmax(180px,2fr)_90px_110px_130px_130px_110px_100px]

          items-center

          min-h-[58px]

          px-3
          py-2

          gap-4
        "
                  >
                    {/* SHIMMER */}
                    <div
                      className="
            absolute
            inset-0

            -translate-x-full

            animate-[shimmer_1.8s_infinite]

            bg-gradient-to-r
            from-transparent
            via-white/40
            to-transparent
          "
                    />

                    {/* CLIENTE */}
                    <div className="space-y-2">
                      <div className="h-3 w-[140px] rounded bg-[color:var(--surface-200)]" />

                      <div className="h-2 w-[90px] rounded bg-[color:var(--surface-200)]" />
                    </div>

                    {/* KG */}
                    <div className="h-3 w-[60px] rounded bg-[color:var(--surface-200)]" />

                    {/* R$/KG */}
                    <div className="h-3 w-[70px] rounded bg-[color:var(--surface-200)]" />

                    {/* TOTAL */}
                    <div className="h-3 w-[90px] rounded bg-[color:var(--surface-200)]" />

                    {/* STATUS */}
                    <div className="h-5 w-[72px] rounded-full bg-[color:var(--surface-200)]" />

                    {/* DATA */}
                    <div className="h-3 w-[80px] rounded bg-[color:var(--surface-200)]" />

                    {/* AÇÕES */}
                    <div className="flex justify-end gap-2">
                      <div className="h-8 w-[42px] rounded-lg bg-[color:var(--surface-200)]" />

                      <div className="h-8 w-[52px] rounded-lg bg-[color:var(--surface-200)]" />
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* LISTA */}
            {!loading &&
              lista.visiveis.map((venda, i) => {
                const statusMeta = getStatusMeta(venda.statusPagamento);

                const clientePendente = venda.clienteId === null;

                const nomeCliente = clientePendente
                  ? "Cliente pendente"
                  : venda.cliente?.nome ??
                    venda.clienteNomeSnapshot ??
                    "Cliente pendente";

                return (
                  <motion.div
                    key={venda.id}
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: Math.min(i, 20) * 0.015 }}
                    className="
                    grid grid-cols-2 gap-x-3 gap-y-2 md:gap-0 md:min-w-[920px] md:grid-cols-[minmax(180px,2fr)_90px_110px_130px_130px_110px_100px]
                    px-3 py-3 md:py-2
                    text-[12px]
                    border-b border-[color:var(--border-soft)]

                    odd:bg-white
                    even:bg-[color:var(--surface-200)]/35

                    hover:bg-[rgba(4,120,87,0.04)]
                    transition
                    items-center
                  "
                  >
                    {/* CLIENTE */}
                    <div className="col-span-2 md:col-span-1 flex flex-col leading-tight min-w-0 md:min-w-[180px]">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <span className="truncate font-medium text-[color:var(--foreground)]">
                          {nomeCliente}
                        </span>

                        {clientePendente && (
                          <span className="shrink-0 rounded-full border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium tracking-[0.04em] text-amber-700">
                            CLIENTE PENDENTE
                          </span>
                        )}
                      </div>

                      <span className="max-md:hidden text-[11px] sm:text-[11px] text-[color:var(--muted-soft)]">
                        {clientePendente ? "—" : venda.cliente?.telefone ?? "—"}
                      </span>

                      <span className="text-[12px] text-[color:var(--muted)] md:hidden">
                        {venda.numeroPedido ? `Pedido ${venda.numeroPedido}` : "Sem pedido"}
                        {proximoVencimento(venda.transacoes ?? []) ? ` · vence ${formatDate(proximoVencimento(venda.transacoes ?? []) ?? "")}` : ""}
                      </span>
                      {venda.usuarioResponsavelNome && (
                        <span className="max-md:hidden text-[11px] text-[color:var(--muted-soft)]">
                          Por: {venda.usuarioResponsavelNome}
                        </span>
                      )}
                    </div>

                    {/* KG */}
                    <span data-label="KG" className="max-md:hidden tabular max-md:before:block max-md:before:content-[attr(data-label)] max-md:before:text-[11px] max-md:before:font-semibold max-md:before:uppercase max-md:before:tracking-[0.06em] max-md:before:text-[color:var(--muted)]">{Number(venda.quantidadeKg ?? 0).toLocaleString("pt-BR", { maximumFractionDigits: 3 })}</span>

                    {/* VALOR */}
                    {/* VALOR */}
                    <span data-label="R$/KG" className="max-md:hidden tabular max-md:before:block max-md:before:content-[attr(data-label)] max-md:before:text-[11px] max-md:before:font-semibold max-md:before:uppercase max-md:before:tracking-[0.06em] max-md:before:text-[color:var(--muted)]">{formatCurrency(venda.valorPorKg ?? 0)}</span>

                    {/* TOTAL */}
                    <span data-label="Total" className="font-semibold tabular max-md:before:block max-md:before:content-[attr(data-label)] max-md:before:text-[11px] max-md:before:font-semibold max-md:before:uppercase max-md:before:tracking-[0.06em] max-md:before:text-[color:var(--muted)]">
                      {formatCurrency(venda.valorTotal)}
                    </span>

                    {/* STATUS */}
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`
                        px-2.5 py-1
                        font-medium
                        tracking-[0.04em]
                        rounded-full
                        text-[10.5px]
                        border
                        ${statusMeta.className}
                      `}
                      >
                        {statusMeta.label}
                      </span>

                      {venda.atraso && (
                        <span className="text-[11px] text-red-500">⚠</span>
                      )}
                    </div>

                    {/* DATA */}
                    <span data-label="Data" className="max-md:hidden text-[color:var(--muted)] text-[12px] md:text-[11px] tabular max-md:before:block max-md:before:content-[attr(data-label)] max-md:before:text-[11px] max-md:before:font-semibold max-md:before:uppercase max-md:before:tracking-[0.06em] max-md:before:text-[color:var(--muted)]">
                      {formatDate(venda.createdAt)}
                    </span>

                    {/* AÇÕES */}
                    <div
                      className="
    col-span-2 md:col-span-1
    flex
    flex-wrap
    items-center
    justify-start md:justify-end

    gap-1.5

    min-w-[100px]
  "
                    >
                      <button
                        type="button"
                        onClick={() => setDetalheId(venda.id)}
                        className="
      min-h-11
      min-w-11
      sm:min-h-9

      px-3.5
      sm:px-3

      rounded-lg

      border border-[color:var(--border-soft)]

      bg-white

      text-[11px]
      font-medium

      text-[color:var(--muted)]

      transition-all duration-200

      hover:border-[color:var(--border-strong)]
      hover:text-[color:var(--foreground)]
      hover:bg-[color:var(--surface-200)]

      active:scale-[0.98]
    "
                      >
                        Ver
                      </button>

                      <button
                        type="button"
                        onClick={() => setVendaEditando(venda)}
                        className="
      min-h-11
      min-w-11
      sm:min-h-9

      px-2.5
      sm:px-2

      rounded-lg

      border
      border-amber-200

      bg-amber-50

      text-[11px]
      font-medium

      text-amber-700

      transition-all duration-200

      hover:bg-amber-100
      hover:border-amber-300

      active:scale-[0.98]
    "
                      >
                        Editar
                      </button>

                      <button
                        type="button"
                        onClick={() => setRomaneioVendaId(venda.id)}
                        disabled={clientePendente}
                        title={clientePendente ? "Vincule um cliente antes de gerar o romaneio" : "Compartilhar romaneio"}
                        className="min-h-11 rounded-lg border border-emerald-200 bg-emerald-50 px-2 text-[11px] font-medium text-emerald-700 hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-9"
                      >
                        Romaneio
                      </button>
                    </div>
                  </motion.div>
                );
              })}

            <LoadMore restantes={lista.restantes} onClick={lista.carregarMais} />
            {/* EMPTY */}
            {!loading && vendas.length === 0 && (
              <div className="flex flex-col items-center justify-center py-10 space-y-3">
                <div
                  className="
                  w-12 h-12
                  rounded-xl
                  bg-[color:var(--surface-200)]
                  flex items-center justify-center
                  text-[color:var(--muted-soft)]
                "
                >
                  📊
                </div>

                <div className="text-center space-y-1">
                  <p className="text-[13px] font-medium">
                    Nenhuma venda registrada
                  </p>

                  <p className="text-[11px] text-[color:var(--muted)]">
                    Registre uma nova venda para começar
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {detalhe && (
        <FinanceiroDetalhesModal
          titulo={detalhe.cliente?.nome ?? detalhe.clienteNomeSnapshot ?? "Cliente pendente"}
          identificacao={[
            ["Pedido", detalhe.numeroPedido ?? "—"],
            ["Romaneio", `${romaneioVisivel(detalhe) ?? "—"}${documentoInternoDaVenda(detalhe) ? ` (doc. ${documentoInternoDaVenda(detalhe)})` : ""}`],
            ["Folha de origem", detalhe.compraOrigemNumeroFolha ?? detalhe.numeroFolhaOrigemSnapshot ?? "—"],
            ["Data", detalhe.dataVenda ? formatDate(detalhe.dataVenda) : formatDate(detalhe.createdAt)],
            ["Peso (kg)", Number(detalhe.quantidadeKg ?? 0).toLocaleString("pt-BR", { maximumFractionDigits: 3 })],
            ["Preço por kg", formatCurrency(detalhe.valorPorKg ?? 0)],
            ["Valor da operação", formatCurrency(detalhe.valorTotal)],
            ["Placa", detalhe.placa ?? "—"],
            ["Responsável", detalhe.usuarioResponsavelNome ?? "—"],
          ]}
          situacoes={situacoesDaVenda(detalhe)}
          titulos={detalhe.transacoes ?? []}
          onClose={() => setDetalheId(null)}
          onDocumento={
            detalhe.clienteId === null
              ? undefined
              : () => {
                  setRomaneioVendaId(detalhe.id);
                  setDetalheId(null);
                }
          }
        />
      )}

      <VendaEditModal
        venda={vendaEditando}
        open={!!vendaEditando}
        onClose={() => setVendaEditando(null)}
      />
    </>
  );
}

export function FinanceiroVendasTable(){const [recentes,setRecentes]=useState(false);return <><div data-draft-ignore className="mb-3 flex flex-wrap gap-2"><button type="button" aria-pressed={!recentes} onClick={()=>setRecentes(false)} className="min-h-11 rounded-xl border px-3 text-sm">Busca global</button><button type="button" aria-pressed={recentes} onClick={()=>setRecentes(true)} className="min-h-11 rounded-xl border px-3 text-sm">Últimas 200 · situações e vencimento</button></div>{recentes?<VendasRecentesTable/>:<VendasGlobais/>}</>}
