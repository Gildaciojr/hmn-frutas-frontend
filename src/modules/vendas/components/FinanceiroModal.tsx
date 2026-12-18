"use client";

import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowDownLeft, ArrowUpRight, CheckCircle2, LoaderCircle, X } from "lucide-react";

import { useFinanceiroModalStore } from "@/core/stores/useFinanceiroModalStore";
import { atualizarAposPagamento } from "@/modules/registro-pagamentos/registro-pagamentos.service";
import { useFluxoFinanceiro } from "@/modules/vendas/hooks/useFinanceiro";
import { useModalFocus } from "@/shared/hooks/useModalFocus";
import { lerValorEmReais } from "@/shared/utils/money-input";
import { operationalMessage } from "@/shared/utils/operational-message";
import {
  ESPERA_DESCARTE_LANCAMENTO_MS,
  assinarLancamento,
  conferirLancamento,
  descartarLancamento,
  lancamentoPendenteSnapshot,
  lerLancamentoPendente,
  reenviarLancamento,
  registrarLancamento,
  type LancamentoPendente,
  type LancamentoRegistrado,
} from "../services/lancamento-manual.service";

const LIMITE_DESCRICAO = 500;
const POR_VEZ = 30;
const reais = (valor: number) => valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const campo =
  "w-full min-w-0 rounded-xl border bg-white px-3 text-base outline-none focus:border-[color:var(--brand)] focus:ring-2 focus:ring-emerald-700/20 disabled:opacity-60";
const primario =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[color:var(--brand)] px-5 text-sm font-semibold text-white disabled:opacity-50";
const secundario =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-[color:var(--border-soft)] bg-white px-4 text-sm font-semibold disabled:opacity-50";

/** A validação de campo do servidor é técnica: o usuário recebe a orientação do que revisar. */
function mensagemDaFalha(erro: unknown): string {
  const ler = (alvo: unknown, chave: string): unknown => (typeof alvo === "object" && alvo !== null ? Reflect.get(alvo, chave) : undefined);
  return Array.isArray(ler(ler(ler(erro, "response"), "data"), "message"))
    ? "O lançamento não foi aceito. Revise o valor e a descrição. Nada foi registrado."
    : operationalMessage(erro);
}

/** Altura realmente visível: o teclado do celular não cobre os botões. */
function useAreaVisivel() {
  const [area, setArea] = useState<{ top: number; height: number } | null>(null);
  useEffect(() => {
    const visor = window.visualViewport;
    if (!visor) return;
    const medir = () => setArea(visor.scale === 1 ? { top: visor.offsetTop, height: visor.height } : null);
    medir();
    visor.addEventListener("resize", medir);
    visor.addEventListener("scroll", medir);
    return () => {
      visor.removeEventListener("resize", medir);
      visor.removeEventListener("scroll", medir);
    };
  }, []);
  return area;
}

export function FinanceiroModal() {
  const { open, closeModal, tipo } = useFinanceiroModalStore();
  // Sair da tela encerra o modal: ele não reaparece sozinho em outra visita.
  useEffect(() => () => useFinanceiroModalStore.getState().closeModal(), []);
  if (!open || typeof document === "undefined") return null;
  return createPortal(<Conteudo key={tipo ?? "geral"} tipo={tipo} onClose={closeModal} />, document.body);
}

type Executar = (acao: () => Promise<LancamentoRegistrado | null>, semRegistro?: () => void) => Promise<void>;

