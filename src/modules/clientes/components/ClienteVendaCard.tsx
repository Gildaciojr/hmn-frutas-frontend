"use client";

import { composicaoRegraAtual, REGRA_FRETE_ATUAL } from "@/shared/utils/venda-modalidade";
import { useState } from "react";
import { ChevronDown, FileText, Wallet } from "lucide-react";
import { OperacaoHistoricoAcoes } from "@/modules/gestao/OperacaoHistoricoAcoes";
import { BotaoComprovante } from "@/modules/comprovantes/BotaoComprovante";
import { enumLabel, statusDoTitulo } from "@/shared/utils/enum-label";
import { formatOperationalDate, getBusinessTodayYmd } from "@/shared/utils/report-period";
import {
  parseDecimal,
  type ClienteHistoricoResponse,
} from "../services/clientes.service";

type Transacao = ClienteHistoricoResponse["transacoes"][number];
type Pagamento = ClienteHistoricoResponse["pagamentos"][number];

interface Props {
  transacao: Transacao;
  pagamentos: Pagamento[];
  onRomaneio: (vendaId: string | undefined, numero?: string | null) => void;
  onReceber: (transacao: Transacao) => void;
}

function dinheiro(value: number | string | null | undefined): string {
  return `R$ ${parseDecimal(value).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`;
}

function kg(value: number | string | null | undefined): string {
  return `${Number(value ?? 0).toLocaleString("pt-BR")} kg`;
}

function badge(status: string, vencida: boolean): { label: string; className: string } {
  if (status === "CANCELADO") return { label: "Cancelada", className: "bg-slate-100 text-slate-600" };
  if (status === "BAIXADO") return { label: "Saldo encerrado", className: "bg-sky-100 text-sky-800" };
  if (status === "PAGO") return { label: "Quitada", className: "bg-emerald-100 text-emerald-700" };
  if (vencida) return { label: "Vencida", className: "bg-red-100 text-red-700" };
  if (status === "PARCIAL") return { label: "Parcial", className: "bg-amber-100 text-amber-700" };
  if (status === "PENDENTE") return { label: "Pendente", className: "bg-amber-50 text-amber-700 ring-1 ring-amber-200" };
  return { label: enumLabel(status), className: "bg-violet-100 text-violet-700" };
}

/** Item do grid de dados operacionais: rótulo discreto e valor tabular. */
function Dado({ rotulo, valor, destaque }: { rotulo: string; valor: string; destaque?: string }) {
  return (
    <div className="min-w-0">
      <p className="text-[11px] leading-tight text-[color:var(--muted-soft)]">{rotulo}</p>
      <p className={`break-words text-[13px] font-semibold leading-tight tabular-nums ${destaque ?? ""}`}>{valor}</p>
    </div>
  );
}

const acaoClasse =
  "inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl border px-3 text-[13px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 disabled:opacity-50";

