"use client";
import { useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useQueryClient } from "@tanstack/react-query";
import { api } from "@/core/http/api";
import { useAuthStore } from "@/core/stores/useAuthStore";
import { useModalFocus } from "@/shared/hooks/useModalFocus";
import {
  acknowledgeRejectedCreation,
  acknowledgeResolvedCreation,
  durableCreation,
  intentionSnapshot,
  resolvePendingCreation,
  subscribeIntentions,
  type GestaoIntentionResource,
} from "@/shared/utils/durable-creation";
import { operationalMessage } from "@/shared/utils/operational-message";

/** Base compartilhada das ações de gestão: perfil, janela, consulta do cadastro e envio durável. */
export type TipoCadastro = "CLIENTE" | "FORNECEDOR" | "FAZENDA";
export const button =
  "inline-flex min-h-11 items-center justify-center rounded-xl border border-emerald-200 px-3 text-xs font-semibold text-emerald-900 disabled:opacity-50";
export function useAdmin() {
  const token = useAuthStore((s) => s.token);
  try {
    if (!token) return false;
    const claims: unknown = JSON.parse(
      atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")),
    );
    return (
      !!claims &&
      typeof claims === "object" &&
      Reflect.get(claims, "role") === "ADMIN"
    );
  } catch {
    return false;
  }
}
export function Modal({
  titulo,
  onClose,
  children,
  busy = false,
  compacto = false,
}: {
  titulo: string;
  onClose: () => void;
  children: ReactNode;
  busy?: boolean;
  compacto?: boolean;
}) {
  const ref = useModalFocus(true, () => {
    if (!busy) onClose();
  });
  return createPortal(
    <div className="fixed inset-0 z-[10010] flex items-end justify-center bg-black/40 p-2 sm:items-center sm:p-4">
      <section
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={titulo}
        tabIndex={-1}
        className={`max-h-[92dvh] w-full ${compacto ? "max-w-md" : "max-w-2xl"} space-y-4 overflow-y-auto rounded-2xl bg-white p-4 text-left shadow-xl sm:p-6`}
      >
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">{titulo}</h2>
          <button
            type="button"
            className={button}
            disabled={busy}
            onClick={onClose}
          >
            Voltar
          </button>
        </div>
        {children}
      </section>
    </div>,
    document.body,
  );
}
interface CadastroSnapshot {
  id: string;
  nome: string;
  ativo: boolean;
  updatedAt: string;
  vinculos: {
    operacoes: number;
    acordos: number;
    totalPago: string;
    saldoPendente: string;
    titulosAbertos: number;
    possuiMovimentacoes: boolean;
    /** Nunca teve vínculo algum: pode ser apagado em definitivo. */
    exclusaoDefinitiva: boolean;
  } | null;
}
export async function consultarCadastro(tipo: TipoCadastro, id: string) {
  return (
    await api.get<{ data: CadastroSnapshot }>(`/gestao/cadastros/${tipo}/${id}`)
  ).data.data;
}
/** Envio durável de uma ação de gestão: mesma chave na repetição e consultas atualizadas ao final. */
export function useEnvioGestao(resource: GestaoIntentionResource) {
  const queryClient = useQueryClient(),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    sending = useRef(false);
  const state = useSyncExternalStore(
    subscribeIntentions,
    () => intentionSnapshot(resource),
    () => "",
  );
  async function enviar(payload: object, recover = false): Promise<boolean> {
    if (sending.current) return false;
    sending.current = true;
    setBusy(true);
    setError("");
    try {
      if (recover) await resolvePendingCreation(resource);
      else await durableCreation(resource, { ...payload, confirmacao: true });
      acknowledgeResolvedCreation(resource);
      await queryClient.invalidateQueries();
      return true;
    } catch (cause: unknown) {
      if (intentionSnapshot(resource) === "REJEITADA")
        acknowledgeRejectedCreation(resource);
      setError(operationalMessage(cause));
      await queryClient.invalidateQueries();
      return false;
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }
  return {
    busy,
    error,
    uncertain: state === "PENDENTE" || state === "ENVIANDO",
    enviar,
  };
}
