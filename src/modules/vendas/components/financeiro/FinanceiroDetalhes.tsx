"use client";

import { AcordoIndicacao } from "@/modules/acordos/AcordoIndicacao";
import { enumLabel, statusDoTitulo } from "@/shared/utils/enum-label";
import { useQuery } from "@tanstack/react-query";
import { createPortal } from "react-dom";
import { useModalFocus } from "@/shared/hooks/useModalFocus";
import { formatOperationalDate } from "@/shared/utils/report-period";
import { getPagamentosTransacao } from "../../services/financeiro.service";
import { useAdmin } from "@/modules/gestao/gestao-base";
import { BotaoComprovante } from "@/modules/comprovantes/BotaoComprovante";
import { HistoricoPagamentos } from "@/modules/estorno-pagamentos/HistoricoPagamentos";
import { SITUACAO_META, type Situacao, type TituloFinanceiro } from "./finance-list";

/** Somente exibição: valores, saldos e pagamentos exatamente como a API retorna. */

function moeda(valor: string | number | null | undefined): string {
  if (valor === null || valor === undefined || valor === "") return "—";
  return `R$ ${Number(valor).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`;
}

function data(valor: string | null | undefined): string {
  return valor ? formatOperationalDate(valor) : "—";
}

function Linha({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-1.5">
      <dt className="text-[color:var(--muted)]">{rotulo}</dt>
      <dd className="min-w-0 break-words text-right font-semibold tabular">{valor}</dd>
    </div>
  );
}

export function PagamentosDoTitulo({ transacaoId }: { transacaoId: string }) {
  const admin = useAdmin();
  const consulta = useQuery({ queryKey: ["transacao-pagamentos", transacaoId], queryFn: () => getPagamentosTransacao(transacaoId), staleTime: 0, enabled: !admin });
  // O proprietário vê o mesmo histórico com o cancelamento; os demais usuários mantêm a lista de leitura.
  if (admin) return <HistoricoPagamentos transacaoId={transacaoId} semFiltros compacto />;
  if (consulta.isLoading) return <p className="text-[12px] text-[color:var(--muted)]">Carregando pagamentos…</p>;
  if (consulta.isError) {
    return (
      <p role="alert" className="text-[12px] text-red-700">
        Histórico indisponível.{" "}
        <button type="button" onClick={() => void consulta.refetch()} className="min-h-[44px] underline">
          Tentar novamente
        </button>
      </p>
    );
  }
  const pagamentos = consulta.data ?? [];
  if (pagamentos.length === 0) return <p className="text-[12px] text-[color:var(--muted)]">Nenhum pagamento registrado.</p>;
  return (
    <ul className="divide-y divide-[color:var(--border-soft)] text-[13px]">
      {pagamentos.map((pagamento) => (
        <li key={pagamento.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-1.5">
          <span>
            {data(pagamento.pagoEm ?? pagamento.createdAt)} · {Number(pagamento.valor) < 0 ? "Estorno" : enumLabel(pagamento.formaPagamento)}
          </span>
          <span className="font-semibold tabular">{moeda(pagamento.valor)}</span>
          {Number(pagamento.valor) > 0 && <BotaoComprovante pagamentoId={pagamento.id} descricao={moeda(pagamento.valor)} />}
        </li>
      ))}
    </ul>
  );
}

export function TitulosFinanceiros({ titulos }: { titulos: readonly TituloFinanceiro[] }) {
  if (titulos.length === 0) return <p className="text-sm text-[color:var(--muted)]">Nenhum título financeiro vinculado.</p>;
  return (
    <div className="space-y-3">
      {titulos.map((titulo) => (
        <section key={titulo.id} className="rounded-xl border border-[color:var(--border-soft)] p-3">
          <h4 className="text-[13px] font-semibold">{titulo.descricao ?? "Título"}</h4>
          <AcordoIndicacao id={titulo.acordoReferenciaId ?? titulo.substituidaPorAcordoId} situacao={titulo.situacaoAcordo} />
          <dl className="text-[13px]">
            <Linha rotulo="Valor original" valor={moeda(titulo.valor)} />
            <Linha rotulo="Valor pago" valor={moeda(titulo.valorPago)} />
            <Linha rotulo="Saldo restante" valor={moeda(titulo.valorRestante)} />
            <Linha rotulo="Vencimento" valor={data(titulo.vencimento)} />
            <Linha rotulo="Situação" valor={enumLabel(statusDoTitulo(titulo))} />
          </dl>
          <h5 className="mt-2 text-[11px] font-semibold uppercase tracking-[0.06em] text-[color:var(--muted)]">Histórico de pagamentos</h5>
          <PagamentosDoTitulo transacaoId={titulo.id} />
        </section>
      ))}
    </div>
  );
}

export function FinanceiroDetalhesModal({
  titulo,
  identificacao,
  situacoes,
  titulos,
  onClose,
  onDocumento,
}: {
  titulo: string;
  identificacao: readonly (readonly [string, string])[];
  situacoes: readonly Situacao[];
  titulos: readonly TituloFinanceiro[];
  onClose: () => void;
  onDocumento?: () => void;
}) {
  const ref = useModalFocus(true, onClose);
  if (typeof document === "undefined") return null;
  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/40 sm:items-center sm:p-4" onClick={onClose}>
      <div ref={ref} role="dialog" aria-modal="true" aria-label={titulo} tabIndex={-1} onClick={(event) => event.stopPropagation()} className="flex max-h-[92dvh] w-full max-w-lg flex-col rounded-t-[20px] bg-white sm:rounded-[20px]">
        <header className="flex items-start justify-between gap-3 border-b border-[color:var(--border-soft)] p-4">
          <div className="min-w-0">
            <h3 className="break-words text-base font-semibold">{titulo}</h3>
            <div className="mt-1 flex flex-wrap gap-1.5">
              {situacoes.map((situacao) => (
                <span key={situacao} className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${SITUACAO_META[situacao].className}`}>
                  {SITUACAO_META[situacao].label}
                </span>
              ))}
            </div>
          </div>
          <button type="button" onClick={onClose} className="min-h-[44px] shrink-0 rounded-xl border border-[color:var(--border-strong)] px-3 text-sm font-semibold">
            Fechar
          </button>
        </header>
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
          <dl className="divide-y divide-[color:var(--border-soft)] text-[13.5px]">
            {identificacao.map(([rotulo, valor]) => (
              <Linha key={rotulo} rotulo={rotulo} valor={valor} />
            ))}
          </dl>
          <TitulosFinanceiros titulos={titulos} />
        </div>
        {onDocumento && (
          <footer className="border-t border-[color:var(--border-soft)] p-3 pb-[calc(12px+var(--safe-bottom))]">
            <button type="button" onClick={onDocumento} className="min-h-[44px] w-full rounded-[var(--radius-md)] bg-[color:var(--brand)] text-sm font-semibold text-white">
              Romaneio
            </button>
          </footer>
        )}
      </div>
    </div>,
    document.body,
  );
}
