"use client";
/** Edição e reemissão a partir do relatório, sempre pelos editores existentes. */
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createPortal } from "react-dom";

import { CompraEditModal } from "@/modules/compras/components/CompraEditModal";
import { useCompra } from "@/modules/compras/hooks/useCompras";
import { VendaEditModal } from "@/modules/vendas/components/VendaEditModal";
import { getVenda } from "@/modules/vendas/services/vendas.service";
import { RomaneioShareActions } from "@/shared/components/RomaneioShareActions";
import { useModalFocus } from "@/shared/hooks/useModalFocus";

import type { AcaoOperacao } from "./OperacaoBotoes";

export interface AlvoOperacao {
  tipo: "compra" | "venda";
  id: string;
  acao: AcaoOperacao;
}

export function OperacaoDialogs({
  alvo,
  onClose,
}: {
  alvo: AlvoOperacao | null;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const vendaId = alvo?.tipo === "venda" ? alvo.id : undefined;
  const compraId = alvo?.tipo === "compra" ? alvo.id : undefined;
  // Sempre a versão atual: a revisão antiga não pode alimentar o editor.
  const venda = useQuery({
    queryKey: ["operacao-relatorio-venda", vendaId],
    queryFn: () => getVenda(vendaId ?? ""),
    enabled: Boolean(vendaId),
    staleTime: 0,
    gcTime: 0,
  });
  const compra = useCompra(compraId);
  const romaneioAberto = alvo?.acao === "romaneio";
  const carregandoVenda = alvo?.tipo === "venda" && !venda.data;
  const painelAberto = Boolean(alvo) && (romaneioAberto || carregandoVenda);
  const painelRef = useModalFocus(painelAberto, onClose);

  if (!alvo || typeof document === "undefined") return null;

  function fecharEdicao() {
    onClose();
    void queryClient.invalidateQueries();
  }

  const nome =
    alvo.tipo === "venda"
      ? (venda.data?.cliente?.nome ?? venda.data?.clienteNomeSnapshot)
      : (compra.data?.fornecedor?.nome ?? compra.data?.clienteNomeSnapshot);
  const telefone =
    alvo.tipo === "venda"
      ? (venda.data?.telefone ?? venda.data?.cliente?.telefone)
      : (compra.data?.fornecedor?.telefone ??
        compra.data?.clienteTelefoneSnapshot);

  return createPortal(
    <>
      {painelAberto && (
        <div className="fixed inset-0 z-[90] flex items-end justify-center bg-black/40 p-3 sm:items-center">
          <div
            ref={painelRef}
            role="dialog"
            aria-modal="true"
            aria-label={romaneioAberto ? "Romaneio" : "Abrindo operação"}
            className="w-full max-w-md space-y-3 rounded-2xl bg-white p-4 shadow-xl"
          >
            {venda.error && alvo.tipo === "venda" ? (
              <p role="alert" className="text-sm text-red-700">
                Não foi possível abrir a venda. {venda.error.message}
              </p>
            ) : nome === undefined || nome === null ? (
              <p role="status" className="text-sm">
                Carregando operação...
              </p>
            ) : (
              <RomaneioShareActions
                documentUrl={`/romaneios/${alvo.tipo}/${alvo.id}/pdf`}
                filename={`HMN-romaneio-${alvo.tipo}-${alvo.id}.pdf`}
                title={`Romaneio de ${alvo.tipo}`}
                destinatarioNome={nome}
                destinatarioTelefone={telefone}
                contexto={alvo.tipo === "venda" ? "VENDA" : "COMPRA"}
              />
            )}
            <button
              type="button"
              onClick={onClose}
              className="min-h-11 w-full rounded-xl border px-3"
            >
              <span className="text-sm">Fechar</span>
            </button>
          </div>
        </div>
      )}
      {alvo.acao === "editar" && alvo.tipo === "compra" && (
        <CompraEditModal compraId={alvo.id} open onClose={fecharEdicao} />
      )}
      {alvo.acao === "editar" && alvo.tipo === "venda" && venda.data && (
        <VendaEditModal venda={venda.data} open onClose={fecharEdicao} />
      )}
    </>,
    document.body,
  );
}