export function ClienteVendaCard({ transacao: t, pagamentos, onRomaneio, onReceber }: Props) {
  const venda = t.venda;
  const [detalhes, setDetalhes] = useState(false);
  if (!venda) return null;

  const status = statusDoTitulo(t);
  const valorRestante = parseDecimal(t.valorRestante);
  const valorPago = parseDecimal(t.valorPago);
  const cancelada = t.statusFinanceiro === "CANCELADO";
  // Cancelamento comercial preserva valores, pagamentos e saldo: a venda segue visível, identificada.
  const vendaCancelada = cancelada || venda.status === "CANCELADA";
  const baixado = parseDecimal(t.valorBaixado);
  const excedente = parseDecimal(t.valorExcedente);
  const vencimento = t.vencimento ? t.vencimento.slice(0, 10) : null;
  const vencida =
    !cancelada &&
    (status === "PENDENTE" || status === "PARCIAL") &&
    valorRestante > 0 &&
    vencimento !== null &&
    vencimento < getBusinessTodayYmd();
  const selo = vendaCancelada ? { label: "Cancelada", className: "bg-slate-100 text-slate-600" } : badge(status, vencida);
  const podeReceber = (status === "PENDENTE" || status === "PARCIAL") && valorRestante > 0;

  const numero = venda.numeroRomaneio?.trim() || venda.numeroPedido?.trim() || venda.id.slice(0, 8);
  const modalidade =
    venda.modalidadeVenda === "VENDA_MAIS_FRETE"
      ? "+ Frete"
      : venda.modalidadeVenda === "VENDA_COLOCADA"
        ? "Colocado"
        : null;
  const frete = parseDecimal(venda.freteTotal);
  const adiantamento = parseDecimal(venda.icmsOutros);
  const dataVenda = venda.dataVenda
    ? formatOperationalDate(venda.dataVenda)
    : new Date(t.createdAt).toLocaleDateString("pt-BR");
  const sublinha = [modalidade, venda.placa].filter(Boolean).join(" · ");
  const idDetalhes = `venda-detalhes-${t.id}`;

  return (
    <article
      data-venda-card
      aria-label={`Venda ${numero}`}
      className={`relative min-w-0 rounded-[14px] border border-[color:var(--border-soft)] bg-white p-3 shadow-[var(--shadow-soft)] ${vendaCancelada ? "opacity-90" : ""}`}
    >
      <header className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h4 className="truncate text-[14px] font-semibold leading-tight">Romaneio {numero}</h4>
          {sublinha && <p className="mt-0.5 truncate text-[12px] text-[color:var(--muted)]">{sublinha}</p>}
          <p className="text-[12px] text-[color:var(--muted-soft)]">{dataVenda}</p>
        </div>
        <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold ${selo.className}`}>{selo.label}</span>
      </header>

      <div className="mt-2.5 rounded-xl bg-[color:var(--surface-200,#f8fafc)] px-3 py-2">
        <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[color:var(--muted-soft)]">{venda.regraFrete === REGRA_FRETE_ATUAL ? "Valor a receber" : "Valor da venda"}</p>
        <p className={`text-[20px] font-semibold leading-tight tracking-tight tabular-nums ${vendaCancelada ? "text-slate-500 line-through" : "text-emerald-700"}`}>
          {dinheiro(t.valor)}
        </p>
        {vendaCancelada && <p data-venda-cancelada className="text-[11px] font-semibold text-slate-600">Venda cancelada · valores e pagamentos preservados</p>}
        {!cancelada && (
          <p className="mt-0.5 flex flex-wrap justify-between gap-x-3 text-[12px] tabular-nums">
            {valorPago > 0 && <span className="text-emerald-700">Recebido {dinheiro(valorPago)}</span>}
            <span className={valorRestante > 0 ? "font-semibold text-amber-700" : "text-[color:var(--muted)]"}>
              {valorRestante > 0 ? (venda.regraFrete === REGRA_FRETE_ATUAL ? "Falta receber" : "A receber") : "Saldo"} {dinheiro(valorRestante)}
            </span>
          </p>
        )}
        {!cancelada && baixado > 0 && <p className="text-[12px] tabular-nums text-sky-800">Saldo encerrado sem caixa {dinheiro(baixado)}</p>}
        {!cancelada && excedente > 0 && <p className="text-[12px] tabular-nums text-sky-800">Excedente {dinheiro(excedente)} (sem estorno automático)</p>}
      </div>

      <dl className="mt-3 grid grid-cols-3 gap-x-2 gap-y-2 sm:grid-cols-4 sm:gap-x-3">
        <Dado rotulo="Peso bruto" valor={kg(venda.pesoBruto)} />
        <Dado rotulo="Peso líquido" valor={kg(venda.pesoLiquido)} destaque="text-emerald-700" />
        <Dado rotulo="Desconto" valor={kg(venda.pesoDesconto)} destaque="text-amber-700" />
        <Dado rotulo="Frutas" valor={Number(venda.quantidadeFrutas ?? 0).toLocaleString("pt-BR")} />
        <Dado rotulo="Média" valor={`${Number(venda.mediaFruta ?? 0).toLocaleString("pt-BR", { maximumFractionDigits: 2 })} kg`} />
        <Dado rotulo="Preço/kg" valor={dinheiro(venda.precoMelancia)} />
        {venda.regraFrete === REGRA_FRETE_ATUAL && <>
          <Dado rotulo="Modalidade" valor={venda.modalidadeVenda === "VENDA_MAIS_FRETE" ? "+ Frete" : "Colocado"} />
          <Dado rotulo="Valor da venda" valor={dinheiro(composicaoRegraAtual(venda.modalidadeVenda === "VENDA_MAIS_FRETE" ? "VENDA_MAIS_FRETE" : "VENDA_COLOCADA", parseDecimal(venda.valorMelancia), frete, 0).valorVenda - Number(venda.descontoFinanceiro ?? 0))} />
        </>}
        {frete !== 0 && <Dado rotulo="Frete" valor={dinheiro(frete)} />}
        {adiantamento !== 0 && (
          <Dado
            rotulo={venda.icmsNoCalculo === false ? "Adiantamento (informado)" : "Adiantamento"}
            valor={dinheiro(adiantamento)}
          />
        )}
      </dl>

      <div className="mt-3 border-t border-[color:var(--border-soft)] pt-3">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 [&>*:last-child:nth-child(odd)]:col-span-2 sm:[&>*:last-child:nth-child(odd)]:col-span-1">
          <button
            type="button"
            disabled={!venda.id}
            onClick={() => onRomaneio(venda.id, venda.numeroRomaneio)}
            className={`${acaoClasse} border-emerald-200 bg-white text-emerald-800 hover:border-emerald-300 hover:bg-emerald-50`}
          >
            <FileText size={16} aria-hidden="true" />
            Romaneio
          </button>
          {podeReceber && (
            <button
              type="button"
              data-receber
              onClick={() => onReceber(t)}
              className={`${acaoClasse} border-emerald-700 bg-emerald-700 text-white hover:bg-emerald-800`}
            >
              <Wallet size={16} aria-hidden="true" />
              Receber
            </button>
          )}
          <OperacaoHistoricoAcoes
            variant="card"
            tipo="venda"
            id={venda.id}
            referencia={venda.numeroPedido ?? venda.id}
            cancelada={cancelada}
          />
        </div>
      </div>

      <button
        type="button"
        aria-expanded={detalhes}
        aria-controls={idDetalhes}
        onClick={() => setDetalhes((aberto) => !aberto)}
        className="mt-2 flex min-h-9 w-full items-center justify-between rounded-lg px-1 text-[12px] font-semibold text-[color:var(--muted)] focus-visible:outline-2 focus-visible:outline-emerald-700"
      >
        <span>
          Mais detalhes{pagamentos.length > 0 ? ` · ${pagamentos.length} pagamento(s)` : ""}
        </span>
        <ChevronDown size={16} aria-hidden="true" className={`transition-transform motion-reduce:transition-none ${detalhes ? "rotate-180" : ""}`} />
      </button>

      {detalhes && (
        <div id={idDetalhes} className="space-y-3 border-t border-[color:var(--border-soft)] pt-3">
          <dl className="grid grid-cols-2 gap-x-3 gap-y-2.5 sm:grid-cols-4">
            <Dado rotulo="Pedido" valor={venda.numeroPedido || "—"} />
            <Dado rotulo="Romaneio" valor={venda.numeroRomaneio || "—"} />
            <Dado rotulo="Caminhão" valor={venda.modeloCaminhao ? enumLabel(venda.modeloCaminhao) : "—"} />
            <Dado rotulo="Entrega" valor={venda.localEntrega || "—"} />
            <Dado rotulo="Pagamento da venda" valor={venda.statusPagamento ? enumLabel(venda.statusPagamento) : "—"} />
            <Dado rotulo="Registrada em" valor={venda.createdAt ? new Date(venda.createdAt).toLocaleDateString("pt-BR") : "—"} />
            {t.vencimento && <Dado rotulo="Vencimento" valor={formatOperationalDate(t.vencimento)} />}
            {t.formaPagamento && <Dado rotulo="Forma de pagamento" valor={enumLabel(t.formaPagamento)} />}
            {t.referencia && <Dado rotulo="Referência" valor={t.referencia} />}
          </dl>
          {t.descricao && <p className="break-words text-[12px] text-[color:var(--muted)]">{t.descricao}</p>}
          {venda.observacoes && (
            <div>
              <p className="mb-0.5 text-[11px] uppercase tracking-[0.12em] text-[color:var(--muted-soft)]">Observações</p>
              <p className="break-words text-[12px] leading-relaxed text-[color:var(--muted)]">{venda.observacoes}</p>
            </div>
          )}
          {pagamentos.length > 0 && (
            <div className="space-y-1.5 rounded-xl border border-emerald-100 bg-emerald-50/60 p-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-emerald-700">Pagamentos realizados</p>
              {pagamentos.map((pagamento, indice) => (
                <div key={`${pagamento.id || "pagamento"}-${indice}`} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-lg border border-emerald-100 bg-white/80 px-2.5 py-2">
                  <div>
                    <p className="text-[12px] font-medium text-emerald-700">{enumLabel(pagamento.formaPagamento)}</p>
                    <p className="text-[11px] text-[color:var(--muted-soft)]">
                      {pagamento.pagoEm ? new Date(pagamento.pagoEm).toLocaleDateString("pt-BR") : "Sem data"}
                    </p>
                  </div>
                  <div className="text-right tabular-nums">
                    <p className="text-[12px] font-semibold text-emerald-700">{dinheiro(pagamento.valor)}</p>
                    {parseDecimal(pagamento.valorRestanteApos) > 0 && (
                      <p className="text-[11px] text-amber-700">Restante {dinheiro(pagamento.valorRestanteApos)}</p>
                    )}
                  </div>
                  {pagamento.id && parseDecimal(pagamento.valor) > 0 && <BotaoComprovante pagamentoId={pagamento.id} descricao={dinheiro(pagamento.valor)} />}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </article>
  );
}
