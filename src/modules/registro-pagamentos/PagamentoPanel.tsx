"use client";

import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, ArrowLeft, CheckCircle2, FileText, LoaderCircle } from "lucide-react";

import { StatusBadge } from "@/shared/components/StatusBadge";
import { RomaneioModal } from "@/shared/components/RomaneioModal";
import { useModalFocus } from "@/shared/hooks/useModalFocus";
import { enumLabel, statusDoTitulo } from "@/shared/utils/enum-label";
import { normalizeMoneyEdit, parseMoneyInput } from "@/shared/utils/money-input";
import { operationalMessage } from "@/shared/utils/operational-message";
import { localPaymentDateTime } from "@/shared/utils/payment-time";
import { paymentSnapshot, subscribePayments, displayPaymentNote } from "@/shared/utils/payment-recovery";
import { centavos, reais } from "@/modules/acordos/acordos";
import {
  atualizarAposPagamento,
  getTituloDetalhe,
  lerResultadoPagamento,
  registrarPagamentoTitulo,
  type FormaPagamento,
  type ModoRegistro,
  type TituloFinanceiro,
} from "./registro-pagamentos.service";
import { BotaoComprovante } from "@/modules/comprovantes/BotaoComprovante";
import { ComprovanteRegistrado } from "@/modules/comprovantes/ComprovanteRegistrado";
import { pagamentoRegistradoId } from "@/modules/comprovantes/comprovantes.service";
import { bloqueioDoTitulo, nomeParticipante, type OperacaoView } from "./operacoes";

const FORMAS: readonly FormaPagamento[] = ["PIX", "DINHEIRO", "TRANSFERENCIA", "CHEQUE", "BOLETO", "CARTAO", "PROMISSORIA", "OUTRO"];
const FORMA_PADRAO: FormaPagamento = "PIX";
const control =
  "h-11 w-full min-w-0 rounded-xl border border-[color:var(--border-strong)] bg-white px-3 text-base outline-none focus:ring-2 focus:ring-emerald-600 sm:text-sm";

const assinatura = (t: TituloFinanceiro) =>
  [t.valorRestante, t.valorPago, t.statusFinanceiro, t.revisao ?? "", t.updatedAt, t.acordoOrigemId ?? "", t.substituidaPorAcordoId ?? ""].join("|");

const formatarData = (valor: string) => (valor ? valor.split("-").reverse().join("/") : "—");

interface Revisao {
  cents: number;
  forma: FormaPagamento;
  pagoEm: string;
  obs: string;
  saldoAntes: number;
}

interface Sucesso {
  cents: number;
  restante: number | null;
  status: string | null;
  pagamentoId: string | null;
}

