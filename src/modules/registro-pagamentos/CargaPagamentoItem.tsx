"use client";

import { useId, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { FileText, ReceiptText } from "lucide-react";

import { reais } from "@/modules/acordos/acordos";
import { StatusBadge } from "@/shared/components/StatusBadge";
import { enumLabel, statusDoTitulo } from "@/shared/utils/enum-label";
import { normalizeMoneyEdit, parseMoneyInput } from "@/shared/utils/money-input";
import { displayPaymentNote } from "@/shared/utils/payment-recovery";
import type { Bloqueio, OperacaoView } from "./operacoes";
import { getTituloDetalhe } from "./registro-pagamentos.service";
import type { ItemCalculado } from "./selecao-cargas";

const MOTIVOS: Record<Exclude<Bloqueio, null | "ACORDO">, string> = {
  QUITADO: "Quitada. Não recebe novo pagamento.",
  CANCELADO: "Título cancelado. Não há valor a pagar ou receber.",
  BAIXADO: "Saldo encerrado sem movimentação financeira.",
};
const acao = "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-[color:var(--border-strong)] bg-white px-3 text-xs font-semibold";
const dataBR = (valor: string) => valor.slice(0, 10).split("-").reverse().join("/");

export function CargaPagamentoItem({
  operacao, receber, selecionada, parcial, valorTxt, calculo, onAlternar, onValor, onRomaneio,
}: {
  operacao: OperacaoView;
  receber: boolean;
  selecionada: boolean;
  parcial: boolean;
  valorTxt: string;
  calculo?: ItemCalculado;
  onAlternar: () => void;
  onValor: (valor: string) => void;
  onRomaneio: () => void;
}) {
  const [detalhes, setDetalhes] = useState(false);
  const id = useId();
  const { titulo, bloqueio } = operacao;
  const operavel = bloqueio === null;
  const numero = valorTxt ? parseMoneyInput(valorTxt) : Number.NaN;
  const acordoId = titulo.acordoReferenciaId ?? titulo.acordoOrigemId ?? titulo.substituidaPorAcordoId;
  const fazenda = titulo.compra?.fazendaFornecedor?.nome;
  return (
    <li className={`min-w-0 rounded-xl border bg-white ${selecionada ? "border-[color:var(--brand)] ring-1 ring-[color:var(--brand)]" : "border-[color:var(--border-soft)]"}`}>
      <label className={`flex min-w-0 gap-3 p-3 pb-2 ${operavel ? "cursor-pointer" : ""}`}>
        {operavel && (
          <input type="checkbox" checked={selecionada} onChange={onAlternar} aria-label={`Selecionar ${operacao.identificador}`}
            className="mt-0.5 h-6 w-6 shrink-0 accent-[color:var(--brand)]" />
        )}
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-start justify-between gap-x-2 gap-y-1">
            <span className="min-w-0 break-words text-sm font-semibold">{operacao.identificador}</span>
            <StatusBadge value={titulo.vencido && operavel ? "VENCIDO" : statusDoTitulo(titulo)} />
          </span>
          <span className="mt-0.5 block break-words text-xs text-[color:var(--muted)]">
            {[dataBR(operacao.data), fazenda, operacao.placa.toUpperCase(), operacao.motorista].filter(Boolean).join(" · ")}
          </span>
          <span className="mt-2 grid grid-cols-3 gap-1 text-xs tabular-nums">
            <span className="min-w-0 break-words"><span className="block text-[color:var(--muted)]">Total</span>{reais(titulo.valor)}</span>
            <span className="min-w-0 break-words"><span className="block text-[color:var(--muted)]">{receber ? "Recebido" : "Pago"}</span>{reais(titulo.valorPago)}</span>
            <span className="min-w-0 break-words text-right"><span className="block text-[color:var(--muted)]">Saldo</span><strong className="text-sm">{reais(titulo.valorRestante)}</strong></span>
          </span>
        </span>
      </label>

      {bloqueio === "ACORDO" && (
        <p className="px-3 pb-2 text-xs text-amber-900">
          Está em um acordo financeiro. <Link href={`/financeiro${acordoId ? `#acordo-${acordoId}` : ""}`} target="_blank" className="font-semibold underline">Registrar no acordo</Link>
        </p>
      )}
      {bloqueio && bloqueio !== "ACORDO" && <p className="px-3 pb-2 text-xs text-[color:var(--muted)]">{MOTIVOS[bloqueio]}</p>}

      {selecionada && parcial && (
        <div className="mx-3 mb-2 rounded-xl bg-[color:var(--surface-200)] p-2">
          <label htmlFor={id} className="text-xs font-medium">{receber ? "Receber" : "Pagar"} nesta carga (R$)</label>
          <input id={id} inputMode="numeric" autoComplete="off" placeholder="0,00"
            value={Number.isFinite(numero) ? numero.toLocaleString("pt-BR", { minimumFractionDigits: 2 }) : valorTxt}
            onChange={(e) => onValor(normalizeMoneyEdit(e.target.value, valorTxt, e.nativeEvent))}
            aria-invalid={Boolean(valorTxt && calculo?.erro)} aria-describedby={`${id}-apoio`}
            className="mt-1 h-11 w-full min-w-0 rounded-xl border border-[color:var(--border-strong)] bg-white px-3 text-base tabular-nums outline-none focus:ring-2 focus:ring-emerald-600" />
          <p id={`${id}-apoio`} role={valorTxt && calculo?.erro ? "alert" : undefined} className={`mt-1 text-xs tabular-nums ${valorTxt && calculo?.erro ? "text-red-700" : "text-[color:var(--muted)]"}`}>
            {calculo?.erro || `Restará ${reais((calculo?.restante ?? 0) / 100)}`}
          </p>
        </div>
      )}

      <div className="flex flex-wrap gap-2 px-3 pb-3">
        {(titulo.venda || titulo.compra) && (
          <button type="button" onClick={onRomaneio} className={acao} aria-label={`Romaneio de ${operacao.identificador}`}><FileText size={15} aria-hidden="true" /> Romaneio</button>
        )}
        <button type="button" aria-expanded={detalhes} onClick={() => setDetalhes(!detalhes)} className={acao} aria-label={`Detalhes e pagamentos de ${operacao.identificador}`}>
          <ReceiptText size={15} aria-hidden="true" /> {detalhes ? "Ocultar detalhes" : "Detalhes e pagamentos"}
        </button>
      </div>
      {detalhes && <DetalhesDaCarga operacao={operacao} />}
    </li>
  );
}

function DetalhesDaCarga({ operacao }: { operacao: OperacaoView }) {
  const { titulo } = operacao;
  const detalhe = useQuery({
    queryKey: ["registro-pagamentos", "detalhe", titulo.id],
    queryFn: () => getTituloDetalhe(titulo.id),
    staleTime: 0,
    retry: 1,
  });
  const cargaId = titulo.compra?.id ?? titulo.venda?.compraOrigemId;
  return (
    <div className="space-y-2 border-t border-[color:var(--border-soft)] p-3 text-xs">
      <p className="text-[color:var(--muted)]">
        {[titulo.vencimento ? `Vencimento ${dataBR(titulo.vencimento)}` : "Sem vencimento", titulo.venda?.compraOrigemNumeroFolha ? `Carga de origem ${titulo.venda.compraOrigemNumeroFolha}` : ""].filter(Boolean).join(" · ")}
        {cargaId && <> · <Link href={`/cargas/${cargaId}`} target="_blank" className="font-semibold text-[color:var(--brand)] underline">Abrir carga em outra aba</Link></>}
      </p>
      {detalhe.isPending && <p role="status">Carregando pagamentos…</p>}
      {detalhe.isError && <p role="alert" className="text-red-800">Não foi possível carregar os pagamentos. <button type="button" className="min-h-11 font-semibold underline" onClick={() => void detalhe.refetch()}>Tentar novamente</button></p>}
      {detalhe.data?.pagamentos.length === 0 && <p>Nenhum pagamento registrado nesta carga.</p>}
      <ul className="space-y-2">
        {detalhe.data?.pagamentos.map((pagamento) => (
          <li key={pagamento.id} className="rounded-lg bg-[color:var(--surface-200)] p-2">
            <p className="flex justify-between gap-2 tabular-nums">
              <span>{pagamento.pagoEm ? new Date(pagamento.pagoEm).toLocaleDateString("pt-BR") : "—"} · {enumLabel(pagamento.formaPagamento)}</span>
              <strong>{reais(pagamento.valor)}</strong>
            </p>
            <p className="break-words text-[color:var(--muted)]">
              {[pagamento.operador && `Por ${pagamento.operador}`, pagamento.operacaoId && `Operação ${pagamento.operacaoId.slice(0, 8)}`].filter(Boolean).join(" · ")}
            </p>
            {displayPaymentNote(pagamento.observacoes) && <p className="break-words">{displayPaymentNote(pagamento.observacoes)}</p>}
          </li>
        ))}
      </ul>
    </div>
  );
}
