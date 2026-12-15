"use client";

import { useState } from "react";
import { SkeletonRows } from "@/shared/components/Skeleton";
import { PERIODOS, montarSerie, type Lancamento, type Periodo } from "./series";

export interface SerieInfo {
  nome: string;
  cor: string;
}

/** Barras por período, sem biblioteca: toque, mouse ou teclado mostram o valor. */
export function BarSeriesChart({
  titulo,
  descricao,
  series,
  lancamentos,
  formatar,
  loading,
  error,
  onRetry,
}: {
  titulo: string;
  descricao: string;
  series: readonly SerieInfo[];
  lancamentos: readonly Lancamento[];
  formatar: (valor: number) => string;
  loading: boolean;
  error: boolean;
  onRetry: () => void;
}) {
  const [periodo, setPeriodo] = useState<Periodo>("30d");
  const [ativo, setAtivo] = useState<string | null>(null);
  const { pontos, totais, anteriores } = montarSerie(lancamentos, periodo, series.length);
  const maximo = Math.max(1, ...pontos.flatMap((ponto) => ponto.valores));
  const vazio = totais.every((total) => total === 0);
  const selecionado = pontos.find((ponto) => ponto.chave === ativo);

  return (
    <section data-draft-ignore aria-label={titulo} className="min-w-0 rounded-[var(--radius-lg)] border border-[color:var(--border-soft)] bg-white p-3 shadow-[var(--shadow-soft)] sm:p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-[15px] font-semibold">{titulo}</h2>
          <p className="text-[12px] text-[color:var(--muted)]">{descricao}</p>
        </div>
        <div role="group" aria-label="Período" className="flex gap-1 rounded-[var(--radius-md)] bg-[color:var(--surface-200)] p-1">
          {PERIODOS.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={periodo === item.id}
              onClick={() => {
                setPeriodo(item.id);
                setAtivo(null);
              }}
              className={`min-h-[44px] rounded-[10px] px-3 text-[12px] font-semibold md:min-h-[32px] ${periodo === item.id ? "bg-white text-[color:var(--brand)] shadow-sm" : "text-[color:var(--muted)]"}`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {error ? (
        <p role="alert" className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-800">
          Não foi possível carregar o gráfico.{" "}
          <button type="button" onClick={onRetry} className="min-h-[44px] font-semibold underline">
            Tentar novamente
          </button>
        </p>
      ) : loading ? (
        <div className="mt-3">
          <SkeletonRows rows={1} className="h-[150px]" label="Carregando gráfico…" />
        </div>
      ) : (
        <>
          <dl className="mt-2 flex flex-wrap gap-x-5 gap-y-1">
            {series.map((serie, index) => (
              <div key={serie.nome} className="min-w-0">
                <dt className="flex items-center gap-1.5 text-[12px] text-[color:var(--muted)]">
                  <span aria-hidden="true" className="h-2 w-2 rounded-full" style={{ background: serie.cor }} />
                  {serie.nome}
                </dt>
                <dd className="text-[18px] font-semibold tabular">{formatar(totais[index])}</dd>
                <dd className="text-[11px] text-[color:var(--muted)]">Período anterior: {formatar(anteriores[index])}</dd>
              </div>
            ))}
          </dl>

          {vazio ? (
            <p className="mt-3 rounded-xl border border-dashed border-[color:var(--border-strong)] p-4 text-center text-sm text-[color:var(--muted)]">Sem movimentação neste período.</p>
          ) : (
            <>
              <p role="status" className="mt-2 min-h-[18px] text-[12px] tabular text-[color:var(--foreground)]">
                {selecionado ? `${selecionado.titulo}: ${series.map((serie, index) => `${serie.nome} ${formatar(selecionado.valores[index])}`).join(" · ")}` : "Toque em uma barra para ver o valor."}
              </p>
              <div className="mt-1 flex h-[110px] items-end gap-px sm:h-[130px] sm:gap-[3px]" onMouseLeave={() => setAtivo(null)}>
                {pontos.map((ponto) => (
                  <button
                    key={ponto.chave}
                    type="button"
                    aria-label={`${ponto.titulo}: ${series.map((serie, index) => `${serie.nome} ${formatar(ponto.valores[index])}`).join(", ")}`}
                    onClick={() => setAtivo(ponto.chave)}
                    onMouseEnter={() => setAtivo(ponto.chave)}
                    onFocus={() => setAtivo(ponto.chave)}
                    className={`flex h-full min-w-0 flex-1 items-end justify-center gap-px rounded-sm ${ativo === ponto.chave ? "bg-[color:var(--surface-200)]" : ""}`}
                  >
                    {ponto.valores.map((valor, index) => (
                      <span key={series[index].nome} className="block w-full max-w-[18px] rounded-t-[3px]" style={{ height: `${valor > 0 ? Math.max(3, (valor / maximo) * 100) : 0}%`, background: series[index].cor }} />
                    ))}
                  </button>
                ))}
              </div>
              <div aria-hidden="true" className="mt-1 flex justify-between text-[10px] text-[color:var(--muted)]">
                <span>{pontos[0]?.rotulo}</span>
                <span>{pontos[Math.floor(pontos.length / 2)]?.rotulo}</span>
                <span>{pontos[pontos.length - 1]?.rotulo}</span>
              </div>
            </>
          )}
        </>
      )}
    </section>
  );
}
