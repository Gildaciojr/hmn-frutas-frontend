"use client";
import { HistoricoRegistro } from "@/modules/gestao/GestaoRegistro";
/** Acompanhamento dos acordos: composição, pagamento real e reversão. */
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import {
  pendingAgreementResources,
  subscribeIntentions,
  type AgreementIntentionResource,
} from "@/shared/utils/durable-creation";
import { enumLabel } from "@/shared/utils/enum-label";
import {
  normalizeMoneyEdit,
  parseMoneyInput,
} from "@/shared/utils/money-input";

import { BotaoComprovante } from "@/modules/comprovantes/BotaoComprovante";
import { ComprovanteRegistrado } from "@/modules/comprovantes/ComprovanteRegistrado";
import { pagamentoRegistradoId } from "@/modules/comprovantes/comprovantes.service";
import {
  atualizarTudo,
  centavos,
  conferirPendencia,
  enviarComando,
  listarAcordos,
  nomeOperacao,
  reais,
  type Acordo,
} from "./acordos";
import { NegociarSaldoButton } from "./NegociarSaldoDialog";

const diaLocal = (instante: string) =>
  new Date(instante).toLocaleDateString("pt-BR", {
    timeZone: "America/Sao_Paulo",
  });
const FORMAS = ["PIX", "DINHEIRO", "TRANSFERENCIA", "BOLETO", "CHEQUE"];

function situacao(acordo: Acordo): string {
  if (acordo.estado === "REVERTIDO") return "Revertido";
  if (!acordo.titulo) return "Extinto por ajuste";
  if (centavos(acordo.titulo.valorRestante) === 0) return "Quitado";
  return centavos(acordo.titulo.valorPago) > 0 ? "Parcial" : "Em aberto";
}

export function AcordosPanel() {
  const queryClient = useQueryClient();
  const acordos = useQuery({ queryKey: ["acordos"], queryFn: listarAcordos });
  useEffect(() => { const id = window.location.hash.slice(1); if (id.startsWith("acordo-")) document.getElementById(id)?.scrollIntoView({ block: "center" }); }, [acordos.data]);
  const pendentes = useSyncExternalStore(
    subscribeIntentions,
    () => pendingAgreementResources().join("|"),
    () => "",
  );
  const [aviso, setAviso] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const ocupado = useRef(false);

  async function executar(acao: () => Promise<string>): Promise<boolean> {
    if (ocupado.current) return false;
    ocupado.current = true;
    setAviso(null);
    setErro(null);
    try {
      setAviso(await acao());
      return true;
    } catch (causa: unknown) {
      setErro(causa instanceof Error ? causa.message : "Falha no envio.");
      return false;
    } finally {
      ocupado.current = false;
      await atualizarTudo(queryClient);
    }
  }

  const recursos = pendentes
    ? pendingAgreementResources().filter((r) => pendentes.includes(r))
    : [];

  return (
    <section
      id="acordos-de-saldo"
      aria-label="Acordos de saldo"
      data-draft-ignore
      className="my-3 space-y-3 rounded-2xl border border-slate-200 bg-white p-3 sm:p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold">Acordos de saldo</h2>
          <p className="text-xs text-slate-600">
            Desconto ou acréscimo negociado sobre operações de uma pessoa.
          </p>
        </div>
        <NegociarSaldoButton />
      </div>
      {recursos.map((recurso) => (
        <div
          key={recurso}
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm"
        >
          <span>Há um envio sem resposta confirmada.</span>
          <button
            type="button"
            onClick={() => void executar(() => conferirPendencia(recurso))}
            className="min-h-11 rounded-xl border border-amber-500 px-3"
          >
            <span className="text-sm">Consultar resultado</span>
          </button>
        </div>
      ))}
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
      {acordos.isLoading && (
        <p role="status" className="text-sm">
          Carregando acordos...
        </p>
      )}
      {acordos.isError && (
        <p role="alert" className="text-sm text-red-700">
          Não foi possível carregar os acordos.{" "}
          <button
            type="button"
            className="underline"
            onClick={() => void acordos.refetch()}
          >
            Tentar novamente
          </button>
        </p>
      )}
      {acordos.isSuccess && !acordos.data.length && (
        <p className="text-sm text-slate-600">Nenhum acordo registrado.</p>
      )}
      <ul className="space-y-2">
        {acordos.data?.map((acordo) => (
          <AcordoItem
            key={acordo.id}
            acordo={acordo}
            executar={executar}
            pendentes={recursos}
          />
        ))}
      </ul>
    </section>
  );
}

