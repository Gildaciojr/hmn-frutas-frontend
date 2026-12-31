"use client";

import { useEffect, useRef, useState, type MouseEvent } from "react";
import { FileCheck2, LoaderCircle } from "lucide-react";
import { operationalMessage } from "@/shared/utils/operational-message";
import { ComprovanteModal } from "./ComprovanteModal";
import { obterComprovante, type Comprovante, type DocumentoComprovante } from "./comprovantes.service";

/** Abre o comprovante de um lançamento já registrado. Só consulta: nunca grava nem envia nada. */
export function BotaoComprovante({
  pagamentoId,
  documento = "PAGAMENTO",
  rotulo = "Comprovante",
  descricao,
  aoFechar,
}: {
  pagamentoId: string;
  documento?: DocumentoComprovante;
  rotulo?: string;
  /** Identifica o lançamento para leitores de tela em listas com vários botões. */
  descricao?: string;
  /** Chamado ao fechar o documento, para telas que precisam reler a situação. */
  aoFechar?: () => void;
}) {
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState("");
  const [aberto, setAberto] = useState<{ comprovante: Comprovante; container: HTMLElement | null } | null>(null);
  const montado = useRef(false);
  useEffect(() => {
    montado.current = true;
    return () => {
      montado.current = false;
    };
  }, []);

  async function abrir(evento: MouseEvent<HTMLButtonElement>) {
    evento.stopPropagation();
    // Dentro de um <dialog> nativo, só o que está nele fica visível e clicável.
    const container = evento.currentTarget.closest("dialog");
    setCarregando(true);
    setErro("");
    try {
      const comprovante = await obterComprovante(pagamentoId);
      if (montado.current) setAberto({ comprovante, container });
    } catch (causa: unknown) {
      if (montado.current) setErro(operationalMessage(causa));
    } finally {
      if (montado.current) setCarregando(false);
    }
  }

  return (
    <>
      <button
        type="button"
        disabled={carregando}
        onClick={(evento) => void abrir(evento)}
        aria-label={descricao ? `${rotulo}: ${descricao}` : undefined}
        className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-white px-3 text-[13px] font-semibold text-emerald-800 hover:bg-emerald-50 disabled:opacity-60"
      >
        {carregando ? (
          <LoaderCircle size={15} aria-hidden="true" className="shrink-0 animate-spin motion-reduce:animate-none" />
        ) : (
          <FileCheck2 size={15} aria-hidden="true" className="shrink-0" />
        )}
        {rotulo}
      </button>
      {erro && (
        <span role="alert" className="block basis-full text-xs text-red-700">
          {erro}
        </span>
      )}
      {aberto && (
        <ComprovanteModal comprovante={aberto.comprovante} container={aberto.container} inicial={documento} onClose={() => { setAberto(null); aoFechar?.(); }} />
      )}
    </>
  );
}
