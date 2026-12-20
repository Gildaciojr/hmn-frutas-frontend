"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, Truck } from "lucide-react";
import {
  buscarFreteDaVenda, cancelarPagamentoFrete, pagarFreteTransportador, type ResumoFrete,
} from "@/modules/vendas/services/frete-transportador.service";
import { operationalMessage } from "@/shared/utils/operational-message";

const brl = (valor: string | number) => Number(valor).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const FORMAS = [["PIX", "Pix"], ["TRANSFERENCIA", "Transferência"], ["DINHEIRO", "Dinheiro"], ["BOLETO", "Boleto"], ["CHEQUE", "Cheque"], ["OUTRO", "Outro"]] as const;
const novaChave = () => crypto.randomUUID();

/** Controle do frete pago pela HMN: custo previsto, pago, pendente, pagamentos e cancelamento (proprietário). */
export function SecaoFreteTransportador({ vendaId, admin, aoAlterar }: { vendaId: string; admin: boolean; aoAlterar?: () => void }) {
  const [resumo, setResumo] = useState<ResumoFrete | null>(null);
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [valor, setValor] = useState("");
  const [forma, setForma] = useState<string>("PIX");
  const [obs, setObs] = useState("");
  const [cancelando, setCancelando] = useState<string | null>(null);
  const [motivo, setMotivo] = useState("");
  const chavePagamento = useRef(novaChave());
  const instantePagamento = useRef(new Date().toISOString());
  const chaveEstorno = useRef(novaChave());

  const carregar = useCallback(async () => {
    try { setResumo(await buscarFreteDaVenda(vendaId)); setErro(""); } catch (e: unknown) { setErro(operationalMessage(e)); }
  }, [vendaId]);
  useEffect(() => { const t = setTimeout(() => void carregar(), 0); return () => clearTimeout(t); }, [carregar]);

  if (!resumo) return erro ? <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{erro}</p> : null;
  if (!resumo.aplicavel) return null;

  const pendente = Number(resumo.pendente);
  const valorNumero = Number(valor.replace(/\./g, "").replace(",", "."));
  const podePagar = resumo.statusVenda !== "CANCELADA" && pendente > 0;

  const pagar = async () => {
    if (!(valorNumero > 0) || valorNumero > pendente + 0.001) { setErro(`Informe um valor de até ${brl(pendente)}.`); return; }
    setOcupado(true); setErro("");
    try {
      setResumo(await pagarFreteTransportador(vendaId, { valor: valorNumero, formaPagamento: forma, pagoEm: instantePagamento.current, observacoes: obs.trim() || undefined }, chavePagamento.current));
      chavePagamento.current = novaChave(); instantePagamento.current = new Date().toISOString(); setValor(""); setObs(""); aoAlterar?.();
    } catch (e: unknown) { setErro(operationalMessage(e)); } finally { setOcupado(false); }
  };
  const cancelar = async (despesaId: string) => {
    if (!motivo.trim()) { setErro("Informe o motivo do cancelamento."); return; }
    setOcupado(true); setErro("");
    try {
      setResumo(await cancelarPagamentoFrete(vendaId, despesaId, motivo.trim(), chaveEstorno.current));
      chaveEstorno.current = novaChave(); setCancelando(null); setMotivo(""); aoAlterar?.();
    } catch (e: unknown) { setErro(operationalMessage(e)); } finally { setOcupado(false); }
  };

  return (
    <section aria-label="Controle do frete" data-testid="controle-frete" className="space-y-3 rounded-2xl border border-[color:var(--border-soft)] bg-white p-3">
      <h3 className="flex items-center gap-2 text-[15px] font-semibold"><Truck size={16} aria-hidden="true" /> Controle do frete</h3>
      <p className="break-words text-xs text-[color:var(--muted)]">Romaneio {resumo.romaneio ?? "—"}{resumo.documentoVenda && resumo.documentoVenda !== resumo.romaneio ? ` (doc. ${resumo.documentoVenda})` : ""}{resumo.cliente ? ` · ${resumo.cliente}` : ""}</p>
      <dl className="grid grid-cols-2 gap-2 text-sm">
        {Number(resumo.freteCobrado) > 0 && <div><dt className="text-[color:var(--muted)]">Frete cobrado do cliente</dt><dd className="font-semibold tabular-nums">{brl(resumo.freteCobrado)}</dd></div>}
        <div><dt className="text-[color:var(--muted)]">Custo previsto do transporte</dt><dd className="font-semibold tabular-nums">{brl(resumo.custoPrevisto)}</dd></div>
        <div><dt className="text-[color:var(--muted)]">Já pago ao transportador</dt><dd className="font-semibold tabular-nums">{brl(resumo.pago)}</dd></div>
        <div><dt className="text-[color:var(--muted)]">Ainda a pagar</dt><dd className="font-semibold tabular-nums">{brl(resumo.pendente)}</dd></div>
        {Number(resumo.freteCobrado) > 0 && <div className="col-span-2"><dt className="text-[color:var(--muted)]">Resultado previsto do transporte</dt><dd className="font-semibold tabular-nums">{brl(resumo.resultadoPrevisto)}</dd></div>}
      </dl>
      {resumo.inconsistencia && <p role="alert" className="flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900"><AlertTriangle size={16} aria-hidden="true" className="mt-0.5 shrink-0" />{resumo.inconsistencia}</p>}
      {podePagar && (
        <div className="space-y-2" aria-label="Registrar pagamento ao transportador">
          <label className="block text-xs font-semibold text-[color:var(--muted)]">Valor pago ao transportador
            <input aria-label="Valor pago ao transportador" inputMode="decimal" className="mt-1 h-11 w-full rounded-xl border border-[color:var(--border-soft)] px-3 text-sm tabular-nums" value={valor} placeholder={pendente.toLocaleString("pt-BR", { minimumFractionDigits: 2 })} onChange={(e) => setValor(e.target.value)} />
          </label>
          <label className="block text-xs font-semibold text-[color:var(--muted)]">Forma de pagamento
            <select aria-label="Forma de pagamento do frete" className="mt-1 h-11 w-full rounded-xl border border-[color:var(--border-soft)] bg-white px-3 text-sm" value={forma} onChange={(e) => setForma(e.target.value)}>{FORMAS.map(([v, r]) => <option key={v} value={v}>{r}</option>)}</select>
          </label>
          <label className="block text-xs font-semibold text-[color:var(--muted)]">Observação (opcional)
            <input aria-label="Observação do pagamento do frete" className="mt-1 h-11 w-full rounded-xl border border-[color:var(--border-soft)] px-3 text-sm" value={obs} onChange={(e) => setObs(e.target.value)} />
          </label>
          <button type="button" disabled={ocupado} onClick={() => void pagar()} className="min-h-11 w-full rounded-xl bg-emerald-700 px-3 text-sm font-semibold text-white disabled:opacity-60">Registrar pagamento do frete</button>
          <p className="text-xs text-[color:var(--muted)]">Só este registro gera saída de caixa. O custo previsto sozinho não movimenta o caixa.</p>
        </div>
      )}
      {resumo.statusVenda === "CANCELADA" && <p className="text-xs text-[color:var(--muted)]">Venda cancelada: os pagamentos já feitos continuam registrados e novos pagamentos não são aceitos.{Number(resumo.pendenteBloqueado) > 0 && ` Saldo de ${brl(resumo.pendenteBloqueado)} preservado e bloqueado para pagamento; regularize com o proprietário.`}</p>}
      {resumo.pagamentos.length > 0 && (
        <ul className="space-y-2" aria-label="Pagamentos ao transportador">
          {resumo.pagamentos.map((p) => (
            <li key={p.despesaId} className="rounded-xl bg-slate-50 p-2 text-sm">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className={`font-semibold tabular-nums ${p.estornado ? "line-through opacity-60" : ""}`}>{brl(p.valor)}</span>
                <span className="text-xs text-[color:var(--muted)]">{p.pagoEm ? new Date(p.pagoEm).toLocaleDateString("pt-BR") : ""} · {p.formaPagamento ?? ""}</span>
              </div>
              {p.estornado ? <p className="text-xs text-slate-600">Cancelado{p.estornadoPor ? ` por ${p.estornadoPor}` : ""}: {p.motivoEstorno}</p> : admin && (
                cancelando === p.despesaId ? (
                  <div className="mt-2 space-y-2">
                    <input aria-label="Motivo do cancelamento do pagamento" className="h-11 w-full rounded-xl border border-[color:var(--border-soft)] px-3 text-sm" placeholder="Motivo (obrigatório)" value={motivo} onChange={(e) => setMotivo(e.target.value)} />
                    <div className="flex gap-2">
                      <button type="button" disabled={ocupado} onClick={() => void cancelar(p.despesaId)} className="min-h-11 flex-1 rounded-xl bg-red-700 px-3 text-sm font-semibold text-white disabled:opacity-60">Confirmar cancelamento</button>
                      <button type="button" onClick={() => { setCancelando(null); setMotivo(""); }} className="min-h-11 rounded-xl border px-3 text-sm">Voltar</button>
                    </div>
                  </div>
                ) : <button type="button" onClick={() => setCancelando(p.despesaId)} className="mt-1 min-h-11 text-xs font-semibold text-red-700 underline">Cancelar este pagamento</button>
              )}
            </li>
          ))}
        </ul>
      )}
      {erro && <p role="alert" className="break-words rounded-xl bg-red-50 p-3 text-sm text-red-800">{erro}</p>}
    </section>
  );
}
