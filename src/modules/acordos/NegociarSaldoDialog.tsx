"use client";
/** Negociar saldo: uma pessoa, operações escolhidas, revisão e confirmação. */
import { useRef, useState, useSyncExternalStore } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createPortal } from "react-dom";

import { getClientesHistoricos } from "@/modules/clientes/services/clientes.service";
import { getFornecedoresHistoricos } from "@/modules/fornecedores/services/fornecedores.service";
import { SmartSelect } from "@/shared/components/SmartSelect";
import { useModalFocus } from "@/shared/hooks/useModalFocus";
import {
  intentionSnapshot,
  subscribeIntentions,
} from "@/shared/utils/durable-creation";
import {
  normalizeMoneyEdit,
  parseMoneyInput,
} from "@/shared/utils/money-input";
import { formatOperationalDate } from "@/shared/utils/report-period";

import {
  atualizarTudo,
  centavos,
  conferirPendencia,
  enviarComando,
  listarElegiveis,
  nomeOperacao,
  reais,
  sugestaoArredondada,
  type TipoAcordo,
} from "./acordos";

const RECURSO = "/financeiro/acordos";

export function NegociarSaldoButton({
  tipoInicial = "SAIDA",
}: {
  tipoInicial?: TipoAcordo;
}) {
  const [aberto, setAberto] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setAberto(true)}
        className="min-h-[44px] shrink-0 whitespace-nowrap rounded-xl bg-emerald-700 px-3 text-white sm:px-4"
      >
        <span className="text-xs font-semibold sm:text-sm">Negociar saldo</span>
      </button>
      {aberto && (
        <NegociarSaldoDialog
          tipoInicial={tipoInicial}
          onClose={() => setAberto(false)}
        />
      )}
    </>
  );
}

