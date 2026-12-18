"use client";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Pencil, RotateCcw, Trash2 } from "lucide-react";
import { operationalMessage } from "@/shared/utils/operational-message";
import { Modal, consultarCadastro, useAdmin, useEnvioGestao } from "./gestao-base";

const reais = (valor: string) => Number(valor).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/** Ações diretas da lista: editar, excluir ou restaurar. */
export function CadastroBotoes({ nome, ativo = true, onEditar, onSituacao }: {
  nome: string;
  ativo?: boolean;
  onEditar: () => void;
  onSituacao: () => void;
}) {
  const classe = "inline-flex min-h-11 items-center gap-1.5 rounded-xl px-2 text-xs font-semibold";
  return (
    <>
      <button type="button" className={`${classe} text-[color:var(--brand)] hover:bg-emerald-50`} aria-label={`Editar ${nome}`} onClick={onEditar}>
        <Pencil size={15} aria-hidden="true" /> Editar
      </button>
      {ativo ? (
        <button type="button" className={`${classe} !text-red-700 hover:bg-red-50`} aria-label={`Excluir ${nome}`} onClick={onSituacao}>
          <Trash2 size={15} aria-hidden="true" /> Excluir
        </button>
      ) : (
        <button type="button" className={`${classe} text-[color:var(--brand)] hover:bg-emerald-50`} aria-label={`Restaurar ${nome}`} onClick={onSituacao}>
          <RotateCcw size={15} aria-hidden="true" /> Restaurar
        </button>
      )}
    </>
  );
}

/** Exclusão com histórico preservado e restauração de clientes e fornecedores. */
export function ExcluirCadastro({ tipo, id, nome, onClose }: {
  tipo: "CLIENTE" | "FORNECEDOR";
  id: string;
  nome: string;
  onClose: () => void;
}) {
  const admin = useAdmin();
  const [motivo, setMotivo] = useState("");
  const [feito, setFeito] = useState<"EXCLUIR" | "RESTAURAR" | null>(null);
  const q = useQuery({ queryKey: ["gestao-cadastro", tipo, id], queryFn: () => consultarCadastro(tipo, id), staleTime: 0 });
  const envio = useEnvioGestao(`/gestao/cadastros/${tipo}/${id}/situacao`);
  const cliente = tipo === "CLIENTE";
  const pessoa = cliente ? "Cliente" : "Fornecedor";
  const acao = feito ?? (q.data?.ativo === false ? "RESTAURAR" : "EXCLUIR");
  const excluir = acao === "EXCLUIR";
  const vinculos = q.data?.vinculos;
  const neutro = "inline-flex min-h-12 flex-1 items-center justify-center rounded-xl border border-[color:var(--border-soft)] bg-white px-3 text-sm font-semibold disabled:opacity-50";
  const destaque = `inline-flex min-h-12 flex-1 items-center justify-center rounded-xl px-3 text-sm font-semibold text-white disabled:opacity-50 ${excluir ? "bg-red-700" : "bg-[color:var(--brand)]"}`;

  async function confirmar() {
    if (!q.data) return;
    const confirmado = await envio.enviar(
      {
        ativo: !excluir,
        updatedAtEsperado: q.data.updatedAt,
        motivo: motivo.trim() || `${excluir ? "Exclusão" : "Restauração"} confirmada na tela de cadastros.`,
      },
      envio.uncertain,
    );
    if (confirmado) setFeito(acao);
  }

  const linhas = vinculos
    ? [
        [cliente ? "Vendas relacionadas" : "Compras relacionadas", String(vinculos.operacoes)],
        [cliente ? "Total recebido" : "Total pago", reais(vinculos.totalPago)],
        ["Saldo pendente", reais(vinculos.saldoPendente)],
        ...(vinculos.acordos > 0 ? [["Acordos financeiros", String(vinculos.acordos)]] : []),
      ]
    : [];

  return (
    <Modal titulo={`${excluir ? "Excluir" : "Restaurar"} ${pessoa.toLowerCase()}`} onClose={onClose} busy={envio.busy} compacto>
      <p className="text-base font-semibold [overflow-wrap:anywhere]">{nome}</p>
      {!admin ? (
        <>
          <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-950">
            Seu usuário não tem permissão para {excluir ? "excluir" : "restaurar"} cadastros. Peça ao proprietário ou a um administrador.
          </p>
          <button type="button" className={`${neutro} w-full`} onClick={onClose}>Entendi</button>
        </>
      ) : feito ? (
        <>
          <p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900">
            {excluir
              ? `${pessoa} excluído das listas. Para trazer de volta, escolha “Excluídos” em Situação e toque em Restaurar.`
              : `${pessoa} restaurado. Já pode ser usado em novas operações.`}
          </p>
          <button type="button" className={`${neutro} w-full`} onClick={onClose}>Concluir</button>
        </>
      ) : q.isPending ? (
        <p role="status" className="text-sm">Consultando o cadastro…</p>
      ) : !q.data ? (
        <div role="alert" className="space-y-2 text-sm text-red-800">
          <p>{operationalMessage(q.error)}</p>
          <button type="button" className={`${neutro} w-full text-slate-900`} onClick={() => void q.refetch()}>Tentar novamente</button>
        </div>
      ) : (
        <>
          {excluir ? (
            <>
              <p className="text-sm">
                {vinculos?.possuiMovimentacoes
                  ? "Este cadastro possui movimentações financeiras. O histórico e os saldos serão preservados."
                  : "Este cadastro não possui movimentações."}
              </p>
              {vinculos?.possuiMovimentacoes && (
                <dl className="divide-y divide-[color:var(--border-soft)] rounded-xl bg-[color:var(--surface-200)] px-3 text-sm">
                  {linhas.map(([rotulo, valor]) => (
                    <div key={rotulo} className="flex items-center justify-between gap-3 py-2">
                      <dt className="text-[color:var(--muted)]">{rotulo}</dt>
                      <dd className="font-semibold tabular-nums">{valor}</dd>
                    </div>
                  ))}
                </dl>
              )}
              <p className="text-sm text-[color:var(--muted)]">
                O cadastro sai das listas e não aparece em novas operações. Não é apagado em definitivo: pode ser restaurado quando quiser.
                {Number(vinculos?.saldoPendente ?? 0) > 0 && ` O saldo continua no Financeiro para ${cliente ? "recebimento" : "pagamento"}.`}
              </p>
            </>
          ) : (
            <p className="text-sm text-[color:var(--muted)]">O cadastro volta às listas e pode ser usado em novas operações. Históricos e saldos não mudam.</p>
          )}
          <label className="block text-sm font-medium">
            Motivo (opcional)
            <input value={motivo} maxLength={2000} disabled={envio.busy || envio.uncertain} onChange={(e) => setMotivo(e.target.value)}
              className="mt-1 min-h-11 w-full min-w-0 rounded-xl border border-[color:var(--border-soft)] px-3 text-base" />
          </label>
          {envio.error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800 [overflow-wrap:anywhere]">{envio.error}</p>}
          <div className="flex gap-2">
            <button type="button" className={neutro} disabled={envio.busy} onClick={onClose}>Cancelar</button>
            <button type="button" className={destaque} disabled={envio.busy || q.isFetching} onClick={() => void confirmar()}>
              {envio.busy ? "Aguarde…" : envio.uncertain ? "Consultar resultado" : excluir ? "Confirmar exclusão" : "Restaurar cadastro"}
            </button>
          </div>
        </>
      )}
    </Modal>
  );
}
