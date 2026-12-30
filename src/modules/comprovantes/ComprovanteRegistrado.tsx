"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Eye, LoaderCircle } from "lucide-react";
import { RomaneioShareActions } from "@/shared/components/RomaneioShareActions";
import { preparePdfFile } from "@/shared/services/document.service";
import { operationalMessage } from "@/shared/utils/operational-message";
import { AvisoComprovante, ComprovanteModal } from "./ComprovanteModal";
import { arquivoDoComprovante, obterComprovante, type Comprovante, type DocumentoComprovante } from "./comprovantes.service";
import { useComprovanteAtual } from "./useComprovanteAtual";

function Preparando() {
  return (
    <p role="status" className="flex min-h-11 items-center gap-2 text-sm text-[color:var(--muted)]">
      <LoaderCircle size={16} aria-hidden="true" className="animate-spin motion-reduce:animate-none" /> Preparando comprovante…
    </p>
  );
}

function Falha({ erro, onTentar }: { erro: unknown; onTentar: () => void }) {
  return (
    <p role="alert" className="rounded-xl bg-amber-50 p-3 text-sm text-amber-950">
      O lançamento está registrado, mas o comprovante não pôde ser gerado agora: {operationalMessage(erro)}{" "}
      <button type="button" className="min-h-11 font-semibold underline" onClick={onTentar}>
        Tentar novamente
      </button>
    </p>
  );
}

/**
 * Ações logo após o registro. O PDF já fica preparado para que Compartilhar abra direto o menu do
 * aparelho; nada é enviado sem o toque do usuário.
 */
export function ComprovanteRegistrado({ pagamentoId, documento = "PAGAMENTO" }: { pagamentoId: string; documento?: DocumentoComprovante }) {
  const consulta = useQuery({
    queryKey: ["comprovante-registrado", pagamentoId],
    queryFn: () => obterComprovante(pagamentoId),
    staleTime: Infinity,
    gcTime: 0,
    retry: 1,
    refetchOnWindowFocus: false,
  });
  if (consulta.isPending) return <Preparando />;
  if (!consulta.data) return <Falha erro={consulta.error} onTentar={() => void consulta.refetch()} />;
  return <CartaoComprovante key={pagamentoId} inicial={consulta.data} documento={documento} />;
}

function CartaoComprovante({ inicial, documento }: { inicial: Comprovante; documento: DocumentoComprovante }) {
  const { comprovante, aviso, verificar } = useComprovanteAtual(inicial);
  const [container, setContainer] = useState<HTMLElement | null>(null);
  const [aberto, setAberto] = useState(false);
  const arquivo = arquivoDoComprovante(comprovante, documento);
  // O arquivo pertence a uma versão: quando a situação muda, o anterior é descartado e outro é gerado.
  const pdf = useQuery({
    queryKey: ["comprovante-registrado", comprovante.pagamentoId, documento, comprovante.versao],
    queryFn: () => preparePdfFile({ url: arquivo.url, filename: arquivo.filename }),
    staleTime: Infinity,
    gcTime: 0,
    retry: 1,
    refetchOnWindowFocus: false,
  });

  return (
    <>
      {aviso && !aberto && <AvisoComprovante texto={aviso} />}
      {pdf.isPending ? (
        <Preparando />
      ) : !pdf.data ? (
        <Falha erro={pdf.error} onTentar={() => void pdf.refetch()} />
      ) : (
        <section aria-label="Comprovante" className="space-y-2 rounded-2xl border border-emerald-200 bg-white p-3 text-left">
          <p className="break-words text-sm font-semibold text-[color:var(--foreground)]">{arquivo.title}</p>
          <button
            type="button"
            onClick={(evento) => {
              setContainer(evento.currentTarget.closest("dialog"));
              setAberto(true);
            }}
            className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[color:var(--brand)] px-4 text-sm font-semibold text-white"
          >
            <Eye size={17} aria-hidden="true" /> Ver comprovante
          </button>
          <RomaneioShareActions
            key={comprovante.versao}
            documento="comprovante"
            embedded
            file={pdf.data}
            documentUrl={arquivo.url}
            filename={arquivo.filename}
            title={arquivo.title}
            destinatarioNome={comprovante.contraparte.nome}
            destinatarioTelefone={comprovante.contraparte.telefone}
            contexto={comprovante.contraparte.tipo === "CLIENTE" ? "VENDA" : "COMPRA"}
            verificar={verificar}
          />
        </section>
      )}
      {aberto && <ComprovanteModal comprovante={comprovante} inicial={documento} container={container} onClose={() => setAberto(false)} />}
    </>
  );
}