function NegociarSaldoDialog({
  tipoInicial,
  onClose,
}: {
  tipoInicial: TipoAcordo;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [tipo, setTipo] = useState<TipoAcordo>(tipoInicial);
  const [pessoaId, setPessoaId] = useState("");
  const [desmarcados, setDesmarcados] = useState<string[]>([]);
  const [valor, setValor] = useState("");
  const [vencimento, setVencimento] = useState("");
  const [motivo, setMotivo] = useState("");
  const [revisando, setRevisando] = useState(false);
  const [confirmado, setConfirmado] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [concluido, setConcluido] = useState(false);
  const enviando = useRef(false);
  const pendencia = useSyncExternalStore(
    subscribeIntentions,
    () => intentionSnapshot(RECURSO),
    () => "",
  );

  const alterado = Boolean(valor || motivo || vencimento) && !concluido;
  function fechar() {
    if (ocupado) return;
    if (
      alterado &&
      !window.confirm("Descartar esta negociação ainda não confirmada?")
    )
      return;
    onClose();
  }
  const dialogRef = useModalFocus(true, fechar);

  const pessoas = useQuery({
    queryKey: ["acordo-pessoas", tipo],
    queryFn: async () =>
      tipo === "SAIDA"
        ? (await getFornecedoresHistoricos()).map((p) => ({
            id: p.id,
            title: [p.nome, p.sobrenome].filter(Boolean).join(" "),
            badge: p.ativo === false ? "Inativo" : undefined,
          }))
        : (await getClientesHistoricos()).map((p) => ({
            id: p.id,
            title: p.nome,
            badge: p.ativo === false ? "Inativo" : undefined,
          })),
  });
  const titulos = useQuery({
    queryKey: ["acordo-elegiveis", tipo, pessoaId],
    queryFn: () => listarElegiveis(tipo, pessoaId),
    enabled: Boolean(pessoaId),
    staleTime: 0,
  });

  const lista = titulos.data ?? [];
  const escolhidos = lista.filter((t) => !desmarcados.includes(t.id));
  const soma = (campo: "valor" | "valorPago" | "valorRestante") =>
    escolhidos.reduce((total, t) => total + centavos(t[campo]), 0);
  const saldo = soma("valorRestante");
  const informado = valor ? Math.round(parseMoneyInput(valor) * 100) : null;
  const acordado = informado !== null && informado >= 0 ? informado : null;
  const ajuste = acordado === null ? 0 : acordado - saldo;
  const sugestao = sugestaoArredondada(saldo);
  const pronto =
    escolhidos.length > 0 &&
    acordado !== null &&
    ajuste !== 0 &&
    motivo.trim().length > 0;
  const nomePessoa =
    pessoas.data?.find((p) => p.id === pessoaId)?.title ?? "";

  function escolherPessoa(id: string) {
    setPessoaId(id);
    setDesmarcados([]);
    setValor("");
    setRevisando(false);
    setErro(null);
  }

  async function confirmar() {
    if (enviando.current || !confirmado || acordado === null) return;
    enviando.current = true;
    setOcupado(true);
    setErro(null);
    try {
      await enviarComando(RECURSO, {
        tipo,
        contraparteId: pessoaId,
        titulos: escolhidos.map((t) => ({
          id: t.id,
          revisao: t.revisao,
          updatedAt: t.updatedAt,
        })),
        valorAcordado: acordado / 100,
        motivo: motivo.trim(),
        confirmacao: true,
        ...(vencimento ? { vencimento } : {}),
      });
      setConcluido(true);
      await atualizarTudo(queryClient);
    } catch (causa: unknown) {
      setErro(causa instanceof Error ? causa.message : "Falha no envio.");
      setRevisando(false);
      setConfirmado(false);
      await titulos.refetch();
    } finally {
      enviando.current = false;
      setOcupado(false);
    }
  }

  async function conferir() {
    setOcupado(true);
    setErro(null);
    try {
      setAviso(await conferirPendencia(RECURSO));
      await atualizarTudo(queryClient);
    } catch (causa: unknown) {
      setErro(causa instanceof Error ? causa.message : "Falha na conferência.");
    } finally {
      setOcupado(false);
    }
  }

  const rotuloAjuste = ajuste < 0 ? "Desconto" : "Acréscimo";
  const resumo: [string, string][] = [
    ["Valor original das operações", reais(soma("valor") / 100)],
    ["Pagamentos já feitos", reais(soma("valorPago") / 100)],
    ["Saldo atual", reais(saldo / 100)],
  ];

  return createPortal(
    <div className="fixed inset-0 z-[90] flex items-end justify-center bg-black/40 sm:items-center sm:p-4">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="Negociar saldo"
        tabIndex={-1}
        data-draft-ignore
        className="flex max-h-[92dvh] w-full max-w-lg flex-col rounded-t-2xl bg-white shadow-xl sm:rounded-2xl"
      >
        <header className="flex items-center justify-between gap-2 border-b px-4 py-2">
          <h2 className="text-base font-semibold">Negociar saldo</h2>
          <button type="button" onClick={fechar} className="min-h-11 px-3">
            <span className="text-sm">Fechar</span>
          </button>
        </header>
        <div className="min-h-0 space-y-3 overflow-y-auto p-4">
          {pendencia === "PENDENTE" && !ocupado && (
            <div
              role="status"
              className="space-y-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm"
            >
              <p>
                Há um acordo enviado sem resposta confirmada. Consulte antes de
                criar outro.
              </p>
              <button
                type="button"
                onClick={() => void conferir()}
                className="min-h-11 rounded-xl border border-amber-500 px-3"
              >
                <span className="text-sm">Consultar resultado</span>
              </button>
            </div>
          )}
          {aviso && (
            <p role="status" className="text-sm text-emerald-800">
              {aviso}
            </p>
          )}
          {erro && (
            <p role="alert" className="text-sm text-red-700">
              {erro}
            </p>
          )}
          {concluido ? (
            <p role="status" className="text-sm">
              Acordo registrado. Ele ainda não é um pagamento: acompanhe e pague
              em Financeiro, no quadro Acordos de saldo.
            </p>
          ) : revisando ? (
            <>
              <dl className="space-y-1 text-sm">
                <Linha rotulo="Pessoa" valor={nomePessoa} />
                <Linha
                  rotulo="Operações"
                  valor={escolhidos.map(nomeOperacao).join(", ")}
                />
                {resumo.map(([r, v]) => (
                  <Linha key={r} rotulo={r} valor={v} />
                ))}
                <Linha rotulo={rotuloAjuste} valor={reais(Math.abs(ajuste) / 100)} />
                <Linha
                  rotulo="Saldo negociado final"
                  valor={reais((acordado ?? 0) / 100)}
                  forte
                />
                <Linha
                  rotulo="Vencimento do acordo"
                  valor={
                    vencimento
                      ? formatOperationalDate(vencimento)
                      : "Não informado"
                  }
                />
                <Linha rotulo="Motivo" valor={motivo.trim()} />
              </dl>
              {acordado === 0 && (
                <p className="rounded-xl bg-amber-50 p-3 text-sm">
                  O desconto é integral: a obrigação será extinta por ajuste
                  comercial, sem nenhum pagamento.
                </p>
              )}
              <label className="flex min-h-11 items-start gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={confirmado}
                  onChange={(e) => setConfirmado(e.target.checked)}
                  className="mt-0.5 h-5 w-5"
                />
                Confirmo o acordo. Os valores originais permanecem no histórico
                e nenhum pagamento é registrado agora.
              </label>
            </>
          ) : (
            <>
              <label className="block text-sm font-medium">
                Tipo
                <select
                  value={tipo}
                  onChange={(e) => {
                    setTipo(e.target.value === "ENTRADA" ? "ENTRADA" : "SAIDA");
                    escolherPessoa("");
                  }}
                  className="mt-1 h-11 w-full rounded-xl border px-3"
                >
                  <option value="SAIDA">A pagar a um fornecedor</option>
                  <option value="ENTRADA">A receber de um cliente</option>
                </select>
              </label>
              <SmartSelect
                label={tipo === "SAIDA" ? "Fornecedor" : "Cliente"}
                placeholder="Selecionar"
                options={pessoas.data ?? []}
                selectedId={pessoaId || undefined}
                onSelect={escolherPessoa}
                loading={pessoas.isLoading}
                error={pessoas.isError}
                onRetry={() => void pessoas.refetch()}
              />
              {titulos.isLoading && (
                <p role="status" className="text-sm">
                  Carregando saldos...
                </p>
              )}
              {titulos.isError && (
                <p role="alert" className="text-sm text-red-700">
                  Não foi possível carregar os saldos.{" "}
                  <button
                    type="button"
                    className="underline"
                    onClick={() => void titulos.refetch()}
                  >
                    Tentar novamente
                  </button>
                </p>
              )}
              {pessoaId && titulos.isSuccess && !lista.length && (
                <p className="text-sm text-slate-600">
                  Nenhuma operação com saldo aberto para negociar.
                </p>
              )}
              {lista.length > 0 && (
                <>
                  <fieldset className="space-y-2">
                    <legend className="text-sm font-medium">
                      Operações incluídas
                    </legend>
                    {lista.map((t) => (
                      <label
                        key={t.id}
                        className="flex min-h-11 items-center gap-3 rounded-xl border px-3 py-2 text-sm"
                      >
                        <input
                          type="checkbox"
                          checked={!desmarcados.includes(t.id)}
                          onChange={(e) =>
                            setDesmarcados((atual) =>
                              e.target.checked
                                ? atual.filter((id) => id !== t.id)
                                : [...atual, t.id],
                            )
                          }
                          className="h-5 w-5"
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block font-semibold">
                            {nomeOperacao(t)}
                          </span>
                          <span className="block text-xs text-slate-600">
                            Original {reais(t.valor)} · pago{" "}
                            {reais(t.valorPago)}
                          </span>
                        </span>
                        <span className="font-semibold">
                          {reais(t.valorRestante)}
                        </span>
                      </label>
                    ))}
                  </fieldset>
                  <dl className="space-y-1 text-sm">
                    {resumo.map(([r, v]) => (
                      <Linha key={r} rotulo={r} valor={v} />
                    ))}
                  </dl>
                  <label className="block text-sm font-medium">
                    Saldo negociado final (R$)
                    <input
                      inputMode="numeric"
                      value={
                        informado === null
                          ? ""
                          : (informado / 100).toLocaleString("pt-BR", {
                              minimumFractionDigits: 2,
                            })
                      }
                      onChange={(e) =>
                        setValor(
                          normalizeMoneyEdit(
                            e.target.value,
                            valor,
                            e.nativeEvent,
                          ),
                        )
                      }
                      placeholder="0,00"
                      className="mt-1 h-11 w-full rounded-xl border px-3"
                    />
                  </label>
                  {sugestao !== null && (
                    <button
                      type="button"
                      onClick={() => setValor(String(sugestao))}
                      className="min-h-11 rounded-xl border px-3"
                    >
                      <span className="text-sm">
                        Sugestão: {reais(sugestao / 100)}
                      </span>
                    </button>
                  )}
                  {acordado !== null && (
                    <p role="status" className="text-sm font-semibold">
                      {ajuste === 0
                        ? "Informe um valor diferente do saldo atual."
                        : `${rotuloAjuste}: ${reais(Math.abs(ajuste) / 100)}`}
                    </p>
                  )}
                  <label className="block text-sm font-medium">
                    Vencimento do acordo (opcional)
                    <input
                      type="date"
                      value={vencimento}
                      onChange={(e) => setVencimento(e.target.value)}
                      className="mt-1 h-11 w-full rounded-xl border px-3"
                    />
                  </label>
                  <label className="block text-sm font-medium">
                    Motivo do ajuste
                    <textarea
                      value={motivo}
                      maxLength={2000}
                      onChange={(e) => setMotivo(e.target.value)}
                      rows={2}
                      className="mt-1 w-full rounded-xl border px-3 py-2"
                    />
                  </label>
                </>
              )}
            </>
          )}
        </div>
        <footer className="flex gap-2 border-t p-3">
          {concluido ? (
            <button
              type="button"
              onClick={onClose}
              className="min-h-11 w-full rounded-xl bg-emerald-700 px-4 text-white"
            >
              <span className="text-sm font-semibold">Concluir</span>
            </button>
          ) : revisando ? (
            <>
              <button
                type="button"
                disabled={ocupado}
                onClick={() => {
                  setRevisando(false);
                  setConfirmado(false);
                }}
                className="min-h-11 flex-1 rounded-xl border px-4"
              >
                <span className="text-sm">Voltar</span>
              </button>
              <button
                type="button"
                disabled={!confirmado || ocupado}
                onClick={() => void confirmar()}
                className="min-h-11 flex-1 rounded-xl bg-emerald-700 px-4 text-white disabled:opacity-50"
              >
                <span className="text-sm font-semibold">
                  {ocupado ? "Enviando..." : "Confirmar acordo"}
                </span>
              </button>
            </>
          ) : (
            <button
              type="button"
              disabled={!pronto || pendencia === "PENDENTE"}
              onClick={() => {
                setErro(null);
                setRevisando(true);
              }}
              className="min-h-11 w-full rounded-xl bg-emerald-700 px-4 text-white disabled:opacity-50"
            >
              <span className="text-sm font-semibold">Revisar acordo</span>
            </button>
          )}
        </footer>
      </div>
    </div>,
    document.body,
  );
}

function Linha({
  rotulo,
  valor,
  forte = false,
}: {
  rotulo: string;
  valor: string;
  forte?: boolean;
}) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-slate-600">{rotulo}</dt>
      <dd
        className={`min-w-0 break-words text-right ${forte ? "text-base font-bold text-emerald-800" : "font-medium"}`}
      >
        {valor}
      </dd>
    </div>
  );
}
