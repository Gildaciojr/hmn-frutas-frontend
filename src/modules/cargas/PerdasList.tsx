"use client";
import { HistoricoRegistro } from "@/modules/gestao/GestaoRegistro";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import {
  acknowledgeResolvedCreation,
  intentionSnapshot,
} from "@/shared/utils/durable-creation";
import { formatOperationalDate } from "@/shared/utils/report-period";
import {
  getPerdas,
  type MotivoPerda,
  type Perda,
  type Collection,
} from "./cargas.service";
import { control, Empty, Field, kg, Pages, secondary } from "./CargaUi";
import { PerdaModal } from "./PerdaModal";
export function PerdasList({
  origemId,
  collection,
  onPage,
}: {
  origemId?: string;
  collection?: Collection<Perda>;
  onPage?: (page: number) => void;
}) {
  const [page, setPage] = useState(1),
    [estado, setEstado] = useState<"EFETIVA" | "REVERTIDA" | undefined>(),
    [motivo, setMotivo] = useState<MotivoPerda | undefined>(),
    [start, setStart] = useState(""),
    [end, setEnd] = useState(""),
    [reversing, setReversing] = useState<Perda | null>(null);
  const query = useQuery({
    queryKey: ["perdas", origemId, page, estado, motivo, start, end],
    enabled: !collection,
    queryFn: () =>
      getPerdas({
        compraOrigemId: origemId,
        page,
        pageSize: 10,
        estado,
        motivo,
        dataInicio: start || undefined,
        dataFim: end || undefined,
      }),
  });
  const data = collection ?? query.data;
  return (
    <section className="space-y-3">
      {!collection && (
        <div data-draft-ignore className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Estado">
            <select
              className={control}
              value={estado ?? ""}
              onChange={(e) => {
                const v = e.target.value;
                setEstado(v === "EFETIVA" || v === "REVERTIDA" ? v : undefined);
                setPage(1);
              }}
            >
              <option value="">Todos</option>
              <option value="EFETIVA">Efetivas</option>
              <option value="REVERTIDA">Revertidas</option>
            </select>
          </Field>
          <Field label="Motivo">
            <select
              className={control}
              value={motivo ?? ""}
              onChange={(e) => {
                const v = e.target.value;
                setMotivo(
                  v === "PERDA_DEFINITIVA" ||
                    v === "AVARIA_COM_DESCARTE" ||
                    v === "DETERIORACAO"
                    ? v
                    : undefined,
                );
                setPage(1);
              }}
            >
              <option value="">Todos</option>
              <option value="PERDA_DEFINITIVA">Perda definitiva</option>
              <option value="AVARIA_COM_DESCARTE">Avaria com descarte</option>
              <option value="DETERIORACAO">Deterioração</option>
            </select>
          </Field>
          <Field label="De">
            <input
              className={control}
              type="date"
              value={start}
              onChange={(e) => {
                setStart(e.target.value);
                setPage(1);
              }}
            />
          </Field>
          <Field label="Até">
            <input
              className={control}
              type="date"
              value={end}
              onChange={(e) => {
                setEnd(e.target.value);
                setPage(1);
              }}
            />
          </Field>
        </div>
      )}
      {query.isFetching && (
        <p role="status" className="text-xs text-[color:var(--muted)]">
          Atualizando histórico…
        </p>
      )}
      {query.error && (
        <p role="alert" className="text-sm text-red-700">
          Não foi possível consultar o histórico. Confira o período e tente
          novamente.
        </p>
      )}
      {data?.items.map((p) => (
        <article
          key={p.id}
          className="rounded-xl border border-[color:var(--border-soft)] bg-white p-3 sm:p-4"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="font-semibold">
                {kg(p.pesoBruto)}{" "}
                <span
                  className={
                    p.estado === "EFETIVA"
                      ? "text-amber-700"
                      : "text-[color:var(--muted)]"
                  }
                >
                  · {p.estado === "EFETIVA" ? "Efetiva" : "Revertida"}
                </span>
              </p>
              <p className="mt-1 text-xs text-[color:var(--muted)]">
                {formatOperationalDate(p.dataOperacional)} ·{" "}
                {p.motivo.replaceAll("_", " ")}
              </p>
              <p className="mt-2 break-words text-sm">{p.justificativa}</p><HistoricoRegistro entidade="PerdaEstoque" id={p.id}/>
              <p className="mt-1 break-all text-xs text-[color:var(--muted)]">
                Responsável:{" "}
                {p.usuarioResponsavel?.nome ?? p.usuarioResponsavelId}
              </p>
              {p.compraOrigemId ? (
                <Link
                  className="inline-flex min-h-11 items-center text-sm font-semibold text-emerald-800 underline"
                  href={`/cargas/${p.compraOrigemId}`}
                >
                  Ver carga de origem
                </Link>
              ) : (
                <p className="mt-1 text-xs">Sem origem identificada</p>
              )}
              {p.estado === "REVERTIDA" && (
                <p className="mt-2 break-words text-sm">
                  Reversão: {p.motivoReversao} ·{" "}
                  {p.revertidaEm
                    ? new Date(p.revertidaEm).toLocaleString("pt-BR")
                    : ""}{" "}
                  · {p.revertidaPor?.nome ?? p.revertidaPorId}
                </p>
              )}
            </div>
            {p.estado === "EFETIVA" && (
              <button
                className={secondary}
                type="button"
                onClick={() => {
                  const resource = `/perdas/${p.id}/reverter` as const;
                  if (intentionSnapshot(resource) === "CONFIRMADA")
                    acknowledgeResolvedCreation(resource);
                  setReversing(p);
                }}
              >
                Corrigir lançamento
              </button>
            )}
          </div>
        </article>
      ))}
      {data?.items.length === 0 && (
        <Empty>Nenhuma perda neste período e filtro.</Empty>
      )}
      {data && <Pages data={data.pagination} onPage={onPage ?? setPage} />}
      {reversing && (
        <PerdaModal perda={reversing} onClose={() => setReversing(null)} />
      )}
    </section>
  );
}
