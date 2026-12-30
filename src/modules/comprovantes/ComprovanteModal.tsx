"use client";

import { useState } from "react";
import { RomaneioModal } from "@/shared/components/RomaneioModal";
import { arquivoDoComprovante, type Comprovante, type DocumentoComprovante } from "./comprovantes.service";
import { useComprovanteAtual } from "./useComprovanteAtual";

export function AvisoComprovante({ texto }: { texto: string }) {
  return (
    <p role="alert" className="rounded-xl bg-amber-50 p-3 text-left text-[13px] leading-snug text-amber-950">
      {texto}
    </p>
  );
}

/** Visualização do comprovante no mesmo modal dos romaneios, com as escolhas de apresentação. */
export function ComprovanteModal({
  comprovante: recebido,
  inicial = "PAGAMENTO",
  container,
  onClose,
}: {
  comprovante: Comprovante;
  inicial?: DocumentoComprovante;
  container?: HTMLElement | null;
  onClose: () => void;
}) {
  const { comprovante, aviso, verificar } = useComprovanteAtual(recebido);
  const { operacao, estorno, contraparte } = comprovante;
  const [documento, setDocumento] = useState<DocumentoComprovante>(
    (inicial === "OPERACAO" && !operacao) || (inicial === "ESTORNO" && !estorno) ? "PAGAMENTO" : inicial,
  );
  const [observacoes, setObservacoes] = useState(false);
  const arquivo = arquivoDoComprovante(comprovante, documento, observacoes);
  const opcoes: { id: DocumentoComprovante; rotulo: string }[] = [
    ...(operacao ? [{ id: "OPERACAO" as const, rotulo: `Todas as ${operacao.quantidade} cargas` }] : []),
    { id: "PAGAMENTO", rotulo: operacao ? "Só esta carga" : "Comprovante original" },
    ...(estorno ? [{ id: "ESTORNO" as const, rotulo: "Estorno" }] : []),
  ];
  const podeIncluirObservacoes = comprovante.possuiObservacoes && documento !== "ESTORNO";

  return (
    <RomaneioModal
      documento="comprovante"
      revisao={comprovante.versao}
      verificar={verificar}
      documentUrl={arquivo.url}
      filename={arquivo.filename}
      title={arquivo.title}
      destinatarioNome={contraparte.nome}
      destinatarioTelefone={contraparte.telefone}
      contexto={contraparte.tipo === "CLIENTE" ? "VENDA" : "COMPRA"}
      container={container}
      onClose={onClose}
      topo={
        aviso || opcoes.length > 1 || podeIncluirObservacoes ? (
          <div className="space-y-1.5 border-b border-[color:var(--border-soft)] px-3 py-2">
            {aviso && <AvisoComprovante texto={aviso} />}
            {opcoes.length > 1 && (
              <div role="group" aria-label="Documento" className="flex gap-1 rounded-xl bg-[color:var(--surface-200)] p-1">
                {opcoes.map((opcao) => (
                  <button
                    key={opcao.id}
                    type="button"
                    aria-pressed={documento === opcao.id}
                    onClick={() => setDocumento(opcao.id)}
                    className={`min-h-11 min-w-0 flex-1 rounded-lg px-2 text-[13px] font-semibold leading-tight ${documento === opcao.id ? "bg-white shadow-sm" : "text-[color:var(--muted)]"}`}
                  >
                    {opcao.rotulo}
                  </button>
                ))}
              </div>
            )}
            {podeIncluirObservacoes && (
              <label className="flex min-h-11 items-center gap-2.5 text-[13px]">
                <input
                  type="checkbox"
                  checked={observacoes}
                  onChange={(evento) => setObservacoes(evento.target.checked)}
                  className="h-5 w-5 shrink-0 accent-[color:var(--brand)]"
                />
                Incluir no documento a observação registrada neste lançamento
              </label>
            )}
          </div>
        ) : null
      }
    />
  );
}
