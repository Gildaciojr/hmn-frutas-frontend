"use client";

import { DashboardDestination } from "@/ui/operational/DashboardDestination";
import Link from "next/link";
import { useState } from "react";
import { Activity, ChevronDown, LayoutGrid } from "lucide-react";
import { useModuleNavigation } from "@/ui/layout/AppNavigation";
import { getPeriodPreset, type PeriodPreset } from "@/shared/utils/report-period";
import { UltimasComprasCard } from "@/modules/compras/components/UltimasComprasCard";


import { useAppStore } from "@/core/stores/useAppStore";
import { AppLayout } from "@/ui/layout/AppLayout";
import "../relatorios/reports.css";
import { ComprasPeriodoChart } from "@/modules/compras/components/ComprasPeriodoChart";
import { NovaCompraCard } from "@/modules/compras/NovaCompraCard";
import { VendasAdminDashboard } from "@/modules/vendas/components/VendasAdminDashboard";
import { KpiCard } from "@/ui/dashboard/KpiCard";
import { NovoFornecedorCard } from "@/modules/fornecedores/components/NovoFornecedorCard";
import { useComprasDashboard } from "@/modules/dashboard/hooks/useDashboard";
import { ComprasFiltersCard } from "@/modules/compras-relatorios/components/ComprasFiltersCard";
import { ComprasRelatorioTable } from "@/modules/compras-relatorios/components/ComprasRelatorioTable";
import { ComprasResumoCard } from "@/modules/compras-relatorios/components/ComprasResumoCard";
import { NovaDespesaCard } from "@/modules/despesas-operacionais/components/NovaDespesaCard";
import { useComprasRelatorio } from "@/modules/compras-relatorios/hooks/useComprasRelatorio";
import { FornecedoresList } from "@/modules/fornecedores/components/FornecedoresList";

import type { SearchCompraParams } from "@/modules/compras-relatorios/services/compras-relatorios.service";

import { useAuthStore } from "@/core/stores/useAuthStore";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

