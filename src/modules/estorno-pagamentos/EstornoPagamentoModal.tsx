"use client";

import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, Info } from "lucide-react";
import { Modal, button } from "@/modules/gestao/gestao-base";
import { operationalMessage } from "@/shared/utils/operational-message";
import { BotaoComprovante } from "@/modules/comprovantes/BotaoComprovante";
import { recusaDefinitiva } from "@/shared/utils/payment-recovery";
import { enumLabel } from "@/shared/utils/enum-label";
import {
  atualizarAposEstorno,
  consultarEstorno,
  descartarChave,
  enviarEstorno,
  guardarChave,
  lerChavePendente,
  simularEstorno,
  type OperacaoEstorno,
  type ResumoEstorno,
  type TipoPagamento,
} from "./estorno-pagamentos.service";

const MOTIVO_MINIMO = 5;
const reais = (valor: string | number) => Number(valor).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const situacao = (status: string) => enumLabel(status === "PAGO" ? "PAGO" : status);

function Mudanca({ rotulo, antes, depois }: { rotulo: string; antes: string; depois: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-1 text-[13px]">
      <dt className="text-[color:var(--muted)]">{rotulo}</dt>
      <dd className="min-w-0 text-right tabular-nums">
        <span className="text-[color:var(--muted)]">{antes}</span>
        <span aria-hidden="true"> → </span>
        <span className="sr-only"> para </span>
        <strong>{depois}</strong>
      </dd>
    </div>
  );
}