export function PagamentoPanel({
  operacao,
  modo,
  onVoltar,
  onDirtyChange,
}: {
  operacao: OperacaoView;
  modo: ModoRegistro;
  onVoltar: () => void;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const id = operacao.titulo.id;
  const chave = useMemo(() => ["registro-pagamentos", "detalhe", id] as const, [id]);
  const detalhe = useQuery({ queryKey: chave, queryFn: () => getTituloDetalhe(id), staleTime: 0, refetchOnWindowFocus: false, retry: 1 });
  const atual = detalhe.data?.transacao ?? operacao.titulo;
  const saldo = centavos(atual.valorRestante);
  const bloqueio = bloqueioDoTitulo(atual);
  const receber = modo === "RECEBER";
  const verbo = receber ? "recebimento" : "pagamento";

  const [tipoValor, setTipoValor] = useState<"INTEGRAL" | "PARCIAL">("INTEGRAL");
  const [valorTxt, setValorTxt] = useState("");
  const [forma, setForma] = useState<FormaPagamento>(FORMA_PADRAO);
  const [pagoEm, setPagoEm] = useState(() => localPaymentDateTime().slice(0, 16));
  const [obs, setObs] = useState("");
  const [revisao, setRevisao] = useState<Revisao | null>(null);
  const [verificando, setVerificando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [aviso, setAviso] = useState("");
  const [erro, setErro] = useState("");
  const [sucesso, setSucesso] = useState<Sucesso | null>(null);
  const [comprovante, setComprovante] = useState(false);
  const travado = useRef(false);
  const pendente = useSyncExternalStore(subscribePayments, paymentSnapshot, () => "");
  const idValor = useId();

  const dirty = !sucesso && (tipoValor === "PARCIAL" || valorTxt !== "" || obs.trim() !== "" || forma !== FORMA_PADRAO);
  useEffect(() => {
    onDirtyChange(dirty);
  }, [dirty, onDirtyChange]);
  useEffect(() => () => onDirtyChange(false), [onDirtyChange]);

  const informado = valorTxt ? parseMoneyInput(valorTxt) : null;
  const cents = tipoValor === "INTEGRAL" ? saldo : informado === null ? null : Math.round(informado * 100);
  let erroValor = "";
  if (tipoValor === "PARCIAL" && valorTxt) {
    if (cents === null || !Number.isFinite(cents)) erroValor = "Valor inválido.";
    else if (cents <= 0) erroValor = "Informe um valor maior que zero.";
    else if (cents > saldo) erroValor = `Valor acima do saldo em aberto (${reais(saldo / 100)}).`;
  }
  const valido = bloqueio === null && cents !== null && Number.isFinite(cents) && cents > 0 && cents <= saldo && !erroValor && pagoEm !== "";
  const restantePrevisto = cents !== null && Number.isFinite(cents) ? Math.max(saldo - cents, 0) : saldo;

  /** Consulta o estado financeiro atual; retorna false quando saldo/versão mudaram desde a tela. */
  async function conferir(): Promise<boolean> {
    const visto = assinatura(atual);
    const novo = await queryClient.fetchQuery({ queryKey: chave, queryFn: () => getTituloDetalhe(id), staleTime: 0 });
    if (assinatura(novo.transacao) === visto) return true;
    const b = bloqueioDoTitulo(novo.transacao);
    setAviso(
      b
        ? "O estado financeiro deste título mudou e ele não aceita mais pagamento."
        : `O saldo foi atualizado para ${reais(novo.transacao.valorRestante)}. Revise o valor e confirme novamente.`,
    );
    return false;
  }

  async function revisar() {
    if (!valido || cents === null || travado.current) return;
    travado.current = true;
    setVerificando(true);
    setAviso("");
    setErro("");
    try {
      if (await conferir()) setRevisao({ cents, forma, pagoEm, obs: obs.trim(), saldoAntes: saldo });
    } catch (e: unknown) {
      setErro(operationalMessage(e));
    } finally {
      travado.current = false;
      setVerificando(false);
    }
  }

  async function confirmar() {
    if (!revisao || travado.current) return;
    travado.current = true;
    setEnviando(true);
    setErro("");
    try {
      if (!(await conferir())) {
        setRevisao(null);
        return;
      }
      const instante = new Date(revisao.pagoEm);
      const retorno = await registrarPagamentoTitulo(id, {
        valor: revisao.cents / 100,
        formaPagamento: revisao.forma,
        ...(Number.isNaN(instante.getTime()) ? {} : { pagoEm: instante.toISOString() }),
        ...(revisao.obs ? { observacoes: revisao.obs } : {}),
      });
      const lido = lerResultadoPagamento(retorno);
      setSucesso({ cents: revisao.cents, restante: lido ? Math.round(lido.valorRestante * 100) : null, status: lido?.statusFinanceiro ?? null, pagamentoId: pagamentoRegistradoId(retorno) });
      setRevisao(null);
      setValorTxt("");
      setObs("");
      await atualizarAposPagamento(queryClient);
    } catch (e: unknown) {
      setRevisao(null);
      const base = operationalMessage(e);
      setErro(
        paymentSnapshot()
          ? `${base} O resultado pode estar incerto: não reenvie. Use "Conferir no histórico" no aviso acima antes de registrar novamente.`
          : base,
      );
    } finally {
      travado.current = false;
      setEnviando(false);
    }
  }

  const venda = atual.venda ?? operacao.titulo.venda ?? null;
  const compra = atual.compra ?? operacao.titulo.compra ?? null;
  const pagamentos = detalhe.data?.pagamentos ?? [];
  const veiculo = [operacao.placa && operacao.placa.toUpperCase(), venda?.modeloCaminhao ?? compra?.modeloCaminhao, operacao.motorista].filter(Boolean).join(" · ");
  const totalOperacao = venda?.valorTotal ?? compra?.valorTotal;
  const status = statusDoTitulo(atual);

  return (
    <section aria-label="Operação selecionada" className="min-w-0 space-y-3 rounded-2xl border border-[color:var(--border-soft)] bg-white p-3 sm:p-4">
      <header className="flex items-start justify-between gap-2">
        <button type="button" onClick={onVoltar} className="inline-flex min-h-11 items-center gap-1 rounded-xl px-2 text-sm font-semibold text-[color:var(--brand)] lg:hidden">
          <ArrowLeft size={16} aria-hidden="true" /> Resultados
        </button>
        <div className="ml-auto"><StatusBadge value={status} /></div>
      </header>

      <div className="min-w-0">
        <h2 className="break-words text-base font-semibold leading-tight">{operacao.participante}</h2>
        <p className="mt-0.5 text-sm text-[color:var(--muted)]">
          {operacao.kind === "VENDA" ? "Venda" : operacao.kind === "COMPRA" ? "Compra" : "Título"} · {operacao.identificador}
          {operacao.tituloTotal > 1 ? ` · título ${operacao.tituloIndice} de ${operacao.tituloTotal}` : ""}
        </p>
        {(veiculo || operacao.data) && (
          <p className="mt-0.5 text-xs text-[color:var(--muted)]">
            {veiculo}{veiculo && operacao.data ? " · " : ""}{operacao.data ? formatarData(operacao.data) : ""}
            {atual.vencimento ? ` · vence ${new Date(atual.vencimento).toLocaleDateString("pt-BR", { timeZone: "UTC" })}` : ""}
          </p>
        )}
      </div>

      <dl className="grid grid-cols-3 gap-2 text-xs">
        <div className="min-w-0 rounded-xl bg-[color:var(--surface-200)] p-2">
          <dt className="text-[color:var(--muted)]">Valor do título</dt>
          <dd className="mt-0.5 break-words text-sm font-semibold tabular-nums">{reais(atual.valor)}</dd>
        </div>
        <div className="min-w-0 rounded-xl bg-[color:var(--surface-200)] p-2">
          <dt className="text-[color:var(--muted)]">{receber ? "Recebido" : "Pago"}</dt>
          <dd className="mt-0.5 break-words text-sm font-semibold tabular-nums">{reais(atual.valorPago)}</dd>
        </div>
        <div className="min-w-0 rounded-xl border border-emerald-200 bg-emerald-50 p-2">
          <dt className="text-emerald-900">Saldo em aberto</dt>
          <dd className="mt-0.5 break-words text-base font-bold tabular-nums text-emerald-900">{reais(saldo / 100)}</dd>
        </div>
      </dl>
      {totalOperacao !== undefined && centavos(totalOperacao) !== centavos(atual.valor) && (
        <p className="text-xs text-[color:var(--muted)]">Total da operação: <span className="tabular-nums">{reais(totalOperacao)}</span> (este título cobre parte do total).</p>
      )}
      {detalhe.isFetching && !detalhe.data && <p className="flex items-center gap-2 text-xs text-[color:var(--muted)]" role="status"><LoaderCircle size={14} className="animate-spin" aria-hidden="true" /> Conferindo o saldo atual…</p>}
      {detalhe.isError && <p role="alert" className="rounded-xl bg-red-50 p-2 text-xs text-red-800">Não foi possível conferir o saldo atual. <button type="button" className="font-semibold underline" onClick={() => void detalhe.refetch()}>Tentar novamente</button></p>}

      {(venda || compra) && (
        <button type="button" onClick={() => setComprovante(true)} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[color:var(--border-strong)] bg-white px-3 text-sm font-semibold">
          <FileText size={16} aria-hidden="true" /> Visualizar comprovante de carga
        </button>
      )}

      {aviso && <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-2 text-sm text-amber-950">{aviso}</p>}
      {erro && <p role="alert" className="rounded-xl bg-red-50 p-2 text-sm text-red-800">{erro}</p>}

      {sucesso ? (
        <div className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-950">
          <p role="status" className="flex items-center gap-2 font-semibold"><CheckCircle2 size={18} aria-hidden="true" /> {receber ? "Recebimento" : "Pagamento"} registrado</p>
          <p className="tabular-nums">Valor registrado: <strong>{reais(sucesso.cents / 100)}</strong></p>
          <p>Situação: <strong>{sucesso.status ? enumLabel(sucesso.status) : enumLabel(statusDoTitulo(atual))}</strong> · Saldo restante: <strong className="tabular-nums">{reais((sucesso.restante ?? saldo) / 100)}</strong></p>
          {sucesso.pagamentoId && <ComprovanteRegistrado key={sucesso.pagamentoId} pagamentoId={sucesso.pagamentoId} />}
          <button type="button" onClick={onVoltar} className="min-h-11 rounded-xl border border-[color:var(--border-strong)] bg-white px-4 text-sm font-semibold">Registrar outro {receber ? "recebimento" : "pagamento"}</button>
        </div>
      ) : bloqueio ? (
        <div role="note" className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm">
          {bloqueio === "ACORDO" && (<>
            <p className="font-semibold">Título vinculado a acordo financeiro.</p>
            <p className="text-xs text-[color:var(--muted)]">O pagamento individual não é permitido; use o fluxo de acordos para quitar o saldo.</p>
            <Link href="/financeiro" className="inline-flex min-h-11 items-center rounded-xl border border-[color:var(--border-strong)] bg-white px-3 font-semibold">Abrir Financeiro › Acordos</Link>
          </>)}
          {bloqueio === "QUITADO" && <p className="font-semibold">Título quitado: não recebe nova baixa.</p>}
          {bloqueio === "CANCELADO" && <p className="font-semibold">Título cancelado: não recebe pagamento.</p>}
          {bloqueio === "BAIXADO" && <p className="font-semibold">Saldo encerrado: não há valor pendente a receber ou pagar.</p>}
        </div>
      ) : (
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); void revisar(); }}>
          <fieldset className="grid grid-cols-2 gap-2">
            <legend className="sr-only">Quanto {receber ? "receber" : "pagar"}</legend>
            {([["INTEGRAL", "Quitar saldo integral"], ["PARCIAL", "Informar outro valor"]] as const).map(([v, rotulo]) => (
              <button key={v} type="button" aria-pressed={tipoValor === v} onClick={() => { setTipoValor(v); setValorTxt(""); setAviso(""); }}
                className={`min-h-11 rounded-xl border px-2 text-sm font-semibold ${tipoValor === v ? "border-[color:var(--brand)] bg-[color:var(--brand-soft)] text-[color:var(--brand)]" : "border-[color:var(--border-strong)] bg-white"}`}>
                {rotulo}
              </button>
            ))}
          </fieldset>

          {tipoValor === "INTEGRAL" ? (
            <p className="text-sm tabular-nums">Valor a {receber ? "receber" : "pagar"}: <strong>{reais(saldo / 100)}</strong></p>
          ) : (
            <div>
              <label htmlFor={idValor} className="text-xs font-medium text-[color:var(--muted)]">Valor a {receber ? "receber" : "pagar"} (R$)</label>
              <input id={idValor} inputMode="numeric" autoComplete="off" placeholder="0,00" aria-invalid={Boolean(erroValor)} aria-describedby={erroValor ? `${idValor}-erro` : undefined}
                value={informado === null || Number.isNaN(informado) ? valorTxt : informado.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                onChange={(e) => { setValorTxt(normalizeMoneyEdit(e.target.value, valorTxt, e.nativeEvent)); setAviso(""); }}
                className={`${control} mt-1 tabular-nums`} />
              {erroValor && <p id={`${idValor}-erro`} role="alert" className="mt-1 text-xs text-red-700">{erroValor}</p>}
            </div>
          )}

          <div className="grid gap-3 min-[400px]:grid-cols-2">
            <label className="block text-xs font-medium text-[color:var(--muted)]">Forma de pagamento
              <select value={forma} onChange={(e) => { const v = FORMAS.find((f) => f === e.target.value); if (v) setForma(v); }} className={`${control} mt-1`}>
                {FORMAS.map((f) => <option key={f} value={f}>{enumLabel(f)}</option>)}
              </select>
            </label>
            <label className="block text-xs font-medium text-[color:var(--muted)]">Data do pagamento
              <input type="datetime-local" value={pagoEm} max={localPaymentDateTime().slice(0, 16)} onChange={(e) => setPagoEm(e.target.value)} className={`${control} mt-1`} />
            </label>
          </div>
          <label className="block text-xs font-medium text-[color:var(--muted)]">Observações (opcional)
            <textarea value={obs} maxLength={1500} rows={2} onChange={(e) => setObs(e.target.value)} className={`${control} mt-1 h-auto py-2`} />
          </label>

          <p className="text-sm tabular-nums text-[color:var(--muted)]">Saldo restante previsto: <strong className="text-[color:var(--foreground)]">{reais(restantePrevisto / 100)}</strong></p>
          {pendente && <p role="status" className="text-xs text-amber-900">Há um pagamento aguardando conferência. Conclua a conferência antes de registrar outro.</p>}
          <button type="submit" disabled={!valido || verificando || enviando || Boolean(pendente)} className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[color:var(--brand)] px-4 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50">
            {verificando && <LoaderCircle size={16} className="animate-spin" aria-hidden="true" />}
            {verificando ? "Conferindo saldo…" : `Revisar ${verbo}`}
          </button>
        </form>
      )}

      {pagamentos.length > 0 && (
        <details className="rounded-xl border border-[color:var(--border-soft)] p-2 text-sm">
          <summary className="min-h-9 cursor-pointer font-semibold">Histórico do título ({pagamentos.length})</summary>
          <ul className="mt-2 space-y-1 text-xs">
            {pagamentos.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-x-2 tabular-nums">
                <span>{p.pagoEm ? new Date(p.pagoEm).toLocaleDateString("pt-BR") : "—"} · {enumLabel(p.formaPagamento)}</span>
                <strong>{reais(p.valor)}</strong>
                {displayPaymentNote(p.observacoes) && <span className="basis-full text-[color:var(--muted)]">{displayPaymentNote(p.observacoes)}</span>}
                {Number(p.valor) > 0 && <BotaoComprovante pagamentoId={p.id} descricao={reais(p.valor)} />}
              </li>
            ))}
          </ul>
        </details>
      )}

      {revisao && (
        <ConfirmacaoModal
          titulo={receber ? "Confirmar recebimento" : "Confirmar pagamento"}
          enviando={enviando}
          onCancelar={() => setRevisao(null)}
          onConfirmar={() => void confirmar()}
          linhas={[
            [receber ? "Cliente" : "Fornecedor", operacao.participante],
            ["Operação", `${operacao.kind === "VENDA" ? "Venda" : operacao.kind === "COMPRA" ? "Compra" : "Título"} · ${operacao.identificador}`],
            ["Valor", reais(revisao.cents / 100)],
            ["Forma", enumLabel(revisao.forma)],
            ["Saldo restante", reais(Math.max(revisao.saldoAntes - revisao.cents, 0) / 100)],
          ]}
        />
      )}

      {comprovante && (venda || compra) && (
        venda ? (
          <RomaneioModal key={`${venda.id}-${venda.updatedAt}`} documentUrl={`/romaneios/venda/${venda.id}/pdf`} filename={`romaneio-${venda.id}.pdf`}
            title={`Romaneio de venda ${venda.numeroRomaneio ?? venda.id}`} destinatarioNome={nomeParticipante(atual.cliente) || venda.clienteNomeSnapshot || operacao.participante}
            destinatarioTelefone={venda.telefone?.trim() || atual.cliente?.telefone} contexto="VENDA" onClose={() => setComprovante(false)} />
        ) : compra ? (
          <RomaneioModal key={`${compra.id}-${compra.updatedAt}`} documentUrl={`/romaneios/compra/${compra.id}/pdf`} filename={`romaneio-compra-${compra.id}.pdf`}
            title={`Romaneio de compra ${compra.numeroFolha ?? compra.id}`} destinatarioNome={operacao.participante}
            destinatarioTelefone={atual.fornecedor?.telefone} contexto="COMPRA" onClose={() => setComprovante(false)} />
        ) : null
      )}
    </section>
  );
}

