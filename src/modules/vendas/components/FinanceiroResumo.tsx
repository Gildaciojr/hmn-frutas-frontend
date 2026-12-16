"use client";

import { motion } from "framer-motion";
import { useMemo, useState } from "react";

import { useFinanceiroResumo } from "@/modules/vendas/hooks/useFinanceiro";
import { useFinanceiroModalStore } from "@/core/stores/useFinanceiroModalStore";

function formatCurrency(value: number): string {
  return `R$ ${value.toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
  })}`;
}

export function FinanceiroResumo() {
  const { openModal } = useFinanceiroModalStore();

  const { resumo, loading, error, refetch } = useFinanceiroResumo();

  const entradas = Number(resumo?.totalEntradas ?? 0);

  const saidas = Number(resumo?.totalSaidas ?? 0);

  const saldo = Number(resumo?.resultadoCaixa ?? 0);

  const {
    volumeFinanceiro,
    percentualEntrada,
    percentualSaida,
    diferenca,
  } = useMemo(() => {
    const total = entradas + saidas;

    return {
      volumeFinanceiro: total,

      percentualEntrada:
        total > 0 ? (entradas / total) * 100 : 0,

      percentualSaida:
        total > 0 ? (saidas / total) * 100 : 0,

      diferenca: entradas - saidas,
    };
  }, [entradas, saidas]);

  const [resumoAberto,setResumoAberto]=useState(false);
  const isSaldoPositivo = saldo >= 0;
  if (error) return <div role="alert" className="rounded-xl border border-red-200 p-4 text-red-700">Não foi possível carregar o resumo financeiro. <button type="button" className="min-h-[44px] underline" onClick={() => refetch()}>Tentar novamente</button></div>;

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        {[
          ["Recebido realizado", resumo?.totalRecebido ?? 0, "bg-emerald-600"],
          ["Pago realizado", resumo?.totalPago ?? 0, "bg-slate-500"],
          ["A receber", resumo?.totalAReceber ?? 0, "bg-emerald-300"],
          ["A pagar", resumo?.totalAPagar ?? 0, "bg-rose-400"],
        ].map(([label, value, dot]) => (
          <div key={label} className="min-w-0 rounded-xl border border-[color:var(--border-soft)] bg-white px-3 py-2">
            <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.05em] text-[color:var(--muted)]"><span aria-hidden="true" className={`h-2 w-2 shrink-0 rounded-full ${dot}`} />{label}</p>
            <p className="mt-0.5 break-words text-[16px] sm:text-[18px] font-semibold tabular-nums">{loading ? "..." : formatCurrency(Number(value))}</p>
          </div>
        ))}
      </div>
      <button type="button" aria-expanded={resumoAberto} onClick={()=>setResumoAberto(v=>!v)} className="min-h-11 w-full rounded-xl border border-[color:var(--border-soft)] bg-white px-3 text-[13px] font-semibold text-[color:var(--muted)] hover:text-[color:var(--foreground)]">{resumoAberto?"Recolher resumo":"Ver resumo completo"}</button>
      <div className={resumoAberto?"space-y-2":"hidden"}>
      {/* ========================================================= */}
      {/* HERO FINANCEIRO */}
      {/* ========================================================= */}
      <motion.div
        onClick={() => openModal(null)}
        transition={{ duration: 0.2 }}
        className={`
          group
          relative
          overflow-hidden

          rounded-[18px]

          sm:rounded-[16px]

          border

          px-4

          sm:px-5

          py-4

          sm:py-3

          cursor-pointer

          transition-all
          duration-300

          ${
            isSaldoPositivo
              ? `
                border-emerald-200
                bg-[linear-gradient(135deg,#f0fdf4_0%,#ffffff_48%,#ecfdf5_100%)]

                shadow-sm
              `
              : `
                border-red-200
                bg-[linear-gradient(135deg,#fef2f2_0%,#ffffff_48%,#fff1f2_100%)]

                shadow-sm
              `
          }
        `}
      >

        {/* ========================================================= */}
        {/* CONTENT */}
        {/* ========================================================= */}
        <div className="relative z-10 flex flex-col gap-2 lg:flex-row lg:items-start lg:justify-between">
          {/* ===================================================== */}
          {/* LEFT */}
          {/* ===================================================== */}
          <div className="space-y-1">
            {/* LABEL */}
            <div className="flex items-center gap-2">
              <div
                className={`
                  w-1 h-2 rounded-full

                  ${
                    isSaldoPositivo
                      ? "bg-emerald-500"
                      : "bg-red-500"
                  }
                `}
              />

              <span className="text-[11px] uppercase tracking-[0.12em] text-[color:var(--muted-soft)]">
                Resultado de caixa realizado
              </span>
            </div>

            {/* VALOR */}
            <div className="space-y-1">
              <h2
                className={`
                  text-[22px]

                  sm:text-[20px]


                  xl:text-[20px]

                  leading-none

                  font-semibold
                  tracking-[-0.03em]

                  ${
                    isSaldoPositivo
                      ? "text-emerald-600"
                      : "text-red-500"
                  }
                `}
              >
                {loading ? "..." : formatCurrency(saldo)}
              </h2>

              <div className="flex items-center gap-2 text-[12px]">
                <div
                  className={`
                    w-2 h-2 rounded-full

                    ${
                      isSaldoPositivo
                        ? "bg-emerald-500"
                        : "bg-red-500"
                    }
                  `}
                />

                <span
                  className={
                    isSaldoPositivo
                      ? "text-emerald-700"
                      : "text-red-600"
                  }
                >
                  {isSaldoPositivo
                    ? "Recebido acima do pago"
                    : "Pago acima do recebido"}
                </span>
              </div>
            </div>

            {/* FOOTER INFO */}
            <div className="flex flex-wrap items-center gap-2 text-[11px] sm:text-[11px] text-[color:var(--muted)]">
              <span>
                Diferença nominal:
                {" "}
                <strong>
                  {formatCurrency(diferenca)}
                </strong>
              </span>

              <span className="opacity-30">•</span>

              <span>
                Volume nominal:
                {" "}
                <strong>
                  {formatCurrency(volumeFinanceiro)}
                </strong>
              </span>
            </div>
          </div>

          {/* ===================================================== */}
          {/* RIGHT */}
          {/* ===================================================== */}
          <div className="flex items-start gap-3">
            <div
              className={`
                px-3
                py-1.5

                rounded-full

                border

                backdrop-blur-sm

                ${
                  isSaldoPositivo
                    ? `
                      border-emerald-200
                      bg-emerald-50/80
                      text-emerald-700
                    `
                    : `
                      border-red-200
                      bg-red-50/80
                      text-red-600
                    `
                }
              `}
            >
              <div className="flex items-center gap-2 text-[11px] font-medium">
                <span
                  className={`
                    w-1.5 h-1.5 rounded-full

                    ${
                      isSaldoPositivo
                        ? "bg-emerald-500"
                        : "bg-red-500"
                    }
                  `}
                />

                dados consultados
              </div>
            </div>
          </div>
        </div>
      </motion.div>

      {/* ========================================================= */}
      {/* ENTRADAS / SAÍDAS */}
      {/* ========================================================= */}
      <div className="grid grid-cols-2 gap-2">
        {/* ===================================================== */}
        {/* ENTRADAS */}
        {/* ===================================================== */}
        <motion.button
          type="button"
          onClick={(e) => {
            e.stopPropagation();

            openModal("entrada");
          }}
          whileHover={{ y: -1 }}
          whileTap={{ scale: 0.995 }}
          className="
            group
            relative
            overflow-hidden

            rounded-[16px]

            border border-emerald-200

            bg-[linear-gradient(135deg,#f0fdf4,#ffffff)]

            px-3
            py-2

            text-left

            transition-all
            duration-100

            hover:shadow-[0_16px_35px_rgba(16,185,129,0.14)]
          "
        >
          <div className="relative z-10 flex items-center justify-between gap-3">
            {/* LEFT */}
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <div className="w-1 h-3 rounded-full bg-emerald-500" />

                <span className="text-[11px] uppercase tracking-[0.12em] text-emerald-700">
                  Títulos a receber — nominal
                </span>
              </div>

              <div className="space-y-1">
                <h3 className="text-[20px] sm:text-[18px] font-semibold tracking-[-0.02em] text-emerald-700">
                  {loading
                    ? "..."
                    : formatCurrency(entradas)}
                </h3>

                <p className="text-[11px] text-emerald-700/70">
                  {percentualEntrada.toFixed(1)}% dos títulos nominais
                </p>
              </div>
            </div>

            {/* RIGHT */}
            <div
              className="
                flex items-center justify-center

                w-7 h-7
                rounded-2xl

                bg-emerald-500
                text-white

                shadow-[0_10px_24px_rgba(16,185,129,0.22)]
              "
            >
              ↓
            </div>
          </div>
        </motion.button>

        {/* ===================================================== */}
        {/* SAÍDAS */}
        {/* ===================================================== */}
        <motion.button
          type="button"
          onClick={(e) => {
            e.stopPropagation();

            openModal("saida");
          }}
          whileHover={{ y: -2 }}
          whileTap={{ scale: 0.995 }}
          className="
            group
            relative
            overflow-hidden

            rounded-[16px]

            border border-red-200

            bg-[linear-gradient(135deg,#fff1f2,#ffffff)]

            px-3
            py-2

            text-left

            transition-all
            duration-300

            hover:shadow-[0_16px_35px_rgba(239,68,68,0.14)]
          "
        >

          <div className="relative z-10 flex items-center justify-between gap-3">
            {/* LEFT */}
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <div className="w-1 h-1 rounded-full bg-red-500" />

                <span className="text-[11px] uppercase tracking-[0.12em] text-red-700">
                  Títulos a pagar — nominal
                </span>
              </div>

              <div className="space-y-1">
                <h3 className="text-[20px] sm:text-[18px] font-semibold tracking-[-0.02em] text-red-600">
                  {loading
                    ? "..."
                    : formatCurrency(saidas)}
                </h3>

                <p className="text-[11px] text-red-600/70">
                  {percentualSaida.toFixed(1)}% dos títulos nominais
                </p>
              </div>
            </div>

            {/* RIGHT */}
            <div
              className="
                flex items-center justify-center

                w-7 h-7
                rounded-2xl

                bg-red-500
                text-white

                shadow-[0_10px_24px_rgba(239,68,68,0.22)]
              "
            >
              ↑
            </div>
          </div>
        </motion.button>
      </div>
      </div>
    </div>
  );
}