function Itens({ resumo, tipo, concluido = false }: { resumo: ResumoEstorno; tipo: TipoPagamento; concluido?: boolean }) {
  const recebimento = tipo === "ENTRADA";
  return (
    <ul className="space-y-3">
      {resumo.itens.map((item) => (
        <li key={item.pagamentoId} className="rounded-xl border border-[color:var(--border-soft)] p-3">
          <p className="flex flex-wrap items-baseline justify-between gap-2 text-sm font-semibold">
            <span className="break-words">{item.pessoaNome && resumo.itens.some((outro) => outro.pessoaId !== item.pessoaId) ? `${item.pessoaNome} · ` : ""}{item.documento}</span>
            <span className="tabular-nums">{reais(item.valor)}</span>
          </p>
          <dl className="mt-1 divide-y divide-[color:var(--border-soft)]">
            <Mudanca rotulo={recebimento ? "Valor recebido" : "Valor pago"} antes={reais(item.pagoAntes)} depois={reais(item.pagoDepois)} />
            <Mudanca rotulo="Saldo pendente" antes={reais(item.saldoAntes)} depois={reais(item.saldoDepois)} />
            <Mudanca rotulo="Situação" antes={situacao(item.statusAntes)} depois={situacao(item.statusDepois)} />
          </dl>
          {Number(item.saldoEncerrado) > 0 && (
            <p className="mt-2 rounded-lg bg-amber-50 p-2 text-xs text-amber-900">
              Esta operação teve {reais(item.saldoEncerrado)} de saldo encerrado sem caixa. Esse valor continua encerrado; só o que {recebimento ? "foi recebido" : "foi pago"} neste lançamento volta a ficar em aberto.
            </p>
          )}
          {concluido && (
            <div className="mt-2">
              <BotaoComprovante pagamentoId={item.pagamentoId} documento="ESTORNO" rotulo="Documento do estorno" descricao={item.documento} />
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}

/** Confirmação do cancelamento: mostra o efeito exato antes de gravar e exige o motivo. */
export function EstornoPagamentoModal({ ids, tipo, onClose }: { ids: string[]; tipo: TipoPagamento; onClose: () => void }) {
  const queryClient = useQueryClient();
  const recebimento = tipo === "ENTRADA";
  const nome = recebimento ? "recebimento" : "pagamento";
  const plural = ids.length > 1;
  const titulo = plural ? `Cancelar ${ids.length} ${recebimento ? "recebimentos" : "pagamentos"}` : `Cancelar ${nome}`;
  const pendente = lerChavePendente(ids);
  const [motivo, setMotivo] = useState(pendente?.motivo ?? "");
  const [enviando, setEnviando] = useState(false);
  const [incerto, setIncerto] = useState(pendente !== null);
  const [erro, setErro] = useState("");
  const [feito, setFeito] = useState<OperacaoEstorno | null>(null);
  const travado = useRef(false);

  const previa = useQuery({
    queryKey: ["pagamentos-historico", "simulacao", [...ids].sort().join(",")],
    queryFn: () => simularEstorno(ids),
    staleTime: 0,
    retry: false,
    enabled: feito === null,
  });

  useEffect(() => {
    if (feito) void atualizarAposEstorno(queryClient);
  }, [feito, queryClient]);

  async function concluir(operacao: OperacaoEstorno) {
    descartarChave(ids);
    setIncerto(false);
    setFeito(operacao);
    await atualizarAposEstorno(queryClient);
  }

  async function confirmar() {
    if (travado.current || motivo.trim().length < MOTIVO_MINIMO) return;
    travado.current = true;
    setEnviando(true);
    setErro("");
    const existente = lerChavePendente(ids);
    const chave = existente?.chave ?? crypto.randomUUID();
    if (!existente) guardarChave(ids, { chave, motivo: motivo.trim() });
    try {
      await concluir(await enviarEstorno(ids, existente?.motivo ?? motivo.trim(), chave));
    } catch (causa: unknown) {
      if (recusaDefinitiva(causa)) {
        descartarChave(ids);
        setIncerto(false);
      } else setIncerto(true);
      setErro(operationalMessage(causa));
      await atualizarAposEstorno(queryClient);
    } finally {
      travado.current = false;
      setEnviando(false);
    }
  }

  async function conferir() {
    const guardada = lerChavePendente(ids);
    if (!guardada || travado.current) return;
    travado.current = true;
    setEnviando(true);
    setErro("");
    try {
      const operacao = await consultarEstorno(guardada.chave);
      if (operacao) await concluir(operacao);
      else setErro("O cancelamento não foi registrado. Você pode tentar novamente com segurança.");
    } catch (causa: unknown) {
      setErro(operationalMessage(causa));
    } finally {
      travado.current = false;
      setEnviando(false);
    }
  }

  return (
    <Modal titulo={titulo} onClose={onClose} busy={enviando}>
      {feito ? (
        <div className="space-y-4">
          <p role="status" className="flex items-start gap-2 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900">
            <CheckCircle2 size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
            <span>
              {plural ? `${feito.itens.length} lançamentos cancelados` : `${recebimento ? "Recebimento" : "Pagamento"} cancelado`} ({reais(feito.total)}). Os saldos já foram atualizados.
            </span>
          </p>
          <Itens resumo={feito} tipo={tipo} concluido />
          <button type="button" className="inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-[color:var(--brand)] px-3 text-sm font-semibold text-white" onClick={onClose}>
            Concluir
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          <p className="flex items-start gap-2 rounded-xl bg-sky-50 p-3 text-[13px] text-sky-900">
            <Info size={17} className="mt-0.5 shrink-0" aria-hidden="true" />
            <span>
              Este cancelamento corrige o registro no sistema: o {nome} deixa de valer e o saldo volta a ficar em aberto. Ele <strong>não devolve dinheiro</strong>. Se houve devolução real, ela deve ser feita pelo banco ou PIX, fora do sistema. O histórico e a auditoria são preservados e nenhuma outra carga é alterada.
            </span>
          </p>
          {previa.isPending && <p role="status" className="text-sm text-[color:var(--muted)]">Calculando o efeito do cancelamento…</p>}
          {previa.isError && (
            <p role="alert" className="flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
              <AlertTriangle size={17} className="mt-0.5 shrink-0" aria-hidden="true" />
              <span>{operationalMessage(previa.error)}</span>
            </p>
          )}
          {previa.data && (
            <>
              <p className="text-sm">
                {previa.data.contraparte} · total a cancelar <strong className="tabular-nums">{reais(previa.data.total)}</strong>
              </p>
              <Itens resumo={previa.data} tipo={tipo} />
            </>
          )}
          <label className="block text-sm font-semibold">
            Motivo do cancelamento (obrigatório)
            <textarea
              value={motivo}
              onChange={(evento) => setMotivo(evento.target.value)}
              disabled={enviando || incerto}
              rows={3}
              maxLength={500}
              className="mt-1 w-full rounded-xl border border-[color:var(--border-strong)] bg-white p-3 text-[15px] font-normal disabled:bg-slate-50"
              placeholder="Ex.: valor lançado por engano"
            />
          </label>
          {erro && (
            <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">
              {erro}
            </p>
          )}
          {incerto && !erro && (
            <p role="alert" className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
              Há um cancelamento enviado cujo resultado não foi confirmado. Confira antes de tentar de novo.
            </p>
          )}
          <div className="flex flex-col gap-2 sm:flex-row-reverse">
            {incerto ? (
              <>
                <button type="button" className="inline-flex min-h-12 flex-1 items-center justify-center rounded-xl bg-[color:var(--brand)] px-3 text-sm font-semibold text-white disabled:opacity-50" disabled={enviando} onClick={() => void conferir()}>
                  {enviando ? "Conferindo…" : "Conferir resultado"}
                </button>
                <button type="button" className="inline-flex min-h-12 flex-1 items-center justify-center rounded-xl border border-[color:var(--border-soft)] bg-white px-3 text-sm font-semibold disabled:opacity-50" disabled={enviando} onClick={() => void confirmar()}>
                  Tentar novamente
                </button>
              </>
            ) : (
              <button
                type="button"
                className="inline-flex min-h-12 flex-1 items-center justify-center rounded-xl bg-red-700 px-3 text-sm font-semibold text-white disabled:opacity-50"
                disabled={enviando || !previa.data || motivo.trim().length < MOTIVO_MINIMO}
                onClick={() => void confirmar()}
              >
                {enviando ? "Cancelando…" : `Cancelar ${plural ? `${ids.length} lançamentos` : nome}`}
              </button>
            )}
            <button type="button" className={`${button} !min-h-12 flex-1 !text-sm`} disabled={enviando} onClick={onClose}>
              Voltar
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}
