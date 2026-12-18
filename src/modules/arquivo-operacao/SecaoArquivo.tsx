"use client";
import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Archive, ArchiveRestore } from "lucide-react";
import { operationalMessage } from "@/shared/utils/operational-message";
import { alterarArquivo } from "./arquivo-operacao.service";

const botao =
  "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-emerald-200 px-3 text-sm font-semibold text-emerald-900 disabled:opacity-50";
const botaoPrimario =
  "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-emerald-700 px-4 text-sm font-semibold text-white disabled:opacity-50";

/**
 * Arquivamento de compra ou venda JÁ cancelada: retira da lista operacional principal e mantém o histórico completo.
 * Não reativa a operação nem mexe em estoque, títulos, pagamentos ou numeração.
 */
export function SecaoArquivo({
  venda,
  id,
  arquivada,
  onAlterada,
}: {
  venda: boolean;
  id: string;
  arquivada: boolean;
  onAlterada: () => void;
}) {
  const queryClient = useQueryClient();
  const nome = venda ? "venda" : "compra";
  const [aberto, setAberto] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [busy, setBusy] = useState(false);
  const [erro, setErro] = useState("");
  const [feito, setFeito] = useState("");
  const chave = useRef<string | null>(null);
  const enviando = useRef(false);

  async function confirmar() {
    if (enviando.current) return;
    enviando.current = true;
    setBusy(true);
    setErro("");
    chave.current ??= crypto.randomUUID();
    try {
      const resultado = await alterarArquivo(
        venda ? "vendas" : "compras",
        id,
        arquivada ? "restaurar-visibilidade" : "arquivar",
        motivo,
        chave.current,
      );
      chave.current = null;
      setAberto(false);
      setMotivo("");
      setFeito(
        resultado.arquivada
          ? `${venda ? "Venda arquivada" : "Compra arquivada"}. Ela saiu da lista principal e continua em "Exibir operações → Arquivadas".`
          : `Visibilidade restaurada. A ${nome} voltou a aparecer em "Exibir operações → Canceladas" e continua cancelada.`,
      );
      await queryClient.invalidateQueries();
      onAlterada();
    } catch (cause: unknown) {
      setErro(operationalMessage(cause));
    } finally {
      enviando.current = false;
      setBusy(false);
    }
  }

  return (
    <section className="space-y-2 rounded-xl border border-slate-200 p-3" aria-label={arquivada ? "Operação arquivada" : "Arquivar operação cancelada"}>
      <p className="text-sm font-semibold">{arquivada ? `${venda ? "Venda" : "Compra"} arquivada` : `Arquivar ${nome} cancelada`}</p>
      <p className="text-xs text-slate-700">
        {arquivada
          ? `Esta ${nome} está escondida da lista principal. Restaurar a visibilidade não reativa a ${nome}, o estoque, os títulos nem os pagamentos.`
          : `Retira esta ${nome} cancelada da lista principal para não atrapalhar o dia a dia. Nada é apagado: numeração, pagamentos, estoque, despesas, auditoria e relatórios continuam iguais, e você pode consultar em "Exibir operações → Arquivadas".`}
      </p>
      {feito && (
        <p role="status" className="rounded-lg bg-emerald-50 p-2 text-sm text-emerald-900">
          {feito}
        </p>
      )}
      {!aberto ? (
        <button type="button" className={botao} data-acao={arquivada ? "restaurar-visibilidade" : "arquivar"} onClick={() => { setAberto(true); setFeito(""); }}>
          {arquivada ? <ArchiveRestore size={16} aria-hidden="true" /> : <Archive size={16} aria-hidden="true" />}
          {arquivada ? "Restaurar visibilidade" : `Arquivar ${nome} cancelada`}
        </button>
      ) : (
        <div className="space-y-2">
          <label className="block text-sm font-medium" htmlFor={`arq-${id}`}>
            Observação (opcional)
          </label>
          <input
            id={`arq-${id}`}
            className="input-base w-full text-[16px] md:text-[13px]"
            value={motivo}
            maxLength={500}
            onChange={(e) => setMotivo(e.target.value)}
            placeholder="Ex.: cadastrada por engano"
          />
          {erro && (
            <p role="alert" className="rounded-lg bg-red-50 p-2 text-sm text-red-800">
              {erro}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <button type="button" className={botaoPrimario} disabled={busy} data-acao="confirmar-arquivo" onClick={() => void confirmar()}>
              {busy ? "Salvando..." : arquivada ? "Confirmar: restaurar visibilidade" : `Confirmar: arquivar ${nome}`}
            </button>
            <button type="button" className={botao} disabled={busy} onClick={() => { setAberto(false); setErro(""); chave.current = null; }}>
              Voltar
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
