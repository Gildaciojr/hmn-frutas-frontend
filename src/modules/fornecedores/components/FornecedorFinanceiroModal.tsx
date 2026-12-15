"use client";
import { AcordosDaPessoa } from "@/modules/acordos/AcordoIndicacao";
import { enumLabel, statusDoTitulo } from "@/shared/utils/enum-label";
import { formatOperationalDate } from "@/shared/utils/report-period";
import { paymentErrorMessage } from "@/shared/utils/payment-time";

import { useState } from "react";

import { CreditCard, Landmark, Wallet, X } from "lucide-react";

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
      return;
    }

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

  return (
    <div
      className="
        fixed
        inset-0

        isolate

        z-[99999]

        bg-black/40

        flex

        items-start
        md:items-center

        justify-center

        overflow-hidden
        overscroll-none

        p-2
        sm:p-4
      "
    >
      <div
        className="
          w-full

          max-w-6xl

          flex
          flex-col

          max-h-[calc(100dvh-1rem)]
          sm:max-h-[calc(100dvh-2rem)]

          overflow-hidden

          rounded-[22px]
          sm:rounded-3xl

          bg-white

          border

          shadow-[0_25px_80px_rgba(0,0,0,0.18)]
        "
      >
        {/* HEADER */}

        <div
          className="
            shrink-0

            px-3
            sm:px-6

            py-3
            sm:py-5

            flex

            flex-row

            items-start
            sm:items-center
            justify-between

            border-b
            gap-3
          "
        >
          <div>
            <h2
              className="
                text-[22px]
                sm:text-xl
                font-semibold
              "
            >
              Financeiro
            </h2>

            <p
              className="
                text-sm

                text-[color:var(--muted)]
              "
            >
              {fornecedorNome}
            </p>
          </div>

          <button
            onClick={onClose}
            className="
              w-11
              h-11
              sm:w-10
              sm:h-10

              rounded-xl

              border

              flex
              items-center
              justify-center
            "
          >
            <X size={18} />
          </button>
        </div>

        <div
          className="
    flex-1
    min-h-0
    overflow-y-auto
    overscroll-contain

    px-3
    sm:px-6

    py-3
    sm:py-5

    space-y-4
    sm:space-y-5
  "
        >
          {/* RESUMO */}

          {!financeiroLoading && financeiro && (
            <div
              className="
                  grid
                  grid-cols-1

                  sm:grid-cols-2
                  xl:grid-cols-4

                  gap-3
                "
            >
              <CardResumo
                icon={<Wallet size={18} />}
                title="Comprado"
                value={currency(financeiro.resumo.totalComprado)}
              />

              <CardResumo
                icon={<CreditCard size={18} />}
                title="Pago"
                value={currency(financeiro.resumo.totalPago)}
              />

              <CardResumo
                icon={<Landmark size={18} />}
                title="A pagar"
                value={currency(financeiro.resumo.totalAPagar)}
              />

              <CardResumo
                icon={<Wallet size={18} />}
                title="% Limite"
                value={`${financeiro.resumo.percentualLimite.toFixed(1)}%`}
              />
            </div>
          )}

          {financeiro && <p className="text-sm text-red-600">Vencido: {currency(financeiro.resumo.totalVencido)}</p>}
          <AcordosDaPessoa tipo="SAIDA" pessoaId={fornecedorId} />
          {(registrarPagamentoError || financeiroError || pagamentosError) && <p role="alert" className="text-sm text-red-600">{paymentErrorMessage(registrarPagamentoError || financeiroError || pagamentosError)}</p>}
          <div
            className="
    grid
    grid-cols-1

    xl:grid-cols-[340px_1fr]

    gap-5

    items-start
  "
          >
            {/* PAGAMENTO */}

            <div
              className="
    relative
    overflow-hidden

    rounded-[18px]
    sm:rounded-[24px]

    border
    border-[color:var(--border-soft)]

    bg-[linear-gradient(180deg,rgba(255,255,255,0.94),rgba(248,250,252,0.88))]

    px-3
    py-3
    sm:px-5
    sm:py-4

    space-y-4

    shadow-none
    sm:shadow-[0_10px_30px_rgba(15,23,42,0.05)]

    transition-all
    duration-300
  "
            >
              <h3
                className="
                text-[20px]

                font-semibold
                tracking-[-0.03em]

                text-[color:var(--foreground)]
              "
              >
                Registrar Pagamento
              </h3>

              <input
                value={valor}
                onChange={(e) => setValor(e.target.value)}
                placeholder="Valor"
                className="
  w-full

  h-12
  sm:h-[46px]

  px-4

  rounded-[16px]

  border
  border-[color:var(--border-soft)]

  bg-white/80

  outline-none

  text-[16px]
  md:text-[15px]
  font-medium

  transition-all
  duration-300

  focus:border-emerald-300

  focus:shadow-[0_0_0_3px_rgba(16,185,129,0.10)]
"
              />

              <select
                value={formaPagamento}
                onChange={(e) =>
                  setFormaPagamento(
                    e.target
                      .value as RegistrarPagamentoFornecedorPayload["formaPagamento"],
                  )
                }
                className="
  w-full

  h-[46px]

  px-4

  rounded-[16px]

  border
  border-[color:var(--border-soft)]

  bg-white/80

  outline-none

  text-[16px]
  md:text-[14px]

  transition-all
  duration-300

  focus:border-emerald-300

  focus:shadow-[0_0_0_3px_rgba(16,185,129,0.10)]
"
              >
                <option value="PIX">PIX</option>

                <option value="DINHEIRO">Dinheiro</option>

                <option value="TRANSFERENCIA">Transferência</option>

                <option value="BOLETO">Boleto</option>

                <option value="CHEQUE">Cheque</option>

                <option value="PROMISSORIA">Promissória</option>

                <option value="OUTRO">Outro</option>
              </select>

              <textarea
                rows={3}
                value={observacoes}
                onChange={(e) => setObservacoes(e.target.value)}
                placeholder="Observações"
                className="
  w-full

  rounded-[16px]

  border
  border-[color:var(--border-soft)]

  bg-white/80

  p-4

  outline-none

  resize-none

  text-[16px]
  md:text-[14px]

  transition-all
  duration-300

  focus:border-emerald-300

  focus:shadow-[0_0_0_3px_rgba(16,185,129,0.10)]
"
              />

              <button
                onClick={handlePagamento}
                disabled={registrandoPagamento}
                className="
  h-[46px]

  w-full

  rounded-[16px]

  bg-[linear-gradient(135deg,#059669,#047857)]

  text-white

  text-[14px]
  font-semibold

  shadow-[0_14px_34px_rgba(16,185,129,0.24)]

  transition-all
  duration-300

  sm:hover:translate-y-[-1px]

  sm:hover:shadow-[0_20px_44px_rgba(16,185,129,0.34)]

  disabled:opacity-60
"
              >
                {registrandoPagamento
                  ? "Registrando..."
                  : "Registrar Pagamento"}
              </button>
            </div>

            <div className="space-y-5">
              {/* TRANSAÇÕES */}

              <div className="space-y-3">
                <h3
                  className="
                font-semibold
              "
                >
                  Débitos
                </h3>

                {financeiro?.transacoes.map((transacao) => (
                  <div
                    key={transacao.id}
                    className="
                    border

                    rounded-[18px]
                    sm:rounded-2xl

                    p-3
                    sm:p-4

                    shadow-none
                  "
                  >
                    <div className="font-medium">{transacao.descricao}</div>

                    <div className="text-sm text-[color:var(--muted)]">
                      Vencimento: {transacao.vencimento ? formatOperationalDate(transacao.vencimento) : "-"}
                    </div>

                    <div className="text-sm">
                      Valor: {currency(transacao.valor)}
                    </div>

                    <div className="text-sm">
                      Pago: {currency(transacao.valorPago)}
                    </div>

                    <div className="text-sm">
                      Restante: {currency(transacao.valorRestante)}
                    </div>

                    <div className="text-xs mt-2">
                      {enumLabel(statusDoTitulo(transacao))}
                    </div>
                  </div>
                ))}
              </div>

              {/* PAGAMENTOS */}

              <div className="space-y-3">
                <h3
                  className="
                text-[18px]

                font-semibold

                tracking-[-0.03em]

                text-[color:var(--foreground)]
              "
                >
                  Histórico de Pagamentos
                </h3>

                {!pagamentosLoading &&
                  pagamentos?.pagamentos.map((pagamento) => (
                    <div
                      key={pagamento.id}
                      className="
                    group
                    relative
                    overflow-hidden

                    rounded-[18px]
                    sm:rounded-[20px]

                    border
                    border-[color:var(--border-soft)]

                    bg-[linear-gradient(180deg,rgba(255,255,255,0.92),rgba(248,250,252,0.84))]

                    px-3
                    py-3
                    sm:px-4
                    sm:py-3.5

                    shadow-none
                    sm:shadow-[0_8px_24px_rgba(15,23,42,0.04)]

                    transition-all
                    duration-300

                    sm:hover:translate-y-[-2px]

                    sm:hover:shadow-[0_16px_34px_rgba(15,23,42,0.08)]
                  "
                    >
                      <div
                        className="
                      flex
                      flex-col

                      sm:flex-row

                      sm:items-start
                      justify-between

                      gap-2
                    "
                      >
                        <div className="space-y-1">
                          <div
                            className="
                          text-[18px]

                          font-semibold

                          tracking-[-0.03em]
                        "
                          >
                            {currency(pagamento.valor)}
                          </div>

                          <div
                            className="
                          text-[12px]

                          uppercase

                          tracking-[0.16em]

                          text-[color:var(--muted-soft)]
                        "
                          >
                            {enumLabel(pagamento.formaPagamento)}
                          </div>
                        </div>

                        <div
                          className="
                        text-[12px]

                        text-[color:var(--muted)]
                      "
                        >
                          {dateBR(pagamento.pagoEm)}
                        </div>
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

////////////////////////////////////////////////////////////
// CARD
////////////////////////////////////////////////////////////

function CardResumo({
  icon,
  title,
  value,
}: {
  icon: React.ReactNode;

  title: string;

  value: string;
}) {
  return (
    <div
      className="
        group
        relative
        overflow-hidden

        rounded-[18px]
        sm:rounded-[20px]

        border
        border-[color:var(--border-soft)]

        bg-[linear-gradient(180deg,rgba(255,255,255,0.94),rgba(248,250,252,0.88))]

        px-4
        py-3.5

        shadow-none
        sm:shadow-[0_8px_24px_rgba(15,23,42,0.04)]

        transition-all
        duration-300

        sm:hover:translate-y-[-2px]

        sm:hover:shadow-[0_16px_40px_rgba(15,23,42,0.08)]
      "
    >
      {/* FX */}

      <div className="absolute inset-0 pointer-events-none">
        <div
          className="
            absolute
            top-0
            right-0

            hidden
            sm:block

            w-[90px]
            h-[90px]

            rounded-full

            bg-emerald-400/8

            blur-[24px]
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
            via-black/10
            to-transparent
          "
        />
      </div>

      {/* CONTENT */}

      <div className="relative z-10">
        <div
          className="
            flex
            items-center
            gap-2.5
          "
        >
          {/* ICON */}

          <div
            className="
              flex
              items-center
              justify-center

              w-9
              h-9

              rounded-[12px]

              bg-emerald-50

              text-emerald-600
            "
          >
            {icon}
          </div>

          {/* TITLE */}

          <span
            className="
              text-[11px]

              font-medium

              uppercase

              tracking-[0.16em]

              text-[color:var(--muted-soft)]
            "
          >
            {title}
          </span>
        </div>

        {/* VALUE */}

        <div
          className="
            mt-3

            text-[20px]
            sm:text-[24px]

            font-semibold

            tracking-[-0.04em]

            text-[color:var(--foreground)]
          "
        >
          {value}
        </div>
      </div>
    </div>
  );
}
