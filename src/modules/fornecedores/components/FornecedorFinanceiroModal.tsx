"use client";
import { AcordosDaPessoa } from "@/modules/acordos/AcordoIndicacao";
import { enumLabel, statusDoTitulo } from "@/shared/utils/enum-label";
import { formatOperationalDate } from "@/shared/utils/report-period";
import { paymentErrorMessage } from "@/shared/utils/payment-time";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useModalFocus } from "@/shared/hooks/useModalFocus";

import { CircleDollarSign, CreditCard, Landmark, Percent, X, type LucideIcon } from "lucide-react";

import { useFornecedorFinanceiroCompleto } from "../hooks/useFornecedorFinanceiro";

import type { RegistrarPagamentoFornecedorPayload } from "../services/financeiro-fornecedor.service";

////////////////////////////////////////////////////////////
// TYPES
////////////////////////////////////////////////////////////

interface Props {
  open: boolean;

  fornecedorId: string;

  fornecedorNome: string;

  onClose: () => void;
}

////////////////////////////////////////////////////////////
// HELPERS
////////////////////////////////////////////////////////////

function currency(value: string | number | null | undefined) {
  return Number(value ?? 0).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

function dateBR(value?: string | null) {
  if (!value) {
    return "-";
  }

  return new Date(value).toLocaleDateString("pt-BR");
}

////////////////////////////////////////////////////////////
// COMPONENT
////////////////////////////////////////////////////////////

export function FornecedorFinanceiroModal({
  open,
  fornecedorId,
  fornecedorNome,
  onClose,
}: Props) {
  ////////////////////////////////////////////////////////////
  // STATE
  ////////////////////////////////////////////////////////////

  const [valor, setValor] = useState("");

  const [formaPagamento, setFormaPagamento] =
    useState<RegistrarPagamentoFornecedorPayload["formaPagamento"]>("PIX");

  const [observacoes, setObservacoes] = useState("");
  const [valorInvalido, setValorInvalido] = useState(false);
  const dialogRef = useModalFocus(open, onClose);

  useEffect(() => {
    if (!open) return;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = overflow;
    };
  }, [open]);

  ////////////////////////////////////////////////////////////
  // HOOK
  ////////////////////////////////////////////////////////////

  const {
    financeiro,
    financeiroLoading,

    pagamentos,
    pagamentosLoading,

    registrarPagamentoFornecedor,

    registrandoPagamento,
    registrarPagamentoError,
    financeiroError,
    pagamentosError,
  } = useFornecedorFinanceiroCompleto(fornecedorId);

  ////////////////////////////////////////////////////////////
  // GUARD
  ////////////////////////////////////////////////////////////

  if (!open) {
    return null;
  }

  ////////////////////////////////////////////////////////////
  // SUBMIT
  ////////////////////////////////////////////////////////////

  async function handlePagamento() {
    const valorNumerico = Number(valor.replace(",", "."));

    if (Number.isNaN(valorNumerico) || valorNumerico <= 0) {
      setValorInvalido(true);
      return;
    }

    setValorInvalido(false);

    try {
    await registrarPagamentoFornecedor({
      valor: valorNumerico,

      formaPagamento,

      observacoes: observacoes.trim() || undefined,
    });

    setValor("");

    setObservacoes("");
    } catch {
      // The mutation error stays visible so the operator can retry.
    }
  }

  ////////////////////////////////////////////////////////////
  // RENDER
  ////////////////////////////////////////////////////////////

  const vencido = Number(financeiro?.resumo.totalVencido ?? 0);
  const inputClass =
    "w-full min-h-11 rounded-xl border border-[color:var(--border-soft)] bg-white px-3 text-[16px] outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100 sm:text-[14px]";
  const tituloFinanceiroId = "fornecedor-financeiro-titulo";

  const dialog = (
    <div className="fixed inset-0 z-[300] flex items-end justify-center bg-black/50 sm:items-center sm:p-4">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={tituloFinanceiroId}
        tabIndex={-1}
        className="flex h-[100dvh] w-full max-w-5xl flex-col overflow-hidden bg-white outline-none sm:h-auto sm:max-h-[90dvh] sm:rounded-2xl sm:border sm:border-[color:var(--border-soft)] sm:shadow-xl"
      >
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-[color:var(--border-soft)] px-4 py-2.5 pt-[max(0.625rem,env(safe-area-inset-top))] sm:px-5 sm:pt-2.5">
          <div className="min-w-0">
            <h2 id={tituloFinanceiroId} className="text-[18px] font-semibold leading-tight">
              Financeiro
            </h2>
            <p className="truncate text-[13px] text-[color:var(--muted)]">{fornecedorNome}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar financeiro"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[color:var(--border-soft)] text-[color:var(--muted)] hover:bg-[color:var(--surface-100)]"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </header>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-4 py-3 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:px-5">
          {financeiro && !financeiroLoading && (
            <section aria-label="Resumo financeiro" className="space-y-2">
              <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
                <Indicador icon={CircleDollarSign} title="Comprado" value={currency(financeiro.resumo.totalComprado)} />
                <Indicador icon={CreditCard} title="Pago" value={currency(financeiro.resumo.totalPago)} tone="pago" />
                <Indicador icon={Landmark} title="A pagar" value={currency(financeiro.resumo.totalAPagar)} tone="pagar" />
                <Indicador icon={Percent} title="% do limite" value={`${financeiro.resumo.percentualLimite.toFixed(1)}%`} />
              </div>
              <p className={`text-[12px] ${vencido > 0 ? "font-semibold text-red-600" : "text-[color:var(--muted)]"}`}>
                Vencido: <span className="tabular-nums">{currency(financeiro.resumo.totalVencido)}</span>
              </p>
            </section>
          )}

          <AcordosDaPessoa tipo="SAIDA" pessoaId={fornecedorId} />
          {(registrarPagamentoError || financeiroError || pagamentosError) && <p role="alert" className="text-sm text-red-600">{paymentErrorMessage(registrarPagamentoError ?? financeiroError ?? pagamentosError)}</p>}

          <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[340px_1fr]">
            <section aria-label="Registrar pagamento" className="space-y-3 rounded-2xl border border-[color:var(--border-soft)] bg-[color:var(--surface-100)] p-3 sm:p-4">
              <h3 className="text-[15px] font-semibold">Registrar pagamento</h3>
              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1 text-[12px] font-medium text-[color:var(--muted)]">
                  Valor
                  <input
                    value={valor}
                    inputMode="decimal"
                    onChange={(e) => {
                      setValor(e.target.value);
                      setValorInvalido(false);
                    }}
                    placeholder="0,00"
                    aria-invalid={valorInvalido}
                    className={inputClass}
                  />
                </label>
                <label className="space-y-1 text-[12px] font-medium text-[color:var(--muted)]">
                  Forma
                  <select
                    value={formaPagamento}
                    onChange={(e) =>
                      setFormaPagamento(
                        e.target.value as RegistrarPagamentoFornecedorPayload["formaPagamento"],
                      )
                    }
                    className={inputClass}
                  >
                    <option value="PIX">PIX</option>
                    <option value="DINHEIRO">Dinheiro</option>
                    <option value="TRANSFERENCIA">Transferência</option>
                    <option value="BOLETO">Boleto</option>
                    <option value="CHEQUE">Cheque</option>
                    <option value="PROMISSORIA">Promissória</option>
                    <option value="OUTRO">Outro</option>
                  </select>
                </label>
              </div>
              {valorInvalido && (
                <p role="alert" className="text-[12px] text-red-600">
                  Informe um valor maior que zero.
                </p>
              )}
              <label className="block space-y-1 text-[12px] font-medium text-[color:var(--muted)]">
                Observações
                <textarea
                  rows={2}
                  value={observacoes}
                  onChange={(e) => setObservacoes(e.target.value)}
                  placeholder="Opcional"
                  className={`${inputClass} resize-none py-2`}
                />
              </label>
              <button
                type="button"
                onClick={handlePagamento}
                disabled={registrandoPagamento}
                className="min-h-11 w-full rounded-xl bg-[color:var(--brand)] px-4 text-[14px] font-semibold text-white transition-colors hover:opacity-95 disabled:opacity-60"
              >
                {registrandoPagamento ? "Registrando..." : "Registrar pagamento"}
              </button>
            </section>

            <div className="min-w-0 space-y-4">
              <section aria-label="Débitos" className="space-y-2">
                <h3 className="text-[15px] font-semibold">Débitos</h3>
                {financeiro?.transacoes.map((transacao) => (
                  <div key={transacao.id} className="rounded-xl border border-[color:var(--border-soft)] p-3">
                    <div className="flex items-start justify-between gap-2">
                      <p className="min-w-0 break-words text-[14px] font-medium">{transacao.descricao}</p>
                      <span className="shrink-0 rounded-full bg-[color:var(--surface-200)] px-2 py-0.5 text-[11px] font-medium">
                        {enumLabel(statusDoTitulo(transacao))}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[12px] text-[color:var(--muted)]">
                      Vencimento: {transacao.vencimento ? formatOperationalDate(transacao.vencimento) : "-"}
                    </p>
                    <dl className="mt-2 grid grid-cols-3 gap-2 text-[12px]">
                      <div>
                        <dt className="text-[color:var(--muted)]">Valor</dt>
                        <dd className="font-semibold tabular-nums">{currency(transacao.valor)}</dd>
                      </div>
                      <div>
                        <dt className="text-[color:var(--muted)]">Pago</dt>
                        <dd className="font-semibold tabular-nums">{currency(transacao.valorPago)}</dd>
                      </div>
                      <div>
                        <dt className="text-[color:var(--muted)]">Restante</dt>
                        <dd className="font-semibold tabular-nums">{currency(transacao.valorRestante)}</dd>
                      </div>
                    </dl>
                  </div>
                ))}
              </section>

              <section aria-label="Histórico de pagamentos" className="space-y-2">
                <h3 className="text-[15px] font-semibold">Histórico de pagamentos</h3>
                {!pagamentosLoading &&
                  pagamentos?.pagamentos.map((pagamento) => (
                    <div key={pagamento.id} className="flex items-center justify-between gap-3 rounded-xl border border-[color:var(--border-soft)] px-3 py-2.5">
                      <div className="min-w-0">
                        <p className="text-[15px] font-semibold tabular-nums">{currency(pagamento.valor)}</p>
                        <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-[color:var(--muted)]">
                          {enumLabel(pagamento.formaPagamento)}
                        </p>
                      </div>
                      <p className="shrink-0 text-[12px] text-[color:var(--muted)]">{dateBR(pagamento.pagoEm)}</p>
                    </div>
                  ))}
              </section>
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  return typeof document === "undefined" ? dialog : createPortal(dialog, document.body);
}

////////////////////////////////////////////////////////////
// INDICADOR
////////////////////////////////////////////////////////////

function Indicador({
  icon: Icon,
  title,
  value,
  tone = "neutro",
}: {
  icon: LucideIcon;
  title: string;
  value: string;
  tone?: "neutro" | "pago" | "pagar";
}) {
  const iconClass =
    tone === "pago"
      ? "bg-emerald-50 text-emerald-700"
      : tone === "pagar"
        ? "bg-amber-50 text-amber-700"
        : "bg-slate-100 text-slate-600";
  return (
    <div className="min-w-0 rounded-xl border border-[color:var(--border-soft)] bg-white px-3 py-2">
      <div className="flex items-center gap-1.5">
        <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg ${iconClass}`}>
          <Icon size={14} aria-hidden="true" />
        </span>
        <span className="truncate text-[11px] font-semibold uppercase tracking-[0.05em] text-[color:var(--muted)]">{title}</span>
      </div>
      <p className="mt-1 break-words text-[16px] font-semibold tabular-nums sm:text-[18px]">{value}</p>
    </div>
  );
}
