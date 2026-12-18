"use client";

import { useState } from "react";
import { CheckCircle2, FileText, Pencil } from "lucide-react";

import { RomaneioDaOperacao, type OperacaoComRomaneio } from "./RomaneioDaOperacao";

/** Resultado de uma edição confirmada: o romaneio atualizado fica a um toque. */
export function OperacaoSalva({
  operacao,
  onEditar,
  onFechar,
}: {
  operacao: OperacaoComRomaneio;
  onEditar: () => Promise<void>;
  onFechar: () => void;
}) {
  const [romaneio, setRomaneio] = useState(false);
  const [abrindo, setAbrindo] = useState(false);
  const [erro, setErro] = useState("");
  async function editar() {
    setAbrindo(true);
    setErro("");
    try {
      await onEditar();
    } catch {
      setErro("As alterações estão salvas, mas não foi possível reabrir a edição. Verifique a conexão e toque em Editar novamente.");
      setAbrindo(false);
    }
  }
  const venda = operacao.tipo === "VENDA";
  return (
    <section aria-label="Alterações salvas" className="mx-auto w-full max-w-lg space-y-4 py-4 text-center">
      <div role="status" className="space-y-1">
        <CheckCircle2 size={40} aria-hidden="true" className="mx-auto text-emerald-700" />
        <h3 className="text-lg font-semibold">Alterações salvas</h3>
        <p className="break-words text-sm text-[color:var(--muted)]">
          {venda ? "Venda" : "Compra"} {operacao.numero ?? ""} · {operacao.nome}. {operacao.semDocumento ?? "O romaneio já usa os dados atualizados."}
        </p>
      </div>
      {!operacao.semDocumento && (
        <button
          type="button"
          onClick={() => setRomaneio(true)}
          className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[color:var(--brand)] px-4 text-sm font-semibold text-white"
        >
          <FileText size={18} aria-hidden="true" /> Ver romaneio atualizado
        </button>
      )}
      {erro && <p role="alert" className="text-sm text-red-700">{erro}</p>}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          disabled={abrindo}
          onClick={() => void editar()}
          className="disabled:opacity-50 inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[color:var(--border-strong)] bg-white px-3 text-sm font-semibold"
        >
          <Pencil size={16} aria-hidden="true" /> {abrindo ? "Abrindo…" : "Editar novamente"}
        </button>
        <button
          type="button"
          onClick={onFechar}
          className="min-h-11 rounded-xl border border-[color:var(--border-strong)] bg-white px-3 text-sm font-semibold"
        >
          Concluir
        </button>
      </div>
      {romaneio && <RomaneioDaOperacao operacao={operacao} onClose={() => setRomaneio(false)} />}
    </section>
  );
}