function AcordoItem({
  acordo,
  executar,
  pendentes,
}: {
  acordo: Acordo;
  executar: (acao: () => Promise<string>) => Promise<boolean>;
  pendentes: AgreementIntentionResource[];
}) {
  const [aberto, setAberto] = useState<"" | "pagar" | "reverter">("");
  const [valor, setValor] = useState("");
  const [forma, setForma] = useState("PIX");
  const [motivo, setMotivo] = useState("");
  const [confirmado, setConfirmado] = useState(false);
  const [ocupado, setOcupado] = useState(false);

  const [registradoId, setRegistradoId] = useState<string | null>(null);

  const restante = centavos(acordo.titulo?.valorRestante);
  const pago = centavos(acordo.titulo?.valorPago);
  const ativo = acordo.estado === "ATIVO";
  const informado = valor ? Math.round(parseMoneyInput(valor) * 100) : null;
  const valido = informado !== null && informado > 0 && informado <= restante;
  const desconto = centavos(acordo.desconto);
  const rotaPagar =
    `/financeiro/acordos/${acordo.id}/pagamentos` as const;
  const rotaReverter = `/financeiro/acordos/${acordo.id}/reversao` as const;

  function alternar(alvo: "pagar" | "reverter") {
    setAberto((atual) => (atual === alvo ? "" : alvo));
    setConfirmado(false);
    setRegistradoId(null);
  }

  async function enviar(acao: () => Promise<string>) {
    setOcupado(true);
    const sucesso = await executar(acao);
    setOcupado(false);
    setConfirmado(false);
    if (sucesso) {
      setAberto("");
      setValor("");
      setMotivo("");
    }
  }

  return (
    <li id={`acordo-${acordo.id}`} className="space-y-2 rounded-xl border p-3 text-sm">
      <HistoricoRegistro entidade="AcordoFinanceiro" id={acordo.id}/>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-semibold">{acordo.contraparteNome}</p>
          <p className="text-xs text-slate-600">
            {acordo.tipo === "SAIDA" ? "A pagar" : "A receber"} · acordo{" "}
            {acordo.id.slice(0, 8).toUpperCase()} ·{" "}
            {diaLocal(acordo.createdAt)}
          </p>
        </div>
        <span className="rounded-full border px-2 py-0.5 text-xs font-semibold">
          {situacao(acordo)}
        </span>
      </div>
      <dl className="grid grid-cols-2 gap-x-3 gap-y-1 sm:grid-cols-4">
        <Campo rotulo="Saldo antes" valor={reais(acordo.saldoOriginal)} />
        <Campo
          rotulo={desconto ? "Desconto" : "Acréscimo"}
          valor={reais(desconto ? acordo.desconto : acordo.acrescimo)}
        />
        <Campo rotulo="Negociado" valor={reais(acordo.valorAcordado)} />
        <Campo
          rotulo={acordo.tipo === "SAIDA" ? "Falta pagar" : "Falta receber"}
          valor={reais(ativo ? restante / 100 : 0)}
        />
      </dl>
      <details>
        <summary className="min-h-11 cursor-pointer py-2 text-emerald-800">
          Composição e pagamentos
        </summary>
        <ul className="space-y-1">
          {acordo.titulos.map((item) => (
            <li key={item.transacaoId} className="flex justify-between gap-3">
              <span>
                {nomeOperacao(item.transacao)} · original{" "}
                {reais(item.valorOriginal)} · pago antes{" "}
                {reais(item.pagoAnterior)}
              </span>
              <span className="font-medium">{reais(item.saldoAnterior)}</span>
            </li>
          ))}
          {acordo.titulo?.pagamentos.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
              <span>
                {acordo.tipo === "SAIDA" ? "Pagamento" : "Recebimento"}{" "}
                {diaLocal(p.pagoEm)} ·{" "}
                {enumLabel(p.formaPagamento ?? "")}
              </span>
              <span className="font-medium">{reais(p.valor)}</span>
              {Number(p.valor) > 0 && <BotaoComprovante pagamentoId={p.id} descricao={reais(p.valor)} />}
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-slate-600">
          Motivo: {acordo.motivo} · por {acordo.operadorNome}
          {acordo.motivoReversao
            ? ` · revertido: ${acordo.motivoReversao}`
            : ""}
        </p>
      </details>
      {registradoId && <ComprovanteRegistrado key={registradoId} pagamentoId={registradoId} />}
      {ativo && (
        <div className="flex flex-wrap gap-2">
          {restante > 0 && (
            <button
              type="button"
              aria-expanded={aberto === "pagar"}
              onClick={() => alternar("pagar")}
              className="min-h-11 rounded-xl bg-emerald-700 px-4 text-white"
            >
              <span className="text-sm font-semibold">
                {acordo.tipo === "SAIDA"
                  ? "Registrar pagamento"
                  : "Registrar recebimento"}
              </span>
            </button>
          )}
          {pago === 0 && (
            <button
              type="button"
              aria-expanded={aberto === "reverter"}
              onClick={() => alternar("reverter")}
              className="min-h-11 rounded-xl border px-4"
            >
              <span className="text-sm">Reverter acordo</span>
            </button>
          )}
        </div>
      )}
      {aberto === "pagar" && (
        <div className="space-y-2 rounded-xl bg-slate-50 p-3">
          <label className="block">
            Valor pago (R$)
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
                  normalizeMoneyEdit(e.target.value, valor, e.nativeEvent),
                )
              }
              placeholder="0,00"
              className="mt-1 h-11 w-full rounded-xl border px-3"
            />
          </label>
          <button
            type="button"
            onClick={() => setValor(String(restante))}
            className="min-h-11 rounded-xl border px-3"
          >
            <span className="text-sm">Todo o saldo: {reais(restante / 100)}</span>
          </button>
          {informado !== null && informado > restante && (
            <p role="alert" className="text-red-700">
              O valor passa do saldo do acordo.
            </p>
          )}
          <label className="block">
            Forma
            <select
              value={forma}
              onChange={(e) => setForma(e.target.value)}
              className="mt-1 h-11 w-full rounded-xl border px-3"
            >
              {FORMAS.map((f) => (
                <option key={f} value={f}>
                  {enumLabel(f)}
                </option>
              ))}
            </select>
          </label>
          <Confirmacao
            marcado={confirmado}
            onChange={setConfirmado}
            texto="Confirmo que este dinheiro foi realmente pago."
          />
          <button
            type="button"
            disabled={
              !valido || !confirmado || ocupado || pendentes.includes(rotaPagar)
            }
            onClick={() =>
              void enviar(async () => {
                const resultado = await enviarComando(rotaPagar, {
                  valor: (informado ?? 0) / 100,
                  formaPagamento: forma,
                  revisao: acordo.revisao,
                  confirmacao: true,
                });
                setRegistradoId(pagamentoRegistradoId(resultado));
                return "Pagamento registrado.";
              })
            }
            className="min-h-11 w-full rounded-xl bg-emerald-700 px-4 text-white disabled:opacity-50"
          >
            <span className="text-sm font-semibold">
              {ocupado ? "Enviando..." : "Confirmar pagamento"}
            </span>
          </button>
        </div>
      )}
      {aberto === "reverter" && (
        <div className="space-y-2 rounded-xl bg-slate-50 p-3">
          <label className="block">
            Motivo da reversão
            <textarea
              value={motivo}
              maxLength={2000}
              rows={2}
              onChange={(e) => setMotivo(e.target.value)}
              className="mt-1 w-full rounded-xl border px-3 py-2"
            />
          </label>
          <Confirmacao
            marcado={confirmado}
            onChange={setConfirmado}
            texto="Confirmo a reversão. As operações voltam aos saldos anteriores."
          />
          <button
            type="button"
            disabled={
              !motivo.trim() ||
              !confirmado ||
              ocupado ||
              pendentes.includes(rotaReverter)
            }
            onClick={() =>
              void enviar(async () => {
                await enviarComando(rotaReverter, {
                  revisao: acordo.revisao,
                  motivo: motivo.trim(),
                  confirmacao: true,
                });
                return "Acordo revertido.";
              })
            }
            className="min-h-11 w-full rounded-xl bg-red-700 px-4 text-white disabled:opacity-50"
          >
            <span className="text-sm font-semibold">
              {ocupado ? "Enviando..." : "Confirmar reversão"}
            </span>
          </button>
        </div>
      )}
    </li>
  );
}

function Campo({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div>
      <dt className="text-xs text-slate-600">{rotulo}</dt>
      <dd className="font-semibold">{valor}</dd>
    </div>
  );
}

function Confirmacao({
  marcado,
  onChange,
  texto,
}: {
  marcado: boolean;
  onChange: (valor: boolean) => void;
  texto: string;
}) {
  return (
    <label className="flex min-h-11 items-start gap-2">
      <input
        type="checkbox"
        checked={marcado}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 h-5 w-5"
      />
      {texto}
    </label>
  );
}
