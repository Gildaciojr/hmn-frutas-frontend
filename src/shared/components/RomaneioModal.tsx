"use client";

import { useEffect, useState, type MouseEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ExternalLink, FileText, LoaderCircle, RefreshCw, X } from "lucide-react";

import {
  DocumentError,
  preparePdfFile,
} from "@/shared/services/document.service";
import { useModalFocus } from "@/shared/hooks/useModalFocus";
import {
  conferenciaRecente,
  RomaneioShareActions,
  SEM_CONFERENCIA,
  type RomaneioShareActionsProps,
} from "@/shared/components/RomaneioShareActions";

type Estado =
  | { fase: "carregando" }
  | { fase: "erro"; origem: string; mensagem: string }
  | { fase: "pronto"; origem: string; file: File; url: string };

/**
 * Romaneio em modal flutuante: o PDF autenticado é obtido uma única vez, exibido no
 * próprio modal e reutilizado pelas ações (compartilhar, baixar, WhatsApp).
 * Monte-o com `key` por documento: cada documento tem seu próprio ciclo de vida.
 * Também exibe os comprovantes financeiros, que podem trocar de documento com o modal aberto.
 */
export function RomaneioModal(
  props: Omit<RomaneioShareActionsProps, "onClose" | "disabled"> & {
    onClose: () => void;
    /** Opções do documento, entre o título e o PDF. */
    topo?: ReactNode;
    /** Onde renderizar quando a tela de origem é um <dialog> nativo. */
    container?: HTMLElement | null;
    /** Versão dos dados do documento: ao mudar, o PDF anterior é descartado e gerado de novo. */
    revisao?: string;
  },
) {
  const { topo, container, revisao, ...acoes } = props;
  const { documentUrl, filename, title, destinatarioNome, onClose, documento = "romaneio", verificar } = acoes;
  const origem = revisao ? `${documentUrl}#${revisao}` : documentUrl;
  const [atual, setEstado] = useState<Estado>({ fase: "carregando" });
  // Nunca mostra nem compartilha o arquivo anterior enquanto o novo documento é gerado.
  const estado: Estado = atual.fase !== "carregando" && atual.origem !== origem ? { fase: "carregando" } : atual;
  const [abertura, setAbertura] = useState<{ origem: string; conferidoEm: number; mensagem: string } | null>(null);
  const avisoAbertura = abertura?.origem === origem ? abertura.mensagem : "";
  const [tentativa, setTentativa] = useState(0);
  const dialogRef = useModalFocus(true, onClose);

  useEffect(() => {
    let ativo = true;
    let objectUrl: string | null = null;
    preparePdfFile({ url: documentUrl, filename })
      .then((file) => {
        if (!ativo) return;
        objectUrl = URL.createObjectURL(file);
        setEstado({ fase: "pronto", origem, file, url: objectUrl });
      })
      .catch((error: unknown) => {
        if (!ativo) return;
        setEstado({
          fase: "erro",
          origem,
          mensagem:
            error instanceof DocumentError
              ? error.message
              : `Não foi possível gerar o ${documento}. Tente novamente.`,
        });
      });
    return () => {
      // Resposta obsoleta (fechou ou trocou de documento) nunca altera a tela.
      ativo = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [documentUrl, filename, documento, origem, tentativa]);

  /** O comprovante é conferido antes de abrir em outra aba; o romaneio abre direto pelo link. */
  async function abrirConferido(evento: MouseEvent<HTMLAnchorElement>, url: string) {
    if (!verificar) return;
    if (abertura?.origem === origem && conferenciaRecente(abertura.conferidoEm)) {
      setAbertura(null);
      return;
    }
    evento.preventDefault();
    try {
      if (!(await verificar())) return;
      const aba = window.open(url, "_blank");
      if (aba) {
        aba.opener = null;
        setAbertura(null);
      } else setAbertura({ origem, conferidoEm: Date.now(), mensagem: "Situação conferida. Toque novamente em Abrir PDF." });
    } catch {
      setAbertura({ origem, conferidoEm: 0, mensagem: SEM_CONFERENCIA });
    }
  }

  useEffect(() => {
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = overflow;
    };
  }, []);

  return createPortal(
    <div
      className="hmn-select-backdrop fixed inset-0 z-[10100] flex items-end justify-center bg-black/50 sm:items-center sm:p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="romaneio-modal-title"
        className="hmn-select-sheet flex h-[100dvh] w-full max-w-[860px] flex-col overflow-hidden bg-white outline-none sm:h-[90dvh] sm:rounded-2xl"
      >
        <header className="flex items-start justify-between gap-2 border-b border-[color:var(--border-soft)] px-4 py-2.5 pt-[max(0.625rem,env(safe-area-inset-top))] sm:pt-2.5">
          <div className="min-w-0">
            <h2
              id="romaneio-modal-title"
              className="flex items-center gap-2 text-[15px] font-semibold"
            >
              <FileText size={17} aria-hidden="true" className="shrink-0 text-[color:var(--brand)]" />
              <span className="truncate">{title}</span>
            </h2>
            <p className="truncate text-[12px] text-[color:var(--muted)]">
              {props.contexto === "VENDA" ? "Cliente" : "Fornecedor"}: {destinatarioNome}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={`Fechar ${documento}`}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full hover:bg-black/5"
          >
            <X size={20} aria-hidden="true" />
          </button>
        </header>

        {topo}

        <div className="relative min-h-0 flex-1 bg-[color:var(--surface-200)]">
          {estado.fase === "carregando" && (
            <div role="status" className="flex h-full flex-col items-center justify-center gap-2 text-sm text-[color:var(--muted)]">
              <LoaderCircle size={24} aria-hidden="true" className="animate-spin motion-reduce:animate-none" />
              Gerando {documento}…
            </div>
          )}
          {estado.fase === "erro" && (
            <div role="alert" className="flex h-full flex-col items-center justify-center gap-3 px-6 text-center">
              <p className="text-sm text-red-700">{estado.mensagem}</p>
              <p className="text-sm text-[color:var(--muted)]">Os dados da operação estão salvos. Só o documento precisa ser gerado de novo.</p>
              <button
                type="button"
                onClick={() => {
                  setEstado({ fase: "carregando" });
                  setTentativa((value) => value + 1);
                }}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[color:var(--border-strong)] bg-white px-4 text-sm font-semibold"
              >
                <RefreshCw size={16} aria-hidden="true" />
                Tentar novamente
              </button>
            </div>
          )}
          {estado.fase === "pronto" && (
            <>
              <iframe
                title={title}
                src={estado.url}
                className="h-full w-full border-0 bg-white"
              />
              <a
                href={estado.url}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(evento) => void abrirConferido(evento, estado.url)}
                className="absolute bottom-3 right-3 inline-flex min-h-11 items-center gap-1.5 rounded-full bg-white/95 px-3.5 text-[13px] font-semibold text-[color:var(--brand)] shadow-md"
              >
                <ExternalLink size={15} aria-hidden="true" />
                Abrir PDF
              </a>
              {avisoAbertura && (
                <p role="status" className="absolute inset-x-3 bottom-16 rounded-xl bg-white/95 px-3 py-2 text-[13px] text-amber-950 shadow-md">
                  {avisoAbertura}
                </p>
              )}
            </>
          )}
        </div>

        <footer className="border-t border-[color:var(--border-soft)] p-3 pb-[calc(0.75rem+var(--safe-bottom))]">
          <RomaneioShareActions
            key={origem}
            {...acoes}
            embedded
            file={estado.fase === "pronto" ? estado.file : null}
            disabled={estado.fase !== "pronto"}
          />
        </footer>
      </div>
    </div>,
    container ?? document.body,
  );
}
