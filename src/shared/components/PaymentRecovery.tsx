"use client";
import { useState, useSyncExternalStore } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  paymentSnapshot,
  reconcilePayment,
  subscribePayments,
} from "../utils/payment-recovery";
import { operationalMessage } from "../utils/operational-message";
export function PaymentRecovery() {
  const pending = useSyncExternalStore(
      subscribePayments,
      paymentSnapshot,
      () => "",
    ),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    client = useQueryClient();
  if (!pending && !message) return null;
  if (pending === "ENVIANDO")
    return (
      <p role="status" className="my-2 text-xs text-[color:var(--muted)]">
        Aguardando confirmação do pagamento…
      </p>
    );
  return (
    <aside
      role="status"
      className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950"
    >
      <p className="font-semibold">
        {pending
          ? "Pagamento aguardando conferência"
          : "Conferência de pagamento"}
      </p>
      <p className="mt-1 text-xs">
        {message ||
          "Evite um segundo pagamento. Confira o histórico do envio antes de prosseguir."}
      </p>
      {pending && (
        <button
          type="button"
          disabled={busy}
          className="mt-2 min-h-11 font-semibold underline"
          onClick={async () => {
            setBusy(true);
            try {
              setMessage(await reconcilePayment());
              await client.invalidateQueries();
            } catch (e: unknown) {
              setMessage(operationalMessage(e));
            } finally {
              setBusy(false);
            }
          }}
        >
          {busy ? "Conferindo…" : "Conferir no histórico"}
        </button>
      )}
    </aside>
  );
}
