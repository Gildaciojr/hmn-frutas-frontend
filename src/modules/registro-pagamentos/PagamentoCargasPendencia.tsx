"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { LoaderCircle } from "lucide-react";

import { reais } from "@/modules/acordos/acordos";
import { operationalMessage } from "@/shared/utils/operational-message";
import { atualizarAposPagamento } from "./registro-pagamentos.service";
import {
  ESPERA_DESCARTE_MS,
  assinarPendencia,
  conferirPagamentoCargas,
  descartarPagamentoCargas,
  lerPendencia,
  pendenciaSnapshot,
  reenviarPagamentoCargas,
  type OperacaoRegistrada,
} from "./pagamento-cargas.service";

/** Resultado desconhecido (queda de rede, timeout, página recarregada): confere antes de qualquer novo envio. */
export function PagamentoCargasPendencia({ onRegistrada }: { onRegistrada?: (operacao: OperacaoRegistrada) => void }) {
  const snapshot = useSyncExternalStore(assinarPendencia, pendenciaSnapshot, () => "");
  const queryClient = useQueryClient();
  const [ocupado, setOcupado] = useState(false);
  const [naoLocalizada, setNaoLocalizada] = useState(false);
  const [mensagem, setMensagem] = useState("");
  const [agora, setAgora] = useState(() => Date.now());
  const pendente = lerPendencia(snapshot);
  const enviadoEm = pendente?.enviadoEm ?? 0;

  useEffect(() => {
    if (!enviadoEm) return;
    const falta = enviadoEm + ESPERA_DESCARTE_MS - Date.now();
    if (falta <= 0) return;
    const relogio = window.setTimeout(() => setAgora(Date.now()), falta + 100);
    return () => window.clearTimeout(relogio);
  }, [enviadoEm]);

  if (!pendente) {
    return mensagem ? (
      <p role="status" className="mb-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-950">{mensagem}</p>
    ) : null;
  }

  async function executar(acao: () => Promise<OperacaoRegistrada | null>, semRegistro: () => void) {
    setOcupado(true);
    setMensagem("");
    try {
      const operacao = await acao();
      if (operacao) {
        setNaoLocalizada(false);
        setMensagem(`Registro confirmado: ${reais(operacao.total)} · ${operacao.contraparte}.`);
        onRegistrada?.(operacao);
      } else semRegistro();
      await atualizarAposPagamento(queryClient);
    } catch (erro: unknown) {
      setMensagem(operationalMessage(erro));
    } finally {
      setAgora(Date.now());
      setOcupado(false);
    }
  }

  const verbo = pendente.corpo.tipo === "ENTRADA" ? "Recebimento" : "Pagamento";
  const podeDescartar = naoLocalizada && agora - enviadoEm >= ESPERA_DESCARTE_MS;
  const botao = "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-3 text-sm font-semibold disabled:opacity-50";
  return (
    <aside role="alert" className="mb-3 space-y-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
      <p className="font-semibold">{verbo} com resultado não confirmado</p>
      <p className="break-words">
        {pendente.contraparte} · {pendente.quantidade} {pendente.quantidade === 1 ? "carga" : "cargas"} · <strong className="tabular-nums">{reais(pendente.totalCentavos / 100)}</strong>
      </p>
      <p>
        {naoLocalizada
          ? "O servidor ainda não tem este registro. Enviar de novo é seguro: a mesma operação nunca é registrada duas vezes."
          : "A resposta não chegou. Confira o resultado antes de registrar outro."}
      </p>
      {mensagem && <p role="status">{mensagem}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={ocupado} className={`${botao} bg-amber-900 text-white`}
          onClick={() => void executar(conferirPagamentoCargas, () => setNaoLocalizada(true))}>
          {ocupado && <LoaderCircle size={16} className="animate-spin" aria-hidden="true" />} Conferir resultado
        </button>
        {naoLocalizada && (
          <button type="button" disabled={ocupado} className={`${botao} border border-amber-300 bg-white`}
            onClick={() => void executar(reenviarPagamentoCargas, () => undefined)}>
            Enviar a mesma operação
          </button>
        )}
        {podeDescartar && (
          <button type="button" disabled={ocupado} className={`${botao} border border-amber-300 bg-white`}
            onClick={() => void executar(descartarPagamentoCargas, () => setMensagem("Envio descartado. Nada foi registrado."))}>
            Descartar envio
          </button>
        )}
      </div>
    </aside>
  );
}
