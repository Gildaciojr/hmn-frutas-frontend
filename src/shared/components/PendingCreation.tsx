"use client";
import { useState, useSyncExternalStore } from "react";
import {
  acknowledgeRejectedCreation,
  acknowledgeResolvedCreation,
  intentionSnapshot,
  resolvePendingCreation,
  subscribeIntentions,
  type IntentionResource,
} from "../utils/durable-creation";
import { operationalMessage } from "../utils/operational-message";
export function PendingCreation({ resource }: { resource: IntentionResource }) {
  const status = useSyncExternalStore(
    subscribeIntentions,
    () => intentionSnapshot(resource),
    () => "",
  );
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  if (!status) return null;
  if (status === "ENVIANDO")
    return (
      <p role="status" className="my-2 text-xs text-[color:var(--muted)]">
        Aguardando confirmação do registro…
      </p>
    );
  return (
    <div
      className="my-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950"
      role="status"
    >
      <p className="font-semibold">
        {status === "PENDENTE"
          ? "Há um registro sem confirmação"
          : status === "REJEITADA"
            ? "Registro não realizado"
            : "Registro confirmado"}
      </p>
      <p className="mt-1 text-xs">
        {status === "PENDENTE"
          ? "Confira o resultado anterior antes de alterar os dados ou registrar novamente."
          : status === "REJEITADA"
            ? "Revise os dados do formulário para preparar uma nova tentativa."
            : "Consulte a operação registrada antes de iniciar outra."}
      </p>
      {message && <p className="mt-2 break-words text-xs">{message}</p>}
      <button
        type="button"
        disabled={busy}
        className="mt-1 min-h-11 font-semibold underline disabled:opacity-50"
        onClick={async () => {
          setBusy(true);
          try {
            if (status === "PENDENTE")
              setMessage(await resolvePendingCreation(resource));
            else if (status === "REJEITADA") {
              acknowledgeRejectedCreation(resource);
              setMessage("");
            } else {
              acknowledgeResolvedCreation(resource);
              window.location.reload();
            }
          } catch (error: unknown) {
            setMessage(operationalMessage(error));
          } finally {
            setBusy(false);
          }
        }}
      >
        {busy
          ? "Conferindo…"
          : status === "PENDENTE"
            ? "Consultar resultado"
            : status === "REJEITADA"
              ? "Revisei os dados — preparar nova tentativa"
              : "Iniciar outra operação"}
      </button>
    </div>
  );
}
