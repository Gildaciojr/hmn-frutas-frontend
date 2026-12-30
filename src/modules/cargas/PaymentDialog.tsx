"use client";
import { enumLabel } from "@/shared/utils/enum-label";
import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/core/http/api";
import { parseDecimalInput } from "@/shared/utils/decimal-input";
import { operationalMessage } from "@/shared/utils/operational-message";
import {
  getPagamentosTransacao,
  registrarPagamentoFinanceiro,
  type RegistrarPagamentoPayload,
} from "@/modules/vendas/services/financeiro.service";
import { PaymentRecovery } from "@/shared/components/PaymentRecovery";
import { displayPaymentNote } from "@/shared/utils/payment-recovery";
import { BotaoComprovante } from "@/modules/comprovantes/BotaoComprovante";
import { ComprovanteRegistrado } from "@/modules/comprovantes/ComprovanteRegistrado";
import { pagamentoRegistradoId } from "@/modules/comprovantes/comprovantes.service";
import { action, control, Field, money, secondary } from "./CargaUi";
import type { TituloCarga } from "./cargas.service";
export function PaymentDialog({
  title,
  onClose,
}: {
  title: TituloCarga;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null),
    sending = useRef(false),
    client = useQueryClient();
  const [amount, setAmount] = useState(""),
    [method, setMethod] =
      useState<RegistrarPagamentoPayload["formaPagamento"]>("PIX"),
    [notes, setNotes] = useState(""),
    [confirm, setConfirm] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [registrado, setRegistrado] = useState<string | null>(null);
  useEffect(() => {
    const el = dialog.current;
    el?.showModal();
    return () => el?.close();
  }, []);
  const current = useQuery({
    queryKey: ["titulo-context", title.id],
    queryFn: async () => {
      const root = title.compraId
        ? `/compras/${title.compraId}`
        : `/vendas/${title.vendaId}`;
      const r = await api.get<{ data: { transacoes: TituloCarga[] } }>(root);
      const found = r.data.data.transacoes.find((t) => t.id === title.id);
      if (!found) throw new Error("Título não encontrado na operação atual.");
      return found;
    },
  });
  const history = useQuery({
    queryKey: ["pagamentos-transacao", title.id],
    queryFn: () => getPagamentosTransacao(title.id),
  });
  const fresh = current.data,
    canPay =
      !!fresh &&
      ["PENDENTE", "PARCIAL"].includes(fresh.statusFinanceiro) &&
      fresh.valorRestante !== null &&
      Number(fresh.valorRestante) > 0;
  async function submit() {
    if (sending.current) return;
    const value = parseDecimalInput(amount);
    if (
      !canPay ||
      !fresh ||
      !Number.isFinite(value) ||
      value <= 0 ||
      value > Number(fresh.valorRestante) ||
      !confirm
    ) {
      setError("Confira o saldo, o valor e a confirmação do pagamento.");
      return;
    }
    sending.current = true;
    setBusy(true);
    setError("");
    try {
      const retorno = await registrarPagamentoFinanceiro(title.id, {
        valor: value,
        formaPagamento: method,
        observacoes: notes.trim() || undefined,
      });
      const pagamentoId = pagamentoRegistradoId(retorno);
      setRegistrado(pagamentoId);
      await client.invalidateQueries();
      if (!pagamentoId) onClose();
    } catch (e: unknown) {
      setError(operationalMessage(e));
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }
  return (
    <dialog
      ref={dialog}
      aria-labelledby="payment-dialog-title"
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
        <header className="mb-4 flex items-start justify-between gap-2">
          <div>
            <p className="text-xs font-semibold uppercase text-emerald-800">
              Título da {title.compraId ? "compra" : "venda"}
            </p>
            <h2
              id="payment-dialog-title"
              className="mt-1 text-xl font-semibold"
            >
              Pagamento e histórico
            </h2>
          </div>
          <button
            type="button"
            className={secondary}
            disabled={busy}
            onClick={onClose}
            aria-label="Fechar"
          >
            ×
          </button>
        </header>
        <PaymentRecovery />
        {error && (
          <p
            role="alert"
            className="my-3 rounded-xl bg-red-50 p-3 text-sm text-red-800"
          >
            {error}
          </p>
        )}
        {fresh ? (
          <dl className="mb-4 grid grid-cols-3 gap-2 rounded-xl bg-[color:var(--surface-200)] p-3 text-xs">
            {[
              ["Nominal", money(fresh.valor)],
              ["Realizado", money(fresh.valorPago)],
              [
                "Pendente",
                fresh.valorRestante === null
                  ? "Indisponível"
                  : money(fresh.valorRestante),
              ],
            ].map(([label, value]) => (
              <div key={label} className="min-w-0">
                <dt>{label}</dt>
                <dd className="mt-1 break-words font-semibold tabular-nums">
                  {value}
                </dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className="mb-3 text-sm">
            {current.error
              ? "Não foi possível conferir o título. Reabra a operação para tentar novamente."
              : "Conferindo o estado financeiro atual…"}
          </p>
        )}
        {registrado && (
          <div className="space-y-3">
            <p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm font-semibold text-emerald-900">
              Pagamento registrado
            </p>
            <ComprovanteRegistrado pagamentoId={registrado} />
            <button type="button" className={secondary + " w-full"} onClick={onClose}>
              Concluir
            </button>
          </div>
        )}
        {canPay && !registrado && (
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Valor do pagamento">
                <input
                  className={control}
                  inputMode="decimal"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0,00"
                  required
                />
              </Field>
              <Field label="Forma de pagamento">
                <select
                  className={control}
                  value={method}
                  onChange={(e) => {
                    const v = e.target.value;
                    if (
                      v === "PIX" ||
                      v === "DINHEIRO" ||
                      v === "TRANSFERENCIA" ||
                      v === "BOLETO" ||
                      v === "CARTAO" ||
                      v === "CHEQUE" ||
                      v === "PROMISSORIA" ||
                      v === "OUTRO"
                    )
                      setMethod(v);
                  }}
                >
                  {[
                    "PIX",
                    "DINHEIRO",
                    "TRANSFERENCIA",
                    "BOLETO",
                    "CARTAO",
                    "CHEQUE",
                    "PROMISSORIA",
                    "OUTRO",
                  ].map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </Field>
            </div>
            <Field label="Observações do pagamento">
              <textarea
                className={control}
                rows={2}
                maxLength={1948}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </Field>
            <label className="flex min-h-11 items-start gap-3 text-sm">
              <input
                type="checkbox"
                checked={confirm}
                onChange={(e) => setConfirm(e.target.checked)}
                className="mt-1 h-5 w-5 shrink-0 accent-emerald-700"
              />
              Confirmo o valor e a forma deste pagamento.
            </label>
            <button
              type="submit"
              className={action + " w-full"}
              disabled={busy || !confirm}
            >
              {busy ? "Confirmando…" : "Registrar pagamento"}
            </button>
          </div>
        )}
        <section className="mt-5 border-t border-[color:var(--border-soft)] pt-4">
          <h3 className="font-semibold">Histórico do título</h3>
          {history.isPending && (
            <p className="mt-2 text-sm">Consultando pagamentos…</p>
          )}
          {history.error && (
            <p role="alert" className="mt-2 text-sm text-red-800">
              Histórico indisponível. Não repita um pagamento de resultado
              incerto.
            </p>
          )}
          {history.data?.map((p) => (
            <article
              key={p.id}
              className="mt-2 rounded-xl bg-[color:var(--surface-200)] p-3 text-sm"
            >
              <p className="font-semibold">
                {money(p.valor)} · {enumLabel(p.formaPagamento)}
              </p>
              <p className="mt-1 text-xs">
                {p.pagoEm
                  ? new Date(p.pagoEm).toLocaleString("pt-BR")
                  : "Data não informada"}
              </p>
              {displayPaymentNote(p.observacoes) && (
                <p className="mt-1 break-words text-xs">
                  {displayPaymentNote(p.observacoes)}
                </p>
              )}
              {Number(p.valor) > 0 && (
                <div className="mt-2">
                  <BotaoComprovante pagamentoId={p.id} descricao={money(p.valor)} />
                </div>
              )}
            </article>
          ))}
          {history.data?.length === 0 && (
            <p className="mt-2 text-sm text-[color:var(--muted)]">
              Nenhum pagamento registrado.
            </p>
          )}
        </section>
      </form>
    </dialog>
  );
}