function Conteudo({ tipo, onClose }: { tipo: "entrada" | "saida" | null; onClose: () => void }) {
  const entrada = tipo === "entrada";
  const { fluxo, loading, error, refetch } = useFluxoFinanceiro();
  const queryClient = useQueryClient();
  const snapshot = useSyncExternalStore(assinarLancamento, lancamentoPendenteSnapshot, () => "");
  const pendente = lerLancamentoPendente(snapshot);
  const area = useAreaVisivel();
  const id = useId();
  const travado = useRef(false);
  const corpoRef = useRef<HTMLDivElement>(null);
  const [valor, setValor] = useState("");
  const [descricao, setDescricao] = useState("");
  const [tentou, setTentou] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [falha, setFalha] = useState("");
  const [registrado, setRegistrado] = useState<LancamentoRegistrado | null>(null);
  const [quantidade, setQuantidade] = useState(POR_VEZ);
  const dialogRef = useModalFocus(true, () => {
    if (!ocupado) onClose();
  });

  useEffect(() => {
    const anterior = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = anterior;
    };
  }, []);

  const lido = lerValorEmReais(valor);
  const erroValor = "erro" in lido && (tentou || valor !== "") ? lido.erro : "";
  const tamanho = descricao.trim().length;
  const erroDescricao = tamanho > LIMITE_DESCRICAO ? `A descrição tem ${tamanho} caracteres. O limite é ${LIMITE_DESCRICAO}.` : "";
  const movimentos = useMemo(
    () => fluxo.filter((item) => !tipo || item.tipo === (entrada ? "ENTRADA" : "SAIDA")),
    [fluxo, tipo, entrada],
  );

  const executar: Executar = async (acao, semRegistro) => {
    if (travado.current) return;
    travado.current = true;
    setOcupado(true);
    setFalha("");
    try {
      const resultado = await acao();
      if (resultado) {
        setRegistrado(resultado);
        setValor("");
        setDescricao("");
        setTentou(false);
        void atualizarAposPagamento(queryClient);
      } else semRegistro?.();
    } catch (erro: unknown) {
      setFalha(mensagemDaFalha(erro));
    } finally {
      corpoRef.current?.scrollTo({ top: 0 });
      travado.current = false;
      setOcupado(false);
    }
  };

  function salvar(event: FormEvent) {
    event.preventDefault();
    setTentou(true);
    if ("erro" in lido || erroDescricao || snapshot) return;
    const texto = descricao.trim();
    void executar(() => registrarLancamento({ tipo: entrada ? "ENTRADA" : "SAIDA", valor: lido.valor, ...(texto ? { descricao: texto } : {}) }));
  }

  return (
    <div style={area ? { top: area.top, height: area.height } : undefined}
      className="fixed inset-x-0 top-0 z-[10000] flex h-[100dvh] items-end justify-center bg-black/50 sm:items-center sm:p-4">
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby={id} tabIndex={-1}
        className="flex h-full w-full max-w-2xl flex-col overflow-hidden bg-[color:var(--surface-200)] outline-none sm:h-auto sm:max-h-full sm:rounded-2xl sm:shadow-xl">
        <header className="flex shrink-0 items-center gap-2 border-b border-[color:var(--border-soft)] bg-white px-4 py-2 pt-[max(0.5rem,env(safe-area-inset-top))]">
          <div className="min-w-0 flex-1">
            <h2 id={id} className="text-base font-semibold leading-tight">
              {tipo ? (entrada ? "Novo título a receber" : "Novo título a pagar") : "Movimentações de caixa"}
            </h2>
            <p className="text-xs text-[color:var(--muted)]">
              {tipo ? `Cria um título pendente. Não registra ${entrada ? "recebimento" : "pagamento"} de dinheiro.` : "Entradas e saídas de dinheiro realizadas"}
            </p>
          </div>
          <button type="button" aria-label="Fechar" disabled={ocupado} onClick={onClose}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl hover:bg-black/5 disabled:opacity-50">
            <X size={20} aria-hidden="true" />
          </button>
        </header>

        <div ref={corpoRef} className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain p-3 sm:p-4">
          {pendente && !registrado && <Pendencia key={pendente.chave} pendente={pendente} ocupado={ocupado} executar={executar} />}
          {falha && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800 [overflow-wrap:anywhere]">{falha}</p>}

          {registrado ? (
            <section role="status" className="space-y-1 rounded-2xl bg-white p-4 text-center">
              <CheckCircle2 size={40} aria-hidden="true" className="mx-auto text-emerald-700" />
              <p className="text-lg font-semibold">Título a {registrado.tipo === "ENTRADA" ? "receber" : "pagar"} registrado</p>
              <p className="text-2xl font-bold tabular-nums">{reais(Number(registrado.valor))}</p>
              {registrado.descricao && <p className="text-sm text-[color:var(--muted)] [overflow-wrap:anywhere]">{registrado.descricao}</p>}
              <p className="text-sm text-[color:var(--muted)]">Está pendente nas contas a {registrado.tipo === "ENTRADA" ? "receber" : "pagar"}. O caixa não mudou.</p>
            </section>
          ) : (
            tipo && (
              <form id={`${id}-form`} noValidate onSubmit={salvar} className="space-y-3 rounded-2xl bg-white p-3 sm:p-4">
                <div>
                  <label htmlFor={`${id}-v`} className="block text-sm font-medium">Valor</label>
                  <div className="relative mt-1">
                    <span aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-[color:var(--muted)]">R$</span>
                    <input id={`${id}-v`} inputMode="decimal" autoComplete="off" value={valor} disabled={ocupado} placeholder="0,00"
                      aria-invalid={erroValor !== ""} aria-describedby={`${id}-va`} onChange={(e) => setValor(e.target.value)}
                      className={`${campo} h-12 pl-10 tabular-nums ${erroValor ? "border-red-500" : "border-[color:var(--border-soft)]"}`} />
                  </div>
                  <p id={`${id}-va`} aria-live="polite" className={`mt-1 min-h-5 text-sm ${erroValor ? "text-red-700" : "text-[color:var(--muted)]"}`}>
                    {erroValor || ("valor" in lido ? `Será registrado ${reais(lido.valor)}` : "Exemplo: 1.234,56")}
                  </p>
                </div>
                <div>
                  <label htmlFor={`${id}-d`} className="block text-sm font-medium">Descrição</label>
                  <textarea id={`${id}-d`} rows={2} value={descricao} disabled={ocupado} placeholder="Ex.: frete, ajuste, receita avulsa"
                    aria-invalid={erroDescricao !== ""} aria-describedby={`${id}-da`} onChange={(e) => setDescricao(e.target.value)}
                    className={`${campo} mt-1 py-2 ${erroDescricao ? "border-red-500" : "border-[color:var(--border-soft)]"}`} />
                  <p id={`${id}-da`} aria-live="polite" className={`text-sm ${erroDescricao ? "text-red-700" : "text-[color:var(--muted)]"}`}>
                    {erroDescricao || `${tamanho} de ${LIMITE_DESCRICAO} caracteres`}
                  </p>
                </div>
              </form>
            )
          )}

          <section aria-label="Movimentações" className="rounded-2xl bg-white p-3 sm:p-4">
            <div className="flex items-baseline justify-between gap-2">
              <h3 className="text-sm font-semibold">{tipo ? (entrada ? "Recebimentos realizados" : "Pagamentos realizados") : "Todas as movimentações"}</h3>
              <span className="shrink-0 text-xs text-[color:var(--muted)]">{movimentos.length} {movimentos.length === 1 ? "registro" : "registros"}</span>
            </div>
            {loading && <p role="status" className="py-4 text-sm text-[color:var(--muted)]">Carregando movimentações…</p>}
            {error && (
              <p role="alert" className="py-2 text-sm text-red-800">
                Não foi possível carregar as movimentações. <button type="button" className="min-h-11 font-semibold underline" onClick={() => void refetch()}>Tentar novamente</button>
              </p>
            )}
            {!loading && !error && movimentos.length === 0 && <p className="py-4 text-center text-sm text-[color:var(--muted)]">Nenhuma movimentação encontrada.</p>}
            <ul className="mt-1 divide-y divide-[color:var(--border-soft)]">
              {movimentos.slice(0, quantidade).map((item) => {
                const recebido = item.tipo === "ENTRADA";
                const Icone = recebido ? ArrowDownLeft : ArrowUpRight;
                return (
                  <li key={item.id} className="flex min-w-0 items-center gap-3 py-2">
                    <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${recebido ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-700"}`}>
                      <Icone size={18} aria-label={recebido ? "Entrada" : "Saída"} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium [overflow-wrap:anywhere]">{item.descricao || "Movimentação financeira"}</span>
                      <span className="block text-xs text-[color:var(--muted)]">{new Date(item.pagoEm).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}</span>
                    </span>
                    <strong className={`shrink-0 text-sm tabular-nums ${recebido ? "text-emerald-800" : "text-red-700"}`}>{reais(Number(item.valor))}</strong>
                  </li>
                );
              })}
            </ul>
            {movimentos.length > quantidade && (
              <button type="button" className={`${secundario} mt-2 w-full`} onClick={() => setQuantidade(quantidade + POR_VEZ)}>
                Mostrar mais ({movimentos.length - quantidade} restantes)
              </button>
            )}
          </section>
        </div>

        {tipo && (
          <footer className="grid shrink-0 grid-cols-2 gap-2 border-t border-[color:var(--border-soft)] bg-white px-3 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:flex sm:justify-end sm:px-4">
            {registrado ? (
              <>
                <button type="button" className={secundario} onClick={() => setRegistrado(null)}>Novo lançamento</button>
                <button type="button" className={primario} onClick={onClose}>Concluir</button>
              </>
            ) : (
              <>
                <button type="button" className={secundario} disabled={ocupado} onClick={onClose}>Cancelar</button>
                <button type="submit" form={`${id}-form`} className={primario} disabled={ocupado || snapshot !== ""}>
                  {ocupado && <LoaderCircle size={18} className="animate-spin" aria-hidden="true" />}
                  {ocupado ? "Aguarde…" : "Salvar título"}
                </button>
              </>
            )}
          </footer>
        )}
      </div>
    </div>
  );
}

function Pendencia({ pendente, ocupado, executar }: { pendente: LancamentoPendente; ocupado: boolean; executar: Executar }) {
  const { corpo, enviadoEm } = pendente;
  const [naoLocalizado, setNaoLocalizado] = useState(false);
  const [agora, setAgora] = useState(() => Date.now());
  useEffect(() => {
    const falta = Math.max(enviadoEm + ESPERA_DESCARTE_LANCAMENTO_MS - Date.now(), 0);
    const relogio = window.setTimeout(() => setAgora(Date.now()), falta + 100);
    return () => window.clearTimeout(relogio);
  }, [enviadoEm]);
  const podeDescartar = naoLocalizado && agora - enviadoEm >= ESPERA_DESCARTE_LANCAMENTO_MS;
  const botao = "inline-flex min-h-11 items-center justify-center rounded-xl px-3 text-sm font-semibold disabled:opacity-50";
  return (
    <aside role="alert" className="space-y-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
      <p className="font-semibold">Lançamento com resultado não confirmado</p>
      <p className="[overflow-wrap:anywhere]">
        Título a {corpo.tipo === "ENTRADA" ? "receber" : "pagar"} · <strong className="tabular-nums">{reais(corpo.valor)}</strong>
        {corpo.descricao ? ` · ${corpo.descricao}` : ""}
      </p>
      <p>
        {naoLocalizado
          ? "O servidor ainda não tem este lançamento. Enviar de novo é seguro: ele nunca é criado duas vezes."
          : "A resposta não chegou. Confira o resultado antes de registrar outro."}
      </p>
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={ocupado} className={`${botao} bg-amber-900 text-white`} onClick={() => void executar(conferirLancamento, () => setNaoLocalizado(true))}>
          Conferir resultado
        </button>
        {naoLocalizado && (
          <button type="button" disabled={ocupado} className={`${botao} border border-amber-300 bg-white`} onClick={() => void executar(reenviarLancamento)}>
            Enviar o mesmo lançamento
          </button>
        )}
        {podeDescartar && (
          <button type="button" disabled={ocupado} className={`${botao} border border-amber-300 bg-white`} onClick={() => void executar(descartarLancamento)}>
            Descartar envio
          </button>
        )}
      </div>
    </aside>
  );
}
