"use client";

import { RomaneioModal } from "@/shared/components/RomaneioModal";

export interface OperacaoComRomaneio {
  tipo: "COMPRA" | "VENDA";
  id: string;
  /** Muda a cada gravação: garante que o documento reflita o registro persistido. */
  versao?: string | number | null;
  numero?: string | null;
  nome: string;
  telefone?: string | null;
  /** Motivo pelo qual o documento ainda não pode ser gerado. */
  semDocumento?: string;
}

/** Romaneio do registro persistido (o PDF é gerado pelo servidor, nunca a partir do formulário). */
export function RomaneioDaOperacao({ operacao, onClose }: { operacao: OperacaoComRomaneio; onClose: () => void }) {
  const venda = operacao.tipo === "VENDA";
  return (
    <RomaneioModal
      key={`${operacao.id}-${operacao.versao ?? ""}`}
      documentUrl={`/romaneios/${venda ? "venda" : "compra"}/${operacao.id}/pdf`}
      filename={venda ? `romaneio-${operacao.id}.pdf` : `romaneio-compra-${operacao.id}.pdf`}
      title={`Romaneio de ${venda ? "venda" : "compra"} ${operacao.numero ?? operacao.id}`}
      destinatarioNome={operacao.nome}
      destinatarioTelefone={operacao.telefone}
      contexto={operacao.tipo}
      onClose={onClose}
    />
  );
}
