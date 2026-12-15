"use client";
import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getBusinessTodayYmd } from "@/shared/utils/report-period";
import { parseDecimalInput } from "@/shared/utils/decimal-input";
import { PendingCreation } from "@/shared/components/PendingCreation";
import { operationalMessage } from "@/shared/utils/operational-message";
import {
  createPerda,
  getCarga,
  getCargas,
  getPerda,
  reversePerda,
  type MotivoPerda,
  type Perda,
} from "./cargas.service";
import { action, control, Field, kg, secondary } from "./CargaUi";
export function PerdaModal({
  origemId,
  perda,
  onClose,
}: {
  origemId?: string;
  perda?: Perda;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null),
    sending = useRef(false),
    client = useQueryClient();
  const [origin, setOrigin] = useState(origemId ?? ""),
    [search, setSearch] = useState(""),
    [peso, setPeso] = useState(""),
    [motivo, setMotivo] = useState<MotivoPerda>("PERDA_DEFINITIVA"),
    [date, setDate] = useState(getBusinessTodayYmd),
    [reason, setReason] = useState(""),
    [confirmed, setConfirmed] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const version = useRef(
    perda
      ? { operacaoRevisao: perda.revisao, operacaoUpdatedAt: perda.updatedAt }
      : undefined,
  );
  const cargas = useQuery({
    queryKey: ["cargas", "perda-select", search],
    queryFn: () => getCargas({ busca: search, pageSize: 20 }),
    enabled: !perda,
  });
  const selected = useQuery({
    queryKey: ["carga", origin, "perda"],
    queryFn: () => getCarga(origin),
    enabled: !!origin && !perda,
  });
  const resource = perda
    ? (`/perdas/${perda.id}/reverter` as const)
    : "/perdas";
  useEffect(() => {
    const el = dialog.current;
    el?.showModal();
    return () => {
      el?.close();
    };
  }, []);
  async function submit() {
    if (sending.current) return;
    const weight = parseDecimalInput(peso);
    if (
      (!perda && !/^\d{4}-\d{2}-\d{2}$/.test(date)) ||
      !reason.trim() ||
      reason.trim().length > 2000 ||
      !confirmed ||
      (!perda && (!Number.isFinite(weight) || weight <= 0))
    ) {
      setError(
        "Informe os dados válidos, a justificativa e confirme a operação.",
      );
      return;
    }
    sending.current = true;
    setBusy(true);
    setError("");
    try {
      if (perda && version.current)
        await reversePerda(perda.id, {
          justificativa: reason.trim(),
          versaoEsperada: version.current,
        });
      else
        await createPerda({
          compraOrigemId: origin || undefined,
          pesoBruto: weight,
          motivo,
          justificativa: reason.trim(),
          dataOperacional: date,
        });
      await client.invalidateQueries();
      onClose();
    } catch (e: unknown) {
      setError(operationalMessage(e));
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }
  return (
    <dialog
      aria-labelledby="perda-dialog-title"
      ref={dialog}
      onCancel={(e) => {
        if (busy) e.preventDefault();
        else onClose();
      }}
      className="m-auto max-h-[calc(100dvh-1rem)] w-[calc(100%-1rem)] max-w-xl overflow-y-auto rounded-2xl border-0 bg-white p-4 text-[color:var(--foreground)] shadow-xl backdrop:bg-black/50 sm:p-6"
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <header className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase text-emerald-700">
              Estoque físico
            </p>
            <h2 id="perda-dialog-title" className="mt-1 text-xl font-semibold">
              {perda
                ? "Reverter lançamento incorreto"
                : "Registrar perda física"}
            </h2>
          </div>
          <button
            type="button"
            disabled={busy}
            className={secondary}
            onClick={onClose}
            aria-label="Fechar"
          >
            ×
          </button>
        </header>
        <p className="my-3 text-sm text-[color:var(--muted)]">
          {perda
            ? "A reversão é integral e corrige um lançamento incorreto. Não representa recuperação de mercadoria descartada."
            : "Registre apenas mercadoria efetivamente descartada. O evento não altera valores financeiros."}
        </p>
        <PendingCreation resource={resource} />
        {error && (
          <p
            role="alert"
            className="my-3 rounded-xl bg-red-50 p-3 text-sm text-red-800"
          >
            {error}
          </p>
        )}
        {perda ? (
          <div className="mb-4 rounded-xl bg-[color:var(--surface-200)] p-3 text-sm">
            <p>
              {kg(perda.pesoBruto)} · {perda.motivo.replaceAll("_", " ")}
            </p>
            <p className="mt-1 break-words">{perda.justificativa}</p>
            <button
              type="button"
              className="mt-2 min-h-11 font-semibold underline"
              onClick={async () => {
                try {
                  const latest = await getPerda(perda.id);
                  setError(
                    latest.estado === "REVERTIDA"
                      ? "Este evento já foi revertido. Consulte a autoria e a justificativa no histórico; não é necessária outra reversão."
                      : "O registro continua efetivo. A versão do envio anterior foi preservada para conferência.",
                  );
                  await client.invalidateQueries({ queryKey: ["perdas"] });
                } catch (e: unknown) {
                  setError(operationalMessage(e));
                }
              }}
            >
              Reconsultar registro
            </button>
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Buscar carga por folha, placa ou fornecedor">
              <input
                className={control}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                maxLength={120}
              />
            </Field>
            <Field label="Origem da perda">
              <select
                className={control}
                value={origin}
                onChange={(e) => setOrigin(e.target.value)}
              >
                <option value="">Sem origem identificada · avulsa</option>
                {origin && !cargas.data?.items.some((c) => c.id === origin) && (
                  <option value={origin}>
                    Folha {selected.data?.compra.numeroFolha ?? "selecionada"}
                  </option>
                )}
                {cargas.data?.items.map((c) => (
                  <option
                    key={c.id}
                    value={c.id}
                    disabled={c.status === "CANCELADA"}
                  >
                    Folha {c.numeroFolha ?? "—"} · {c.placa}
                  </option>
                ))}
              </select>
            </Field>
            <p className="text-xs text-[color:var(--muted)] sm:col-span-2">
              Estoque global:{" "}
              {selected.data || cargas.data
                ? kg(
                    selected.data?.estoque.estoqueGlobalDisponivelExatoKg ??
                      cargas.data?.estoqueGlobalDisponivelExatoKg ??
                      "0",
                  )
                : "Consultando…"}
              {selected.data
                ? ` · Saldo da origem: ${kg(selected.data.estoque.saldoNominalExatoKg)}`
                : ""}
              . Saldo consultado, sem reserva.
            </p>
            <Field label="Peso bruto perdido (kg)">
              <input
                className={control}
                inputMode="decimal"
                autoComplete="off"
                value={peso}
                onChange={(e) => setPeso(e.target.value)}
                placeholder="Ex.: 12,125"
              />
            </Field>
            <Field label="Data operacional">
              <input
                className={control}
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                required
              />
            </Field>
            <Field label="Motivo">
              <select
                className={control}
                value={motivo}
                onChange={(e) => {
                  const v = e.target.value;
                  if (
                    v === "PERDA_DEFINITIVA" ||
                    v === "AVARIA_COM_DESCARTE" ||
                    v === "DETERIORACAO"
                  )
                    setMotivo(v);
                }}
              >
                <option value="PERDA_DEFINITIVA">Perda definitiva</option>
                <option value="AVARIA_COM_DESCARTE">Avaria com descarte</option>
                <option value="DETERIORACAO">Deterioração</option>
              </select>
            </Field>
          </div>
        )}
        <div className="mt-3">
          <Field
            label={
              perda ? "Justificativa da reversão" : "Justificativa do descarte"
            }
          >
            <textarea
              className={control}
              rows={3}
              maxLength={2000}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </Field>
        </div>
        <label className="my-4 flex min-h-11 items-start gap-3 text-sm">
          <input
            type="checkbox"
            className="mt-1 h-5 w-5 shrink-0 accent-emerald-700"
            checked={confirmed}
            onChange={(e) => setConfirmed(e.target.checked)}
          />
          {perda
            ? "Confirmo que este lançamento está incorreto e deve ser integralmente revertido."
            : "Confirmo o descarte físico, o peso e a origem informados."}
        </label>
        <footer className="sticky bottom-0 flex gap-2 bg-white pb-[var(--safe-bottom)] pt-2">
          <button
            type="button"
            disabled={busy}
            className={secondary}
            onClick={onClose}
          >
            Voltar
          </button>
          <button
            type="submit"
            disabled={busy || !confirmed}
            className={action + " flex-1"}
          >
            {busy
              ? "Registrando…"
              : perda
                ? "Confirmar reversão"
                : "Confirmar perda"}
          </button>
        </footer>
      </form>
    </dialog>
  );
}