function ConfirmacaoModal({
  titulo, linhas, enviando, onCancelar, onConfirmar,
}: {
  titulo: string;
  linhas: readonly (readonly [string, string])[];
  enviando: boolean;
  onCancelar: () => void;
  onConfirmar: () => void;
}) {
  const ref = useModalFocus(true, () => { if (!enviando) onCancelar(); });
  const tituloId = useId();
  if (typeof document === "undefined") return null;
  return createPortal(
    <div className="fixed inset-0 z-[330] flex items-end justify-center bg-black/50 sm:items-center sm:p-4">
      <div ref={ref} role="dialog" aria-modal="true" aria-labelledby={tituloId} tabIndex={-1}
        className="max-h-[100dvh] w-full max-w-md overflow-y-auto rounded-t-2xl bg-white p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-xl outline-none sm:rounded-2xl">
        <h2 id={tituloId} className="text-base font-semibold">{titulo}</h2>
        <dl className="mt-3 space-y-2 text-sm">
          {linhas.map(([rotulo, valor]) => (
            <div key={rotulo} className="flex justify-between gap-3">
              <dt className="shrink-0 text-[color:var(--muted)]">{rotulo}</dt>
              <dd className="min-w-0 break-words text-right font-semibold tabular-nums">{valor}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 flex items-start gap-2 text-xs text-[color:var(--muted)]"><AlertTriangle size={14} className="mt-0.5 shrink-0" aria-hidden="true" /> O registro só é concluído após a confirmação do sistema financeiro.</p>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <button type="button" disabled={enviando} onClick={onCancelar} className="min-h-12 rounded-xl border border-[color:var(--border-strong)] bg-white text-sm font-semibold disabled:opacity-50">Voltar</button>
          <button type="button" disabled={enviando} onClick={onConfirmar} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[color:var(--brand)] text-sm font-semibold text-white disabled:opacity-60">
            {enviando && <LoaderCircle size={16} className="animate-spin" aria-hidden="true" />}
            {enviando ? "Enviando…" : titulo}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