export default function Dashboard() {
  const mode = useAppStore((state) => state.mode);
  const token = useAuthStore((state) => state.token);
  const authReady = useAuthStore((state) => state.hydrated);
  const modeReady = useAppStore((state) => state.hydrated);
  const setMode = useAppStore((state) => state.setMode);

  const router = useRouter();

  const [filters, setFilters] = useState<SearchCompraParams>({});

  const [operacoesAberto, setOperacoesAberto] = useState(false);
  const [indicadoresAbertos, setIndicadoresAbertos] = useState(false);
  const [periodoExterno, setPeriodoExterno] = useState<{ preset: PeriodPreset } | null>(null);
  const { navigate: irPara, dialog: dialogoNavegacao } = useModuleNavigation();

  // Rola até a seção respeitando cabeçalho fixo e navegação inferior (scroll-mt/scroll-mb nas seções).
  function irParaSecao(id: string) {
    window.requestAnimationFrame(() => {
      window.setTimeout(() => {
        const secao = document.getElementById(id);
        if (!secao) return;
        secao.scrollIntoView({ block: "start", behavior: "smooth" });
        secao.focus({ preventScroll: true });
      }, 80);
    });
  }
  const [searchFilters, setSearchFilters] = useState<SearchCompraParams | null>(
    null,
  );

  const {
    compras,
    summary,
    pagination,
    error: relatorioError,
    refetch: refetchRelatorio,
    loading: relatorioLoading,
  } = useComprasRelatorio(
    searchFilters ?? {},
    Boolean(searchFilters),
  );

  // ================= DASHBOARD DATA =================
  const { data: comprasDashboard, loading: dashboardLoading } =
    useComprasDashboard();

  useEffect(() => {
    if (!authReady || !modeReady) return;
    // 🔐 SEM TOKEN → VOLTA PARA A TELA DE ACESSO
    if (!token) {
      router.replace("/");
      return;
    }

    // Autenticado sem módulo salvo: Compras é o módulo inicial.
    if (!mode) setMode("COMPRAS");
  }, [token, mode, router, authReady, modeReady, setMode]);

  // ⛔ EVITA HYDRATION MISMATCH + ESTADO INCONSISTENTE
  if (mode === "COMPRAS" && dashboardLoading) {
    return null;
  }

  return (
    <AppLayout>
      <DashboardDestination />
      {dialogoNavegacao}
      <div
        className="
    space-y-4

    sm:space-y-6

    max-w-[1400px]

    mx-auto

    px-1
    sm:px-0
  "
      >
        {/* ================= HEADER (SOMENTE COMPRAS) ================= */}
        {/* Título compacto + indicadores do dia (mesmos campos de /dashboard/compras). */}
        {mode === "COMPRAS" && (
          <section aria-labelledby="compras-title" className="space-y-3">
            <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
              <div className="min-w-0">
                <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-[color:var(--brand)]">
                  Operação
                </p>
                <h1
                  id="compras-title"
                  className="text-[24px] sm:text-[28px] font-semibold tracking-[-0.01em] text-[color:var(--foreground)]"
                >
                  Compras
                </h1>
              </div>

              <Link href="/cargas" className="inline-flex min-h-11 items-center font-semibold text-emerald-800 underline">Ver cargas, vendas e perdas →</Link><span className="inline-flex items-center gap-1.5 rounded-full border border-[color:var(--border-soft)] bg-white px-3 py-1 text-[12px] font-medium text-[color:var(--muted)]">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
                Hoje · dados consultados
              </span>
            </div>

            <div className="flex items-stretch gap-2 sm:gap-3">
              <div className="min-w-0 flex-1">
                <KpiCard
                  highlight
                  label="Comprado hoje"
                  value={`R$ ${Number(comprasDashboard?.comprasHoje ?? 0).toLocaleString("pt-BR", {
                    minimumFractionDigits: 2,
                  })}`}
                  actionLabel="Ver as compras de hoje"
                  onClick={() => {
                    const hoje = getPeriodPreset("today");
                    if (hoje) {
                      const periodoHoje = { dataInicio: hoje.inicio, dataFim: hoje.fim };
                      setFilters(periodoHoje);
                      setSearchFilters({ ...periodoHoje, page: 1, pageSize: 25 });
                    }
                    setPeriodoExterno({ preset: "today" });
                    irParaSecao("relatorio-compras");
                  }}
                />
              </div>
              <button
                type="button"
                aria-expanded={indicadoresAbertos}
                aria-controls="indicadores-extras"
                onClick={() => setIndicadoresAbertos((aberto) => !aberto)}
                className="inline-flex min-h-11 shrink-0 flex-col items-center justify-center gap-0.5 rounded-[var(--radius-md)] border border-[color:var(--border-soft)] bg-white px-3 text-[11px] font-semibold text-[color:var(--muted)] shadow-[var(--shadow-soft)] hover:border-emerald-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
              >
                <LayoutGrid size={16} aria-hidden="true" className="text-[color:var(--brand)]" />
                <span>{indicadoresAbertos ? "Ver menos" : "Ver mais"}</span>
              </button>
            </div>

            <div
              id="indicadores-extras"
              inert={!indicadoresAbertos}
              className={`grid transition-[grid-template-rows,opacity,visibility] duration-200 motion-reduce:transition-none ${indicadoresAbertos ? "visible grid-rows-[1fr] opacity-100" : "invisible grid-rows-[0fr] opacity-0"}`}
            >
              <div className="min-h-0 overflow-hidden">
                <div className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-2 pb-1 pt-0.5 sm:gap-3">
                  <KpiCard
                    label="Peso movimentado · total"
                    value={`${Number(comprasDashboard?.kgMovimentado ?? 0).toLocaleString("pt-BR")} kg`}
                    actionLabel="Abrir o estoque"
                    onClick={() => irPara("ESTOQUE")}
                  />
                  <KpiCard
                    label="Operações"
                    value={Number(comprasDashboard?.totalOperacoes ?? 0).toLocaleString("pt-BR")}
                    actionLabel="Abrir a seção Operações"
                    onClick={() => {
                      setOperacoesAberto(true);
                      irParaSecao("operacoes");
                    }}
                  />
                  <KpiCard
                    label="Fornecedores ativos"
                    value={Number(comprasDashboard?.fornecedoresAtivos ?? 0).toLocaleString("pt-BR")}
                    actionLabel="Abrir os fornecedores"
                    onClick={() => irPara("FORNECEDORES")}
                  />
                </div>
              </div>
            </div>
          </section>
        )}

        {mode === "COMPRAS" && (
          <div
            className="
    flex
    flex-col

    gap-6

    w-full
  "
          >
            {/* ================= AÇÕES RÁPIDAS ================= */}
            <div
              className="
    relative

    w-full

    animate-[fadeIn_.18s_ease-out]
  "
            >
              {/* 🔥 GLOW */}
              <div
                className="
      hidden
      sm:block

      absolute

      top-0
      left-0

      -z-10

      w-[140px]
      h-[140px]

      rounded-full

      bg-emerald-400/10

      blur-[24px]

      pointer-events-none
    "
              />

              <div
                className="
      grid

      grid-cols-1

      md:grid-cols-3

      xl:grid-cols-3

      items-stretch

      gap-3
      sm:gap-4
    "
              >
                <NovaCompraCard />

                <NovaDespesaCard />

                <NovoFornecedorCard />
              </div>
            </div>

            {/* Compras fechadas mais recentes (atalho para consulta) */}
            <UltimasComprasCard />

            {/* Evolução do peso comprado (dados completos de GET /compras) */}
            <ComprasPeriodoChart />

            {/* Relatório no mesmo padrão visual da Central de Relatórios */}
            <section id="relatorio-compras" tabIndex={-1} aria-label="Relatório de compras" className="hmn-reports min-w-0 scroll-mt-24 space-y-4 focus:outline-none">
            <ComprasFiltersCard
              loading={relatorioLoading}
              externalPeriod={periodoExterno}
              onSearch={(novoFiltro) => {
                setFilters(novoFiltro);

                setSearchFilters({ ...novoFiltro, page: 1, pageSize: 25 });
              }}
              onClear={() => {
                setFilters({});

                setSearchFilters(null);
              }}
            />

            {searchFilters ? (
              <>
                {!relatorioLoading && !relatorioError && summary && (
                  <ComprasResumoCard summary={summary} />
                )}

                <ComprasRelatorioTable
                  compras={compras}
                  loading={relatorioLoading}
                  error={relatorioError?.message}
                  onRetry={() => void refetchRelatorio()}
                  pagination={pagination}
                  onPageChange={(page) => setSearchFilters({ ...searchFilters, page })}
                />
              </>
            ) : null}
            </section>


            {/* ================= FORNECEDORES ================= */}

            <div className="min-w-0">
              {/* TABELA */}
              <div id="fornecedores" tabIndex={-1} className="relative z-10 scroll-mt-24">
                <FornecedoresList />
              </div>
            </div>

            {/* ================= COLUNA LATERAL ================= */}
            <div className="space-y-6">
              <section id="operacoes" tabIndex={-1} aria-label="Operações" className="scroll-mt-24 rounded-2xl focus:outline-none border border-[color:var(--border-soft)] bg-white">
                <button
                  type="button"
                  aria-expanded={operacoesAberto}
                  aria-controls="operacoes-lista"
                  onClick={() => setOperacoesAberto((aberto) => !aberto)}
                  className="flex min-h-11 w-full items-center gap-2.5 rounded-2xl px-3 text-left hover:bg-[color:var(--surface-100)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
                >
                  <Activity size={16} className="shrink-0 text-[color:var(--brand)]" aria-hidden="true" />
                  <span className="flex-1 text-[14px] font-semibold">Operações</span>
                  <ChevronDown size={16} className={`shrink-0 text-[color:var(--muted)] transition-transform ${operacoesAberto ? "rotate-180" : ""}`} aria-hidden="true" />
                </button>
                {operacoesAberto && (
                  <div id="operacoes-lista" className="border-t border-[color:var(--border-soft)] p-3">
                {/* ================= OPERAÇÕES DO DIA ================= */}
                <div className="relative z-10">
                  {comprasDashboard.ultimasCompras.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-10 text-center space-y-4">
                      {/* ÍCONE COM IDENTIDADE */}
                      <div
                        className="
  relative

  w-11
  h-11

  rounded-xl

  flex

  flex-col

  lg:flex-row

  lg:items-center

  justify-center

  gap-4

  bg-[linear-gradient(135deg,var(--surface-200),#ffffff)]

  border border-[color:var(--border-soft)]

  text-[color:var(--muted-soft)]

  shadow-[0_6px_16px_rgba(0,0,0,0.04)]

  transition-[border-color,transform,box-shadow,color]
  duration-300

  sm:group-hover:-translate-y-[1px]

  sm:group-hover:border-[color:var(--brand)]

  sm:group-hover:shadow-[0_8px_20px_rgba(0,0,0,0.06)]

  sm:will-change-transform
"
                      >
                        <span className="text-[16px]">⟲</span>

                        {/* glow */}
                        <div className="absolute inset-0 hidden opacity-0 transition sm:block sm:group-hover:opacity-100">
                          <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_0%,rgba(4,120,87,0.18),transparent_70%)] rounded-xl" />
                        </div>
                      </div>

                      {/* TEXTO */}
                      <div className="space-y-1.5">
                        <p className="text-[12px] font-semibold tracking-tight text-[color:var(--foreground)]">
                          Nenhuma operação registrada
                        </p>

                        <p className="text-[11px] text-[color:var(--muted)] max-w-[240px] leading-relaxed">
                          Comece registrando uma nova compra para visualizar o
                          fluxo operacional em tempo real.
                        </p>
                      </div>

                      {/* CTA DIRETO */}
                      <button
                        onClick={() => {
                          const el =
                            document.querySelector("[data-nova-compra]");

                          el?.scrollIntoView({
                            behavior: "smooth",
                            block: "center",
                          });
                        }}
                        className="
  mt-2

  h-11
  px-4

  rounded-[var(--radius-sm)]

  text-[11px]
  font-medium

  bg-[color:var(--brand-soft)]
  text-[color:var(--brand)]

  border border-transparent

  transition-colors
  duration-200

  sm:hover:bg-[color:var(--brand)]
  sm:hover:text-white
"
                      >
                        Criar primeira compra
                      </button>
                    </div>
                  ) : (
                    <div
                      className="
    grid

    grid-cols-1

    gap-2

    max-h-[50dvh]
    sm:max-h-[620px]

    overflow-y-auto
    overscroll-contain

    pr-1
  "
                    >
                      {comprasDashboard.ultimasCompras.map((compra, index) => {
                        const dataCompra = new Date(compra.createdAt);

                        return (
                          <div
                            key={compra.id}
                            className="
    group/item
    relative
    overflow-visible

    rounded-[16px]
    sm:rounded-[20px]

    border border-[color:var(--border-soft)]

    bg-[linear-gradient(135deg,#ffffff,#fafafa)]

    px-3
    py-3
    sm:py-2

    transition-[transform,box-shadow,border-color]
    duration-300

    sm:hover:-translate-y-[1px]

    sm:hover:border-emerald-200

    sm:hover:shadow-[0_10px_24px_rgba(16,185,129,0.08)]

    sm:will-change-transform

    animate-[fadeIn_.18s_ease-out]
  "
                          >
                            {/* CAMADAS */}
                            <div className="absolute inset-0 pointer-events-none">
                              <div
                                className="
      hidden
      sm:block

      absolute

      top-0
      right-0

      w-[120px]
      h-[120px]

      rounded-full

      bg-emerald-400/10

      blur-[24px]

      opacity-0
      group-hover/item:opacity-100

      transition-opacity
      duration-300

      pointer-events-none
    "
                              />

                              <div className="absolute inset-x-0 top-0 h-[1px] bg-gradient-to-r from-transparent via-black/10 to-transparent" />
                            </div>

                            {/* CONTEÚDO */}
                            <div
                              className="
    relative
    z-10

  flex

  flex-col

  lg:flex-row

  lg:items-center

  lg:justify-between

  gap-4
  "
                            >
                              {/* ================================================= */}
                              {/* ESQUERDA */}
                              {/* ================================================= */}

                              <div className="flex items-center gap-4 min-w-0 flex-1">
                                {/* ICON */}
                                <div
                                  className="
  relative

  w-[22px]
  h-[22px]

  md:w-[26px]
  md:h-[26px]

  rounded-[10px]

  flex
  items-center
  justify-center

  bg-[linear-gradient(135deg,#ecfdf5,#d1fae5)]

  border
  border-emerald-200

  text-emerald-600

  shadow-[0_4px_12px_rgba(16,185,129,0.06)]

  shrink-0
"
                                >
                                  {/* FX */}
                                  <div
                                    className="
  hidden
  sm:block

  absolute

  top-0
  left-1/2

  -translate-x-1/2

  w-[80px]
  h-[80px]

  rounded-full

  bg-emerald-400/14

  blur-[18px]

  opacity-0
  group-hover/item:opacity-100

  transition-opacity
  duration-300

  pointer-events-none
"
                                  />

                                  <span className="relative z-12 text-[17px]">
                                    ↓
                                  </span>
                                </div>

                                {/* INFO */}
                                <div className="min-w-0 flex-1">
                                  {/* TOP */}
                                  <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                                    <p
                                      className="
            text-[15px]
            font-semibold

            tracking-[-0.03em]

            text-[color:var(--foreground)]

            truncate
          "
                                    >
                                      {compra.fornecedor?.nome ??
                                        compra.cliente?.nome ??
                                        "Fornecedor não informado"}
                                    </p>

                                    <span
                                      className="
            px-2.5 py-[4px]

            rounded-full

            border
            border-emerald-200

            bg-emerald-50

            text-[10.5px]
            font-semibold
            uppercase

            tracking-[0.12em]

            text-emerald-600
          "
                                    >
                                      Compra
                                    </span>
                                  </div>

                                  {/* DATA */}
                                  <p
                                    className="
          mt-1

          text-[12px]

          text-[color:var(--muted-soft)]
        "
                                  >
                                    {dataCompra.toLocaleDateString("pt-BR")} •{" "}
                                    {dataCompra.toLocaleTimeString("pt-BR", {
                                      hour: "2-digit",
                                      minute: "2-digit",
                                    })}
                                  </p>

                                  {compra.usuarioResponsavelNome && (
                                    <p
                                      className="
                                        mt-1

                                        text-[11px]

                                        text-[color:var(--muted)]
                                      "
                                    >
                                      Registrado por:{" "}
                                      {compra.usuarioResponsavelNome}
                                    </p>
                                  )}

                                  {compra.fazendaFornecedor?.nome && (
                                    <p
                                      className="

      mt-1

      text-[11px]

      text-[color:var(--muted)]

    "
                                    >
                                      Fazenda: {compra.fazendaFornecedor.nome}
                                    </p>
                                  )}

                                  {/* TAGS */}
                                  <div
                                    className="
    mt-2

    flex
    flex-wrap
    items-center

    gap-2
  "
                                  >
                                    {/* KG BRUTO */}
                                    <span
                                      className="
      px-2 py-[4px]

      rounded-full

      bg-[color:var(--surface-200)]

      border
      border-[color:var(--border-soft)]

      text-[11px]
      sm:text-[11px]

      font-medium

      text-[color:var(--foreground)]
    "
                                    >
                                      {Number(compra.kgBruto).toLocaleString(
                                        "pt-BR",
                                      )}{" "}
                                      kg bruto
                                    </span>

                                    {/* KG LÍQUIDO */}
                                    <span
                                      className="
      px-2 py-[4px]

      rounded-full

      bg-[color:var(--surface-200)]

      border
      border-[color:var(--border-soft)]

      text-[11px]
      sm:text-[11px]
      
      font-medium

      text-[color:var(--foreground)]
    "
                                    >
                                      {Number(compra.kgLiquido).toLocaleString(
                                        "pt-BR",
                                      )}{" "}
                                      kg líquido
                                    </span>

                                    {/* CAMINHÃO */}
                                    <span
                                      className="
      px-2 py-[4px]

      rounded-full

      bg-[color:var(--surface-200)]

      border
      border-[color:var(--border-soft)]

      text-[11px]
      font-medium

      text-[color:var(--foreground)]
    "
                                    >
                                      {compra.modeloCaminhao}
                                    </span>
                                  </div>
                                </div>
                              </div>

                              {/* ================================================= */}
                              {/* DIREITA */}
                              {/* ================================================= */}

                              <div
                                className="
    flex
    flex-col

    w-full

    lg:w-auto

    items-start

    lg:items-end

    justify-center

    gap-2
    "
                              >
                                {/* VALOR */}
                                <div
                                  className="
  relative
  overflow-hidden

  rounded-[14px]
  sm:rounded-[18px]

  border
  border-emerald-200

  bg-[linear-gradient(135deg,rgba(236,253,245,0.96),rgba(209,250,229,0.78))]

  w-full

  lg:w-auto

  px-3
  py-2
  sm:px-3.5
  sm:py-2.5

  shadow-none
  sm:shadow-[0_8px_18px_rgba(16,185,129,0.08)]

  transition-[transform,box-shadow,border-color]
  duration-300

  sm:group-hover/item:-translate-y-[1px]

  sm:group-hover/item:shadow-[0_12px_26px_rgba(16,185,129,0.12)]

  sm:will-change-transform
"
                                >
                                  {/* FX */}
                                  <div className="absolute inset-0 pointer-events-none">
                                    <div
                                      className="
  hidden
  sm:block

  absolute

  top-0
  right-0

  w-[100px]
  h-[100px]

  rounded-full

  bg-emerald-400/18

  blur-[22px]

  opacity-0
  group-hover/item:opacity-100

  transition-opacity
  duration-300

  pointer-events-none
"
                                    />

                                    <div
                                      className="
            absolute
            inset-x-0
            top-0
            h-[1px]

            bg-gradient-to-r
            from-transparent
            via-emerald-300/70
            to-transparent
          "
                                    />
                                  </div>

                                  {/* CONTENT */}
                                  <div className="relative z-10 text-right">
                                    <p
                                      className="
            text-[10.5px]
            uppercase

            tracking-[0.12em]

            text-emerald-600/80
          "
                                    >
                                      Valor operacional
                                    </p>

                                    <p
                                      className="
            mt-1

            text-[16px]
            sm:text-[22px]
            leading-none

            font-semibold

            tracking-[-0.05em]

            text-emerald-700
          "
                                    >
                                      {Number(
                                        compra.valorTotal ?? 0,
                                      ).toLocaleString("pt-BR", {
                                        style: "currency",
                                        currency: "BRL",
                                        minimumFractionDigits: 2,
                                      })}
                                    </p>
                                  </div>
                                </div>

                                {/* STATUS */}
                                <div
                                  className="
  inline-flex
  items-center
  gap-2

  px-2
  py-[4px]

  rounded-full

  bg-[color:var(--surface-200)]

  border
  border-[color:var(--border-soft)]

  text-[11px]
  font-medium
  uppercase

  tracking-[0.16em]

  text-[color:var(--muted-soft)]

  transition-colors
  duration-300

  sm:group-hover/item:border-emerald-200

  sm:group-hover/item:text-emerald-600
"
                                >
                                  <span className="w-[6px] h-[6px] rounded-full bg-emerald-500 opacity-90" />
                                  Entrada operacional
                                </div>
                              </div>
                            </div>

                            {/* BASE LINE ITEM */}
                            <div className="absolute bottom-0 left-0 h-[1.5px] w-full bg-emerald-500/0 transition-colors duration-300 sm:group-hover/item:bg-emerald-500/60" />
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
                  </div>
                )}
              </section>
            </div>
          </div>
        )}

        {/* ================= VENDAS ================= */}
        {mode === "VENDAS" && (
          <div className="relative w-full">
            <VendasAdminDashboard />
          </div>
        )}
      </div>
    </AppLayout>
  );
}
